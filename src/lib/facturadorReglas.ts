// Lógica pura del Facturador (sin Prisma ni Odoo): la verifica scripts/facturador-check.mts.
import { ordenarPor, type Dir } from "./ordenTabla.ts";

export type EstadoGuardado = "PENDIENTE" | "EN_PROCESO" | "EMITIDA" | "ERROR" | "OMITIDA";
export type EstadoVisible = EstadoGuardado | "SUPERA_TOPE" | "DEBAJO_BASE";

/** Límites vigentes: null = switch apagado (sin techo / sin piso). */
export type Limites = { tope: number | null; base: number | null };
export const limitesDe = (c: { tope: number; topeActivo: boolean; base: number; baseActiva: boolean }): Limites =>
  ({ tope: c.topeActivo ? c.tope : null, base: c.baseActiva ? c.base : null });

/** "Supera el tope" y "Debajo de la base" se calculan: cambiar montos o switches se ve al instante y no toca lo ya emitido. */
export function estadoVisible(estado: EstadoGuardado, monto: number, { tope, base }: Limites): EstadoVisible {
  if (estado !== "PENDIENTE" && estado !== "ERROR" && estado !== "OMITIDA") return estado;
  if (tope !== null && monto > tope) return "SUPERA_TOPE";
  if (base !== null && monto < base) return "DEBAJO_BASE";
  return estado;
}

/** null = se puede facturar. emisorActivo null = el método no tiene emisor asociado. */
export function motivoNoFacturable(estado: EstadoVisible, emisorActivo: boolean | null): string | null {
  if (estado === "EMITIDA") return "Ya está facturado";
  if (estado === "EN_PROCESO") return "Se está facturando";
  if (estado === "SUPERA_TOPE") return "Supera el tope";
  if (emisorActivo === null) return "El método de pago no tiene emisor";
  if (!emisorActivo) return "El emisor está inactivo";
  return null;
}

/** Patrón del automático (design D11): ciclo de largo facturar + omitir; las primeras `facturar` posiciones se emiten. */
export const tocaFacturar = (posicion: number, facturar: number, omitir: number) => posicion % (facturar + omitir) < facturar;
export const siguientePosicion = (posicion: number, facturar: number, omitir: number) => (posicion + 1) % (facturar + omitir);

export const numeroCompleto = (ptoVta: number, numero: number) =>
  `${String(ptoVta).padStart(4, "0")}-${String(numero).padStart(8, "0")}`;

const pesos = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function lineaNota({ ptoVta, numero, cae, monto }: { ptoVta: number; numero: number; cae: string; monto: number }): string {
  return `Factura C ${numeroCompleto(ptoVta, numero)} · CAE ${cae} · $${pesos.format(monto)}`;
}

/** Argentina es UTC−3 fijo. */
export const inicioDiaAR = (fecha: string) => new Date(`${fecha}T03:00:00.000Z`);
export const diaAR = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

export type Vista = "dia" | "mes" | "anio";
export type FilaTotal = { monto: number; estado: EstadoVisible; fechaPago: Date };
export type Periodo = { periodo: string; cantidad: number; emitido: number; noEmitido: number; superaTope: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function agrupar(filas: FilaTotal[], vista: "mes" | "anio"): Periodo[] {
  const largo = vista === "mes" ? 7 : 4;
  const m = new Map<string, Periodo>();
  for (const f of filas) {
    const periodo = diaAR(f.fechaPago).slice(0, largo);
    const p = m.get(periodo) ?? { periodo, cantidad: 0, emitido: 0, noEmitido: 0, superaTope: 0 };
    p.cantidad++;
    if (f.estado === "EMITIDA") p.emitido = r2(p.emitido + f.monto);
    else if (f.estado === "SUPERA_TOPE") p.superaTope = r2(p.superaTope + f.monto);
    else p.noEmitido = r2(p.noEmitido + f.monto);
    m.set(periodo, p);
  }
  return [...m.values()].sort((a, b) => b.periodo.localeCompare(a.periodo));
}

type Suma = { cantidad: number; monto: number };
export type Totales = Suma & { emitido: Suma; pendiente: Suma; superaTope: Suma };

export function totales(filas: FilaTotal[]): Totales {
  const t: Totales = { cantidad: 0, monto: 0, emitido: { cantidad: 0, monto: 0 }, pendiente: { cantidad: 0, monto: 0 }, superaTope: { cantidad: 0, monto: 0 } };
  for (const f of filas) {
    const g = f.estado === "EMITIDA" ? t.emitido : f.estado === "SUPERA_TOPE" ? t.superaTope : t.pendiente;
    g.cantidad++;
    g.monto = r2(g.monto + f.monto);
    t.cantidad++;
    t.monto = r2(t.monto + f.monto);
  }
  return t;
}

// ponytail: mutex en memoria, sirve con una sola instancia de la app (hoy un contenedor). Si se escala, lock por emisor en la base.
// En globalThis para que todas las rutas de Next compartan la misma cola.
const colas: Map<string, Promise<unknown>> = ((globalThis as { __facturadorColas?: Map<string, Promise<unknown>> }).__facturadorColas ??= new Map());

/** Ejecuta fn cuando terminan las anteriores con la misma clave. */
export function conMutex<T>(clave: string, fn: () => Promise<T>): Promise<T> {
  const previa = colas.get(clave) ?? Promise.resolve();
  const actual = previa.catch(() => undefined).then(fn);
  colas.set(clave, actual);
  actual.then(
    () => colas.get(clave) === actual && colas.delete(clave),
    () => colas.get(clave) === actual && colas.delete(clave),
  );
  return actual;
}

// ── Orden del listado (openspec tabla-estandar, design D4) ──────────────────────
export const ORDENES_PAGO = ["fecha", "metodo", "caja", "orden", "cliente", "monto", "estado"] as const;
export type OrdenPago = (typeof ORDENES_PAGO)[number];

/** Primero lo que falta facturar, al final lo emitido. */
const RANGO_ESTADO: Record<EstadoVisible, number> = { PENDIENTE: 0, OMITIDA: 1, DEBAJO_BASE: 2, SUPERA_TOPE: 3, EN_PROCESO: 4, ERROR: 5, EMITIDA: 6 };

type PagoOrdenable = { fechaPago: string; metodoNombre: string; cajaNombre: string; ordenNombre: string; cliente: string; monto: number; estado: EstadoVisible };
const VALOR_ORDEN: Record<OrdenPago, (p: PagoOrdenable) => string | number> = {
  fecha: (p) => p.fechaPago, metodo: (p) => p.metodoNombre, caja: (p) => p.cajaNombre, orden: (p) => p.ordenNombre,
  cliente: (p) => p.cliente, monto: (p) => p.monto, estado: (p) => RANGO_ESTADO[p.estado],
};

/** Orden pedido por query string; lo inválido cae en fecha descendente. */
export function ordenPagoDe(orden: string | null, dir: string | null): { orden: OrdenPago; dir: Dir } {
  if (!(ORDENES_PAGO as readonly string[]).includes(orden ?? "")) return { orden: "fecha", dir: "desc" };
  return { orden: orden as OrdenPago, dir: dir === "asc" ? "asc" : "desc" };
}

export const ordenarPagos = <T extends PagoOrdenable>(filas: readonly T[], orden: OrdenPago, dir: Dir): T[] => ordenarPor(filas, VALOR_ORDEN[orden], dir);
