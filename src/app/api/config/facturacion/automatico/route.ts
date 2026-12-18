import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";

// PUT { ids, automatico }: prende o pausa el automático de esos emisores (design D12). Prender exige fecha de inicio.
export const PUT = withAuth(async (req: NextRequest) => {
  const b = (await req.json()) as { ids?: unknown; automatico?: unknown };
  const ids = Array.isArray(b.ids) ? b.ids.filter((n): n is number => Number.isInteger(n)) : [];
  if (!ids.length || typeof b.automatico !== "boolean") return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });
  if (b.automatico) {
    const cfg = await prisma.facturadorConfig.findUnique({ where: { id: 1 }, select: { fechaInicio: true } });
    if (!cfg?.fechaInicio) return NextResponse.json({ error: "Primero fijá y guardá la fecha de inicio" }, { status: 400 });
  }
  // Solo se prende en emisores activos; pausar vale para cualquiera.
  await prisma.facturadorEmisor.updateMany({ where: { id: { in: ids }, ...(b.automatico && { activo: true }) }, data: { automatico: b.automatico } });
  return NextResponse.json({ ok: true });
}, { roles: ["ADMIN"] });
