import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { cargarReglas, guardarReglas } from "@/lib/contactosConfig";
import { conDefaults, validarReglas, type ReglasCredito } from "@/lib/contactosReglas";
import { etiquetasOdoo, OdooContactosError, plazosPagoOdoo } from "@/lib/odooContactos";

// GET: reglas vigentes + catálogos de Odoo (etiquetas y plazos de pago) para editarlas.
export const GET = withAuth(async () => {
  const reglas = await cargarReglas();
  try {
    const [etiquetas, plazos] = await Promise.all([etiquetasOdoo(), plazosPagoOdoo()]);
    return NextResponse.json({ reglas, odoo: { etiquetas, plazos } });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ reglas, error: "Odoo no está disponible" });
    throw e;
  }
}, { roles: ["ADMIN"] });

export const PUT = withAuth(async (req: NextRequest, payload) => {
  const body = (await req.json().catch(() => null)) as Partial<ReglasCredito> | null;
  if (!body?.tramos) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const reglas = conDefaults(body);
  const error = validarReglas(reglas);
  if (error) return NextResponse.json({ error }, { status: 400 });
  await guardarReglas(reglas, payload.employeeId);
  return NextResponse.json({ reglas });
}, { roles: ["ADMIN"] });
