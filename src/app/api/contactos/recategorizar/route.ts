import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { MAX_LOTE, recategorizar } from "@/lib/contactosRecategorizacion";
import { OdooContactosError } from "@/lib/odooContactos";

// PUT: recategoriza un lote de clientes. reemplazar = quedan solo las etiquetas elegidas; si no, se suman a las actuales.
export const PUT = withAuth(async (req: NextRequest, payload) => {
  const body = (await req.json().catch(() => null)) as { ids?: unknown; etiquetas?: unknown; reemplazar?: unknown; motivo?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids : null;
  const etiquetas = Array.isArray(body?.etiquetas) ? body.etiquetas : null;
  const enteros = (xs: unknown[]) => xs.every((x) => Number.isInteger(x));
  if (!ids?.length || !enteros(ids) || !etiquetas?.length || !enteros(etiquetas) || typeof body?.reemplazar !== "boolean") {
    return NextResponse.json({ error: "Elegí al menos un cliente y una etiqueta" }, { status: 400 });
  }
  if (ids.length > MAX_LOTE) return NextResponse.json({ error: `Máximo ${MAX_LOTE} contactos por vez` }, { status: 400 });
  try {
    const motivo = typeof body.motivo === "string" ? body.motivo : undefined;
    return NextResponse.json(await recategorizar(ids as number[], etiquetas as number[], body.reemplazar, payload.employeeId, motivo));
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
