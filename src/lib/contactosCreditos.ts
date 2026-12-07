// Aplicación de créditos de clientes: vista previa y ejecución (cron o manual) con lock y registro.
import { prisma } from "@/lib/prisma";
import { EjecucionEnCurso } from "@/lib/contactosIntereses";
import { aplicarCuentas, planificarAplicaciones, type Aplicacion, type ResultadoCuenta } from "@/lib/contactosCreditosPlan";
import { actualizarCreditosPorAplicar, conciliarPar, invalidarListado, lineasAbiertasCreditos } from "@/lib/odooContactos";

export type CuentaPrevia = { partnerId: number; contacto: string; credito: number; deuda: number; aplicar: number; aplicaciones: Aplicacion[] };
export type PreviaCreditos = { cuentas: CuentaPrevia[]; total: number };

const r2 = (n: number) => Math.round(n * 100) / 100;
const suma = (ns: number[]) => r2(ns.reduce((s, n) => s + n, 0));

/** Lo que se aplicaría ahora, por contacto (solo los que tienen algo para cancelar). Solo lectura. */
export async function previaCreditos(): Promise<PreviaCreditos> {
  const cuentas = (await lineasAbiertasCreditos())
    .map((c) => {
      const aplicaciones = planificarAplicaciones(c.creditos, c.deudas);
      return {
        partnerId: c.partnerId,
        contacto: c.contacto,
        credito: -suma(c.creditos.map((l) => l.saldo)),
        deuda: suma(c.deudas.map((l) => l.saldo)),
        aplicar: suma(aplicaciones.map((a) => a.importe)),
        aplicaciones,
      };
    })
    .filter((c) => c.aplicaciones.length)
    .sort((a, b) => a.contacto.localeCompare(b.contacto));
  return { cuentas, total: suma(cuentas.map((c) => c.aplicar)) };
}

const COLGADA_MS = 30 * 60_000;

/**
 * Toma el lock (misma lógica que intereses): una sola ejecución EN_CURSO. Se da por ABANDONADA si pasaron 30 min
 * sin avance (cada contacto procesado renueva `actualizadoEn`), así una corrida larga no se pisa.
 */
async function tomarLock(origen: "AUTOMATICA" | "MANUAL", usuarioId: number | null) {
  await prisma.creditoEjecucion.updateMany({
    where: { estado: "EN_CURSO", actualizadoEn: { lt: new Date(Date.now() - COLGADA_MS) } },
    data: { estado: "ABANDONADA", fin: new Date() },
  });
  const ej = await prisma.creditoEjecucion.create({ data: { origen, creadoPorId: usuarioId } });
  const primera = await prisma.creditoEjecucion.findFirst({ where: { estado: "EN_CURSO" }, orderBy: { id: "asc" }, select: { id: true } });
  if (primera?.id !== ej.id) {
    await prisma.creditoEjecucion.update({ where: { id: ej.id }, data: { estado: "NO_REALIZADA", motivo: "Ya había una ejecución en curso", fin: new Date() } });
    throw new EjecucionEnCurso("Ya hay una aplicación de créditos en curso");
  }
  return ej.id;
}

/** Aplica los créditos de todos los clientes contra sus cuotas pendientes. Idempotente: parte de los saldos abiertos de Odoo. */
export async function ejecutarAplicacion(origen: "AUTOMATICA" | "MANUAL", usuarioId: number | null = null) {
  const ejecucionId = await tomarLock(origen, usuarioId);
  const cerrar = (data: object) => prisma.creditoEjecucion.update({ where: { id: ejecucionId }, data: { fin: new Date(), ...data } });
  try {
    if (process.env.CONTACTOS_ODOO_ESCRITURA !== "1") {
      return await cerrar({ estado: "NO_REALIZADA", motivo: "La escritura de Contactos en Odoo está deshabilitada (CONTACTOS_ODOO_ESCRITURA)" });
    }
    const { cuentas } = await previaCreditos();
    const totales = { contactos: 0, aplicaciones: 0, errores: 0, importe: 0 };
    // Registro por contacto: lo conciliado en Odoo queda asentado aunque la corrida se corte después; también renueva el lock.
    const registrar = async (r: ResultadoCuenta) => {
      const base = { ejecucionId, partnerId: r.partnerId, contacto: r.contacto.slice(0, 191) };
      const filas = [
        ...r.aplicadas.map((a) => ({ ...base, ...a, estado: "APLICADO" })),
        ...(r.error ? [{ ...base, ...r.error.aplicacion, estado: "ERROR", error: r.error.mensaje }] : []),
      ];
      if (filas.length) await prisma.creditoAplicacion.createMany({ data: filas });
      totales.contactos++;
      totales.aplicaciones += r.aplicadas.length;
      totales.errores += r.error ? 1 : 0;
      totales.importe += r.aplicadas.reduce((s, a) => s + a.importe, 0);
      await prisma.creditoEjecucion.update({
        where: { id: ejecucionId },
        data: { contactos: totales.contactos, aplicaciones: totales.aplicaciones, errores: totales.errores, importeTotal: r2(totales.importe) },
      });
    };
    try {
      await aplicarCuentas(
        cuentas.map((c) => c.partnerId),
        {
          leer: async (id) => (await lineasAbiertasCreditos([id]))[0],
          conciliar: conciliarPar,
          actualizarCampo: actualizarCreditosPorAplicar,
        },
        registrar,
      );
    } finally {
      if (totales.aplicaciones) invalidarListado();
    }
    return await cerrar({ estado: totales.errores ? "CON_ERRORES" : "OK" });
  } catch (e) {
    await cerrar({ estado: "CON_ERRORES", motivo: (e instanceof Error ? e.message : String(e)).slice(0, 2000) });
    throw e;
  }
}
