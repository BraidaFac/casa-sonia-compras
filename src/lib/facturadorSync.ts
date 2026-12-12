// Copia local de los pagos facturables (design D1): compara ids con Odoo y lee solo los nuevos.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import { inicioDiaAR } from "@/lib/facturadorReglas";
import { idsPagosFacturables, leerPagos } from "@/lib/odooFacturador";

export async function sincronizarPagos(): Promise<{ nuevos: number }> {
  const [cfg, metodos] = await Promise.all([cargarConfigFacturador(), prisma.facturadorMetodo.findMany({ select: { odooMetodoId: true } })]);
  if (!cfg.fechaInicio || !metodos.length) return { nuevos: 0 };

  const ids = await idsPagosFacturables(metodos.map((m) => m.odooMetodoId), inicioDiaAR(cfg.fechaInicio));
  if (!ids.length) return { nuevos: 0 };
  const existentes = await prisma.facturadorPago.findMany({ where: { odooPagoId: { in: ids } }, select: { odooPagoId: true } });
  const ya = new Set(existentes.map((e) => e.odooPagoId));
  const nuevos = ids.filter((id) => !ya.has(id));
  if (!nuevos.length) return { nuevos: 0 };

  const pagos = await leerPagos(nuevos);
  const r = await prisma.facturadorPago.createMany({
    data: pagos.map((p) => ({ ...p, ordenNombre: p.ordenNombre.slice(0, 64), cliente: p.cliente.slice(0, 150), metodoNombre: p.metodoNombre.slice(0, 150), cajaNombre: p.cajaNombre.slice(0, 150) })),
    skipDuplicates: true, // dos sincronizaciones en paralelo: @unique(odooPagoId) gana
  });
  return { nuevos: r.count };
}
