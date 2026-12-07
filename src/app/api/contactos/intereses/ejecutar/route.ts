import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { EjecucionEnCurso, ejecutarReversion } from "@/lib/contactosIntereses";
import { OdooContactosError } from "@/lib/odooContactos";

// POST: revierte ahora los intereses de contactos exentos (ejecución manual).
export const POST = withAuth(async (_req, payload) => {
  try {
    const ej = await ejecutarReversion("MANUAL", payload.employeeId);
    return NextResponse.json({ id: ej.id, estado: ej.estado, revertidos: ej.revertidos, omitidos: ej.omitidos, errores: ej.errores, motivo: ej.motivo });
  } catch (e) {
    if (e instanceof EjecucionEnCurso) return NextResponse.json({ error: e.message }, { status: 409 });
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
