import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { cambiarExencion, MAX_LOTE } from "@/lib/contactosIntereses";
import { OdooContactosError } from "@/lib/odooContactos";

const ROLES = ["ADMIN", "MANAGER"] as const;

// PUT: marca o quita la exención a un lote de contactos (motivo opcional, un evento por contacto cambiado).
export const PUT = withAuth(async (req: NextRequest, payload) => {
  const body = (await req.json().catch(() => null)) as { ids?: unknown; exento?: unknown; motivo?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids : null;
  if (!ids?.length || ids.some((i) => !Number.isInteger(i)) || typeof body?.exento !== "boolean") {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  if (ids.length > MAX_LOTE) return NextResponse.json({ error: `Máximo ${MAX_LOTE} contactos por vez` }, { status: 400 });
  try {
    const r = await cambiarExencion(ids as number[], body.exento, payload.employeeId, typeof body.motivo === "string" ? body.motivo : undefined);
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: [...ROLES] });
