import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe } from "@/lib/tesoreriaApi";
import { confirmarAlta, respuestaError } from "@/lib/contactosAlta";

// POST: reintenta un alta que falló a mitad de camino (no duplica: retoma lo que Odoo ya tiene).
export const POST = withAuth(async (_req: NextRequest, payload, ctx) => {
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  try {
    return NextResponse.json({ altaId: id, ...(await confirmarAlta(id, payload.employeeId)) });
  } catch (e) {
    return respuestaError(e, id);
  }
});
