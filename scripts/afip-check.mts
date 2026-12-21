// Verificación del núcleo ARCA y del Facturador: node scripts/afip-check.mts
/* eslint-disable @typescript-eslint/no-explicit-any -- cuerpos SOAP y CMS sin esquema */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { AfipError } from "../src/lib/afip/errores.ts";
import { aLista, cuerpoRespuesta, mensajes } from "../src/lib/afip/soap.ts";
import forge from "node-forge";
import { firmarCms, obtenerTicket, pedidoLogin } from "../src/lib/afip/wsaa.ts";
import { fechaAR, interpretarCae, interpretarConsulta, xmlFacturaC } from "../src/lib/afip/wsfe.ts";
import { cuitValido, validarCertificado } from "../src/lib/afip/validar.ts";

// ── soap: normalización de listas ────────────────────────────────────────────
assert.deepEqual(aLista(undefined), []);
assert.deepEqual(aLista({ a: 1 }), [{ a: 1 }]);
assert.deepEqual(aLista([1, 2]), [1, 2]);
assert.deepEqual(mensajes({ Err: { Code: "10016", Msg: "Fecha inválida" } }, "Err"), [{ codigo: "10016", mensaje: "Fecha inválida" }]);
assert.deepEqual(
  mensajes({ Obs: [{ Code: "1", Msg: "a" }, { Code: "2", Msg: "b" }] }, "Obs").map((m) => m.codigo),
  ["1", "2"],
);
assert.deepEqual(mensajes(undefined, "Evt"), []);

// ── soap: Body y Fault ───────────────────────────────────────────────────────
const ok = `<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><XResponse><XResult><CbteNro>0125</CbteNro></XResult></XResponse></soap:Body></soap:Envelope>`;
assert.equal(cuerpoRespuesta(ok).XResponse.XResult.CbteNro, "0125", "sin parsear números: conserva ceros");

const fault = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><soapenv:Fault><faultcode xmlns:ns1="http://xml.apache.org/axis/">ns1:coe.alreadyAuthenticated</faultcode><faultstring>El CEE ya posee un TA valido</faultstring></soapenv:Fault></soapenv:Body></soapenv:Envelope>`;
assert.throws(() => cuerpoRespuesta(fault), (e: unknown) => {
  assert.ok(e instanceof AfipError);
  assert.equal(e.tipo, "AUTH");
  assert.equal(e.codigos[0].codigo, "coe.alreadyAuthenticated");
  return true;
});
assert.throws(() => cuerpoRespuesta("no es xml <<"), (e: unknown) => e instanceof AfipError && e.tipo === "XML");

// ── wsaa: pedido de login con ±10 min de la hora del servidor ────────────────
// Par de prueba autofirmado (1024 bits alcanza para el test).
function parDePrueba(diasValidez = 365, cuit = "20123456786") {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 86_400_000);
  cert.validity.notAfter = new Date(Date.now() + diasValidez * 86_400_000);
  const attrs = [{ name: "commonName", value: "prueba" }, { type: "2.5.4.5", value: `CUIT ${cuit}` }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return { certPem: forge.pki.certificateToPem(cert), keyPem: forge.pki.privateKeyToPem(keys.privateKey), keys };
}
const par = parDePrueba();

const ahora = new Date("2026-12-09T15:00:00.000Z");
const tra = pedidoLogin("wsfe", ahora);
assert.match(tra, /<service>wsfe<\/service>/);
assert.match(tra, /<generationTime>2026-12-09T14:50:00Z<\/generationTime>/);
assert.match(tra, /<expirationTime>2026-12-09T15:10:00Z<\/expirationTime>/);
assert.match(tra, /<uniqueId>\d+<\/uniqueId>/);

// ── wsaa: CMS firmado contiene el TRA y el certificado ───────────────────────
const cms = firmarCms(tra, par.certPem, par.keyPem);
const p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.decode64(cms))) as forge.pkcs7.PkcsSignedData;
assert.equal(p7.certificates.length, 1);
assert.equal((p7 as any).rawCapture.content.value[0].value, tra, "el contenido firmado es el TRA");

// ── wsaa: reutiliza el ticket vigente sin ir a la red ────────────────────────
const vigente = { token: "T", sign: "S", vence: new Date(Date.now() + 3_600_000) };
const almacenFijo = { leer: async () => vigente, guardar: async () => { throw new Error("no debería guardar"); } };
assert.equal(
  await obtenerTicket({ cuit: "20123456786", certPem: par.certPem, keyPem: par.keyPem, entorno: "HOMOLOGACION" }, "wsfe", almacenFijo),
  vigente,
);

// ── núcleo sin dependencias de la app ────────────────────────────────────────
for (const f of readdirSync("src/lib/afip")) {
  const src = readFileSync(`src/lib/afip/${f}`, "utf8");
  assert.doesNotMatch(src, /from\s+["'](@\/|@prisma|next|react|\.\.\/odoo|prisma)/, `src/lib/afip/${f} importa algo de la app`);
}

// ── wsfe: fecha argentina ─────────────────────────────────────────────────────
assert.equal(fechaAR(new Date("2026-12-10T02:30:00Z")), "20261209", "23:30 en Argentina sigue siendo el 9");

// ── wsfe: Factura C ───────────────────────────────────────────────────────────
const fc = xmlFacturaC({ ptoVta: 3, numero: 125, monto: 25000.005, fecha: "20261209" });
for (const frag of [
  "<ar:CbteTipo>11</ar:CbteTipo>", "<ar:PtoVta>3</ar:PtoVta>", "<ar:Concepto>1</ar:Concepto>",
  "<ar:DocTipo>99</ar:DocTipo>", "<ar:DocNro>0</ar:DocNro>", "<ar:CbteDesde>125</ar:CbteDesde>",
  "<ar:CbteHasta>125</ar:CbteHasta>", "<ar:CbteFch>20261209</ar:CbteFch>", "<ar:ImpTotal>25000.01</ar:ImpTotal>",
  "<ar:ImpNeto>25000.01</ar:ImpNeto>", "<ar:ImpIVA>0</ar:ImpIVA>", "<ar:ImpTrib>0</ar:ImpTrib>",
  "<ar:ImpOpEx>0</ar:ImpOpEx>", "<ar:ImpTotConc>0</ar:ImpTotConc>", "<ar:MonId>PES</ar:MonId>",
  "<ar:MonCotiz>1</ar:MonCotiz>", "<ar:CondicionIVAReceptorId>5</ar:CondicionIVAReceptorId>",
]) assert.ok(fc.includes(frag), `falta ${frag}`);
assert.doesNotMatch(fc, /<ar:Iva>/, "Factura C sin bloque Iva");
assert.ok(fc.indexOf("MonCotiz") < fc.indexOf("CondicionIVAReceptorId"), "orden de la secuencia del XSD");
assert.throws(() => xmlFacturaC({ ptoVta: 3, numero: 1, monto: 0, fecha: "20261209" }));

// ── wsfe: respuestas ─────────────────────────────────────────────────────────
const aprobada = {
  FeCabResp: { Resultado: "A" },
  FeDetResp: { FECAEDetResponse: { Resultado: "A", CbteDesde: "125", CbteFch: "20261209", CAE: "75123456789012", CAEFchVto: "20261219" } },
};
const cae = interpretarCae(aprobada);
assert.equal(cae.cae, "75123456789012");
assert.equal(cae.numero, 125);
assert.equal(cae.caeVence.toISOString(), "2026-12-19T03:00:00.000Z", "vencimiento real informado por ARCA, en hora AR");

const rechazada = {
  FeCabResp: { Resultado: "R" },
  FeDetResp: { FECAEDetResponse: { Resultado: "R", Observaciones: { Obs: { Code: "10016", Msg: "CbteFch inválida" } } } },
};
assert.throws(() => interpretarCae(rechazada), (e: unknown) => e instanceof AfipError && e.tipo === "RECHAZO" && e.codigos[0].codigo === "10016");
assert.throws(
  () => interpretarCae({ Errors: { Err: [{ Code: "600", Msg: "No validaron las credenciales" }] } }),
  (e: unknown) => e instanceof AfipError && e.tipo === "RECHAZO",
);

assert.equal(interpretarConsulta({ Errors: { Err: { Code: "602", Msg: "No existen datos" } } }), null);
const consultada = interpretarConsulta({
  ResultGet: { CbteDesde: "125", CodAutorizacion: "75123456789012", FchVto: "20261219", CbteFch: "20261209", ImpTotal: "25000.01", DocTipo: "99" },
});
assert.deepEqual(
  consultada && { ...consultada, caeVence: consultada.caeVence.toISOString() },
  { numero: 125, cae: "75123456789012", caeVence: "2026-12-19T03:00:00.000Z", fecha: "20261209", importe: 25000.01, docTipo: 99 },
);

// ── validar: CUIT ────────────────────────────────────────────────────────────
assert.equal(cuitValido("33693450239"), true, "CUIT de AFIP");
assert.equal(cuitValido("20123456786"), true);
assert.equal(cuitValido("20-12345678-6"), false, "sin guiones: el formulario los quita antes");
assert.equal(cuitValido("33693450238"), false, "dígito verificador");
assert.equal(cuitValido("2012345678"), false, "10 dígitos");

// ── validar: certificado y clave ─────────────────────────────────────────────
const info = validarCertificado(par.certPem, par.keyPem, "20123456786");
assert.ok(info.vence.getTime() > Date.now());
const otro = parDePrueba();
assert.throws(() => validarCertificado(par.certPem, otro.keyPem, "20123456786"), /no corresponde/);
assert.throws(() => validarCertificado("basura", par.keyPem, "20123456786"), /certificado/i);
assert.throws(() => validarCertificado(par.certPem, "basura", "20123456786"), /clave/i);
assert.throws(() => validarCertificado(par.certPem, par.keyPem, "27111111116"), /es del CUIT 20123456786, no del 27111111116/, "certificado de otra persona");

console.log("afip-check OK");
