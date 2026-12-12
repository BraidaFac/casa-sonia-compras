// Prueba real contra ARCA homologación. Emite una Factura C de $1 (válida solo en homologación).
// El ticket de WSAA se guarda en .afip-homo-ticket.json (ARCA rechaza pedir otro durante ~12 h: coe.alreadyAuthenticated).
// La app local y el VPS no comparten tickets: correr esto una vez ANTES de cargar el emisor en la app.
// AFIP_HOMO_CUIT=... AFIP_HOMO_PTOVTA=... AFIP_HOMO_CERT=ruta.pem AFIP_HOMO_KEY=ruta.key node scripts/afip-homo.mts
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { crearClienteAfip, CBTE_TIPO, fechaAR, type Ticket } from "../src/lib/afip/index.ts";

const env = (k: string) => process.env[k] ?? (() => { throw new Error(`Falta ${k}`); })();
const ARCHIVO = ".afip-homo-ticket.json";
const tickets = new Map<string, Ticket>(existsSync(ARCHIVO) ? Object.entries(JSON.parse(readFileSync(ARCHIVO, "utf8")) as Record<string, Ticket>).map(([k, t]) => [k, { ...t, vence: new Date(t.vence) }] as const) : []);
const afip = crearClienteAfip({
  cuit: env("AFIP_HOMO_CUIT"),
  certPem: readFileSync(env("AFIP_HOMO_CERT"), "utf8"),
  keyPem: readFileSync(env("AFIP_HOMO_KEY"), "utf8"),
  entorno: "HOMOLOGACION",
  almacenTokens: { leer: async (c, s) => tickets.get(`${c}${s}`) ?? null, guardar: async (c, s, _e, t) => { tickets.set(`${c}${s}`, t); writeFileSync(ARCHIVO, JSON.stringify(Object.fromEntries(tickets))); } },
});
const ptoVta = Number(env("AFIP_HOMO_PTOVTA"));
const ultimo = await afip.ultimoAutorizado(ptoVta, CBTE_TIPO.FACTURA_C);
console.log("último autorizado", ultimo);
const r = await afip.solicitarCae({ ptoVta, numero: ultimo + 1, monto: 1, fecha: fechaAR() });
console.log("CAE", r);
const c = await afip.consultarComprobante(CBTE_TIPO.FACTURA_C, ptoVta, ultimo + 1);
assert.equal(c?.cae, r.cae);
assert.equal(c?.importe, 1);
assert.equal(await afip.consultarComprobante(CBTE_TIPO.FACTURA_C, ptoVta, ultimo + 1000), null);
console.log("afip-homo OK");
