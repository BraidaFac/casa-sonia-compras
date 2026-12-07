import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe } from "@/lib/tesoreriaApi";
import { cambiarExencion } from "@/lib/contactosIntereses";
import { OdooContactosError } from "@/lib/odooContactos";

// PUT: marca o quita la exención de intereses de un contacto (motivo opcional; queda en el historial).
export const PUT = withAuth(async (req: NextRequest, payload, ctx) => {
  const id = await idDe(ctx);
  const body = (await req.json().catch(() => null)) as { exento?: unknown; motivo?: unknown } | null;
  if (!id || typeof body?.exento !== "boolean") return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await cambiarExencion([id], body.exento, payload.employeeId, typeof body.motivo === "string" ? body.motivo : undefined);
    if (!r.cambiados) return NextResponse.json({ error: "El contacto ya estaba así" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
