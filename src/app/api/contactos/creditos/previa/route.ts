import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { previaCreditos } from "@/lib/contactosCreditos";
import { OdooContactosError } from "@/lib/odooContactos";

// GET: créditos que se aplicarían ahora, por contacto (solo lectura).
export const GET = withAuth(async () => {
  try {
    return NextResponse.json(await previaCreditos());
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
