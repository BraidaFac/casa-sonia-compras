import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { datosEmisor, emisorDto, esCuitRepetido, type EmisorBody } from "@/lib/facturadorConfig";

// PUT: edita. certPem/keyPem vacíos conservan los guardados. `activo` da de baja o reactiva (baja lógica).
export const PUT = withAuth(async (req: NextRequest, _payload, ctx) => {
  const id = Number((await (ctx as { params: Promise<{ id: string }> }).params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Emisor inválido" }, { status: 400 });
  const existente = await prisma.facturadorEmisor.findUnique({ where: { id } });
  if (!existente) return NextResponse.json({ error: "Emisor no encontrado" }, { status: 404 });
  const r = datosEmisor((await req.json()) as EmisorBody, existente);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  const { cuit, puntoVenta, entorno } = r.datos;
  if (cuit !== existente.cuit || puntoVenta !== existente.puntoVenta || entorno !== existente.entorno) {
    const enProceso = await prisma.facturadorPago.count({ where: { emisorId: id, estado: "EN_PROCESO" } });
    if (enProceso) return NextResponse.json({ error: "El emisor tiene comprobantes en proceso; esperá a que se resuelvan" }, { status: 409 });
  }
  // Cambiar de entorno con pagos propios mezcla comprobantes (design D13): de prueba que parecerían reales,
  // o reales que "Reiniciar pagos" borraría y se volverían a facturar.
  if (entorno !== existente.entorno && (await prisma.facturadorPago.count({ where: { emisorId: id } }))) {
    const error = existente.entorno === "HOMOLOGACION"
      ? "Tiene pagos facturados en homologación: reinicialos antes de pasar a producción"
      : "Tiene facturas reales emitidas: no se puede pasar a homologación";
    return NextResponse.json({ error }, { status: 409 });
  }
  try {
    const e = await prisma.facturadorEmisor.update({ where: { id }, data: r.datos });
    return NextResponse.json({ emisor: emisorDto(e) });
  } catch (e) {
    if (esCuitRepetido(e)) return NextResponse.json({ error: "Ya existe un emisor con ese CUIT" }, { status: 409 });
    throw e;
  }
}, { roles: ["ADMIN"] });
