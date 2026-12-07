import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { guardarOverrides, leerEstilos, restaurarDefaults } from "@/lib/estilosDb";
import { ErrorTema, validarOverrides } from "@/lib/estilosTema";

// GET: tema guardado (solo overrides) + fuentes subidas. Defaults y catálogo vienen de src/lib/estilosTema.ts.
export const GET = withAuth(async () => {
  return NextResponse.json(await leerEstilos());
}, { roles: ["ADMIN"] });

// PUT: reemplaza los overrides del tema.
export const PUT = withAuth(async (req: NextRequest, payload) => {
  const body = (await req.json().catch(() => null)) as { overrides?: unknown } | null;
  const { fuentes } = await leerEstilos();
  try {
    const overrides = validarOverrides(body?.overrides, fuentes.map((f) => f.id));
    await guardarOverrides(overrides, payload.employeeId);
    return NextResponse.json({ overrides });
  } catch (e) {
    if (e instanceof ErrorTema) return NextResponse.json({ error: e.message, clave: e.clave }, { status: 400 });
    throw e;
  }
}, { roles: ["ADMIN"] });

// DELETE: restaura los valores por defecto.
export const DELETE = withAuth(async () => {
  await restaurarDefaults();
  return NextResponse.json({ ok: true });
}, { roles: ["ADMIN"] });
