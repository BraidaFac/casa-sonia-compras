// Verificación de la agrupación del resumen de cuenta: node scripts/verificar-contactos-resumen.mts
// Datos tomados del cliente de muestra de producción (Casale Mateo, id 20).
import assert from "node:assert/strict";
import { agruparResumen, type InfoComprobante, type LineaCxC } from "../src/lib/contactosResumen.ts";

let id = 0;
const L = (moveId: number, comprobante: string, moveType: string, diario: string, fecha: string, debe: number, haber: number, conc: string | null, nombre = "", fechaLimite: string | null = null, pendiente = 0): LineaCxC =>
  ({ id: ++id, moveId, comprobante, moveType, diario, cuenta: "1.2.1", fecha, fechaLimite, conciliacion: conc, debe, haber, pendiente, nombre });

const lineas: LineaCxC[] = [
  L(1, "FLEXXUS - 000928", "out_invoice", "Saldos iniciales Ventas", "2026-07-12", 553900, 0, "P9253", "", "2026-07-12", 367716.36),
  // Factura en 3 cuotas
  L(2, "00700/2026/00095", "out_invoice", "123 - Ruta", "2026-07-21", 17899.2, 0, null, "", "2026-08-05", 17899.2),
  L(2, "00700/2026/00095", "out_invoice", "123 - Ruta", "2026-07-21", 18441.6, 0, null, "", "2026-09-04", 18441.6),
  L(2, "00700/2026/00095", "out_invoice", "123 - Ruta", "2026-07-21", 17899.2, 0, null, "", "2026-10-04", 17899.2),
  // Cobro POS con Mercado Pago: 3 líneas, dos se compensan
  L(3, "POSS/2026/09/0223", "entry", "Punto de venta", "2026-09-08", 46183.64, 0, "4764", "Casa Sonia Centro/00488 - Centro962 - MP Maxi - Centro"),
  L(3, "POSS/2026/09/0223", "entry", "Punto de venta", "2026-09-08", 0, 46183.64, "P9253", "Casa Sonia Centro/00488 - Cuenta Corriente - Centro"),
  L(4, "PMAXI/2026/00322", "entry", "Maxi - Mercado Pago", "2026-09-08", 0, 46183.64, "4764", "Pago manual"),
  // Interés revertido
  L(5, "INTER/2026/00677", "out_invoice", "Intereses Cuentas Corrientes", "2026-08-28", 31387.67, 0, "10166"),
  L(6, "RINTER/2026/00023", "out_refund", "Intereses Cuentas Corrientes", "2026-11-05", 0, 31387.67, "10166"),
];
const info = new Map<number, InfoComprobante>([
  [5, { fechaFactura: "2026-08-28", revierteA: null, total: 31387.67, pendiente: 0, sucursal: null, metodos: [] }],
  [6, { fechaFactura: "2026-11-05", revierteA: 5, total: 31387.67, pendiente: 0, sucursal: null, metodos: [] }],
]);

const movs = agruparResumen(lineas, lineas, info, 0);
const por = (c: string) => movs.find((m) => m.comprobante === c)!;

assert.equal(movs.length, 6, "una fila por comprobante");
assert.equal(por("00700/2026/00095").cuotas.length, 3);
assert.equal(por("00700/2026/00095").debe, 54240);
assert.equal(por("00700/2026/00095").sucursal, "Ruta");
const pago = por("POSS/2026/09/0223");
assert.equal(pago.tipo, "PAGO");
assert.equal(pago.haber, 46183.64);
assert.equal(pago.debe, 0);
assert.equal(pago.metodoPago, "Centro962 - MP Maxi - Centro");
assert.equal(pago.sucursal, "Casa Sonia Centro");
assert.deepEqual(pago.aplicadoA, ["FLEXXUS - 000928"]);
assert.equal(por("PMAXI/2026/00322").oculto, "COMPENSACION");
assert.equal(por("INTER/2026/00677").oculto, "ANULADO");
assert.equal(por("RINTER/2026/00023").oculto, "ANULADO");
assert.equal(por("FLEXXUS - 000928").tipo, "SALDO_INICIAL");

const total = Math.round(lineas.reduce((s, l) => s + l.debe - l.haber, 0) * 100) / 100;
assert.equal(movs[movs.length - 1].saldo, total, "saldo final = debe − haber de todas las líneas");
assert.equal(agruparResumen(lineas, lineas, info, 1000).at(-1)!.saldo, total + 1000, "suma el saldo anterior");

console.log("OK: resumen de cuenta");
