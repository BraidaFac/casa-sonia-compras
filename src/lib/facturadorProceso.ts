// Corrida automática (design D6, D8): sincronizar → reparar → notas → emitir de a uno.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import { emitirPago, reintentarNotas, repararEnProceso } from "@/lib/facturadorEmitir";
import { inicioDiaAR, siguientePosicion, tocaFacturar } from "@/lib/facturadorReglas";
import { sincronizarPagos } from "@/lib/facturadorSync";

const MAX_POR_CORRIDA = 50;

export async function correrProceso() {
  const r = { ocupado: false, sincronizados: 0, errorSync: undefined as string | undefined, reparados: 0, notas: 0, emitidos: 0, omitidos: 0, errores: 0, activo: false };
  // Una sola corrida a la vez en el proceso (el cron puede solaparse con una corrida lenta).
  const g = globalThis as { __facturadorCorriendo?: boolean };
  if (g.__facturadorCorriendo) return { ...r, ocupado: true };
  g.__facturadorCorriendo = true;
  try {
    return await correr(r);
  } finally {
    g.__facturadorCorriendo = false;
  }
}

async function correr(r: { ocupado: boolean; sincronizados: number; errorSync: string | undefined; reparados: number; notas: number; emitidos: number; omitidos: number; errores: number; activo: boolean }) {
  try {
    r.sincronizados = (await sincronizarPagos()).nuevos;
  } catch (e) {
    r.errorSync = e instanceof Error ? e.message : String(e); // Odoo caído: igual se factura lo ya sincronizado
  }
  try {
    r.reparados = await repararEnProceso();
  } catch (e) {
    console.error("[facturador] reparación falló", e);
  }
  try {
    r.notas = await reintentarNotas();
  } catch (e) {
    console.error("[facturador] reintento de notas falló", e);
  }

  const cfg = await cargarConfigFacturador();
  if (!cfg.fechaInicio) return r;

  // Solo los emisores con el automático prendido (design D12).
  const metodos = await prisma.facturadorMetodo.findMany({
    where: { emisor: { activo: true, automatico: true } },
    select: { odooMetodoId: true, emisor: { select: { id: true, posicionPatron: true } } },
  });
  r.activo = metodos.length > 0;
  if (!r.activo) return r;
  const candidatos = await prisma.facturadorPago.findMany({
    where: {
      estado: "PENDIENTE", // los Error no se reintentan solos
      monto: { ...(cfg.topeActivo && { lte: cfg.tope }), ...(cfg.baseActiva && { gte: cfg.base }) },
      odooMetodoId: { in: metodos.map((m) => m.odooMetodoId) },
      fechaPago: { gte: inicioDiaAR(cfg.fechaInicio), lte: new Date(Date.now() - cfg.horasEspera * 3_600_000) },
    },
    orderBy: { fechaPago: "asc" },
    take: MAX_POR_CORRIDA,
    select: { id: true, odooMetodoId: true },
  });
  // Patrón (design D11): un ciclo por emisor. Cada candidato ocupa un lugar del ciclo de su emisor, se emita bien o no,
  // y la posición se guarda después de cada uno.
  const emisorDe = new Map(metodos.map((m) => [m.odooMetodoId, m.emisor.id]));
  const posiciones = new Map(metodos.map((m) => [m.emisor.id, m.emisor.posicionPatron]));
  const { patronFacturar: f, patronOmitir: o } = cfg;
  for (const c of candidatos) {
    const emisorId = emisorDe.get(c.odooMetodoId)!;
    const posicion = posiciones.get(emisorId)!;
    const facturar = tocaFacturar(posicion, f, o);
    posiciones.set(emisorId, siguientePosicion(posicion, f, o));
    await prisma.facturadorEmisor.update({ where: { id: emisorId }, data: { posicionPatron: posiciones.get(emisorId) } });
    if (!facturar) {
      // Solo si sigue Pendiente: un clic manual en el medio gana.
      const { count } = await prisma.facturadorPago.updateMany({ where: { id: c.id, estado: "PENDIENTE" }, data: { estado: "OMITIDA" } });
      r.omitidos += count;
      continue;
    }
    try {
      const e = await emitirPago(c.id, { empleadoId: null, origen: "AUTO" });
      if (e.ok) r.emitidos++;
      else r.errores++;
    } catch (err) {
      console.error("[facturador] emisión automática falló", c.id, err);
      r.errores++;
    }
  }
  return r;
}
