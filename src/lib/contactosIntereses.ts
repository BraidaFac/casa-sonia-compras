// Intereses de cuentas corrientes: exención por contacto y reversión de intereses de contactos exentos.
import { prisma } from "@/lib/prisma";
import { hoyAR } from "@/lib/tesoreria";
import { registrarEvento } from "@/lib/contactosDb";
import { interesesDeExentos, revertirInteres, setExentoInteres, sr, type InteresPendiente } from "@/lib/odooContactos";

// ─── Exención ───────────────────────────────────────────────────────────────

export const MAX_LOTE = 100;

/** Cambia la exención de varios contactos y deja un evento por cada uno que cambió. */
export async function cambiarExencion(ids: number[], exento: boolean, empleadoId: number, motivo?: string) {
  const r = await setExentoInteres(ids, exento);
  const [anterior, nuevo] = exento ? ["No", "Sí"] : ["Sí", "No"];
  for (const c of r.cambiados) {
    await registrarEvento(c.id, "EXENCION_INTERES", empleadoId, { anterior, nuevo, motivo: motivo?.trim() || undefined });
  }
  return { cambiados: r.cambiados.length, omitidos: r.omitidos.length };
}

// ─── Reversión ──────────────────────────────────────────────────────────────

export type Omitido = InteresPendiente & { motivo: string };
export type Previa = { aRevertir: InteresPendiente[]; omitidos: Omitido[]; total: number };

const tienePagos = (i: InteresPendiente) => i.pendiente < i.total - 0.005;

/** Intereses que se revertirían ahora y los que se omiten (con pagos aplicados). Solo lectura. */
export async function previaIntereses(): Promise<Previa> {
  const todos = await interesesDeExentos();
  const aRevertir = todos.filter((i) => !tienePagos(i));
  const omitidos = todos.filter(tienePagos).map((i) => ({ ...i, motivo: "Tiene pagos aplicados" }));
  return { aRevertir, omitidos, total: Math.round(aRevertir.reduce((s, i) => s + i.total, 0) * 100) / 100 };
}

export class EjecucionEnCurso extends Error {}

const COLGADA_MS = 30 * 60_000;

/**
 * Toma el lock: crea la ejecución EN_CURSO. Si quedó otra EN_CURSO más vieja que 30 min se marca ABANDONADA;
 * si hay otra vigente (o dos arrancaron a la vez) gana la de menor id y esta queda NO_REALIZADA.
 */
async function tomarLock(origen: "AUTOMATICA" | "MANUAL", usuarioId: number | null) {
  await prisma.interesEjecucion.updateMany({
    where: { estado: "EN_CURSO", creadoEn: { lt: new Date(Date.now() - COLGADA_MS) } },
    data: { estado: "ABANDONADA", fin: new Date() },
  });
  const ej = await prisma.interesEjecucion.create({ data: { origen, creadoPorId: usuarioId } });
  const primera = await prisma.interesEjecucion.findFirst({ where: { estado: "EN_CURSO" }, orderBy: { id: "asc" }, select: { id: true } });
  if (primera?.id !== ej.id) {
    await prisma.interesEjecucion.update({ where: { id: ej.id }, data: { estado: "NO_REALIZADA", motivo: "Ya había una ejecución en curso", fin: new Date() } });
    throw new EjecucionEnCurso("Ya hay una reversión de intereses en curso");
  }
  return ej.id;
}

const fila = (i: InteresPendiente, ejecucionId: number) => ({
  comprobante: i.comprobante,
  partnerId: i.partnerId,
  contacto: i.contacto,
  importe: i.total,
  ejecucionId,
});

/**
 * Revierte los intereses pendientes de los contactos exentos. Idempotente: Odoo dice qué ya está revertido,
 * y los que quedaron a medias (EN_PROCESO / ERROR con reversión creada) se completan sin crear otra.
 */
export async function ejecutarReversion(origen: "AUTOMATICA" | "MANUAL", usuarioId: number | null = null) {
  const ejecucionId = await tomarLock(origen, usuarioId);
  const cerrar = (data: object) => prisma.interesEjecucion.update({ where: { id: ejecucionId }, data: { fin: new Date(), ...data } });
  try {
    if (process.env.CONTACTOS_ODOO_ESCRITURA !== "1") {
      return await cerrar({ estado: "NO_REALIZADA", motivo: "La escritura de Contactos en Odoo está deshabilitada (CONTACTOS_ODOO_ESCRITURA)" });
    }
    const fecha = hoyAR();
    let revertidos = 0;
    let importe = 0;
    let errores = 0;

    // 1. Pendientes de corridas anteriores: completar solo si la reversión ya existe en Odoo.
    const colgados = await prisma.interesReversion.findMany({ where: { estado: { in: ["EN_PROCESO", "ERROR"] } } });
    if (colgados.length) {
      const conRev = new Set(
        (await sr<{ id: number }>("account.move", [["id", "in", colgados.map((c) => c.moveId)], ["reversal_move_ids", "!=", false]], ["id"])).map((m) => m.id),
      );
      for (const c of colgados.filter((c) => conRev.has(c.moveId))) {
        try {
          const reversionId = await revertirInteres(c.moveId, fecha);
          await prisma.interesReversion.update({ where: { id: c.id }, data: { estado: "REVERTIDO", reversionId, motivo: null, ejecucionId } });
          revertidos++;
          importe += Number(c.importe);
        } catch (e) {
          errores++;
          await prisma.interesReversion.update({ where: { id: c.id }, data: { estado: "ERROR", motivo: msg(e), ejecucionId } });
        }
      }
    }

    // 2. Intereses nuevos de contactos exentos.
    const { aRevertir, omitidos } = await previaIntereses();
    for (const o of omitidos) {
      await prisma.interesReversion.upsert({
        where: { moveId: o.moveId },
        create: { moveId: o.moveId, ...fila(o, ejecucionId), estado: "OMITIDO", motivo: o.motivo },
        update: { ...fila(o, ejecucionId), estado: "OMITIDO", motivo: o.motivo },
      });
    }
    for (const i of aRevertir) {
      await prisma.interesReversion.upsert({
        where: { moveId: i.moveId },
        create: { moveId: i.moveId, ...fila(i, ejecucionId), estado: "EN_PROCESO" },
        update: { ...fila(i, ejecucionId), estado: "EN_PROCESO", motivo: null },
      });
      try {
        const reversionId = await revertirInteres(i.moveId, fecha);
        await prisma.interesReversion.update({ where: { moveId: i.moveId }, data: { estado: "REVERTIDO", reversionId } });
        revertidos++;
        importe += i.total;
      } catch (e) {
        errores++;
        await prisma.interesReversion.update({ where: { moveId: i.moveId }, data: { estado: "ERROR", motivo: msg(e) } });
      }
    }

    return await cerrar({
      estado: errores ? "CON_ERRORES" : "OK",
      revertidos,
      omitidos: omitidos.length,
      errores,
      importeTotal: Math.round(importe * 100) / 100,
    });
  } catch (e) {
    await cerrar({ estado: "CON_ERRORES", motivo: msg(e) });
    throw e;
  }
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 2000);
