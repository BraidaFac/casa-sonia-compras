import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { idDe } from "@/lib/tesoreriaApi";
import { cargarReglas } from "@/lib/contactosConfig";
import { scoresLocales } from "@/lib/contactosDb";
import { etiquetasOdoo, fichaContacto, OdooContactosError, saldosPorContacto } from "@/lib/odooContactos";

// GET: ficha del contacto (datos de Odoo, saldos, historial en la app).
export const GET = withAuth(async (_req: NextRequest, _p, ctx) => {
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  try {
    const [ficha, deuda, vencido, etiquetas, reglas] = await Promise.all([
      fichaContacto(id),
      saldosPorContacto(false, [id]),
      saldosPorContacto(true, [id]),
      etiquetasOdoo(),
      cargarReglas(),
    ]);
    if (!ficha) return NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 });
    if (ficha.score == null) ficha.score = (await scoresLocales()).get(id) ?? null;
    const eventos = await prisma.contactoEvento.findMany({
      where: { partnerId: id },
      orderBy: { id: "desc" },
      include: { creadoPor: { select: { name: true } } },
    });
    return NextResponse.json({
      ficha,
      deuda: deuda.get(id) ?? 0,
      vencido: vencido.get(id) ?? 0,
      etiquetas,
      listaNegra: reglas.etiquetas.listaNegra,
      sinCuenta: reglas.etiquetas.sinCuenta,
      eventos: eventos.map((e) => ({ id: e.id, tipo: e.tipo, anterior: e.anterior, nuevo: e.nuevo, motivo: e.motivo, usuario: e.creadoPor.name, fecha: e.creadoEn })),
    });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }
});
