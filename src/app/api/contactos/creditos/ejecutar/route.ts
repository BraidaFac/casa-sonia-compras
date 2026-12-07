import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { ejecutarAplicacion } from "@/lib/contactosCreditos";
import { EjecucionEnCurso } from "@/lib/contactosIntereses";
import { OdooContactosError } from "@/lib/odooContactos";

// POST: aplica ahora los créditos de los clientes contra sus cuotas pendientes (ejecución manual).
export const POST = withAuth(async (_req, payload) => {
  try {
    const ej = await ejecutarAplicacion("MANUAL", payload.employeeId);
    return NextResponse.json({ id: ej.id, estado: ej.estado, contactos: ej.contactos, aplicaciones: ej.aplicaciones, errores: ej.errores, importeTotal: Number(ej.importeTotal), motivo: ej.motivo });
  } catch (e) {
    if (e instanceof EjecucionEnCurso) return NextResponse.json({ error: e.message }, { status: 409 });
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
