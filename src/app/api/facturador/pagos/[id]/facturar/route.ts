import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { emitirPago } from "@/lib/facturadorEmitir";

// POST: factura un pago ya, sin plazo y aunque el automático esté pausado.
export const POST = withAuth(async (_req, payload, ctx) => {
  const id = Number((await (ctx as { params: Promise<{ id: string }> }).params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Pago inválido" }, { status: 400 });
  try {
    const r = await emitirPago(id, { empleadoId: payload.employeeId, origen: "MANUAL" });
    return r.ok ? NextResponse.json({ numero: r.numero }) : NextResponse.json({ error: r.error }, { status: r.status });
  } catch (e) {
    console.error("[facturador] facturar manual", id, e);
    return NextResponse.json({ error: "No se pudo facturar" }, { status: 500 });
  }
}, { roles: ["ADMIN"] });
