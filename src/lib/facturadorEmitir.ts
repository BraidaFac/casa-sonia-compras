// Emisión de Factura C (design D3, D4, D7). Un comprobante por pago: reclamo atómico + mutex por emisor + FECompConsultar.
import { prisma } from "@/lib/prisma";
import { AfipError, CBTE_TIPO, DOC_TIPO, crearClienteAfip, fechaAR, textoError } from "@/lib/afip";
import { almacenTokensPrisma } from "@/lib/facturadorTokens";
import { descifrar } from "@/lib/facturadorCifrado";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import { conMutex, diaAR, estadoVisible, inicioDiaAR, limitesDe, lineaNota, motivoNoFacturable, numeroCompleto } from "@/lib/facturadorReglas";
import { agregarNotaOrden } from "@/lib/odooFacturador";
import type { FacturadorEmisor } from "../../prisma/generated/client";

export type Origen = "MANUAL" | "AUTO";
export type ResultadoEmision = { ok: true; numero: string } | { ok: false; error: string; status: number };

const MIN_EN_PROCESO = 10;

const clienteDe = (e: FacturadorEmisor) =>
  crearClienteAfip({ cuit: e.cuit, certPem: e.certPem, keyPem: descifrar(e.claveCifrada), entorno: e.entorno, almacenTokens: almacenTokensPrisma });

/** RED/XML = no sabemos qué pasó. En automático vuelve a Pendiente (próxima corrida); a mano, a Error para que se vea. */
const estadoTrasFalla = (e: unknown, origen: Origen) =>
  origen === "AUTO" && e instanceof AfipError && (e.tipo === "RED" || e.tipo === "XML") ? ("PENDIENTE" as const) : ("ERROR" as const);

async function liberar(pagoId: number, estado: "PENDIENTE" | "ERROR", mensaje: string): Promise<ResultadoEmision> {
  await prisma.facturadorPago.update({ where: { id: pagoId }, data: { estado, errorMensaje: mensaje, cbteNroIntento: null } });
  return { ok: false, error: mensaje, status: 502 };
}

// emitidoPorId se fija al reclamar (emitirPago); la reparación no lo toca.
async function registrarEmitida(
  pagoId: number,
  ptoVta: number,
  r: { numero: number; cae: string; caeVence: Date; fecha: string },
): Promise<ResultadoEmision> {
  await prisma.facturadorPago.update({
    where: { id: pagoId },
    data: {
      estado: "EMITIDA", cbteNro: r.numero, cae: r.cae, caeVence: r.caeVence, fechaCbte: r.fecha,
      emitidoEn: new Date(), notaOdooPendiente: true, errorMensaje: null,
    },
  });
  return { ok: true, numero: numeroCompleto(ptoVta, r.numero) };
}

/** Fecha del comprobante en YYYYMMDD (design D14): la elegida a mano, la de la venta o la de hoy. */
const fechaComprobante = (elegida: string | undefined, modo: "EMISION" | "VENTA", fechaPago: Date) =>
  (elegida ?? (modo === "VENTA" ? diaAR(fechaPago) : null))?.replaceAll("-", "") ?? fechaAR();

export async function emitirPago(
  pagoId: number,
  { empleadoId, origen, fecha }: { empleadoId: number | null; origen: Origen; fecha?: string },
): Promise<ResultadoEmision> {
  const [pago, cfg] = await Promise.all([prisma.facturadorPago.findUnique({ where: { id: pagoId } }), cargarConfigFacturador()]);
  if (!pago) return { ok: false, error: "Pago no encontrado", status: 404 };
  const metodo = await prisma.facturadorMetodo.findUnique({ where: { odooMetodoId: pago.odooMetodoId }, include: { emisor: true } });
  const motivo = motivoNoFacturable(estadoVisible(pago.estado, Number(pago.monto), limitesDe(cfg)), metodo ? metodo.emisor.activo : null);
  if (motivo) return { ok: false, error: motivo, status: 409 };
  if (!cfg.fechaInicio || pago.fechaPago < inicioDiaAR(cfg.fechaInicio)) return { ok: false, error: "El pago es anterior a la fecha de inicio", status: 409 };
  const emisor = metodo!.emisor;

  // Reclamo atómico: si otro proceso ya lo tomó, actualiza 0 filas.
  const tomado = await prisma.facturadorPago.updateMany({
    where: { id: pagoId, estado: { in: ["PENDIENTE", "ERROR", "OMITIDA"] } },
    data: { estado: "EN_PROCESO", emisorId: emisor.id, ptoVta: emisor.puntoVenta, cbteNroIntento: null, errorMensaje: null, emitidoPorId: empleadoId },
  });
  if (tomado.count === 0) return { ok: false, error: "El pago ya está en proceso o facturado", status: 409 };

  const r = await conMutex(`emisor-${emisor.id}`, () => emitirConNumero(pagoId, emisor, Number(pago.monto), fechaComprobante(fecha, cfg.fechaComprobante, pago.fechaPago), origen));
  if (r.ok) await escribirNota(pagoId);
  return r;
}

/** Corre dentro del mutex del emisor: nadie más usa su numeración mientras tanto. */
async function emitirConNumero(pagoId: number, emisor: FacturadorEmisor, monto: number, fecha: string, origen: Origen): Promise<ResultadoEmision> {
  const afip = clienteDe(emisor);
  let numero: number;
  try {
    numero = (await afip.ultimoAutorizado(emisor.puntoVenta, CBTE_TIPO.FACTURA_C)) + 1;
  } catch (e) {
    return liberar(pagoId, estadoTrasFalla(e, origen), textoError(e)); // no se pidió CAE: liberar es seguro
  }
  // Antes de pedir el CAE queda guardado qué número se intentó (recuperación con FECompConsultar en la reparación).
  await prisma.facturadorPago.update({ where: { id: pagoId }, data: { cbteNroIntento: numero } });
  let cae;
  try {
    cae = await afip.solicitarCae({ ptoVta: emisor.puntoVenta, numero, monto, fecha });
  } catch (e) {
    if (e instanceof AfipError && (e.tipo === "RECHAZO" || e.tipo === "AUTH")) return liberar(pagoId, "ERROR", textoError(e));
    // Resultado incierto (RED/XML/otro): ARCA puede estar procesando. NO se consulta ni se libera aquí;
    // queda EN_PROCESO y la reparación (>10 min) lo verifica con FECompConsultar.
    console.error("[facturador] resultado incierto, queda EN_PROCESO para reparación", pagoId, e);
    return { ok: false, error: "ARCA no respondió; el comprobante se verifica solo en unos minutos", status: 502 };
  }
  try {
    return await registrarEmitida(pagoId, emisor.puntoVenta, cae);
  } catch (e) {
    // Hay CAE: no se libera. Queda EN_PROCESO con cbteNroIntento y la reparación lo registra.
    console.error("[facturador] CAE obtenido pero no guardado, queda EN_PROCESO", pagoId, e);
    return { ok: false, error: "ARCA autorizó el comprobante pero no se pudo guardar; se completa sola en unos minutos", status: 502 };
  }
}

/** Solo lo llama repararEnProceso (filas EN_PROCESO > 10 min). */
async function recuperar(pagoId: number, origen: Origen): Promise<ResultadoEmision> {
  const pago = await prisma.facturadorPago.findUnique({ where: { id: pagoId }, include: { emisor: true } });
  // La lista se armó antes del mutex: otra corrida pudo resolverlo o reclamarlo de nuevo. Se re-verifica sin tocar la fila.
  if (!pago || pago.estado !== "EN_PROCESO" || pago.actualizadoEn >= new Date(Date.now() - MIN_EN_PROCESO * 60_000)) {
    return { ok: false, error: "El pago ya no está en proceso", status: 409 };
  }
  const liberarA = origen === "AUTO" ? "PENDIENTE" : "ERROR";
  if (!pago.emisor || pago.ptoVta == null || pago.cbteNroIntento == null) {
    return liberar(pagoId, liberarA, "Se interrumpió antes de pedir el CAE; se puede reintentar");
  }
  let encontrado;
  try {
    encontrado = await clienteDe(pago.emisor).consultarComprobante(CBTE_TIPO.FACTURA_C, pago.ptoVta, pago.cbteNroIntento);
  } catch (e) {
    // Sigue EN_PROCESO: la corrida automática vuelve a consultar en unos minutos.
    return { ok: false, error: `No se pudo confirmar con ARCA si la factura se emitió (${textoError(e)}). Se revisa sola en unos minutos.`, status: 502 };
  }
  if (encontrado && encontrado.docTipo === DOC_TIPO.CONSUMIDOR_FINAL && Math.abs(encontrado.importe - Number(pago.monto)) < 0.005) {
    // Nunca un mismo comprobante en dos pagos: cbteNroIntento se conserva en las EMITIDA.
    const otro = await prisma.facturadorPago.findFirst({
      where: {
        id: { not: pagoId },
        emisorId: pago.emisorId, ptoVta: pago.ptoVta,
        OR: [{ cbteNroIntento: pago.cbteNroIntento, estado: { in: ["EN_PROCESO", "EMITIDA"] } }, { cbteNro: pago.cbteNroIntento, estado: "EMITIDA" }],
      },
      select: { id: true },
    });
    if (otro) return liberar(pagoId, "ERROR", `El comprobante ${numeroCompleto(pago.ptoVta, pago.cbteNroIntento)} lo tiene otro pago; revisar y reintentar`);
    const r = await registrarEmitida(pagoId, pago.ptoVta, encontrado);
    await escribirNota(pagoId);
    return r;
  }
  return liberar(pagoId, liberarA, "ARCA no registró la factura; se puede reintentar");
}

/** EN_PROCESO de más de 10 minutos: el proceso que los tomó murió. */
export async function repararEnProceso(): Promise<number> {
  const viejos = await prisma.facturadorPago.findMany({
    where: { estado: "EN_PROCESO", actualizadoEn: { lt: new Date(Date.now() - MIN_EN_PROCESO * 60_000) } },
    select: { id: true, emisorId: true },
  });
  for (const p of viejos) {
    try {
      await conMutex(`emisor-${p.emisorId ?? 0}`, () => recuperar(p.id, "AUTO"));
    } catch (e) {
      console.error("[facturador] reparación falló para el pago", p.id, e); // una fila mala no frena el resto
    }
  }
  return viejos.length;
}

/** Nunca lanza: la emisión ya está hecha; un fallo aquí solo deja la nota pendiente. */
async function escribirNota(pagoId: number): Promise<boolean> {
  try {
    const p = await prisma.facturadorPago.findUnique({ where: { id: pagoId }, include: { emisor: { select: { entorno: true } } } });
    if (!p || !p.notaOdooPendiente || p.cae == null || p.cbteNro == null || p.ptoVta == null) return false;
    // Homologación: la factura no es real; no se escribe en la orden real de Odoo.
    // FACTURADOR_NOTA_HOMOLOGACION=1 lo permite, solo para probar contra el Odoo de staging.
    if (p.emisor?.entorno === "HOMOLOGACION" && process.env.FACTURADOR_NOTA_HOMOLOGACION !== "1") {
      await prisma.facturadorPago.update({ where: { id: pagoId }, data: { notaOdooPendiente: false } });
      return false;
    }
    // ponytail: pago sin orden de POS (odooOrdenId 0): no hay dónde escribir la nota; se limpia para que reintentarNotas no lo retome.
    if (p.odooOrdenId === 0) {
      await prisma.facturadorPago.update({ where: { id: pagoId }, data: { notaOdooPendiente: false } });
      return false;
    }
    // Un mutex por orden: dos facturas de la misma orden (pago combinado) no se pisan la nota.
    await conMutex(`orden-${p.odooOrdenId}`, () =>
      agregarNotaOrden(p.odooOrdenId, lineaNota({ ptoVta: p.ptoVta!, numero: p.cbteNro!, cae: p.cae!, monto: Number(p.monto) })),
    );
    await prisma.facturadorPago.update({ where: { id: pagoId }, data: { notaOdooPendiente: false } });
    return true;
  } catch (e) {
    console.error("[facturador] nota en Odoo pendiente", pagoId, e instanceof Error ? e.message : e);
    return false;
  }
}

export async function reintentarNotas(): Promise<number> {
  const pendientes = await prisma.facturadorPago.findMany({ where: { estado: "EMITIDA", notaOdooPendiente: true }, select: { id: true }, take: 50 });
  let ok = 0;
  for (const p of pendientes) if (await escribirNota(p.id)) ok++;
  return ok;
}
