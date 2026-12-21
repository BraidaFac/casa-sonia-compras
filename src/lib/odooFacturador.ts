// Facturador ↔ Odoo: métodos de pago del POS, pagos facturables y constancia en la nota interna.
import { odoo } from "@/lib/odoo";

type M2O = [number, string] | false;
const m2oId = (v: M2O) => (v ? v[0] : 0);
const m2oNombre = (v: M2O) => (v ? v[1] : "");

/** Odoo guarda fechas en UTC como "YYYY-MM-DD HH:MM:SS". */
const aOdoo = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
const deOdoo = (s: string) => new Date(`${s.replace(" ", "T")}Z`);

export type MetodoPos = { id: number; nombre: string; cajas: string };

export async function metodosPos(): Promise<MetodoPos[]> {
  const [metodos, cajas] = await Promise.all([
    odoo.fetchAll<{ id: number; name: string; config_ids: number[] }>("pos.payment.method", [["active", "=", true]], ["name", "config_ids"]),
    odoo.fetchAll<{ id: number; name: string }>("pos.config", [], ["name"]),
  ]);
  const nombre = new Map(cajas.map((c) => [c.id, c.name]));
  return metodos.map((m) => ({ id: m.id, nombre: m.name, cajas: m.config_ids.map((id) => nombre.get(id) ?? "").filter(Boolean).join(", ") }));
}

/** Ids de pos.payment facturables: método asociado, monto > 0, no cambio, desde la fecha de inicio. */
export async function idsPagosFacturables(metodoIds: number[], desde: Date): Promise<number[]> {
  if (!metodoIds.length) return [];
  return odoo.search("pos.payment", [
    ["payment_method_id", "in", metodoIds],
    ["amount", ">", 0],
    ["is_change", "=", false],
    ["payment_date", ">=", aOdoo(desde)],
  ]) as Promise<number[]>;
}

export type PagoOdoo = {
  odooPagoId: number; odooOrdenId: number; ordenNombre: string; odooMetodoId: number; metodoNombre: string;
  cajaNombre: string; cliente: string; monto: number; fechaPago: Date;
};

const LOTE = 200;

export async function leerPagos(ids: number[]): Promise<PagoOdoo[]> {
  const out: PagoOdoo[] = [];
  for (let i = 0; i < ids.length; i += LOTE) {
    const pagos = (await odoo.read("pos.payment", ids.slice(i, i + LOTE), ["payment_date", "amount", "payment_method_id", "pos_order_id"])) as {
      id: number; payment_date: string; amount: number; payment_method_id: M2O; pos_order_id: M2O;
    }[];
    const ordenIds = [...new Set(pagos.map((p) => m2oId(p.pos_order_id)).filter(Boolean))];
    const ordenes = (await odoo.read("pos.order", ordenIds, ["name", "partner_id", "config_id"])) as {
      id: number; name: string; partner_id: M2O; config_id: M2O;
    }[];
    const porId = new Map(ordenes.map((o) => [o.id, o]));
    for (const p of pagos) {
      const o = porId.get(m2oId(p.pos_order_id));
      out.push({
        odooPagoId: p.id,
        odooOrdenId: m2oId(p.pos_order_id),
        ordenNombre: o?.name ?? m2oNombre(p.pos_order_id),
        odooMetodoId: m2oId(p.payment_method_id),
        metodoNombre: m2oNombre(p.payment_method_id),
        cajaNombre: o ? m2oNombre(o.config_id) : "",
        cliente: o ? m2oNombre(o.partner_id) : "",
        monto: p.amount,
        fechaPago: deOdoo(p.payment_date),
      });
    }
  }
  return out;
}

/** Agrega una línea a pos.order.internal_note sin borrar lo que había. */
export async function agregarNotaOrden(ordenId: number, linea: string): Promise<void> {
  if (process.env.FACTURADOR_ODOO_ESCRITURA !== "1") {
    throw new Error("La escritura del Facturador en Odoo está deshabilitada (FACTURADOR_ODOO_ESCRITURA)");
  }
  const [o] = (await odoo.read("pos.order", [ordenId], ["internal_note"])) as { internal_note: string | false }[];
  const actual = o?.internal_note || "";
  if (actual.includes(linea)) return; // reintento de una escritura que ya había entrado
  await odoo.write("pos.order", [ordenId], { internal_note: actual ? `${actual}\n${linea}` : linea });
}
