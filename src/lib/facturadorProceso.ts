// Corrida automática (design D6, D8): sincronizar → reparar → notas → emitir de a uno.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import { emitirPago, reintentarNotas, repararEnProceso } from "@/lib/facturadorEmitir";
import { inicioDiaAR } from "@/lib/facturadorReglas";
import { sincronizarPagos } from "@/lib/facturadorSync";

const MAX_POR_CORRIDA = 50;

export async function correrProceso() {
  const r = { ocupado: false, sincronizados: 0, errorSync: undefined as string | undefined, reparados: 0, notas: 0, emitidos: 0, errores: 0, activo: false };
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

async function correr(r: { ocupado: boolean; sincronizados: number; errorSync: string | undefined; reparados: number; notas: number; emitidos: number; errores: number; activo: boolean }) {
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
  r.activo = cfg.activo;
  if (!cfg.activo || !cfg.fechaInicio) return r;

  const metodos = await prisma.facturadorMetodo.findMany({ where: { emisor: { activo: true } }, select: { odooMetodoId: true } });
  const candidatos = await prisma.facturadorPago.findMany({
    where: {
      estado: "PENDIENTE", // los Error no se reintentan solos
      monto: { lte: cfg.tope },
      odooMetodoId: { in: metodos.map((m) => m.odooMetodoId) },
      fechaPago: { gte: inicioDiaAR(cfg.fechaInicio), lte: new Date(Date.now() - cfg.horasEspera * 3_600_000) },
    },
    orderBy: { fechaPago: "asc" },
    take: MAX_POR_CORRIDA,
    select: { id: true },
  });
  for (const c of candidatos) {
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
