import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador, emisorDto, guardarConfigFacturador } from "@/lib/facturadorConfig";
import { metodosPos } from "@/lib/odooFacturador";

// GET: config, emisores y métodos del POS con su emisor. Si Odoo falla, devuelve igual lo local.
export const GET = withAuth(async () => {
  const [config, emisores, asociados] = await Promise.all([
    cargarConfigFacturador(),
    prisma.facturadorEmisor.findMany({ orderBy: { razonSocial: "asc" } }),
    prisma.facturadorMetodo.findMany(),
  ]);
  const emisorDe = new Map(asociados.map((m) => [m.odooMetodoId, m.emisorId]));
  let metodos: { odooMetodoId: number; nombre: string; cajas: string; emisorId: number | null }[];
  let errorOdoo: string | undefined;
  try {
    metodos = (await metodosPos()).map((m) => ({ odooMetodoId: m.id, nombre: m.nombre, cajas: m.cajas, emisorId: emisorDe.get(m.id) ?? null }));
  } catch (e) {
    console.error("[facturador] métodos de Odoo", e);
    errorOdoo = "Odoo no está disponible: se muestran solo los métodos ya asociados";
    metodos = asociados.map((m) => ({ odooMetodoId: m.odooMetodoId, nombre: m.nombre, cajas: m.cajaNombre, emisorId: m.emisorId }));
  }
  return NextResponse.json({ config, emisores: emisores.map(emisorDto), metodos, errorOdoo });
}, { roles: ["ADMIN"] });

export const PUT = withAuth(async (req: NextRequest, payload) => {
  const error = await guardarConfigFacturador(await req.json(), payload.employeeId);
  if (error) return NextResponse.json({ error }, { status: 400 });
  return NextResponse.json({ config: await cargarConfigFacturador() });
}, { roles: ["ADMIN"] });
