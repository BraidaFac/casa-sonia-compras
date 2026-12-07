// Recategorización de clientes: cambio de etiquetas (categorías) en lote y automático por inactividad.
import { prisma } from "@/lib/prisma";
import { hoyAR, sumarDias } from "@/lib/tesoreria";
import { cargarReglas } from "@/lib/contactosConfig";
import { listado, registrarEvento } from "@/lib/contactosDb";
import { etiquetasDe, etiquetasOdoo, setEtiquetas } from "@/lib/odooContactos";

export const MAX_LOTE = 100;

const igual = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Etiquetas finales: con `reemplazar`, solo las elegidas; si no, las elegidas sumadas a las actuales. */
export const etiquetasFinales = (actuales: number[], elegidas: number[], reemplazar: boolean) =>
  [...new Set(reemplazar ? elegidas : [...actuales, ...elegidas])];

// ─── Manual ─────────────────────────────────────────────────────────────────

/** Recategoriza un lote: omite a quien ya tiene las etiquetas finales y deja un evento por cliente cambiado. */
export async function recategorizar(ids: number[], elegidas: number[], reemplazar: boolean, empleadoId: number, motivo?: string) {
  const [actuales, catalogo] = await Promise.all([etiquetasDe(ids), etiquetasOdoo()]);
  const nombre = new Map(catalogo.map((e) => [e.id, e.nombre]));
  const nombres = (xs: number[]) => xs.map((x) => nombre.get(x) ?? `#${x}`).join(", ") || "—";
  const cambios = actuales
    .map((c) => ({ ...c, finales: etiquetasFinales(c.etiquetas, elegidas, reemplazar) }))
    .filter((c) => !igual(c.etiquetas, c.finales));
  await setEtiquetas(cambios.map((c) => ({ id: c.id, etiquetas: c.finales })));
  for (const c of cambios) {
    await registrarEvento(c.id, "ETIQUETAS", empleadoId, { anterior: nombres(c.etiquetas), nuevo: nombres(c.finales), motivo: motivo?.trim() || undefined });
  }
  return { cambiados: cambios.length, omitidos: ids.length - cambios.length };
}

// ─── Automática ─────────────────────────────────────────────────────────────

export type ClienteInactivo = { partnerId: number; contacto: string; ultimaFactura: string; etiquetas: number[] };
/** `omitidos`: inactivos que ya tienen como única etiqueta la configurada. */
export type PreviaRecategorizacion = { etiquetaId: number | null; corte: string; clientes: ClienteInactivo[]; omitidos: number };

/**
 * Hoy (hora Argentina) menos un año; el 29/2 pasa al 28/2.
 * Solo fuera de producción, CONTACTOS_RECATEGORIZACION_PRUEBA_DIAS acorta la antigüedad a esa cantidad de días para probar.
 */
export function fechaCorte(hoy = hoyAR()): string {
  const prueba = Number(process.env.CONTACTOS_RECATEGORIZACION_PRUEBA_DIAS);
  if (process.env.NODE_ENV !== "production" && prueba > 0) return sumarDias(hoy, -prueba);
  const [a, m, d] = hoy.split("-");
  return m === "02" && d === "29" ? `${Number(a) - 1}-02-28` : `${Number(a) - 1}-${m}-${d}`;
}

/** Clientes cuya última factura confirmada es de hace un año o más y no tienen ya como única etiqueta la configurada. */
export async function previaRecategorizacion(forzar = false): Promise<PreviaRecategorizacion> {
  const [reglas, todos] = await Promise.all([cargarReglas(), listado(forzar)]);
  const etiquetaId = reglas.recategorizacion.etiquetaId;
  const proveedores = new Set(reglas.etiquetas.proveedores);
  const corte = fechaCorte();
  const inactivos = todos
    .filter((c) => c.ultimaFactura && c.ultimaFactura <= corte)
    .filter((c) => !c.etiquetas.some((t) => proveedores.has(t)));
  const clientes = inactivos
    .filter((c) => etiquetaId == null || !igual(c.etiquetas, [etiquetaId]))
    .map((c) => ({ partnerId: c.id, contacto: c.nombre, ultimaFactura: c.ultimaFactura!, etiquetas: c.etiquetas }))
    .sort((a, b) => a.ultimaFactura.localeCompare(b.ultimaFactura) || a.contacto.localeCompare(b.contacto, "es"));
  return { etiquetaId, corte, clientes, omitidos: inactivos.length - clientes.length };
}

export class EjecucionEnCurso extends Error {}

const COLGADA_MS = 30 * 60_000;

/** Toma el lock (una sola EN_CURSO; abandonada a los 30 min). Si pierde, la ejecución queda NO_REALIZADA. */
async function tomarLock(origen: "AUTOMATICA" | "MANUAL", usuarioId: number | null) {
  await prisma.recategorizacionEjecucion.updateMany({
    where: { estado: "EN_CURSO", creadoEn: { lt: new Date(Date.now() - COLGADA_MS) } },
    data: { estado: "ABANDONADA", fin: new Date() },
  });
  const ej = await prisma.recategorizacionEjecucion.create({ data: { origen, creadoPorId: usuarioId } });
  const primera = await prisma.recategorizacionEjecucion.findFirst({ where: { estado: "EN_CURSO" }, orderBy: { id: "asc" }, select: { id: true } });
  if (primera?.id !== ej.id) {
    await prisma.recategorizacionEjecucion.update({ where: { id: ej.id }, data: { estado: "NO_REALIZADA", motivo: "Ya había una ejecución en curso", fin: new Date() } });
    throw new EjecucionEnCurso("Ya hay una recategorización en curso");
  }
  return ej.id;
}

type Detalle = { partnerId: number; contacto: string; anterior: number[]; estado: "CAMBIADO" | "ERROR"; motivo?: string };

/** Deja como única etiqueta la configurada a los clientes inactivos. Idempotente: los ya recategorizados no entran. */
export async function ejecutarRecategorizacion(origen: "AUTOMATICA" | "MANUAL", usuarioId: number | null = null) {
  const ejecucionId = await tomarLock(origen, usuarioId);
  const cerrar = (data: object) => prisma.recategorizacionEjecucion.update({ where: { id: ejecucionId }, data: { fin: new Date(), ...data } });
  try {
    if (process.env.CONTACTOS_ODOO_ESCRITURA !== "1") {
      return await cerrar({ estado: "NO_REALIZADA", motivo: "La escritura de Contactos en Odoo está deshabilitada (CONTACTOS_ODOO_ESCRITURA)" });
    }
    const { etiquetaId, clientes, omitidos } = await previaRecategorizacion(true);
    if (etiquetaId == null) {
      return await cerrar({ estado: "NO_REALIZADA", motivo: "No hay etiqueta configurada para la recategorización automática (Configuración › Contactos)" });
    }
    // Un write por cliente: un error no corta el resto y queda en el detalle.
    const detalle: Detalle[] = [];
    for (const c of clientes) {
      try {
        await setEtiquetas([{ id: c.partnerId, etiquetas: [etiquetaId] }]);
        detalle.push({ partnerId: c.partnerId, contacto: c.contacto, anterior: c.etiquetas, estado: "CAMBIADO" });
      } catch (e) {
        detalle.push({ partnerId: c.partnerId, contacto: c.contacto, anterior: c.etiquetas, estado: "ERROR", motivo: msg(e) });
      }
    }
    const errores = detalle.filter((d) => d.estado === "ERROR").length;
    return await cerrar({ estado: errores ? "CON_ERRORES" : "OK", etiquetaId, cambiados: detalle.length - errores, omitidos, errores, detalle });
  } catch (e) {
    await cerrar({ estado: "CON_ERRORES", motivo: msg(e) });
    throw e;
  }
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 2000);
