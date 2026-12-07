import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { borrarFuente, leerEstilos } from "@/lib/estilosDb";
import { idFuenteSubida, TOKENS } from "@/lib/estilosTema";

// DELETE: borra una fuente subida si ningún rol tipográfico del tema guardado la usa.
export const DELETE = withAuth(async (_req, _payload, ctx) => {
  const id = Number((await (ctx as { params: Promise<{ id: string }> }).params).id);
  const { overrides, fuentes } = await leerEstilos();
  if (!fuentes.some((f) => f.id === id)) return NextResponse.json({ error: "Fuente no encontrada" }, { status: 404 });
  const usos = TOKENS.filter((t) => t.tipo === "fuente" && overrides[t.clave] === idFuenteSubida(id)).map((t) => t.etiqueta);
  if (usos.length) return NextResponse.json({ error: `La fuente está en uso: ${usos.join(", ")}` }, { status: 409 });
  await borrarFuente(id);
  return NextResponse.json({ ok: true });
}, { roles: ["ADMIN"] });
