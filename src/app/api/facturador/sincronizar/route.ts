import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { sincronizarPagos } from "@/lib/facturadorSync";

// POST: botón "Actualizar" y apertura de la pantalla.
export const POST = withAuth(async () => {
  try {
    return NextResponse.json(await sincronizarPagos());
  } catch (e) {
    console.error("[facturador] sincronizar", e);
    return NextResponse.json({ error: "Odoo no respondió. Probá de nuevo en unos minutos." }, { status: 502 });
  }
}, { roles: ["ADMIN"] });
