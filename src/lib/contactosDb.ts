import { prisma } from "@/lib/prisma";
import { actualizarPartner, adjuntarPdf, buscarAdjunto, CAMPO_FECHA_VERAZ, CAMPO_SCORE, hayCamposScore, listadoContactos } from "@/lib/odooContactos";

/** Score por contacto guardado en la app (cuando Odoo no tiene los campos de Studio): último alta terminada. */
export async function scoresLocales(): Promise<Map<number, number>> {
  const altas = await prisma.contactoAlta.findMany({
    where: { estado: "LISTA", partnerId: { not: null }, consultaId: { not: null } },
    select: { partnerId: true, consulta: { select: { informe: true } } },
    orderBy: { id: "asc" },
  });
  const m = new Map<number, number>();
  for (const a of altas) {
    const score = (a.consulta?.informe as { score?: number | null } | null)?.score;
    if (a.partnerId && score) m.set(a.partnerId, score);
  }
  return m;
}

export const listado = (forzar = false) => listadoContactos(scoresLocales, forzar);

export type TipoEvento = "ALTA" | "CONSULTA_VERAZ" | "LIMITE" | "ETIQUETAS" | "EXENCION_INTERES";

export function registrarEvento(partnerId: number, tipo: TipoEvento, empleadoId: number, e: { anterior?: string; nuevo?: string; motivo?: string } = {}) {
  return prisma.contactoEvento.create({ data: { partnerId, tipo, creadoPorId: empleadoId, ...e } });
}

/** Nombre del adjunto del informe en Odoo (contiene "veraz": así lo encuentra la ficha). */
export const nombrePdfVeraz = (cuit: string, fecha: Date) => `Informe Veraz ${cuit} ${fecha.toISOString().slice(0, 10)}.pdf`;

/**
 * Lleva a Odoo el score (si existen los campos de Studio) y el PDF de una consulta. Idempotente:
 * si el adjunto ya está (mismo nombre) no lo vuelve a subir. Devuelve el id del adjunto.
 */
export async function guardarVerazEnOdoo(partnerId: number, consultaId: number): Promise<number | null> {
  const c = await prisma.verazConsulta.findUnique({ where: { id: consultaId } });
  if (!c || c.estado !== "OK") return null;
  const score = (c.informe as { score?: number | null } | null)?.score ?? null;
  if (await hayCamposScore()) {
    await actualizarPartner(partnerId, { [CAMPO_SCORE]: score ?? 0, [CAMPO_FECHA_VERAZ]: c.creadoEn.toISOString().slice(0, 10) });
  }
  if (!c.pdf) return null;
  const nombre = nombrePdfVeraz(c.documento, c.creadoEn);
  return (await buscarAdjunto(partnerId, nombre)) ?? (await adjuntarPdf(partnerId, nombre, Buffer.from(c.pdf)));
}
