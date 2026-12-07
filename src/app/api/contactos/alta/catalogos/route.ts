import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { cargarReglas } from "@/lib/contactosConfig";
import { etiquetasOdoo, OdooContactosError, plazosPagoOdoo, provinciasOdoo, responsabilidadesOdoo } from "@/lib/odooContactos";

// GET: catálogos para cargar el alta y describir lo que se va a asignar.
export const GET = withAuth(async () => {
  try {
    const [responsabilidades, provincias, etiquetas, plazos, reglas] = await Promise.all([responsabilidadesOdoo(), provinciasOdoo(), etiquetasOdoo(), plazosPagoOdoo(), cargarReglas()]);
    const nombre = (xs: { id: number; nombre: string }[], id: number | null) => xs.find((x) => x.id === id)?.nombre ?? null;
    return NextResponse.json({
      responsabilidades,
      provincias,
      asignacion: {
        toleranciaDias: reglas.toleranciaDias,
        plazoPago: nombre(plazos, reglas.plazoPagoId),
        etiquetaCuenta: nombre(etiquetas, reglas.etiquetas.cuentaAbierta),
        etiquetaSinCuenta: nombre(etiquetas, reglas.etiquetas.sinCuenta),
      },
    });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }
});
