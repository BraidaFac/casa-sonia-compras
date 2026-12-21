import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";

// PUT: asocia un método del POS a un emisor, o lo desasocia (emisorId null → borra la fila).
export const PUT = withAuth(async (req: NextRequest, payload) => {
  let b: { odooMetodoId?: unknown; nombre?: unknown; cajas?: unknown; emisorId?: unknown };
  try {
    b = (await req.json()) ?? {};
  } catch {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const odooMetodoId = Number(b.odooMetodoId);
  if (!Number.isInteger(odooMetodoId)) return NextResponse.json({ error: "Método inválido" }, { status: 400 });
  if (b.emisorId == null) {
    await prisma.facturadorMetodo.deleteMany({ where: { odooMetodoId } });
    return NextResponse.json({ ok: true });
  }
  const emisorId = Number(b.emisorId);
  if (!Number.isInteger(emisorId)) return NextResponse.json({ error: "Emisor inválido" }, { status: 400 });
  if (typeof b.nombre !== "string" || !b.nombre.trim()) return NextResponse.json({ error: "Falta el nombre del método" }, { status: 400 });
  const emisor = await prisma.facturadorEmisor.findUnique({ where: { id: emisorId } });
  if (!emisor) return NextResponse.json({ error: "Emisor no encontrado" }, { status: 404 });
  const datos = { nombre: b.nombre.trim().slice(0, 150), cajaNombre: (typeof b.cajas === "string" ? b.cajas : "").slice(0, 150), emisorId: emisor.id };
  await prisma.facturadorMetodo.upsert({ where: { odooMetodoId }, create: { odooMetodoId, ...datos, creadoPorId: payload.employeeId }, update: datos });
  return NextResponse.json({ ok: true });
}, { roles: ["ADMIN"] });
