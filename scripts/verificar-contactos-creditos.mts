// Verificación de la aplicación de créditos: node scripts/verificar-contactos-creditos.mts
import assert from "node:assert/strict";
import { aplicarCuentas, planificarAplicaciones, type CuentaCreditos, type LineaAbierta } from "../src/lib/contactosCreditosPlan.ts";

const L = (id: number, vencimiento: string, saldo: number, comprobante = `M${id}`): LineaAbierta => ({ id, comprobante, vencimiento, saldo });
const pares = (a: ReturnType<typeof planificarAplicaciones>) => a.map((x) => [x.creditoLineId, x.deudaLineId, x.importe]);

// Cuotas de dos facturas: se cancela primero la que vence antes, aunque sea de otra factura.
assert.deepEqual(pares(planificarAplicaciones([L(1, "2026-11-01", -100000)], [L(10, "2026-11-10", 60000, "A"), L(11, "2026-11-05", 70000, "B")])), [
  [1, 11, 70000],
  [1, 10, 30000],
]);

// Sobra crédito: se cancela toda la deuda.
assert.deepEqual(pares(planificarAplicaciones([L(1, "2026-10-01", -500000)], [L(10, "2026-11-01", 300000)])), [[1, 10, 300000]]);

// Sobra deuda; créditos del más viejo al más nuevo.
assert.deepEqual(pares(planificarAplicaciones([L(2, "2026-10-20", -50), L(1, "2026-10-01", -30)], [L(10, "2026-11-01", 200)])), [
  [1, 10, 30],
  [2, 10, 50],
]);

// Sin deuda o sin crédito: nada.
assert.deepEqual(planificarAplicaciones([L(1, "2026-10-01", -100)], []), []);
assert.deepEqual(planificarAplicaciones([], [L(10, "2026-11-01", 100)]), []);

// Centavos: sin errores de coma flotante.
const c = planificarAplicaciones([L(1, "2026-10-01", -0.3)], [L(10, "2026-11-01", 0.1), L(11, "2026-11-02", 0.2), L(12, "2026-11-03", 5)]);
assert.deepEqual(pares(c), [[1, 10, 0.1], [1, 11, 0.2]]);
assert.deepEqual(pares(planificarAplicaciones([L(1, "2026-10-01", -10.005)], [L(10, "2026-11-01", 10.01)])), [[1, 10, 10.01]]);

// ─── Recorrido con Odoo simulado ────────────────────────────────────────────

function odooSimulado(cuentas: CuentaCreditos[], falla?: { creditoLineId: number }) {
  const saldos = new Map(cuentas.flatMap((c) => [...c.creditos, ...c.deudas].map((l) => [l.id, l.saldo] as const)));
  const campo = new Map<number, boolean>();
  let conciliaciones = 0;
  const abiertas = (ls: LineaAbierta[]) => ls.map((l) => ({ ...l, saldo: saldos.get(l.id)! })).filter((l) => Math.abs(l.saldo) >= 0.005);
  return {
    campo,
    conciliaciones: () => conciliaciones,
    saldo: (id: number) => saldos.get(id),
    odoo: {
      leer: async (id: number) => {
        const c = cuentas.find((x) => x.partnerId === id);
        return c && { ...c, creditos: abiertas(c.creditos), deudas: abiertas(c.deudas) };
      },
      conciliar: async (cr: number, de: number) => {
        if (falla?.creditoLineId === cr) throw new Error("Odoo rechazó la conciliación");
        const m = Math.min(-saldos.get(cr)!, saldos.get(de)!);
        saldos.set(cr, Math.round((saldos.get(cr)! + m) * 100) / 100);
        saldos.set(de, Math.round((saldos.get(de)! - m) * 100) / 100);
        conciliaciones++;
      },
      actualizarCampo: async (id: number) => {
        const c = cuentas.find((x) => x.partnerId === id);
        if (c) campo.set(id, abiertas(c.creditos).length > 0);
      },
    },
  };
}

const cuentas = (): CuentaCreditos[] => [
  { partnerId: 1, contacto: "Uno", creditos: [L(1, "2026-10-01", -100)], deudas: [L(10, "2026-11-01", 60), L(11, "2026-11-02", 60)] },
  { partnerId: 2, contacto: "Dos", creditos: [L(2, "2026-10-01", -500)], deudas: [L(20, "2026-11-01", 200)] },
  { partnerId: 3, contacto: "Tres", creditos: [L(3, "2026-10-01", -50)], deudas: [L(30, "2026-11-01", 50)] },
];

// Primera corrida aplica; la segunda no concilia nada. El campo queda según el crédito que sobra.
{
  const s = odooSimulado(cuentas());
  const r1 = await aplicarCuentas([1, 2, 3], s.odoo);
  assert.equal(r1.flatMap((r) => r.aplicadas).length, 4);
  assert.equal(s.saldo(11), 20);
  assert.equal(s.saldo(2), -300);
  assert.deepEqual([...s.campo], [[1, false], [2, true], [3, false]]);
  const antes = s.conciliaciones();
  const r2 = await aplicarCuentas([1, 2, 3], s.odoo);
  assert.equal(s.conciliaciones(), antes);
  assert.equal(r2.flatMap((r) => r.aplicadas).length, 0);
}

// Un error en un contacto no detiene a los demás, y queda registrado con el par que falló.
{
  const s = odooSimulado(cuentas(), { creditoLineId: 2 });
  const r = await aplicarCuentas([1, 2, 3], s.odoo);
  assert.equal(r[1].error?.mensaje, "Odoo rechazó la conciliación");
  assert.equal(r[1].error?.aplicacion?.deudaLineId, 20);
  assert.equal(r[0].aplicadas.length, 2);
  assert.equal(r[2].aplicadas.length, 1);
  assert.equal(s.campo.get(2), true); // igual se actualiza el campo
}

// Contacto que ya no existe / sin líneas: se saltea sin error.
{
  const s = odooSimulado(cuentas());
  const [r] = await aplicarCuentas([99], s.odoo);
  assert.equal(r.aplicadas.length, 0);
  assert.equal(r.error, undefined);
}

console.log("OK: aplicación de créditos");
