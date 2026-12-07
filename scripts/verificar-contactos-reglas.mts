// Verificación de las reglas de Contactos: node scripts/verificar-contactos-reglas.mts
import assert from "node:assert/strict";
import {
  REGLAS_DEFAULT as R, cuitValido, cuilDesdeDni, esEmpresa, evaluarCredito, normalizarTelefonoAR, parsearDocumento, validarTramos, variantesVat,
  type InformeVeraz,
} from "../src/lib/contactosReglas.ts";

const HOY = "2026-11-12";
const base: InformeVeraz = {
  documento: "27301112224", empresa: false, nombre: "Prueba", sexo: "F", fechaNacimiento: "1990-05-01", condicionIva: null,
  domicilios: [], telefonos: [], score: 712, bcra: [], chequesRechazados: [], juicios: [],
};
const ev = (i: Partial<InformeVeraz> | null, c: Parameters<typeof evaluarCredito>[1] = null) =>
  evaluarCredito(i ? { ...base, ...i } : null, c, R, HOY);

// Documento
assert.equal(cuitValido("30-71234567-1"), true);
assert.equal(cuitValido("20-30111222-0"), true);
assert.equal(cuitValido("20-30111222-7"), false);
assert.equal(esEmpresa("30712345671"), true);
assert.equal(cuilDesdeDni("30111222", "M"), "20301112220");
assert.equal(parsearDocumento("20-30111222-7"), null);
assert.deepEqual(parsearDocumento("20-30111222-0"), { digitos: "20301112220", tipo: "CUIT", empresa: false, dni: "30111222" });
assert.equal(parsearDocumento("30-71234567-1")?.empresa, true);
assert.ok(variantesVat(parsearDocumento("30111222")!, "M").includes("20-30111222-0"));

// Tramos
assert.equal(validarTramos(R.tramos), null);
assert.match(validarTramos([{ desde: 1, hasta: 500, limite: 0 }, { desde: 500, hasta: 999, limite: 1 }])!, /superponen/);
assert.match(validarTramos([{ desde: 1, hasta: 400, limite: 0 }, { desde: 500, hasta: 999, limite: 1 }])!, /Falta cubrir/);

// Score por tramo
assert.equal(ev({ score: 712 }).limite, 600_000);
assert.equal(ev({ score: 850 }).limite, 1_200_000);
assert.equal(ev({ score: 950 }).limite, 2_000_000);
const bajo = ev({ score: 430 });
assert.equal(bajo.califica, false);
assert.match(bajo.motivos.join(), /Score 430 \(mínimo 500\)/);

// Edad
const joven = ev({ score: 920, fechaNacimiento: "2006-01-01" });
assert.equal(joven.califica, true);
assert.equal(joven.limite, 300_000);
assert.equal(ev({ score: 920, fechaNacimiento: null }).limite, 300_000);
assert.equal(ev({ score: 920, empresa: true, fechaNacimiento: null }).limite, 2_000_000);

// Condiciones con ventana
assert.equal(ev({ chequesRechazados: [{ fecha: "2026-06-01", monto: 1, causal: "x" }] }).califica, false);
assert.equal(ev({ chequesRechazados: [{ fecha: "2025-06-01", monto: 1, causal: "x" }] }).califica, true);
assert.equal(ev({ bcra: [{ periodo: "2025-01", entidad: "B", situacion: 3, monto: 1 }] }).califica, false);
assert.equal(ev({ bcra: [{ periodo: "2024-01", entidad: "B", situacion: 3, monto: 1 }] }).califica, true);
assert.equal(ev({ juicios: [{ fecha: "2022-01-01", tipo: "x", monto: null }] }).califica, false);
const sinJuicios = evaluarCredito({ ...base, juicios: [{ fecha: "2026-01-01", tipo: "x", monto: null }] }, null,
  { ...R, condiciones: { ...R.condiciones, juicios: { habilitada: false, meses: 60 } } }, HOY);
assert.equal(sinJuicios.califica, true);

// Odoo: lista negra, deuda, con cuenta
const negra = ev({ score: 950 }, { limite: 0, etiquetas: [12], deuda: 0 });
assert.equal(negra.caso, "LISTA_NEGRA");
assert.equal(negra.califica, false);
assert.equal(ev({ score: 950 }, { limite: 1, etiquetas: [], deuda: 5000 }).califica, false);
assert.equal(ev({ score: 950 }, { limite: 1, etiquetas: [], deuda: 0 }).caso, "SIN_CUENTA");
assert.equal(ev({ score: 950 }, { limite: 600_000, etiquetas: [], deuda: 0 }).caso, "CON_CUENTA");
assert.equal(ev({ score: 950 }, { limite: 1, etiquetas: [9], deuda: 0 }).caso, "CON_CUENTA");

// Sin informe
assert.equal(ev(null).califica, false);

// Teléfono argentino
assert.equal(normalizarTelefonoAR("3482 412345"), "3482412345");
assert.equal(normalizarTelefonoAR("03482 15 412345"), "3482412345");
assert.equal(normalizarTelefonoAR("011 15 1234-5678"), "1112345678");
assert.equal(normalizarTelefonoAR("+54 9 351 123-4567"), "3511234567");
assert.equal(normalizarTelefonoAR("0351 15 1234567"), "3511234567");
assert.equal(normalizarTelefonoAR("412345"), null);
assert.equal(normalizarTelefonoAR("3482 4123456"), null);

console.log("OK: reglas de Contactos");
