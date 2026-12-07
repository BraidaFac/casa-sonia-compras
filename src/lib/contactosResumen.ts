// Resumen de cuenta corriente: agrupa las líneas de cuentas a cobrar de Odoo en filas legibles.
// Puro (sin servidor): lo usan la API, la pantalla y la impresión.

export type LineaCxC = {
  id: number;
  moveId: number;
  comprobante: string;
  moveType: string; // out_invoice | out_refund | entry...
  diario: string;
  cuenta: string;
  fecha: string;
  fechaLimite: string | null;
  conciliacion: string | null; // matching_number ("P…" = parcial)
  debe: number;
  haber: number;
  pendiente: number; // amount_residual
  nombre: string;
};

export type InfoComprobante = {
  fechaFactura: string | null;
  revierteA: number | null; // reversed_entry_id
  total: number;
  pendiente: number;
  sucursal: string | null; // del POS de origen
  metodos: string[]; // métodos de pago del POS de origen
};

export type TipoMov = "FACTURA" | "NC" | "INTERES" | "PAGO" | "SALDO_INICIAL" | "OTRO";

export type Cuota = { fechaLimite: string | null; importe: number; pendiente: number; conciliacion: string | null };

export type Movimiento = {
  moveId: number;
  tipo: TipoMov;
  fecha: string;
  comprobante: string;
  diario: string;
  cuenta: string;
  fechaFactura: string | null;
  fechaLimite: string | null; // última cuota
  conciliacion: string[];
  debe: number;
  haber: number;
  saldo: number; // saldo acumulado real (incluye ocultos)
  pendiente: number;
  sucursal: string;
  metodoPago: string;
  aplicadoA: string[];
  cuotas: Cuota[]; // solo si hay más de una
  oculto: "ANULADO" | "COMPENSACION" | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const CC = /cuenta corriente/i;

/** "Casa Sonia Centro/00776 - Centro962 - MP Maxi - Centro" → sesión y método. */
export function parsearLineaPos(nombre: string): { sucursal: string; metodo: string } | null {
  const m = /^(.+?)\/\d+ - (.+)$/.exec(nombre);
  return m ? { sucursal: m[1], metodo: m[2] } : null;
}

/** Sucursal a partir del diario: "123 - Centro" → "Centro", "B - Estribo Ventas" → "Estribo". */
export function sucursalDeDiario(diario: string): string {
  const m = /^[\w$]+ - (.+)$/.exec(diario);
  return m ? m[1].replace(/\s+ventas$/i, "") : "";
}

function tipoDe(l: LineaCxC): TipoMov {
  if (/saldos? inicial/i.test(l.diario)) return "SALDO_INICIAL";
  if (/inter[eé]s/i.test(l.diario)) return "INTERES";
  if (l.moveType === "out_invoice") return "FACTURA";
  if (l.moveType === "out_refund") return "NC";
  if (l.haber > l.debe) return "PAGO";
  return "OTRO";
}

/**
 * Agrupa las líneas del período en una fila por comprobante.
 * - `grupos`: todas las líneas de cuentas a cobrar del contacto que comparten conciliación con las del período
 *   (aunque estén fuera de él), para detectar compensaciones y "aplicado a".
 * - Compensación: conciliación total (sin "P") cuyas líneas son todas asientos (no facturas) y suman 0
 *   (ej.: cobro con Mercado Pago en el POS contra el extracto). Se oculta: no cambia el saldo.
 * - Anulado: factura o interés revertido por una NC del mismo total, ambos sin saldo pendiente.
 */
export function agruparResumen(
  lineas: LineaCxC[],
  grupos: LineaCxC[],
  info: Map<number, InfoComprobante>,
  saldoAnterior: number,
): Movimiento[] {
  const porConc = new Map<string, LineaCxC[]>();
  for (const l of grupos) if (l.conciliacion) porConc.set(l.conciliacion, [...(porConc.get(l.conciliacion) ?? []), l]);

  // Solo grupos enteros dentro del período: si uno queda afuera, ocultar su par movería el saldo.
  const enPeriodo = new Set(lineas.map((l) => l.id));
  const compensadas = new Set<number>();
  for (const [num, ls] of porConc) {
    if (num.startsWith("P") || !ls.every((l) => enPeriodo.has(l.id))) continue;
    const suma = r2(ls.reduce((s, l) => s + l.debe - l.haber, 0));
    if (suma === 0 && ls.every((l) => l.moveType === "entry")) ls.forEach((l) => compensadas.add(l.id));
  }

  // Revertidos: NC con el mismo total que el original y ambos saldados
  const anulados = new Set<number>();
  for (const [moveId, i] of info) {
    const orig = i.revierteA != null ? info.get(i.revierteA) : undefined;
    if (orig && r2(orig.total) === r2(i.total) && r2(i.pendiente) === 0 && r2(orig.pendiente) === 0) {
      anulados.add(moveId);
      anulados.add(i.revierteA!);
    }
  }

  const porMove = new Map<number, LineaCxC[]>();
  for (const l of lineas) porMove.set(l.moveId, [...(porMove.get(l.moveId) ?? []), l]);

  const movs: Movimiento[] = [];
  for (const [moveId, ls] of porMove) {
    const visibles = ls.filter((l) => !compensadas.has(l.id));
    const base = visibles.length ? visibles : ls;
    // Lo que mueve el saldo: las líneas visibles (cada compensación suma 0 dentro del período)
    const neto = r2(visibles.reduce((s, l) => s + l.debe - l.haber, 0));
    const l0 = base[0];
    const i = info.get(moveId);
    const debe = r2(base.reduce((s, l) => s + l.debe, 0));
    const haber = r2(base.reduce((s, l) => s + l.haber, 0));

    // Método de pago: del POS de origen, o de las líneas del asiento ("sesión - método"), prefiriendo el que no es Cuenta Corriente
    const pos = ls.map((l) => parsearLineaPos(l.nombre)).filter((x): x is NonNullable<typeof x> => !!x);
    const metodosPos = [...new Set(pos.map((p) => p.metodo))];
    const metodos = i?.metodos.length ? i.metodos : metodosPos.filter((m) => !CC.test(m)).length ? metodosPos.filter((m) => !CC.test(m)) : metodosPos;

    const conciliacion = [...new Set(base.map((l) => l.conciliacion).filter((x): x is string => !!x))];
    const aplicadoA = [
      ...new Set(
        // contrapartes de signo opuesto: un pago se aplica a deudas, una deuda la cancelan pagos/NC
        conciliacion.flatMap((c) =>
          (porConc.get(c) ?? [])
            .filter((o) => o.moveId !== moveId && !compensadas.has(o.id) && o.debe - o.haber > 0 !== debe - haber > 0)
            .map((o) => o.comprobante),
        ),
      ),
    ];
    const vtos = base.map((l) => l.fechaLimite).filter((x): x is string => !!x).sort();

    movs.push({
      moveId,
      tipo: tipoDe(l0),
      fecha: l0.fecha,
      comprobante: l0.comprobante,
      diario: l0.diario,
      cuenta: l0.cuenta,
      fechaFactura: i?.fechaFactura ?? null,
      fechaLimite: vtos[vtos.length - 1] ?? null,
      conciliacion,
      debe,
      haber,
      saldo: neto, // se acumula abajo
      pendiente: r2(base.reduce((s, l) => s + l.pendiente, 0)),
      sucursal: i?.sucursal ?? pos[0]?.sucursal ?? sucursalDeDiario(l0.diario),
      metodoPago: metodos.join(", "),
      aplicadoA,
      cuotas:
        base.length > 1 && base.every((l) => l.fechaLimite)
          ? [...base].sort((a, b) => (a.fechaLimite! < b.fechaLimite! ? -1 : 1)).map((l) => ({ fechaLimite: l.fechaLimite, importe: r2(l.debe - l.haber), pendiente: l.pendiente, conciliacion: l.conciliacion }))
          : [],
      oculto: anulados.has(moveId) ? "ANULADO" : visibles.length === 0 ? "COMPENSACION" : null,
    });
  }

  movs.sort((a, b) => (a.fecha === b.fecha ? a.moveId - b.moveId : a.fecha < b.fecha ? -1 : 1));
  let acum = saldoAnterior;
  for (const m of movs) {
    acum = r2(acum + m.saldo);
    m.saldo = acum;
  }
  return movs;
}
