import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";

// GET: últimas 30 ejecuciones de la recategorización automática, con el detalle por cliente.
export const GET = withAuth(async () => {
  const ejs = await prisma.recategorizacionEjecucion.findMany({
    orderBy: { id: "desc" },
    take: 30,
    include: { creadoPor: { select: { name: true } } },
  });
  return NextResponse.json({
    ejecuciones: ejs.map((e) => ({
      id: e.id,
      origen: e.origen,
      estado: e.estado,
      usuario: e.creadoPor?.name ?? null,
      inicio: e.creadoEn,
      fin: e.fin,
      etiquetaId: e.etiquetaId,
      cambiados: e.cambiados,
      omitidos: e.omitidos,
      errores: e.errores,
      motivo: e.motivo,
      detalle: (e.detalle ?? []) as { partnerId: number; contacto: string; anterior: number[]; estado: string; motivo?: string }[],
    })),
  });
}, { roles: ["ADMIN", "MANAGER"] });
