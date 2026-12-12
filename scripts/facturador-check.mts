// Verificación de la lógica pura del Facturador: node scripts/facturador-check.mts
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { cifrar, descifrar } from "../src/lib/facturadorCifrado.ts";
import {
  agrupar, conMutex, diaAR, estadoVisible, inicioDiaAR, lineaNota, motivoNoFacturable, numeroCompleto, tokenIgual, totales,
} from "../src/lib/facturadorReglas.ts";

// ── cifrado ───────────────────────────────────────────────────────────────────
const k = randomBytes(32);
const pem = "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----";
const c1 = cifrar(pem, k);
assert.notEqual(c1, cifrar(pem, k), "IV aleatorio");
assert.equal(c1.split(":").length, 3, "iv:tag:cifrado");
assert.equal(descifrar(c1, k), pem);
assert.throws(() => descifrar(c1, randomBytes(32)), "otra clave no descifra");
assert.throws(() => cifrar(pem, randomBytes(16)), /32 bytes/);

// ── estado visible y tope ─────────────────────────────────────────────────────
assert.equal(estadoVisible("PENDIENTE", 650_000, 500_000), "SUPERA_TOPE");
assert.equal(estadoVisible("PENDIENTE", 500_000, 500_000), "PENDIENTE", "en el tope es facturable");
assert.equal(estadoVisible("ERROR", 650_000, 500_000), "SUPERA_TOPE");
assert.equal(estadoVisible("EMITIDA", 650_000, 500_000), "EMITIDA", "lo emitido no cambia si baja el tope");
assert.equal(estadoVisible("EN_PROCESO", 650_000, 500_000), "EN_PROCESO");

// ── motivo para no facturar ───────────────────────────────────────────────────
assert.equal(motivoNoFacturable("PENDIENTE", true), null);
assert.equal(motivoNoFacturable("ERROR", true), null);
assert.equal(motivoNoFacturable("EMITIDA", true), "Ya está facturado");
assert.equal(motivoNoFacturable("EN_PROCESO", true), "Se está facturando");
assert.equal(motivoNoFacturable("SUPERA_TOPE", true), "Supera el tope");
assert.equal(motivoNoFacturable("PENDIENTE", false), "El emisor está inactivo");
assert.equal(motivoNoFacturable("PENDIENTE", null), "El método de pago no tiene emisor");

// ── numeración y nota ─────────────────────────────────────────────────────────
assert.equal(numeroCompleto(3, 125), "0003-00000125");
assert.equal(lineaNota({ ptoVta: 3, numero: 125, cae: "75123456789012", monto: 25000 }), "Factura C 0003-00000125 · CAE 75123456789012 · $25.000,00");

// ── fechas argentinas ─────────────────────────────────────────────────────────
assert.equal(inicioDiaAR("2027-01-01").toISOString(), "2027-01-01T03:00:00.000Z");
assert.equal(diaAR(new Date("2027-01-01T02:59:00Z")), "2026-12-31");

// ── agrupación y totales ──────────────────────────────────────────────────────
const filas = [
  { monto: 100, estado: "EMITIDA" as const, fechaPago: new Date("2026-11-30T12:00:00Z") },
  { monto: 50, estado: "PENDIENTE" as const, fechaPago: new Date("2026-12-01T02:00:00Z") }, // 30/11 23:00 AR
  { monto: 30, estado: "ERROR" as const, fechaPago: new Date("2026-12-05T12:00:00Z") },
  { monto: 900, estado: "SUPERA_TOPE" as const, fechaPago: new Date("2025-06-01T12:00:00Z") },
];
assert.deepEqual(agrupar(filas, "mes"), [
  { periodo: "2026-12", cantidad: 1, emitido: 0, noEmitido: 30, superaTope: 0 },
  { periodo: "2026-11", cantidad: 2, emitido: 100, noEmitido: 50, superaTope: 0 },
  { periodo: "2025-06", cantidad: 1, emitido: 0, noEmitido: 0, superaTope: 900 },
]);
assert.deepEqual(agrupar(filas, "anio").map((p) => [p.periodo, p.cantidad]), [["2026", 3], ["2025", 1]]);
const t = totales(filas);
assert.equal(t.cantidad, 4);
assert.equal(t.monto, 1080);
assert.deepEqual(t.emitido, { cantidad: 1, monto: 100 });
assert.deepEqual(t.pendiente, { cantidad: 2, monto: 80 });
assert.deepEqual(t.superaTope, { cantidad: 1, monto: 900 });

// ── mutex: serializa por clave, no entre claves ──────────────────────────────
const orden: string[] = [];
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
await Promise.all([
  conMutex("a", async () => { orden.push("a1-in"); await espera(30); orden.push("a1-out"); }),
  conMutex("a", async () => { orden.push("a2-in"); orden.push("a2-out"); }),
  conMutex("b", async () => { orden.push("b-in"); orden.push("b-out"); }),
]);
assert.ok(orden.indexOf("a2-in") > orden.indexOf("a1-out"), "a2 espera a a1");
assert.ok(orden.indexOf("b-in") < orden.indexOf("a1-out"), "b no espera a a");
await assert.rejects(conMutex("c", async () => { throw new Error("x"); }));
assert.equal(await conMutex("c", async () => 1), 1, "un error no traba la cola");

// ── token del cron ───────────────────────────────────────────────────────────
assert.equal(tokenIgual("abc", "abc"), true);
assert.equal(tokenIgual("abd", "abc"), false);
assert.equal(tokenIgual("", "abc"), false);
assert.equal(tokenIgual("abc", ""), false, "sin token configurado nunca autoriza");

console.log("facturador-check OK");
