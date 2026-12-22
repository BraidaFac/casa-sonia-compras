import { unstable_cache, revalidateTag } from "next/cache";
import { connection } from "next/server";
import { mkdir, unlink, writeFile } from "fs/promises";
import { join } from "path";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { cssDeTema, esquemaDeColor, familiaSubida, paletasMantine, sanearOverrides, type EsquemaColor, type FormatoFuente, type Overrides, type PaletasMantine } from "@/lib/estilosTema";
export { formatoFuente, type FormatoFuente } from "@/lib/estilosTema";

export interface FuenteSubidaDto { id: number; nombre: string; archivo: string; formato: FormatoFuente; bytes: number }
export interface EstilosGuardados { overrides: Overrides; fuentes: FuenteSubidaDto[] }

export const FORMATO_CSS: Record<FormatoFuente, string> = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype" };
export const MIME_FUENTE: Record<FormatoFuente, string> = { woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf" };
export const MAX_BYTES_FUENTE = 2 * 1024 * 1024;
const DIR_FUENTES = join(process.cwd(), "public", "uploads", "fuentes");

const TAG = "estilos";

/** Tema guardado + fuentes subidas. Cacheado hasta el próximo cambio (revalidateTag). */
export const leerEstilos = unstable_cache(
  async (): Promise<EstilosGuardados> => {
    const [fila, fuentes] = await Promise.all([
      prisma.estilosConfig.findUnique({ where: { id: 1 } }),
      prisma.fuenteSubida.findMany({ orderBy: { nombre: "asc" } }),
    ]);
    return {
      overrides: (fila?.datos as Overrides | undefined) ?? {},
      fuentes: fuentes.map((f) => ({ id: f.id, nombre: f.nombre, archivo: f.archivo, formato: f.formato as FormatoFuente, bytes: f.bytes })),
    };
  },
  ["estilos"],
  { tags: [TAG] },
);

const invalidar = () => revalidateTag(TAG, { expire: 0 });

export async function guardarOverrides(overrides: Overrides, empleadoId: number) {
  await prisma.estilosConfig.upsert({
    where: { id: 1 },
    create: { id: 1, datos: overrides, creadoPorId: empleadoId },
    update: { datos: overrides },
  });
  invalidar();
}

export async function restaurarDefaults() {
  await prisma.estilosConfig.deleteMany({ where: { id: 1 } });
  invalidar();
}

export async function crearFuente(nombre: string, buf: Buffer, formato: FormatoFuente, empleadoId: number) {
  const archivo = `${randomUUID()}.${formato}`;
  await mkdir(DIR_FUENTES, { recursive: true });
  await writeFile(join(DIR_FUENTES, archivo), buf);
  try {
    const f = await prisma.fuenteSubida.create({ data: { nombre, archivo, formato, bytes: buf.length, creadoPorId: empleadoId } });
    invalidar();
    return f;
  } catch (e) {
    await unlink(join(DIR_FUENTES, archivo)).catch(() => {});
    throw e;
  }
}

export async function borrarFuente(id: number) {
  const f = await prisma.fuenteSubida.delete({ where: { id } });
  await unlink(join(DIR_FUENTES, f.archivo)).catch(() => {});
  invalidar();
}

/** CSS del tema (+ @font-face de fuentes subidas) y paletas de Mantine para el layout raíz. Si la DB falla, usa defaults. */
export async function temaParaRender(): Promise<{ css: string; paletas: PaletasMantine; esquema: EsquemaColor; overrides: Overrides }> {
  // Nunca prerenderizar con el tema del momento del build (p. ej. /login): se lee en cada request (cacheado por tag).
  await connection();
  let guardado: EstilosGuardados = { overrides: {}, fuentes: [] };
  try {
    guardado = await leerEstilos();
  } catch (e) {
    console.error("[estilos] no se pudo leer el tema, uso valores por defecto", e);
  }
  const ids = guardado.fuentes.map((f) => f.id);
  const overrides = sanearOverrides(guardado.overrides, ids);
  const fontFaces = guardado.fuentes
    .map((f) => `@font-face{font-family:"${familiaSubida(f.id)}";src:url("/uploads/fuentes/${f.archivo}") format("${FORMATO_CSS[f.formato]}");font-display:swap}`)
    .join("");
  return { css: cssDeTema(overrides, ids) + fontFaces, paletas: paletasMantine(overrides), esquema: esquemaDeColor(overrides), overrides };
}
