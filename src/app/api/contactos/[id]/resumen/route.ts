import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe } from "@/lib/tesoreriaApi";
import { OdooContactosError, resumenCuenta } from "@/lib/odooContactos";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// GET ?desde=YYYY-MM-DD&hasta=YYYY-MM-DD: resumen de cuenta corriente agrupado.
export const GET = withAuth(async (req: NextRequest, _p, ctx) => {
  const id = await idDe(ctx);
  const desde = req.nextUrl.searchParams.get("desde") ?? "";
  const hasta = req.nextUrl.searchParams.get("hasta") ?? "";
  if (!id || !FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  try {
    return NextResponse.json(await resumenCuenta(id, desde, hasta));
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }
});
