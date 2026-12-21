import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";

// POST: borra los pagos de prueba de un emisor en homologación (design D13). La sincronización los vuelve a traer como pendientes.
export const POST = withAuth(async (_req, _payload, ctx) => {
  const id = Number((await (ctx as { params: Promise<{ id: string }> }).params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Emisor inválido" }, { status: 400 });
  const emisor = await prisma.facturadorEmisor.findUnique({ where: { id }, include: { metodos: { select: { odooMetodoId: true } } } });
  if (!emisor) return NextResponse.json({ error: "Emisor no encontrado" }, { status: 404 });
  if (emisor.entorno !== "HOMOLOGACION") return NextResponse.json({ error: "Solo se reinician emisores en homologación: las facturas reales no se borran" }, { status: 409 });
  if (emisor.automatico) return NextResponse.json({ error: "Pausá la facturación automática de este emisor antes de reiniciar" }, { status: 409 });
  const enProceso = await prisma.facturadorPago.count({ where: { emisorId: id, estado: "EN_PROCESO" } });
  if (enProceso) return NextResponse.json({ error: "El emisor tiene comprobantes en proceso; esperá a que se resuelvan" }, { status: 409 });

  const metodos = emisor.metodos.map((m) => m.odooMetodoId);
  const [{ count }] = await prisma.$transaction([
    // Los suyos (emitidos, con error o intentados) y los sin emisor de sus métodos (pendientes, omitidos). Nunca los de otro emisor.
    // Las condiciones se repiten en el borrado: si entre el chequeo y acá el emisor pasó a producción o empezó una emisión, esas filas no se tocan.
    prisma.facturadorPago.deleteMany({
      where: {
        estado: { not: "EN_PROCESO" },
        OR: [{ emisorId: id, emisor: { entorno: "HOMOLOGACION" } }, { emisorId: null, odooMetodoId: { in: metodos } }],
      },
    }),
    prisma.facturadorEmisor.update({ where: { id }, data: { posicionPatron: 0 } }),
  ]);
  return NextResponse.json({ borrados: count });
}, { roles: ["ADMIN"] });
