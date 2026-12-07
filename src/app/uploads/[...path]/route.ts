import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { extname, resolve, sep } from "path";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const base = resolve(process.cwd(), "public", "uploads");
  const filePath = resolve(base, ...path);
  // Nunca servir fuera de public/uploads (segmentos ".." o rutas absolutas)
  if (!filePath.startsWith(base + sep)) return new NextResponse(null, { status: 404 });

  try {
    const file = await readFile(filePath);
    const ext = extname(path[path.length - 1]).toLowerCase();
    const contentType = MIME[ext] ?? "application/octet-stream";
    return new NextResponse(file, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
