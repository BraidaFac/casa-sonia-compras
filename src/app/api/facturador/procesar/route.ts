import { NextRequest, NextResponse } from "next/server";
import { correrProceso } from "@/lib/facturadorProceso";
import { tokenIgual } from "@/lib/facturadorReglas";

// POST: lo llama el crontab del VPS. Sin sesión: el proxy lo deja pasar y acá se valida el token.
// Sin FACTURADOR_CRON_TOKEN configurado, nadie entra (fail closed).
export async function POST(req: NextRequest) {
  const esperado = process.env.FACTURADOR_CRON_TOKEN;
  if (!esperado) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const dado = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!tokenIgual(dado, esperado)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await correrProceso());
}
