import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";

// GET: últimas 30 ejecuciones de la aplicación de créditos, con cada conciliación.
export const GET = withAuth(async () => {
  const ejs = await prisma.creditoEjecucion.findMany({
    orderBy: { id: "desc" },
    take: 30,
    include: {
      creadoPor: { select: { name: true } },
      aplicacionesDetalle: {
        orderBy: { id: "asc" },
        select: { id: true, partnerId: true, contacto: true, creditoComprobante: true, deudaComprobante: true, vencimiento: true, importe: true, estado: true, error: true },
      },
    },
  });
  return NextResponse.json({
    ejecuciones: ejs.map((e) => ({
      id: e.id,
      origen: e.origen,
      estado: e.estado,
      usuario: e.creadoPor?.name ?? null,
      inicio: e.creadoEn,
      fin: e.fin,
      contactos: e.contactos,
      aplicaciones: e.aplicaciones,
      errores: e.errores,
      importeTotal: Number(e.importeTotal),
      motivo: e.motivo,
      detalle: e.aplicacionesDetalle.map((a) => ({ ...a, importe: Number(a.importe) })),
    })),
  });
}, { roles: ["ADMIN", "MANAGER"] });
