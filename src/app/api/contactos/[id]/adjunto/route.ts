import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe } from "@/lib/tesoreriaApi";
import { descargarAdjunto, OdooContactosError } from "@/lib/odooContactos";

// GET ?adjunto=ID: descarga un adjunto (informe Veraz) del contacto.
export const GET = withAuth(async (req: NextRequest, _p, ctx) => {
  const id = await idDe(ctx);
  const adjunto = Number(req.nextUrl.searchParams.get("adjunto"));
  if (!id || !Number.isInteger(adjunto) || adjunto <= 0) return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  try {
    const a = await descargarAdjunto(adjunto, id);
    if (!a) return NextResponse.json({ error: "Adjunto no encontrado" }, { status: 404 });
    return new NextResponse(new Uint8Array(a.datos), {
      // Solo PDFs (filtrado en la consulta) y tipo forzado: nunca se sirve HTML de Odoo con el origen de la app
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${encodeURIComponent(a.nombre)}"`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }
});
