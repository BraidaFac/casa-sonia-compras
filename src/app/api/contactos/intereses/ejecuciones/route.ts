import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";

// GET: últimas 30 ejecuciones de la reversión de intereses, con el detalle por interés.
export const GET = withAuth(async () => {
  const ejs = await prisma.interesEjecucion.findMany({
    orderBy: { id: "desc" },
    take: 30,
    include: {
      creadoPor: { select: { name: true } },
      reversiones: { orderBy: { id: "asc" }, select: { moveId: true, comprobante: true, contacto: true, importe: true, estado: true, motivo: true } },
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
      revertidos: e.revertidos,
      omitidos: e.omitidos,
      errores: e.errores,
      importeTotal: Number(e.importeTotal),
      motivo: e.motivo,
      detalle: e.reversiones.map((r) => ({ ...r, importe: Number(r.importe) })),
    })),
  });
}, { roles: ["ADMIN", "MANAGER"] });
