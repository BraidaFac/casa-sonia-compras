import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { previaIntereses } from "@/lib/contactosIntereses";
import { OdooContactosError } from "@/lib/odooContactos";

// GET: intereses de contactos exentos que se revertirían ahora y los omitidos (solo lectura).
export const GET = withAuth(async () => {
  try {
    return NextResponse.json(await previaIntereses());
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
