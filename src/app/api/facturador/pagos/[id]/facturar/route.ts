import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { emitirPago } from "@/lib/facturadorEmitir";
import { diaAR, inicioDiaAR } from "@/lib/facturadorReglas";

// POST: factura un pago ya, sin plazo y aunque el automático esté pausado.
// Body opcional { fecha: "YYYY-MM-DD" }: fecha del comprobante elegida a mano (design D14); los límites los valida ARCA.
export const POST = withAuth(async (req, payload, ctx) => {
  const id = Number((await (ctx as { params: Promise<{ id: string }> }).params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Pago inválido" }, { status: 400 });
  const fecha = ((await req.json().catch(() => ({}))) as { fecha?: unknown }).fecha;
  if (fecha !== undefined && (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || diaAR(inicioDiaAR(fecha)) !== fecha)) {
    return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
  }
  try {
    const r = await emitirPago(id, { empleadoId: payload.employeeId, origen: "MANUAL", fecha });
    return r.ok ? NextResponse.json({ numero: r.numero }) : NextResponse.json({ error: r.error }, { status: r.status });
  } catch (e) {
    console.error("[facturador] facturar manual", id, e);
    return NextResponse.json({ error: "No se pudo facturar" }, { status: 500 });
  }
}, { roles: ["ADMIN"] });
