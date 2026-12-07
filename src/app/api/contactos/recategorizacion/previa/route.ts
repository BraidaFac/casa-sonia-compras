import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { previaRecategorizacion } from "@/lib/contactosRecategorizacion";
import { etiquetasOdoo, OdooContactosError } from "@/lib/odooContactos";

// GET: clientes que la recategorización automática cambiaría ahora, con la etiqueta configurada (solo lectura).
export const GET = withAuth(async () => {
  try {
    const [previa, etiquetas] = await Promise.all([previaRecategorizacion(), etiquetasOdoo()]);
    return NextResponse.json({ ...previa, etiquetas });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
