import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe } from "@/lib/tesoreriaApi";
import { articulosDeComprobante, OdooContactosError } from "@/lib/odooContactos";

// GET ?move=ID: artículos de un comprobante del contacto.
export const GET = withAuth(async (req: NextRequest, _p, ctx) => {
  const id = await idDe(ctx);
  const move = Number(req.nextUrl.searchParams.get("move"));
  if (!id || !Number.isInteger(move) || move <= 0) return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  try {
    return NextResponse.json({ articulos: await articulosDeComprobante(id, move) });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }
});
