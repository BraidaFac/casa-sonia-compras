// Verificación del orden de tablas (openspec tabla-estandar). node scripts/tablas-check.mts
import assert from "node:assert/strict";
import { comparar, ordenarPor } from "../src/lib/ordenTabla.ts";

const id = <T,>(x: T) => x;

// Números como números
assert.deepEqual(ordenarPor([9000, 80000, 500], id, "asc"), [500, 9000, 80000]);
assert.deepEqual(ordenarPor([9000, 80000, 500], id, "desc"), [80000, 9000, 500]);

// Textos sin mayúsculas ni acentos
assert.deepEqual(ordenarPor(["Benítez", "Ávila", "alvarez"], id, "asc"), ["alvarez", "Ávila", "Benítez"]);
// Números dentro del texto: "Caja 2" antes que "Caja 10"
assert.deepEqual(ordenarPor(["Caja 10", "Caja 2"], id, "asc"), ["Caja 2", "Caja 10"]);

// Fechas
const d = (s: string) => new Date(s);
assert.deepEqual(ordenarPor([d("2026-03-01"), d("2026-01-01")], id, "asc").map((x) => x.toISOString().slice(0, 10)), ["2026-01-01", "2026-03-01"]);
assert.deepEqual(ordenarPor(["2026-03-01", "2025-12-31"], id, "desc"), ["2026-03-01", "2025-12-31"], "ISO como texto");

// Vacíos al final en los dos sentidos
assert.deepEqual(ordenarPor(["b", "", null, "a", undefined], id, "asc"), ["a", "b", "", null, undefined]);
assert.deepEqual(ordenarPor(["b", "", "a"], id, "desc"), ["b", "a", ""]);
assert.equal(comparar(null, 5, "desc"), 1);

// Estable: los empates conservan el orden de llegada
const filas = [{ k: 1, n: "x" }, { k: 0, n: "y" }, { k: 1, n: "z" }];
assert.deepEqual(ordenarPor(filas, (f) => f.k, "desc").map((f) => f.n), ["x", "z", "y"]);

console.log("tablas-check OK");
