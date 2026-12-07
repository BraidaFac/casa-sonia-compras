import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { crearFuente, formatoFuente, leerEstilos, MAX_BYTES_FUENTE } from "@/lib/estilosDb";

export const GET = withAuth(async () => {
  return NextResponse.json({ fuentes: (await leerEstilos()).fuentes });
}, { roles: ["ADMIN"] });

// POST multipart: `archivo` (woff2/woff/ttf/otf, ≤ 2 MB) + `nombre` visible.
export const POST = withAuth(async (req: NextRequest, payload) => {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES_FUENTE + 64 * 1024)
    return NextResponse.json({ error: "La fuente supera el máximo de 2 MB" }, { status: 400 });
  const form = await req.formData().catch(() => null);
  const archivo = form?.get("archivo");
  const nombre = String(form?.get("nombre") ?? "").trim();
  if (!(archivo instanceof File)) return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  if (!nombre || nombre.length > 80) return NextResponse.json({ error: "El nombre es obligatorio (máx. 80 caracteres)" }, { status: 400 });
  if (archivo.size > MAX_BYTES_FUENTE) return NextResponse.json({ error: "La fuente supera el máximo de 2 MB" }, { status: 400 });
  const buf = Buffer.from(await archivo.arrayBuffer());
  const formato = formatoFuente(buf);
  if (!formato) return NextResponse.json({ error: "El archivo no es una fuente woff2, woff, ttf u otf válida" }, { status: 400 });
  const f = await crearFuente(nombre, buf, formato, payload.employeeId);
  return NextResponse.json({ fuente: { id: f.id, nombre: f.nombre, archivo: f.archivo, formato, bytes: f.bytes } }, { status: 201 });
}, { roles: ["ADMIN"] });
