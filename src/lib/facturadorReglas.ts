// Lógica pura del Facturador (sin Prisma ni Odoo): la verifica scripts/facturador-check.mts.
import crypto from "node:crypto";

export type EstadoGuardado = "PENDIENTE" | "EN_PROCESO" | "EMITIDA" | "ERROR";
export type EstadoVisible = EstadoGuardado | "SUPERA_TOPE";

/** "Supera el tope" se calcula: cambiar el tope se ve al instante y no toca lo ya emitido. */
export function estadoVisible(estado: EstadoGuardado, monto: number, tope: number): EstadoVisible {
  return (estado === "PENDIENTE" || estado === "ERROR") && monto > tope ? "SUPERA_TOPE" : estado;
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

/** Comparación en tiempo constante. Sin token esperado, nunca autoriza. */
export function tokenIgual(dado: string, esperado: string): boolean {
  if (!esperado || !dado) return false;
  const h = (s: string) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(h(dado), h(esperado));
}
