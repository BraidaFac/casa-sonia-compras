import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe, respuestaMotor, ROLES_TESORERIA } from "@/lib/tesoreriaApi";
import { resolverAMano } from "@/lib/tesoreriaMotor";

// Cierra una operación en "Requiere atención" que el usuario terminó a mano en Odoo (no escribe en Odoo)
export const POST = withAuth(async (req: NextRequest, payload, ctx) => {
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const motivo = typeof body?.motivo === "string" ? body.motivo : "";
  return respuestaMotor(await resolverAMano(id, { id: payload.employeeId, nombre: payload.name }, motivo));
}, { roles: ROLES_TESORERIA });
