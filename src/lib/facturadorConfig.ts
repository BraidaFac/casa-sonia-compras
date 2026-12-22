import { prisma } from "@/lib/prisma";
import { cuitValido, validarCertificado } from "@/lib/afip";
import { cifrar, descifrar } from "@/lib/facturadorCifrado";
import { diaAR, inicioDiaAR } from "@/lib/facturadorReglas";
import type { FacturadorEmisor } from "../../prisma/generated/client";

export type ConfigFacturador = {
  horasEspera: number; tope: number; topeActivo: boolean; base: number; baseActiva: boolean;
  fechaInicio: string | null; patronFacturar: number; patronOmitir: number; fechaComprobante: "EMISION" | "VENTA";
};

export const CONFIG_POR_DEFECTO: ConfigFacturador = { horasEspera: 72, tope: 500_000, topeActivo: false, base: 500_000, baseActiva: true, fechaInicio: null, patronFacturar: 1, patronOmitir: 0, fechaComprobante: "EMISION" };

export async function cargarConfigFacturador(): Promise<ConfigFacturador> {
  const c = await prisma.facturadorConfig.findUnique({ where: { id: 1 } });
  if (!c) return CONFIG_POR_DEFECTO;
  return { horasEspera: c.horasEspera, tope: Number(c.tope), topeActivo: c.topeActivo, base: Number(c.base), baseActiva: c.baseActiva, fechaInicio: c.fechaInicio ? diaAR(c.fechaInicio) : null, patronFacturar: c.patronFacturar, patronOmitir: c.patronOmitir, fechaComprobante: c.fechaComprobante };
}

/** Valida y guarda. Devuelve el error para el usuario o null. */
export async function guardarConfigFacturador(b: Partial<ConfigFacturador>, empleadoId: number): Promise<string | null> {
  const horas = Number(b.horasEspera);
  const tope = Number(b.tope);
  const fecha = b.fechaInicio || null;
  if (!Number.isInteger(horas) || horas < 0 || horas > 720) return "Las horas de espera deben ser un número entero entre 0 y 720";
  const base = Number(b.base);
  const topeActivo = b.topeActivo === true;
  const baseActiva = b.baseActiva === true;
  if (!(tope > 0)) return "El tope debe ser mayor a cero";
  if (!(base > 0)) return "La base debe ser mayor a cero";
  if (topeActivo && baseActiva && base >= tope) return "La base debe ser menor que el tope";
  if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return "Fecha de inicio inválida";
  // Ida y vuelta: rechaza fechas inexistentes (2026-13-45) y fechas que el parser corre (2026-02-30).
  if (fecha && (isNaN(inicioDiaAR(fecha).getTime()) || diaAR(inicioDiaAR(fecha)) !== fecha)) return "Fecha de inicio inválida";
  if (!fecha && (await prisma.facturadorEmisor.count({ where: { automatico: true } })))
    return "Con la facturación automática activa en algún monotributista, la fecha de inicio es obligatoria";
  const facturar = Number(b.patronFacturar ?? 1);
  const omitir = Number(b.patronOmitir ?? 0);
  if (!Number.isInteger(facturar) || facturar < 1 || facturar > 99) return "La cantidad a facturar debe ser un número entero entre 1 y 99";
  if (!Number.isInteger(omitir) || omitir < 0 || omitir > 99) return "La cantidad a omitir debe ser un número entero entre 0 y 99";
  const actual = await prisma.facturadorConfig.findUnique({ where: { id: 1 }, select: { patronFacturar: true, patronOmitir: true } });
  // Cambiar el patrón reinicia el ciclo: el patrón nuevo empieza por facturar (design D11).
  const cambioPatron = !actual || actual.patronFacturar !== facturar || actual.patronOmitir !== omitir;
  const datos = {
    horasEspera: horas, tope, topeActivo, base, baseActiva, fechaInicio: fecha ? inicioDiaAR(fecha) : null,
    patronFacturar: facturar, patronOmitir: omitir, fechaComprobante: b.fechaComprobante === "VENTA" ? ("VENTA" as const) : ("EMISION" as const),
  };
  await prisma.$transaction([
    prisma.facturadorConfig.upsert({ where: { id: 1 }, create: { id: 1, ...datos, creadoPorId: empleadoId }, update: datos }),
    ...(cambioPatron ? [prisma.facturadorEmisor.updateMany({ data: { posicionPatron: 0 } })] : []),
  ]);
  return null;
}

export type EmisorDto = {
  id: number; cuit: string; razonSocial: string; puntoVenta: number; entorno: "HOMOLOGACION" | "PRODUCCION";
  certVence: string; activo: boolean; automatico: boolean; tieneClave: boolean;
};

/** Nunca incluye la clave ni el certificado. */
export const emisorDto = (e: FacturadorEmisor): EmisorDto => ({
  id: e.id, cuit: e.cuit, razonSocial: e.razonSocial, puntoVenta: e.puntoVenta, entorno: e.entorno,
  certVence: e.certVence.toISOString(), activo: e.activo, automatico: e.automatico, tieneClave: !!e.claveCifrada,
});

export type EmisorBody = {
  cuit?: string; razonSocial?: string; puntoVenta?: number | string; entorno?: string; certPem?: string; keyPem?: string; activo?: boolean;
};

/**
 * Arma los datos a guardar. En edición, cert/clave vacíos conservan los guardados,
 * pero el par resultante se vuelve a validar (por si cambió solo uno de los dos).
 */
export function datosEmisor(b: EmisorBody, existente?: FacturadorEmisor):
  | { error: string }
  | { datos: { cuit: string; razonSocial: string; puntoVenta: number; entorno: "HOMOLOGACION" | "PRODUCCION"; certPem: string; claveCifrada: string; certVence: Date; activo?: boolean } } {
  const cuit = String(b.cuit ?? "").replace(/\D/g, "");
  const razonSocial = String(b.razonSocial ?? "").trim();
  const puntoVenta = Number(b.puntoVenta);
  const entorno = b.entorno === "PRODUCCION" ? "PRODUCCION" : b.entorno === "HOMOLOGACION" ? "HOMOLOGACION" : null;
  if (!cuitValido(cuit)) return { error: "CUIT inválido: tiene que tener 11 dígitos y un dígito verificador correcto" };
  if (!razonSocial) return { error: "Falta la razón social" };
  if (!Number.isInteger(puntoVenta) || puntoVenta <= 0) return { error: "El punto de venta debe ser un entero positivo" };
  if (!entorno) return { error: "Elegí el entorno" };
  const certPem = b.certPem?.trim() || existente?.certPem;
  const keyPem = b.keyPem?.trim() || (existente ? descifrar(existente.claveCifrada) : undefined);
  if (!certPem || !keyPem) return { error: "Faltan el certificado o la clave privada" };
  let vence: Date;
  try {
    vence = validarCertificado(certPem, keyPem, cuit).vence;
  } catch (e) {
    return { error: (e as Error).message };
  }
  return {
    datos: {
      cuit, razonSocial, puntoVenta, entorno, certPem,
      claveCifrada: b.keyPem?.trim() ? cifrar(keyPem) : existente!.claveCifrada,
      certVence: vence,
      ...(typeof b.activo === "boolean" ? { activo: b.activo } : {}),
    },
  };
}

export const esCuitRepetido = (e: unknown) => (e as { code?: string })?.code === "P2002";
