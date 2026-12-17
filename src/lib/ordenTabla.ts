// Orden de tablas (openspec tabla-estandar, design D3). Puro: lo usan TablaDatos en el navegador y los listados paginados en el servidor.
export type Dir = "asc" | "desc";
export type ValorOrden = string | number | boolean | Date | null | undefined;

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });
const vacio = (v: ValorOrden) => v == null || v === "" || (typeof v === "number" && Number.isNaN(v));

/** Compara dos valores en el sentido pedido. Los vacíos van siempre al final, en los dos sentidos. */
export function comparar(a: ValorOrden, b: ValorOrden, dir: Dir): number {
  const va = vacio(a), vb = vacio(b);
  if (va || vb) return va === vb ? 0 : va ? 1 : -1;
  let r: number;
  if (a instanceof Date && b instanceof Date) r = a.getTime() - b.getTime();
  else if (typeof a === "number" && typeof b === "number") r = a - b;
  else if (typeof a === "boolean" && typeof b === "boolean") r = Number(a) - Number(b);
  else r = collator.compare(String(a), String(b));
  return dir === "asc" ? r : -r;
}

/** Copia ordenada; estable (los empates conservan el orden de llegada). */
export function ordenarPor<T>(filas: readonly T[], valor: (fila: T) => ValorOrden, dir: Dir): T[] {
  return [...filas].sort((x, y) => comparar(valor(x), valor(y), dir));
}
