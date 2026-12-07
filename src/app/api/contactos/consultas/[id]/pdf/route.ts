import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { idDe } from "@/lib/tesoreriaApi";

// GET: PDF del informe de una consulta a Veraz guardada en la app.
export const GET = withAuth(async (_req: NextRequest, _p, ctx) => {
  const id = await idDe(ctx);
  const c = id ? await prisma.verazConsulta.findUnique({ where: { id }, select: { pdf: true, documento: true } }) : null;
  if (!c?.pdf) return NextResponse.json({ error: "Informe no encontrado" }, { status: 404 });
  return new NextResponse(new Uint8Array(c.pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="veraz-${c.documento}.pdf"` },
  });
});
