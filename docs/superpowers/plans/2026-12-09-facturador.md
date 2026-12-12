# Facturador ARCA — Plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDO: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutar este plan tarea por tarea. Los pasos usan checkboxes (`- [ ]`). Al cerrar cada tarea, marcar también las casillas correspondientes de `openspec/changes/facturador/tasks.md` (la columna "OpenSpec" de cada tarea dice cuáles).

**Objetivo:** emitir Factura C a consumidor final ante ARCA (WSFE) por cada cobro del POS de Odoo hecho con un método asociado a un monotributista, a mano desde la pantalla `/facturador` o automáticamente pasado un plazo, sin duplicar comprobantes y dejando constancia en la nota interna de la orden.

**Arquitectura:** núcleo de ARCA autocontenido en `src/lib/afip/` (WSAA + WSFE, sin Prisma/Next/Odoo, con almacén de tokens inyectado). Dominio en `src/lib/facturador*.ts`: copia local de los pagos facturables (`FacturadorPago`) sincronizada desde Odoo, reclamo atómico por fila + mutex en memoria por emisor para la numeración, y recuperación con `FECompConsultar`. El proceso automático es un endpoint protegido con token que llama un `crontab` del VPS.

**Stack:** Next.js 16 (App Router, `src/proxy.ts`), Prisma 7 + MariaDB, Mantine 9 + CSS Modules con tokens `--cs-*`, React Query, `node-forge` (firma CMS), `fast-xml-parser` (SOAP), API JSON-2 de Odoo 19.

**Spec:** `openspec/changes/facturador/` → `proposal.md`, `design.md` (decisiones D1–D10) y `specs/facturador-{configuracion,emision,listado}/spec.md`, `specs/roles-permisos/spec.md`. El plan argumenta desde ahí; leer ambos.

## Restricciones globales

- **Sin commits automáticos.** Donde el plan dice "Checkpoint", mostrar el diff y commitear **solo si el usuario lo pidió** (`CLAUDE.md` del proyecto). Push solo con pedido explícito.
- **No hay framework de tests.** Las verificaciones son scripts con `node:assert/strict` que corren con `node scripts/<archivo>.mts` (Node 22.23 quita los tipos solo). Por eso, en todo archivo que importe un script (`src/lib/afip/**`, `src/lib/facturadorReglas.ts`, `src/lib/facturadorCifrado.ts`):
  - imports relativos **con extensión `.ts`** y sin alias `@/`;
  - **sin `enum`, sin parameter properties** (`constructor(public x)`) ni `namespace`: Node solo quita tipos, no transforma.
- `src/lib/afip/` **no importa** Prisma, Next, React ni Odoo (lo verifica `scripts/afip-check.mts`).
- Odoo solo vía `src/lib/odoo.ts` / `src/lib/odoo*.ts`. La escritura de la nota interna se habilita con `FACTURADOR_ODOO_ESCRITURA=1` (mismo criterio que `TESORERIA_ODOO_ESCRITURA`); sin el flag la nota queda pendiente y se reintenta.
- Permisos en tres capas: `src/proxy.ts`, `withAuth(..., { roles: ["ADMIN"] })` y `Sidebar.tsx`; matriz en `docs/arquitectura.md`.
- UI: Mantine 9 + CSS Modules; **prohibido `style={{}}`** con colores, fuentes, tamaños o radios literales; colores con `var(--cs-error)`, `var(--cs-exito)`, etc.; título con `PageHeader`; breakpoints solo `MQ_MOVIL`/`MQ_TABLET`. Feedback de acciones con `notifications.show` (verde/rojo); `Alert` solo para error de carga o validación dentro de un modal.
- Prisma: modelos en español, `@@map` en snake_case, `creadoPorId`/`creadoEn`/`actualizadoEn` donde aplica; importar desde `prisma/generated/client` vía `@/lib/prisma`.
- Rutas API: errores como `{ error: string }`; params dinámicos de Next 16 son `Promise` (`(await (ctx as { params: Promise<{ id: string }> }).params).id`).
- Valores por defecto del spec: automático **pausado**, **72** horas (rango 0–720), tope **500.000** (un pago de exactamente 500.000 **sí** es facturable), límite **50** emisiones por corrida, reparación de `EN_PROCESO` con más de **10** minutos, aviso de certificado a **30** días.
- Factura C: tipo **11**, concepto **1**, documento **99** número **0**, condición IVA receptor **5**, `MonId PES`, `MonCotiz 1`, `ImpTotal = ImpNeto = monto` (2 decimales), resto de importes en 0, sin bloque `Iva`, `CbteFch` = hoy en Argentina.
- Hora argentina = UTC−3 fijo (Argentina no tiene horario de verano).

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/afip/tipos.ts` | Entorno, credenciales, ticket, `AlmacenTokens`, códigos y URLs |
| `src/lib/afip/errores.ts` | `AfipError { tipo: AUTH \| RED \| RECHAZO \| XML, codigos }` |
| `src/lib/afip/soap.ts` | POST SOAP (https con timeout), parseo, `Fault`, normalización de listas |
| `src/lib/afip/wsaa.ts` | Pedido de login, firma CMS, ticket con reutilización |
| `src/lib/afip/wsfe.ts` | XML de Factura C, interpretación de respuestas, cliente WSFE |
| `src/lib/afip/validar.ts` | CUIT con dígito verificador; certificado + clave PEM |
| `src/lib/afip/index.ts` | `crearClienteAfip(...)` y reexports |
| `src/lib/facturadorCifrado.ts` | AES-256-GCM de la clave privada |
| `src/lib/facturadorReglas.ts` | Lógica pura: estado visible, motivos, plazos, nota, agrupación, totales, mutex, token |
| `src/lib/facturadorTokens.ts` | `AlmacenTokens` sobre Prisma |
| `src/lib/odooFacturador.ts` | Lecturas de Odoo y escritura de la nota interna |
| `src/lib/facturadorConfig.ts` | Carga/guardado de config, DTO de emisores, validación |
| `src/lib/facturadorSync.ts` | Sincronización Odoo → `FacturadorPago` |
| `src/lib/facturadorEmitir.ts` | Emisión, recuperación, nota en Odoo |
| `src/lib/facturadorProceso.ts` | Corrida automática |
| `src/lib/facturadorListado.ts` | Consulta filtrada, paginación, agrupación, totales |
| `src/app/api/config/facturacion/**` | API de configuración (ADMIN) |
| `src/app/api/facturador/**` | Listado, sincronizar, facturar, procesar |
| `src/hooks/useFacturacionConfig.ts`, `src/hooks/useFacturador.ts` | React Query |
| `src/components/facturador/ConfigFacturacion.tsx` (+ `.module.css`) | Pestaña Facturación |
| `src/components/facturador/EmisorModal.tsx` | Alta/edición de emisor |
| `src/app/(app)/facturador/page.tsx` (+ `.module.css`) | Pantalla del Facturador |
| `scripts/afip-check.mts`, `scripts/facturador-check.mts` | Verificaciones con asserts |
| `scripts/afip-homo.mts` | Prueba real contra homologación |

---

## Tarea 0: Preparación y verificaciones previas

**OpenSpec:** 1.1, 1.2, 1.3

Tareas con el usuario, sin código de la app. Bloquean las tareas 3 (homologación), 6 (Odoo) y 10 (nota).

- [ ] **Paso 1: Entorno local del worktree.** El worktree no trae `.env` (está en `.gitignore`). Copiarlo desde el worktree principal y confirmar que `DATABASE_URL` apunta a una MariaDB **local** que esté corriendo (hoy `.env` dice `localhost:3306` y no hay nada levantado):

```bash
cp ../casa-sonia-compras/.env .env
docker run -d --name cs-mariadb -e MARIADB_ROOT_PASSWORD=root -e MARIADB_DATABASE=casa_sonia_compras -p 3306:3306 mariadb:11
pnpm install
pnpm exec prisma migrate deploy
```

Ajustar usuario/clave de `DATABASE_URL` a los del contenedor. Esperado: `migrate deploy` aplica todas las migraciones sin error.

- [ ] **Paso 2 (1.1): Certificado de homologación.** Pedirle al usuario un certificado de **homologación** de ARCA para el servicio `wsfe`, su clave privada, el CUIT y un punto de venta "Web Services". Guardarlos **fuera del repo** (por ejemplo `C:\Users\frbra\afip-homo\cert.pem` y `key.pem`). Verificar que el par firma:

```bash
openssl smime -sign -signer cert.pem -inkey key.pem -outform DER -nodetach -in <(echo prueba) > /dev/null && echo OK
```

Esperado: `OK`.

- [ ] **Paso 3 (1.2): Mapeo método → emisor.** Confirmar con el usuario qué métodos de pago del POS van con cada monotributista (Vale, Maxi, Andre/Clover A, Mili/Clover M) y que cada uno tiene punto de venta Web Services. Registrarlo en `openspec/changes/facturador/design.md`, sección **Context**, como lista `método → emisor (CUIT, PV)`.

- [ ] **Paso 4 (1.3): Escritura de `internal_note`.** **Pedir autorización explícita al usuario antes de escribir en Odoo** (es producción). Con autorización, en una orden `done` de prueba que el usuario indique:

```bash
node -e '
const U=process.env.ODOO_URL+"/json/2", H={"Content-Type":"application/json",Authorization:"Bearer "+process.env.ODOO_API_KEY};
const c=(m,f,b)=>fetch(`${U}/${m}/${f}`,{method:"POST",headers:H,body:JSON.stringify(b)}).then(r=>r.json());
(async()=>{const id=Number(process.argv[1]);
const [o]=await c("pos.order","read",{ids:[id],fields:["internal_note","state"]});console.log("antes",o);
console.log(await c("pos.order","write",{ids:[id],vals:{internal_note:(o.internal_note||"")+"\nPRUEBA FACTURADOR"}}));
const [p]=await c("pos.order","read",{ids:[id],fields:["internal_note"]});console.log("después",p);
console.log(await c("pos.order","write",{ids:[id],vals:{internal_note:o.internal_note||false}}));})()' <ID_ORDEN>
```

(con las variables de `.env` exportadas). Esperado: `write` devuelve `true`, "después" muestra la línea y la última escritura restaura el texto original. Registrar el resultado en `design.md` → **Risks / Trade-offs** (primer riesgo de Odoo). Si falla, **parar** y acordar otro destino con el usuario antes de la Tarea 10.

- [ ] **Paso 5: Checkpoint.** Mostrar el diff de `design.md`.

---

## Tarea 1: Dependencias, tsconfig y base del núcleo (`tipos`, `errores`, `soap`)

**OpenSpec:** 2.1, 2.2, 2.3 (y arranque de 2.6)

**Archivos:**
- Modificar: `package.json` (deps + script `afip:check`), `tsconfig.json`
- Crear: `src/lib/afip/tipos.ts`, `src/lib/afip/errores.ts`, `src/lib/afip/soap.ts`
- Crear (test): `scripts/afip-check.mts`

**Interfaces:**
- Produce:
  - `type Entorno = "HOMOLOGACION" | "PRODUCCION"`
  - `type CredencialesAfip = { cuit: string; certPem: string; keyPem: string; entorno: Entorno }`
  - `type Ticket = { token: string; sign: string; vence: Date }`
  - `interface AlmacenTokens { leer(cuit, servicio, entorno): Promise<Ticket | null>; guardar(cuit, servicio, entorno, ticket): Promise<void> }`
  - `type MensajeAfip = { codigo: string; mensaje: string }`
  - `CBTE_TIPO.FACTURA_C = 11`, `DOC_TIPO.CONSUMIDOR_FINAL = 99`, `CONDICION_IVA.CONSUMIDOR_FINAL = 5`, `CONCEPTO.PRODUCTOS = 1`, `URLS[entorno].{wsaa,wsfe}`
  - `class AfipError extends Error { tipo: "AUTH" | "RED" | "RECHAZO" | "XML"; codigos: MensajeAfip[] }`
  - `postSoap(url: string, accion: string, cuerpo: string): Promise<string>`
  - `cuerpoRespuesta(xml: string): Record<string, any>` (lanza `AfipError` ante `Fault`)
  - `parsearXml(xml: string): Record<string, any>`, `aLista<T>(v): T[]`, `mensajes(nodo, "Err" | "Obs" | "Evt"): MensajeAfip[]`

- [ ] **Paso 1: Dependencias y tsconfig**

```bash
pnpm add node-forge fast-xml-parser
pnpm add -D @types/node-forge
```

En `tsconfig.json`, dentro de `compilerOptions`, agregar `"allowImportingTsExtensions": true,` (válido porque ya tiene `"noEmit": true`). En `package.json` → `scripts` agregar:

```json
"afip:check": "node scripts/afip-check.mts && node scripts/facturador-check.mts",
```

(`scripts/facturador-check.mts` se crea en la Tarea 4; hasta entonces correr `node scripts/afip-check.mts` directo).

- [ ] **Paso 2: Escribir el test que falla** — `scripts/afip-check.mts`:

```ts
// Verificación del núcleo ARCA y del Facturador: node scripts/afip-check.mts
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { AfipError } from "../src/lib/afip/errores.ts";
import { aLista, cuerpoRespuesta, mensajes } from "../src/lib/afip/soap.ts";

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

// ── núcleo sin dependencias de la app ────────────────────────────────────────
for (const f of readdirSync("src/lib/afip")) {
  const src = readFileSync(`src/lib/afip/${f}`, "utf8");
  assert.doesNotMatch(src, /from\s+["'](@\/|@prisma|next|react|\.\.\/odoo|prisma)/, `src/lib/afip/${f} importa algo de la app`);
}

console.log("afip-check OK");
```

- [ ] **Paso 3: Correrlo y ver que falla**

Run: `node scripts/afip-check.mts`
Esperado: FAIL con `ERR_MODULE_NOT_FOUND` (no existen `errores.ts` ni `soap.ts`).

- [ ] **Paso 4: Implementar** `src/lib/afip/tipos.ts`:

```ts
// Tipos y constantes de ARCA. Núcleo reutilizable: sin Prisma, Next ni Odoo.
export type Entorno = "HOMOLOGACION" | "PRODUCCION";

export type CredencialesAfip = { cuit: string; certPem: string; keyPem: string; entorno: Entorno };

export type Ticket = { token: string; sign: string; vence: Date };

/** Dónde guardar el ticket de acceso (TA) de WSAA. Lo implementa quien usa el núcleo. */
export interface AlmacenTokens {
  leer(cuit: string, servicio: string, entorno: Entorno): Promise<Ticket | null>;
  guardar(cuit: string, servicio: string, entorno: Entorno, ticket: Ticket): Promise<void>;
}

export type MensajeAfip = { codigo: string; mensaje: string };

export const CBTE_TIPO = { FACTURA_C: 11 } as const;
export const DOC_TIPO = { CONSUMIDOR_FINAL: 99 } as const;
export const CONDICION_IVA = { CONSUMIDOR_FINAL: 5 } as const;
export const CONCEPTO = { PRODUCTOS: 1 } as const;

/** El entorno sale de las credenciales de cada emisor, nunca de NODE_ENV. */
export const URLS: Record<Entorno, { wsaa: string; wsfe: string }> = {
  HOMOLOGACION: {
    wsaa: "https://wsaahomo.afip.gov.ar/ws/services/LoginCms",
    wsfe: "https://wswhomo.afip.gov.ar/wsfev1/service.asmx",
  },
  PRODUCCION: {
    wsaa: "https://wsaa.afip.gov.ar/ws/services/LoginCms",
    wsfe: "https://servicios1.afip.gov.ar/wsfev1/service.asmx",
  },
};
```

`src/lib/afip/errores.ts`:

```ts
import type { MensajeAfip } from "./tipos.ts";

/**
 * AUTH: credenciales o ticket rechazados. RED: ARCA no respondió (resultado incierto).
 * RECHAZO: ARCA respondió y rechazó. XML: respuesta inesperada (resultado incierto).
 */
export type TipoErrorAfip = "AUTH" | "RED" | "RECHAZO" | "XML";

export class AfipError extends Error {
  tipo: TipoErrorAfip;
  codigos: MensajeAfip[];
  constructor(tipo: TipoErrorAfip, mensaje: string, codigos: MensajeAfip[] = []) {
    super(mensaje);
    this.name = "AfipError";
    this.tipo = tipo;
    this.codigos = codigos;
  }
}

/** "10016: Fecha inválida · 10048: ..." o el mensaje suelto. */
export function textoError(e: unknown): string {
  if (e instanceof AfipError && e.codigos.length) return e.codigos.map((c) => `${c.codigo}: ${c.mensaje}`).join(" · ");
  return e instanceof Error ? e.message : String(e);
}
```

`src/lib/afip/soap.ts`:

```ts
import https from "node:https";
import { XMLParser } from "fast-xml-parser";
import { AfipError } from "./errores.ts";
import type { MensajeAfip } from "./tipos.ts";

const TIMEOUT_MS = 30_000;
// ponytail: los servidores de ARCA negocian claves DH chicas; SECLEVEL=1 evita "dh key too small" en Node 22.
const agente = new https.Agent({ keepAlive: true, ciphers: "DEFAULT@SECLEVEL=1" });

// parseTagValue: false → todo queda como string (CAE, números con ceros a la izquierda).
const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false, trimValues: true });

export function parsearXml(xml: string): Record<string, any> {
  return parser.parse(xml, true) as Record<string, any>;
}

export function aLista<T>(v: T | T[] | null | undefined): T[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

/** Errors/Observaciones/Events de WSFE vienen como objeto suelto o como lista. */
export function mensajes(nodo: any, hijo: "Err" | "Obs" | "Evt"): MensajeAfip[] {
  return aLista<any>(nodo?.[hijo]).map((m) => ({ codigo: String(m.Code), mensaje: String(m.Msg) }));
}

/** POST de un sobre SOAP 1.1. Devuelve el XML crudo aunque el status sea 500 (los Fault vienen así). */
export function postSoap(url: string, accion: string, cuerpo: string): Promise<string> {
  const sobre = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Header/><soapenv:Body>${cuerpo}</soapenv:Body></soapenv:Envelope>`;
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: "POST",
        agent: agente,
        timeout: TIMEOUT_MS,
        headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: accion, "Content-Length": Buffer.byteLength(sobre) },
      },
      (res) => {
        let datos = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => (datos += c));
        res.on("end", () => resolve(datos));
        res.on("error", (e) => reject(new AfipError("RED", `ARCA cortó la respuesta: ${e.message}`)));
      },
    );
    req.on("timeout", () => req.destroy(new Error(`sin respuesta en ${TIMEOUT_MS / 1000}s`)));
    req.on("error", (e) => reject(new AfipError("RED", `ARCA no respondió: ${e.message}`)));
    req.end(sobre);
  });
}

/** Contenido de Body. Lanza AfipError si es un Fault o si el XML no se entiende. */
export function cuerpoRespuesta(xml: string): Record<string, any> {
  let doc: Record<string, any>;
  try {
    doc = parsearXml(xml);
  } catch {
    throw new AfipError("XML", `Respuesta de ARCA ilegible: ${xml.slice(0, 200)}`);
  }
  const body = doc?.Envelope?.Body;
  if (!body) throw new AfipError("XML", `Respuesta de ARCA sin Body: ${xml.slice(0, 200)}`);
  if (body.Fault) {
    const codigo = String(body.Fault.faultcode ?? "").replace(/^.*:/, "");
    const mensaje = String(body.Fault.faultstring ?? "Error de ARCA");
    const tipo = /^(coe|cms)\./.test(codigo) ? "AUTH" : "XML"; // coe.*/cms.* = WSAA rechazó credenciales o ticket
    throw new AfipError(tipo, mensaje, [{ codigo, mensaje }]);
  }
  return body;
}
```

- [ ] **Paso 5: Correrlo y ver que pasa**

Run: `node scripts/afip-check.mts`
Esperado: `afip-check OK`.

- [ ] **Paso 6: Build y lint**

Run: `pnpm lint && pnpm build`
Esperado: sin errores nuevos (hay 6 errores previos de `react-hooks/set-state-in-effect` en otros archivos; no tocarlos).

- [ ] **Paso 7: Checkpoint.** Archivos: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `src/lib/afip/{tipos,errores,soap}.ts`, `scripts/afip-check.mts`. Mensaje sugerido: `feat(afip): núcleo SOAP y errores de ARCA`.

---

## Tarea 2: WSAA (firma CMS y ticket)

**OpenSpec:** 2.4

**Archivos:**
- Crear: `src/lib/afip/wsaa.ts`
- Modificar (test): `scripts/afip-check.mts`

**Interfaces:**
- Consume: `postSoap`, `cuerpoRespuesta`, `parsearXml` (Tarea 1); `AfipError`; `URLS`, `CredencialesAfip`, `AlmacenTokens`, `Ticket`.
- Produce:
  - `pedidoLogin(servicio: string, ahora?: Date): string`
  - `firmarCms(xml: string, certPem: string, keyPem: string): string` (base64 DER)
  - `obtenerTicket(cred: CredencialesAfip, servicio: string, almacen: AlmacenTokens, ahora?: Date): Promise<Ticket>`

- [ ] **Paso 1: Test que falla.** Agregar a `scripts/afip-check.mts`, antes del `console.log` final (y el import arriba de todo):

```ts
import forge from "node-forge";
import { firmarCms, obtenerTicket, pedidoLogin } from "../src/lib/afip/wsaa.ts";

// Par de prueba autofirmado (1024 bits alcanza para el test).
function parDePrueba(diasValidez = 365) {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 86_400_000);
  cert.validity.notAfter = new Date(Date.now() + diasValidez * 86_400_000);
  const attrs = [{ name: "commonName", value: "prueba" }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return { certPem: forge.pki.certificateToPem(cert), keyPem: forge.pki.privateKeyToPem(keys.privateKey), keys };
}
const par = parDePrueba();

// ── wsaa: pedido de login con ±10 min de la hora del servidor ────────────────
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
```

- [ ] **Paso 2: Correr y ver que falla**

Run: `node scripts/afip-check.mts`
Esperado: FAIL con `ERR_MODULE_NOT_FOUND` para `wsaa.ts`.

- [ ] **Paso 3: Implementar** `src/lib/afip/wsaa.ts`:

```ts
import forge from "node-forge";
import { AfipError } from "./errores.ts";
import { cuerpoRespuesta, parsearXml, postSoap } from "./soap.ts";
import { URLS, type AlmacenTokens, type CredencialesAfip, type Ticket } from "./tipos.ts";

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

/** TRA con la hora del servidor ±10 min: tolera desfase sin depender de NTP. */
export function pedidoLogin(servicio: string, ahora = new Date()): string {
  const t = ahora.getTime();
  return (
    `<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header>` +
    `<uniqueId>${Math.floor(t / 1000)}</uniqueId>` +
    `<generationTime>${iso(new Date(t - 600_000))}</generationTime>` +
    `<expirationTime>${iso(new Date(t + 600_000))}</expirationTime>` +
    `</header><service>${servicio}</service></loginTicketRequest>`
  );
}

/** CMS (PKCS#7 SignedData) con SHA-256, contenido incluido, en base64. */
export function firmarCms(xml: string, certPem: string, keyPem: string): string {
  const cert = forge.pki.certificateFromPem(certPem);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(xml, "utf8");
  p7.addCertificate(cert);
  p7.addSigner({
    key: forge.pki.privateKeyFromPem(keyPem),
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date() as unknown as string },
    ],
  });
  p7.sign();
  return forge.util.encode64(forge.asn1.toDer(p7.toAsn1()).getBytes());
}

/** Ticket vigente del almacén o uno nuevo de WSAA (se guarda antes de devolverlo). */
export async function obtenerTicket(cred: CredencialesAfip, servicio: string, almacen: AlmacenTokens, ahora = new Date()): Promise<Ticket> {
  const guardado = await almacen.leer(cred.cuit, servicio, cred.entorno);
  if (guardado && guardado.vence.getTime() - ahora.getTime() > 60_000) return guardado;

  const cms = firmarCms(pedidoLogin(servicio, ahora), cred.certPem, cred.keyPem);
  const xml = await postSoap(
    URLS[cred.entorno].wsaa,
    "urn:LoginCms",
    `<wsaa:loginCms xmlns:wsaa="http://wsaa.afip.gov.ar/ws/services/LoginCms"><wsaa:in0>${cms}</wsaa:in0></wsaa:loginCms>`,
  );
  let body: Record<string, any>;
  try {
    body = cuerpoRespuesta(xml);
  } catch (e) {
    if (e instanceof AfipError && e.codigos[0]?.codigo === "coe.alreadyAuthenticated") {
      throw new AfipError(
        "AUTH",
        "ARCA ya entregó un ticket vigente para este CUIT que la app no tiene guardado. Hay que esperar a que venza (como máximo 12 horas).",
        e.codigos,
      );
    }
    throw e;
  }
  const ret = body?.loginCmsResponse?.loginCmsReturn;
  if (!ret) throw new AfipError("XML", "WSAA no devolvió loginCmsReturn");
  const tr = parsearXml(String(ret))?.loginTicketResponse;
  if (!tr?.credentials?.token) throw new AfipError("XML", "WSAA devolvió un ticket sin credenciales");
  const ticket: Ticket = { token: String(tr.credentials.token), sign: String(tr.credentials.sign), vence: new Date(String(tr.header.expirationTime)) };
  await almacen.guardar(cred.cuit, servicio, cred.entorno, ticket);
  return ticket;
}
```

- [ ] **Paso 4: Correr y ver que pasa**

Run: `node scripts/afip-check.mts`
Esperado: `afip-check OK`.

- [ ] **Paso 5: Checkpoint.** `feat(afip): login WSAA con firma CMS`.

---

## Tarea 3: WSFE, `crearClienteAfip` y prueba en homologación

**OpenSpec:** 2.5 (y 2.6 completo con la Tarea 4)

**Archivos:**
- Crear: `src/lib/afip/wsfe.ts`, `src/lib/afip/index.ts`, `scripts/afip-homo.mts`
- Modificar (test): `scripts/afip-check.mts`

**Interfaces:**
- Consume: `obtenerTicket` (Tarea 2); `postSoap`, `cuerpoRespuesta`, `mensajes`, `aLista` (Tarea 1).
- Produce:
  - `type DatosFacturaC = { ptoVta: number; numero: number; monto: number; fecha: string /* YYYYMMDD */ }`
  - `type ResultadoCae = { numero: number; cae: string; caeVence: Date; fecha: string; observaciones: MensajeAfip[] }`
  - `type ComprobanteConsultado = { numero: number; cae: string; caeVence: Date; fecha: string; importe: number; docTipo: number }`
  - `fechaAR(d?: Date): string` → `"20261209"`
  - `xmlFacturaC(d: DatosFacturaC): string`
  - `interpretarCae(r: any): ResultadoCae` (lanza `AfipError("RECHAZO")`)
  - `interpretarConsulta(r: any): ComprobanteConsultado | null` (`null` si error 602)
  - `type ClienteAfip = { ultimoAutorizado(ptoVta: number, tipo: number): Promise<number>; solicitarCae(d: DatosFacturaC): Promise<ResultadoCae>; consultarComprobante(tipo: number, ptoVta: number, numero: number): Promise<ComprobanteConsultado | null> }`
  - `crearClienteAfip(opts: CredencialesAfip & { almacenTokens: AlmacenTokens }): ClienteAfip` (en `index.ts`, que además reexporta todo lo público del núcleo)

- [ ] **Paso 1: Test que falla.** Agregar a `scripts/afip-check.mts` (import arriba):

```ts
import { fechaAR, interpretarCae, interpretarConsulta, xmlFacturaC } from "../src/lib/afip/wsfe.ts";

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
```

- [ ] **Paso 2: Correr y ver que falla**

Run: `node scripts/afip-check.mts`
Esperado: FAIL con `ERR_MODULE_NOT_FOUND` para `wsfe.ts`.

- [ ] **Paso 3: Implementar** `src/lib/afip/wsfe.ts`:

```ts
import { AfipError } from "./errores.ts";
import { aLista, cuerpoRespuesta, mensajes, postSoap } from "./soap.ts";
import { obtenerTicket } from "./wsaa.ts";
import { CBTE_TIPO, CONCEPTO, CONDICION_IVA, DOC_TIPO, URLS, type AlmacenTokens, type CredencialesAfip, type MensajeAfip } from "./tipos.ts";

export type DatosFacturaC = { ptoVta: number; numero: number; monto: number; fecha: string };
export type ResultadoCae = { numero: number; cae: string; caeVence: Date; fecha: string; observaciones: MensajeAfip[] };
export type ComprobanteConsultado = { numero: number; cae: string; caeVence: Date; fecha: string; importe: number; docTipo: number };

export type ClienteAfip = {
  ultimoAutorizado(ptoVta: number, tipo: number): Promise<number>;
  solicitarCae(d: DatosFacturaC): Promise<ResultadoCae>;
  consultarComprobante(tipo: number, ptoVta: number, numero: number): Promise<ComprobanteConsultado | null>;
};

/** YYYYMMDD en hora argentina. */
export function fechaAR(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d).replaceAll("-", "");
}

/** "20261219" → medianoche argentina de ese día. */
const deFechaAfip = (s: string) => new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T03:00:00.000Z`);

/** FeCAEReq de una Factura C a consumidor final. El orden de los elementos sigue el XSD. */
export function xmlFacturaC({ ptoVta, numero, monto, fecha }: DatosFacturaC): string {
  const redondeado = Math.round(monto * 100) / 100;
  if (!(redondeado > 0)) throw new Error("El importe de la factura debe ser mayor a cero");
  const imp = redondeado.toFixed(2);
  const t = (k: string, v: string | number) => `<ar:${k}>${v}</ar:${k}>`;
  return (
    `<ar:FeCAEReq><ar:FeCabReq>${t("CantReg", 1)}${t("PtoVta", ptoVta)}${t("CbteTipo", CBTE_TIPO.FACTURA_C)}</ar:FeCabReq>` +
    `<ar:FeDetReq><ar:FECAEDetRequest>` +
    t("Concepto", CONCEPTO.PRODUCTOS) + t("DocTipo", DOC_TIPO.CONSUMIDOR_FINAL) + t("DocNro", 0) +
    t("CbteDesde", numero) + t("CbteHasta", numero) + t("CbteFch", fecha) +
    t("ImpTotal", imp) + t("ImpTotConc", 0) + t("ImpNeto", imp) + t("ImpOpEx", 0) + t("ImpTrib", 0) + t("ImpIVA", 0) +
    t("MonId", "PES") + t("MonCotiz", 1) + t("CondicionIVAReceptorId", CONDICION_IVA.CONSUMIDOR_FINAL) +
    `</ar:FECAEDetRequest></ar:FeDetReq></ar:FeCAEReq>`
  );
}

function siHayErrores(r: any) {
  const errs = mensajes(r?.Errors, "Err");
  if (errs.length) throw new AfipError("RECHAZO", errs.map((e) => `${e.codigo}: ${e.mensaje}`).join(" · "), errs);
}

export function interpretarCae(r: any): ResultadoCae {
  siHayErrores(r);
  const det = aLista<any>(r?.FeDetResp?.FECAEDetResponse)[0];
  if (!det) throw new AfipError("XML", "FECAESolicitar sin detalle");
  const obs = mensajes(det.Observaciones, "Obs");
  if (det.Resultado !== "A" || !det.CAE) {
    throw new AfipError("RECHAZO", obs.map((o) => `${o.codigo}: ${o.mensaje}`).join(" · ") || "ARCA rechazó la factura", obs);
  }
  return { numero: Number(det.CbteDesde), cae: String(det.CAE), caeVence: deFechaAfip(String(det.CAEFchVto)), fecha: String(det.CbteFch), observaciones: obs };
}

export function interpretarConsulta(r: any): ComprobanteConsultado | null {
  if (mensajes(r?.Errors, "Err").some((e) => e.codigo === "602")) return null; // no existe
  siHayErrores(r);
  const g = r?.ResultGet;
  if (!g) throw new AfipError("XML", "FECompConsultar sin ResultGet");
  return {
    numero: Number(g.CbteDesde),
    cae: String(g.CodAutorizacion),
    caeVence: deFechaAfip(String(g.FchVto)),
    fecha: String(g.CbteFch),
    importe: Number(g.ImpTotal),
    docTipo: Number(g.DocTipo),
  };
}

export function crearClienteWsfe(cred: CredencialesAfip, almacen: AlmacenTokens): ClienteAfip {
  async function llamar(metodo: string, interior: string): Promise<any> {
    const tk = await obtenerTicket(cred, "wsfe", almacen);
    const auth = `<ar:Auth><ar:Token>${tk.token}</ar:Token><ar:Sign>${tk.sign}</ar:Sign><ar:Cuit>${cred.cuit}</ar:Cuit></ar:Auth>`;
    const xml = await postSoap(
      URLS[cred.entorno].wsfe,
      `http://ar.gov.afip.dif.FEV1/${metodo}`,
      `<ar:${metodo} xmlns:ar="http://ar.gov.afip.dif.FEV1/">${auth}${interior}</ar:${metodo}>`,
    );
    const r = cuerpoRespuesta(xml)?.[`${metodo}Response`]?.[`${metodo}Result`];
    if (!r) throw new AfipError("XML", `${metodo}: respuesta sin resultado`);
    return r;
  }

  return {
    async ultimoAutorizado(ptoVta, tipo) {
      const r = await llamar("FECompUltimoAutorizado", `<ar:PtoVta>${ptoVta}</ar:PtoVta><ar:CbteTipo>${tipo}</ar:CbteTipo>`);
      siHayErrores(r);
      return Number(r.CbteNro);
    },
    async solicitarCae(d) {
      return interpretarCae(await llamar("FECAESolicitar", xmlFacturaC(d)));
    },
    async consultarComprobante(tipo, ptoVta, numero) {
      const r = await llamar(
        "FECompConsultar",
        `<ar:FeCompConsReq><ar:CbteTipo>${tipo}</ar:CbteTipo><ar:CbteNro>${numero}</ar:CbteNro><ar:PtoVta>${ptoVta}</ar:PtoVta></ar:FeCompConsReq>`,
      );
      return interpretarConsulta(r);
    },
  };
}
```

`src/lib/afip/index.ts`:

```ts
// Núcleo ARCA reutilizable. Uso:
//   const afip = crearClienteAfip({ cuit, certPem, keyPem, entorno: "HOMOLOGACION", almacenTokens });
//   const n = await afip.ultimoAutorizado(ptoVta, CBTE_TIPO.FACTURA_C);
//   const r = await afip.solicitarCae({ ptoVta, numero: n + 1, monto, fecha: fechaAR() });
import { crearClienteWsfe, type ClienteAfip } from "./wsfe.ts";
import type { AlmacenTokens, CredencialesAfip } from "./tipos.ts";

export function crearClienteAfip({ almacenTokens, ...cred }: CredencialesAfip & { almacenTokens: AlmacenTokens }): ClienteAfip {
  return crearClienteWsfe(cred, almacenTokens);
}

export * from "./tipos.ts";
export { AfipError, textoError, type TipoErrorAfip } from "./errores.ts";
export { fechaAR, type ClienteAfip, type ComprobanteConsultado, type DatosFacturaC, type ResultadoCae } from "./wsfe.ts";
```

(`validar.ts` se suma al reexport en la Tarea 4.)

- [ ] **Paso 4: Correr y ver que pasa**

Run: `node scripts/afip-check.mts`
Esperado: `afip-check OK`.

- [ ] **Paso 5: Script de homologación** — `scripts/afip-homo.mts`:

```ts
// Prueba real contra ARCA homologación. Emite una Factura C de $1 (válida solo en homologación).
// AFIP_HOMO_CUIT=... AFIP_HOMO_PTOVTA=... AFIP_HOMO_CERT=ruta.pem AFIP_HOMO_KEY=ruta.key node scripts/afip-homo.mts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearClienteAfip, CBTE_TIPO, fechaAR, type Ticket } from "../src/lib/afip/index.ts";

const env = (k: string) => process.env[k] ?? (() => { throw new Error(`Falta ${k}`); })();
const tickets = new Map<string, Ticket>();
const afip = crearClienteAfip({
  cuit: env("AFIP_HOMO_CUIT"),
  certPem: readFileSync(env("AFIP_HOMO_CERT"), "utf8"),
  keyPem: readFileSync(env("AFIP_HOMO_KEY"), "utf8"),
  entorno: "HOMOLOGACION",
  almacenTokens: { leer: async (c, s) => tickets.get(`${c}${s}`) ?? null, guardar: async (c, s, _e, t) => void tickets.set(`${c}${s}`, t) },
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
```

- [ ] **Paso 6: Correr contra homologación** (requiere Tarea 0 paso 2)

Run: `AFIP_HOMO_CUIT=<cuit> AFIP_HOMO_PTOVTA=<pv> AFIP_HOMO_CERT=<ruta> AFIP_HOMO_KEY=<ruta> node scripts/afip-homo.mts`
Esperado: imprime último autorizado, el CAE y `afip-homo OK`. Si falla con `dh key too small`, el agente con `SECLEVEL=1` no se está usando: revisar `soap.ts`. Si falla con un código de ARCA (por ejemplo, un campo nuevo obligatorio), ajustar `xmlFacturaC` y su test.

- [ ] **Paso 7: Checkpoint.** `feat(afip): cliente WSFE y Factura C`.

---

## Tarea 4: Validación de emisor, cifrado y reglas puras del Facturador

**OpenSpec:** 2.6 (cierre), 3.2 (cifrado), 3.3

**Archivos:**
- Crear: `src/lib/afip/validar.ts`, `src/lib/facturadorCifrado.ts`, `src/lib/facturadorReglas.ts`, `scripts/facturador-check.mts`
- Modificar: `src/lib/afip/index.ts` (reexport), `scripts/afip-check.mts`

**Interfaces:**
- Produce (`validar.ts`): `cuitValido(cuit: string): boolean`; `validarCertificado(certPem: string, keyPem: string): { vence: Date }` (lanza `Error` con mensaje para el usuario).
- Produce (`facturadorCifrado.ts`): `cifrar(texto: string, clave?: Buffer): string`; `descifrar(guardado: string, clave?: Buffer): string`.
- Produce (`facturadorReglas.ts`):
  - `type EstadoGuardado = "PENDIENTE" | "EN_PROCESO" | "EMITIDA" | "ERROR"`
  - `type EstadoVisible = EstadoGuardado | "SUPERA_TOPE"`
  - `estadoVisible(estado: EstadoGuardado, monto: number, tope: number): EstadoVisible`
  - `motivoNoFacturable(estado: EstadoVisible, emisorActivo: boolean | null): string | null` (`null` = facturable; `emisorActivo === null` = método sin emisor)
  - `numeroCompleto(ptoVta: number, numero: number): string` → `"0003-00000125"`
  - `lineaNota(d: { ptoVta: number; numero: number; cae: string; monto: number }): string`
  - `inicioDiaAR(fecha: string /* YYYY-MM-DD */): Date`, `diaAR(d: Date): string /* YYYY-MM-DD */`
  - `type Vista = "dia" | "mes" | "anio"`
  - `type FilaTotal = { monto: number; estado: EstadoVisible; fechaPago: Date }`
  - `type Periodo = { periodo: string; cantidad: number; emitido: number; noEmitido: number; superaTope: number }`
  - `agrupar(filas: FilaTotal[], vista: "mes" | "anio"): Periodo[]` (más reciente primero)
  - `type Totales = { cantidad: number; monto: number; emitido: { cantidad: number; monto: number }; pendiente: { cantidad: number; monto: number }; superaTope: { cantidad: number; monto: number } }`
  - `totales(filas: FilaTotal[]): Totales` (`pendiente` incluye PENDIENTE, ERROR y EN_PROCESO)
  - `conMutex<T>(clave: string, fn: () => Promise<T>): Promise<T>`
  - `tokenIgual(dado: string, esperado: string): boolean`

- [ ] **Paso 1: Tests que fallan.** Agregar a `scripts/afip-check.mts` (import arriba; usa `parDePrueba` de la Tarea 2):

```ts
import { cuitValido, validarCertificado } from "../src/lib/afip/validar.ts";

// ── validar: CUIT ────────────────────────────────────────────────────────────
assert.equal(cuitValido("33693450239"), true, "CUIT de AFIP");
assert.equal(cuitValido("20123456786"), true);
assert.equal(cuitValido("20-12345678-6"), false, "sin guiones: el formulario los quita antes");
assert.equal(cuitValido("33693450238"), false, "dígito verificador");
assert.equal(cuitValido("2012345678"), false, "10 dígitos");

// ── validar: certificado y clave ─────────────────────────────────────────────
const info = validarCertificado(par.certPem, par.keyPem);
assert.ok(info.vence.getTime() > Date.now());
const otro = parDePrueba();
assert.throws(() => validarCertificado(par.certPem, otro.keyPem), /no corresponde/);
assert.throws(() => validarCertificado("basura", par.keyPem), /certificado/i);
assert.throws(() => validarCertificado(par.certPem, "basura"), /clave/i);
```

Crear `scripts/facturador-check.mts`:

```ts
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
```

- [ ] **Paso 2: Correr y ver que fallan**

Run: `pnpm afip:check`
Esperado: FAIL con `ERR_MODULE_NOT_FOUND` para `validar.ts`.

- [ ] **Paso 3: Implementar** `src/lib/afip/validar.ts`:

```ts
import forge from "node-forge";

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** 11 dígitos sin guiones y dígito verificador correcto. */
export function cuitValido(cuit: string): boolean {
  if (!/^\d{11}$/.test(cuit)) return false;
  const suma = PESOS.reduce((s, p, i) => s + p * Number(cuit[i]), 0);
  const r = 11 - (suma % 11);
  const dv = r === 11 ? 0 : r === 10 ? 9 : r;
  return dv === Number(cuit[10]);
}

/** Verifica que ambos PEM se lean y que la clave sea la del certificado. Devuelve el vencimiento. */
export function validarCertificado(certPem: string, keyPem: string): { vence: Date } {
  let cert: forge.pki.Certificate;
  let key: forge.pki.rsa.PrivateKey;
  try {
    cert = forge.pki.certificateFromPem(certPem);
  } catch {
    throw new Error("El certificado no es un PEM válido");
  }
  try {
    key = forge.pki.privateKeyFromPem(keyPem) as forge.pki.rsa.PrivateKey;
  } catch {
    throw new Error("La clave privada no es un PEM válido");
  }
  const pub = cert.publicKey as forge.pki.rsa.PublicKey;
  if (!pub.n || pub.n.compareTo(key.n) !== 0) throw new Error("La clave privada no corresponde al certificado");
  return { vence: cert.validity.notAfter };
}
```

Sumar al final de `src/lib/afip/index.ts`:

```ts
export { cuitValido, validarCertificado } from "./validar.ts";
```

`src/lib/facturadorCifrado.ts`:

```ts
// Cifrado de las claves privadas de los emisores: AES-256-GCM, guardado como "iv:tag:cifrado" en base64.
import crypto from "node:crypto";

function claveDe(k?: Buffer): Buffer {
  const b = k ?? Buffer.from(process.env.FACTURADOR_CLAVE_CIFRADO ?? "", "base64");
  if (b.length !== 32) throw new Error("FACTURADOR_CLAVE_CIFRADO debe ser de 32 bytes en base64");
  return b;
}

export function cifrar(texto: string, clave?: Buffer): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", claveDe(clave), iv);
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), datos].map((b) => b.toString("base64")).join(":");
}

export function descifrar(guardado: string, clave?: Buffer): string {
  const [iv, tag, datos] = guardado.split(":").map((s) => Buffer.from(s, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", claveDe(clave), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(datos), d.final()]).toString("utf8");
}
```

`src/lib/facturadorReglas.ts`:

```ts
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
```

- [ ] **Paso 4: Correr y ver que pasan**

Run: `pnpm afip:check`
Esperado: `afip-check OK` y `facturador-check OK`.

- [ ] **Paso 5: Checkpoint.** `feat(facturador): validación de emisor, cifrado y reglas`.

---

## Tarea 5: Modelos Prisma, migración, almacén de tokens y variables

**OpenSpec:** 3.1, 3.2 (tokens y variables)

**Archivos:**
- Modificar: `prisma/schema.prisma`, `.env.example`, `docker-compose.vps.yml`, `.env` (local, no versionado)
- Crear: `prisma/migrations/<fecha>_facturador/migration.sql` (lo genera Prisma), `src/lib/facturadorTokens.ts`

**Interfaces:**
- Produce: modelos `prisma.facturadorEmisor`, `prisma.facturadorMetodo`, `prisma.facturadorConfig`, `prisma.facturadorPago`, `prisma.afipToken`; enums `FacturadorEntorno`, `FacturadorEstado`; `almacenTokensPrisma: AlmacenTokens`.

- [ ] **Paso 1: Schema.** Agregar al final de `prisma/schema.prisma`:

```prisma
// ─── Facturador (Factura C de monotributistas ante ARCA) ─────────────────────

enum FacturadorEntorno {
  HOMOLOGACION
  PRODUCCION
}

enum FacturadorEstado {
  PENDIENTE
  EN_PROCESO
  EMITIDA
  ERROR
}

model FacturadorEmisor {
  id            Int                @id @default(autoincrement())
  cuit          String             @unique @db.VarChar(11)
  razonSocial   String             @map("razon_social") @db.VarChar(120)
  puntoVenta    Int                @map("punto_venta")
  entorno       FacturadorEntorno  @default(HOMOLOGACION)
  certPem       String             @map("cert_pem") @db.Text
  claveCifrada  String             @map("clave_cifrada") @db.Text
  certVence     DateTime           @map("cert_vence")
  activo        Boolean            @default(true)
  metodos       FacturadorMetodo[]
  pagos         FacturadorPago[]
  creadoPorId   Int                @map("creado_por_id")
  creadoPor     Employee           @relation("FacturadorEmisorCreador", fields: [creadoPorId], references: [id])
  creadoEn      DateTime           @default(now()) @map("creado_en")
  actualizadoEn DateTime           @updatedAt @map("actualizado_en")

  @@map("facturador_emisores")
}

// Solo existen filas para métodos asociados; desasociar borra la fila.
model FacturadorMetodo {
  id            Int              @id @default(autoincrement())
  odooMetodoId  Int              @unique @map("odoo_metodo_id")
  nombre        String           @db.VarChar(150)
  cajaNombre    String           @map("caja_nombre") @db.VarChar(150)
  emisorId      Int              @map("emisor_id")
  emisor        FacturadorEmisor @relation(fields: [emisorId], references: [id])
  creadoPorId   Int              @map("creado_por_id")
  creadoPor     Employee         @relation("FacturadorMetodoCreador", fields: [creadoPorId], references: [id])
  creadoEn      DateTime         @default(now()) @map("creado_en")
  actualizadoEn DateTime         @updatedAt @map("actualizado_en")

  @@map("facturador_metodos")
}

model FacturadorConfig {
  id            Int       @id @default(1)
  activo        Boolean   @default(false)
  horasEspera   Int       @default(72) @map("horas_espera")
  tope          Decimal   @default(500000) @db.Decimal(14, 2)
  fechaInicio   DateTime? @map("fecha_inicio")
  creadoPorId   Int       @map("creado_por_id")
  creadoPor     Employee  @relation("FacturadorConfigCreador", fields: [creadoPorId], references: [id])
  creadoEn      DateTime  @default(now()) @map("creado_en")
  actualizadoEn DateTime  @updatedAt @map("actualizado_en")

  @@map("facturador_config")
}

// Copia local de cada pos.payment facturable + su comprobante (1:1).
model FacturadorPago {
  id                Int               @id @default(autoincrement())
  odooPagoId        Int               @unique @map("odoo_pago_id")
  odooOrdenId       Int               @map("odoo_orden_id")
  ordenNombre       String            @map("orden_nombre") @db.VarChar(64)
  odooMetodoId      Int               @map("odoo_metodo_id")
  metodoNombre      String            @map("metodo_nombre") @db.VarChar(150)
  cajaNombre        String            @map("caja_nombre") @db.VarChar(150)
  cliente           String            @default("") @db.VarChar(150)
  monto             Decimal           @db.Decimal(14, 2)
  fechaPago         DateTime          @map("fecha_pago")
  estado            FacturadorEstado  @default(PENDIENTE)
  errorMensaje      String?           @map("error_mensaje") @db.Text
  emisorId          Int?              @map("emisor_id")
  emisor            FacturadorEmisor? @relation(fields: [emisorId], references: [id])
  ptoVta            Int?              @map("pto_vta")
  cbteNroIntento    Int?              @map("cbte_nro_intento")
  cbteNro           Int?              @map("cbte_nro")
  cae               String?           @db.VarChar(20)
  caeVence          DateTime?         @map("cae_vence")
  fechaCbte         String?           @map("fecha_cbte") @db.VarChar(8)
  emitidoPorId      Int?              @map("emitido_por_id")
  emitidoPor        Employee?         @relation("FacturadorPagoEmitidoPor", fields: [emitidoPorId], references: [id])
  emitidoEn         DateTime?         @map("emitido_en")
  notaOdooPendiente Boolean           @default(false) @map("nota_odoo_pendiente")
  creadoEn          DateTime          @default(now()) @map("creado_en")
  actualizadoEn     DateTime          @updatedAt @map("actualizado_en")

  @@index([estado, fechaPago])
  @@index([odooMetodoId])
  @@map("facturador_pagos")
}

model AfipToken {
  id            Int               @id @default(autoincrement())
  cuit          String            @db.VarChar(11)
  servicio      String            @db.VarChar(20)
  entorno       FacturadorEntorno
  token         String            @db.Text
  sign          String            @db.Text
  vence         DateTime
  actualizadoEn DateTime          @updatedAt @map("actualizado_en")

  @@unique([cuit, servicio, entorno])
  @@map("afip_tokens")
}
```

En `model Employee`, después de `fuentesSubidas`, agregar:

```prisma
  facturadorEmisoresCreados       FacturadorEmisor[]   @relation("FacturadorEmisorCreador")
  facturadorMetodosCreados        FacturadorMetodo[]   @relation("FacturadorMetodoCreador")
  facturadorConfigCreada          FacturadorConfig[]   @relation("FacturadorConfigCreador")
  facturadorPagosEmitidos         FacturadorPago[]     @relation("FacturadorPagoEmitidoPor")
```

- [ ] **Paso 2: Migrar**

Run: `pnpm db:migrate --name facturador && pnpm db:generate`
Esperado: crea `prisma/migrations/<timestamp>_facturador/migration.sql` con las 5 tablas y aplica sin error. Abrir el SQL y confirmar que **solo** crea tablas/índices/FKs nuevos (ningún `ALTER` sobre tablas existentes salvo FKs hacia `employees`).

- [ ] **Paso 3: Almacén de tokens** — `src/lib/facturadorTokens.ts`:

```ts
import { prisma } from "@/lib/prisma";
import type { AlmacenTokens } from "@/lib/afip";

/** Tickets de WSAA por (CUIT, servicio, entorno). Se guarda antes de usarse: perderlo bloquea el login hasta 12 h. */
export const almacenTokensPrisma: AlmacenTokens = {
  async leer(cuit, servicio, entorno) {
    const t = await prisma.afipToken.findUnique({ where: { cuit_servicio_entorno: { cuit, servicio, entorno } } });
    return t && { token: t.token, sign: t.sign, vence: t.vence };
  },
  async guardar(cuit, servicio, entorno, { token, sign, vence }) {
    await prisma.afipToken.upsert({
      where: { cuit_servicio_entorno: { cuit, servicio, entorno } },
      create: { cuit, servicio, entorno, token, sign, vence },
      update: { token, sign, vence },
    });
  },
};
```

- [ ] **Paso 4: Variables.** Al final de `.env.example`:

```bash
# Facturador (ARCA): clave para cifrar las claves privadas de los emisores (32 bytes en base64).
# Generar con: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# Cambiarla deja ilegibles las claves guardadas: habría que volver a cargarlas.
FACTURADOR_CLAVE_CIFRADO=
# Token del endpoint del proceso automático (lo usa el crontab del VPS)
FACTURADOR_CRON_TOKEN=
# Habilita escribir la constancia de la factura en la nota interna de la orden del POS
FACTURADOR_ODOO_ESCRITURA=0
```

En `docker-compose.vps.yml`, bajo `environment:` después de `GOOGLE_DRIVE_ROOT_FOLDER_ID: ""`:

```yaml
      FACTURADOR_CLAVE_CIFRADO: ""
      FACTURADOR_CRON_TOKEN: ""
      FACTURADOR_ODOO_ESCRITURA: "0"
```

En el `.env` local, generar y cargar `FACTURADOR_CLAVE_CIFRADO` y `FACTURADOR_CRON_TOKEN` (cualquier cadena larga aleatoria); dejar `FACTURADOR_ODOO_ESCRITURA=0` hasta la Tarea 13.

- [ ] **Paso 5: Verificar**

Run: `pnpm build`
Esperado: compila. Run: `pnpm db:studio` y confirmar que aparecen las tablas `facturador_*` y `afip_tokens` vacías.

- [ ] **Paso 6: Checkpoint.** `feat(facturador): modelos y migración`.

---

## Tarea 6: Lectura y escritura en Odoo

**OpenSpec:** 3.4

**Archivos:**
- Crear: `src/lib/odooFacturador.ts`

**Interfaces:**
- Consume: `odoo` de `src/lib/odoo.ts` (`fetchAll`, `search`, `read`, `write`).
- Produce:
  - `type MetodoPos = { id: number; nombre: string; cajas: string }`
  - `metodosPos(): Promise<MetodoPos[]>`
  - `idsPagosFacturables(metodoIds: number[], desde: Date): Promise<number[]>`
  - `type PagoOdoo = { odooPagoId: number; odooOrdenId: number; ordenNombre: string; odooMetodoId: number; metodoNombre: string; cajaNombre: string; cliente: string; monto: number; fechaPago: Date }`
  - `leerPagos(ids: number[]): Promise<PagoOdoo[]>`
  - `agregarNotaOrden(ordenId: number, linea: string): Promise<void>`

- [ ] **Paso 1: Implementar** `src/lib/odooFacturador.ts`:

```ts
// Facturador ↔ Odoo: métodos de pago del POS, pagos facturables y constancia en la nota interna.
import { odoo } from "@/lib/odoo";

type M2O = [number, string] | false;
const m2oId = (v: M2O) => (v ? v[0] : 0);
const m2oNombre = (v: M2O) => (v ? v[1] : "");

/** Odoo guarda fechas en UTC como "YYYY-MM-DD HH:MM:SS". */
const aOdoo = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
const deOdoo = (s: string) => new Date(`${s.replace(" ", "T")}Z`);

export type MetodoPos = { id: number; nombre: string; cajas: string };

export async function metodosPos(): Promise<MetodoPos[]> {
  const [metodos, cajas] = await Promise.all([
    odoo.fetchAll<{ id: number; name: string; config_ids: number[] }>("pos.payment.method", [["active", "=", true]], ["name", "config_ids"]),
    odoo.fetchAll<{ id: number; name: string }>("pos.config", [], ["name"]),
  ]);
  const nombre = new Map(cajas.map((c) => [c.id, c.name]));
  return metodos.map((m) => ({ id: m.id, nombre: m.name, cajas: m.config_ids.map((id) => nombre.get(id) ?? "").filter(Boolean).join(", ") }));
}

/** Ids de pos.payment facturables: método asociado, monto > 0, no cambio, desde la fecha de inicio. */
export async function idsPagosFacturables(metodoIds: number[], desde: Date): Promise<number[]> {
  if (!metodoIds.length) return [];
  return odoo.search("pos.payment", [
    ["payment_method_id", "in", metodoIds],
    ["amount", ">", 0],
    ["is_change", "=", false],
    ["payment_date", ">=", aOdoo(desde)],
  ]) as Promise<number[]>;
}

export type PagoOdoo = {
  odooPagoId: number; odooOrdenId: number; ordenNombre: string; odooMetodoId: number; metodoNombre: string;
  cajaNombre: string; cliente: string; monto: number; fechaPago: Date;
};

const LOTE = 200;

export async function leerPagos(ids: number[]): Promise<PagoOdoo[]> {
  const out: PagoOdoo[] = [];
  for (let i = 0; i < ids.length; i += LOTE) {
    const pagos = (await odoo.read("pos.payment", ids.slice(i, i + LOTE), ["payment_date", "amount", "payment_method_id", "pos_order_id"])) as {
      id: number; payment_date: string; amount: number; payment_method_id: M2O; pos_order_id: M2O;
    }[];
    const ordenIds = [...new Set(pagos.map((p) => m2oId(p.pos_order_id)).filter(Boolean))];
    const ordenes = (await odoo.read("pos.order", ordenIds, ["name", "partner_id", "config_id"])) as {
      id: number; name: string; partner_id: M2O; config_id: M2O;
    }[];
    const porId = new Map(ordenes.map((o) => [o.id, o]));
    for (const p of pagos) {
      const o = porId.get(m2oId(p.pos_order_id));
      out.push({
        odooPagoId: p.id,
        odooOrdenId: m2oId(p.pos_order_id),
        ordenNombre: o?.name ?? m2oNombre(p.pos_order_id),
        odooMetodoId: m2oId(p.payment_method_id),
        metodoNombre: m2oNombre(p.payment_method_id),
        cajaNombre: o ? m2oNombre(o.config_id) : "",
        cliente: o ? m2oNombre(o.partner_id) : "",
        monto: p.amount,
        fechaPago: deOdoo(p.payment_date),
      });
    }
  }
  return out;
}

/** Agrega una línea a pos.order.internal_note sin borrar lo que había. */
export async function agregarNotaOrden(ordenId: number, linea: string): Promise<void> {
  if (process.env.FACTURADOR_ODOO_ESCRITURA !== "1") {
    throw new Error("La escritura del Facturador en Odoo está deshabilitada (FACTURADOR_ODOO_ESCRITURA)");
  }
  const [o] = (await odoo.read("pos.order", [ordenId], ["internal_note"])) as { internal_note: string | false }[];
  const actual = o?.internal_note || "";
  if (actual.includes(linea)) return; // reintento de una escritura que ya había entrado
  await odoo.write("pos.order", [ordenId], { internal_note: actual ? `${actual}\n${linea}` : linea });
}
```

- [ ] **Paso 2: Verificar contra Odoo (solo lectura)**

Run:
```bash
node --env-file=.env -e '
const U=process.env.ODOO_URL+"/json/2",H={"Content-Type":"application/json",Authorization:"Bearer "+process.env.ODOO_API_KEY};
fetch(U+"/pos.payment.method/search_read",{method:"POST",headers:H,body:JSON.stringify({domain:[["active","=",true]],fields:["name","config_ids"]})}).then(r=>r.json()).then(x=>console.log(x.slice(0,5)))'
```
Esperado: lista de métodos con `config_ids` (array de ids). Si el campo no existe en Odoo 19, cambiar `config_ids` por el campo que devuelva `fields_get` de `pos.payment.method` y ajustar `metodosPos`.

Run: `pnpm build` → compila.

- [ ] **Paso 3: Checkpoint.** `feat(facturador): lecturas de Odoo`.

---

## Tarea 7: Configuración — lógica y API

**OpenSpec:** 3.5

**Archivos:**
- Crear: `src/lib/facturadorConfig.ts`, `src/app/api/config/facturacion/route.ts`, `src/app/api/config/facturacion/emisores/route.ts`, `src/app/api/config/facturacion/emisores/[id]/route.ts`, `src/app/api/config/facturacion/metodos/route.ts`

**Interfaces:**
- Consume: `cuitValido`, `validarCertificado` (Tarea 4); `cifrar`, `descifrar`; `metodosPos` (Tarea 6); `inicioDiaAR`, `diaAR`.
- Produce:
  - `type ConfigFacturador = { activo: boolean; horasEspera: number; tope: number; fechaInicio: string | null /* YYYY-MM-DD */ }`
  - `cargarConfigFacturador(): Promise<ConfigFacturador>`
  - `type EmisorDto = { id: number; cuit: string; razonSocial: string; puntoVenta: number; entorno: "HOMOLOGACION" | "PRODUCCION"; certVence: string; activo: boolean; tieneClave: boolean }`
  - `emisorDto(e): EmisorDto`
  - `type MetodoConfigDto = { odooMetodoId: number; nombre: string; cajas: string; emisorId: number | null }`
  - API:
    - `GET /api/config/facturacion` → `{ config: ConfigFacturador; emisores: EmisorDto[]; metodos: MetodoConfigDto[]; errorOdoo?: string }`
    - `PUT /api/config/facturacion` body `ConfigFacturador` → `{ config }`
    - `POST /api/config/facturacion/emisores` body `{ cuit, razonSocial, puntoVenta, entorno, certPem, keyPem }` → `{ emisor: EmisorDto }`
    - `PUT /api/config/facturacion/emisores/[id]` mismo body con `certPem`/`keyPem` opcionales (vacío = conservar) y `activo?: boolean` → `{ emisor }`
    - `PUT /api/config/facturacion/metodos` body `{ odooMetodoId, nombre, cajas, emisorId: number | null }` → `{ ok: true }`

- [ ] **Paso 1: Lógica** — `src/lib/facturadorConfig.ts`:

```ts
import { prisma } from "@/lib/prisma";
import { cuitValido, validarCertificado } from "@/lib/afip";
import { cifrar, descifrar } from "@/lib/facturadorCifrado";
import { diaAR, inicioDiaAR } from "@/lib/facturadorReglas";
import type { FacturadorEmisor } from "../../prisma/generated/client";

export type ConfigFacturador = { activo: boolean; horasEspera: number; tope: number; fechaInicio: string | null };

export const CONFIG_POR_DEFECTO: ConfigFacturador = { activo: false, horasEspera: 72, tope: 500_000, fechaInicio: null };

export async function cargarConfigFacturador(): Promise<ConfigFacturador> {
  const c = await prisma.facturadorConfig.findUnique({ where: { id: 1 } });
  if (!c) return CONFIG_POR_DEFECTO;
  return { activo: c.activo, horasEspera: c.horasEspera, tope: Number(c.tope), fechaInicio: c.fechaInicio ? diaAR(c.fechaInicio) : null };
}

/** Valida y guarda. Devuelve el error para el usuario o null. */
export async function guardarConfigFacturador(b: Partial<ConfigFacturador>, empleadoId: number): Promise<string | null> {
  const horas = Number(b.horasEspera);
  const tope = Number(b.tope);
  const fecha = b.fechaInicio || null;
  if (!Number.isInteger(horas) || horas < 0 || horas > 720) return "Las horas de espera deben ser un número entero entre 0 y 720";
  if (!(tope > 0)) return "El tope debe ser mayor a cero";
  if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return "Fecha de inicio inválida";
  if (b.activo && !fecha) return "Para activar la facturación automática hay que fijar la fecha de inicio";
  const datos = { activo: !!b.activo, horasEspera: horas, tope, fechaInicio: fecha ? inicioDiaAR(fecha) : null };
  await prisma.facturadorConfig.upsert({ where: { id: 1 }, create: { id: 1, ...datos, creadoPorId: empleadoId }, update: datos });
  return null;
}

export type EmisorDto = {
  id: number; cuit: string; razonSocial: string; puntoVenta: number; entorno: "HOMOLOGACION" | "PRODUCCION";
  certVence: string; activo: boolean; tieneClave: boolean;
};

/** Nunca incluye la clave ni el certificado. */
export const emisorDto = (e: FacturadorEmisor): EmisorDto => ({
  id: e.id, cuit: e.cuit, razonSocial: e.razonSocial, puntoVenta: e.puntoVenta, entorno: e.entorno,
  certVence: e.certVence.toISOString(), activo: e.activo, tieneClave: !!e.claveCifrada,
});

export type EmisorBody = {
  cuit?: string; razonSocial?: string; puntoVenta?: number | string; entorno?: string; certPem?: string; keyPem?: string; activo?: boolean;
};

/**
 * Arma los datos a guardar. En edición, cert/clave vacíos conservan los guardados,
 * pero el par resultante se vuelve a validar (por si cambió solo uno de los dos).
 */
export function datosEmisor(b: EmisorBody, existente?: FacturadorEmisor):
  | { error: string }
  | { datos: { cuit: string; razonSocial: string; puntoVenta: number; entorno: "HOMOLOGACION" | "PRODUCCION"; certPem: string; claveCifrada: string; certVence: Date; activo?: boolean } } {
  const cuit = String(b.cuit ?? "").replace(/\D/g, "");
  const razonSocial = String(b.razonSocial ?? "").trim();
  const puntoVenta = Number(b.puntoVenta);
  const entorno = b.entorno === "PRODUCCION" ? "PRODUCCION" : b.entorno === "HOMOLOGACION" ? "HOMOLOGACION" : null;
  if (!cuitValido(cuit)) return { error: "CUIT inválido: tiene que tener 11 dígitos y un dígito verificador correcto" };
  if (!razonSocial) return { error: "Falta la razón social" };
  if (!Number.isInteger(puntoVenta) || puntoVenta <= 0) return { error: "El punto de venta debe ser un entero positivo" };
  if (!entorno) return { error: "Elegí el entorno" };
  const certPem = b.certPem?.trim() || existente?.certPem;
  const keyPem = b.keyPem?.trim() || (existente ? descifrar(existente.claveCifrada) : undefined);
  if (!certPem || !keyPem) return { error: "Faltan el certificado o la clave privada" };
  let vence: Date;
  try {
    vence = validarCertificado(certPem, keyPem).vence;
  } catch (e) {
    return { error: (e as Error).message };
  }
  return {
    datos: {
      cuit, razonSocial, puntoVenta, entorno, certPem,
      claveCifrada: b.keyPem?.trim() ? cifrar(keyPem) : existente!.claveCifrada,
      certVence: vence,
      ...(typeof b.activo === "boolean" ? { activo: b.activo } : {}),
    },
  };
}

export const esCuitRepetido = (e: unknown) => (e as { code?: string })?.code === "P2002";
```

Nota: si el import de tipos `../../prisma/generated/client` no resuelve, usar el mismo camino que `src/lib/prisma.ts` usa para importar el cliente (abrirlo y copiar).

- [ ] **Paso 2: Ruta principal** — `src/app/api/config/facturacion/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador, emisorDto, guardarConfigFacturador } from "@/lib/facturadorConfig";
import { metodosPos } from "@/lib/odooFacturador";

// GET: config, emisores y métodos del POS con su emisor. Si Odoo falla, devuelve igual lo local.
export const GET = withAuth(async () => {
  const [config, emisores, asociados] = await Promise.all([
    cargarConfigFacturador(),
    prisma.facturadorEmisor.findMany({ orderBy: { razonSocial: "asc" } }),
    prisma.facturadorMetodo.findMany(),
  ]);
  const emisorDe = new Map(asociados.map((m) => [m.odooMetodoId, m.emisorId]));
  let metodos: { odooMetodoId: number; nombre: string; cajas: string; emisorId: number | null }[];
  let errorOdoo: string | undefined;
  try {
    metodos = (await metodosPos()).map((m) => ({ odooMetodoId: m.id, nombre: m.nombre, cajas: m.cajas, emisorId: emisorDe.get(m.id) ?? null }));
  } catch (e) {
    console.error("[facturador] métodos de Odoo", e);
    errorOdoo = "Odoo no está disponible: se muestran solo los métodos ya asociados";
    metodos = asociados.map((m) => ({ odooMetodoId: m.odooMetodoId, nombre: m.nombre, cajas: m.cajaNombre, emisorId: m.emisorId }));
  }
  return NextResponse.json({ config, emisores: emisores.map(emisorDto), metodos, errorOdoo });
}, { roles: ["ADMIN"] });

export const PUT = withAuth(async (req: NextRequest, payload) => {
  const error = await guardarConfigFacturador(await req.json(), payload.employeeId);
  if (error) return NextResponse.json({ error }, { status: 400 });
  return NextResponse.json({ config: await cargarConfigFacturador() });
}, { roles: ["ADMIN"] });
```

- [ ] **Paso 3: Emisores** — `src/app/api/config/facturacion/emisores/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { datosEmisor, emisorDto, esCuitRepetido, type EmisorBody } from "@/lib/facturadorConfig";

export const POST = withAuth(async (req: NextRequest, payload) => {
  const r = datosEmisor((await req.json()) as EmisorBody);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  try {
    const e = await prisma.facturadorEmisor.create({ data: { ...r.datos, creadoPorId: payload.employeeId } });
    return NextResponse.json({ emisor: emisorDto(e) });
  } catch (e) {
    if (esCuitRepetido(e)) return NextResponse.json({ error: "Ya existe un emisor con ese CUIT" }, { status: 409 });
    throw e;
  }
}, { roles: ["ADMIN"] });
```

`src/app/api/config/facturacion/emisores/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { datosEmisor, emisorDto, esCuitRepetido, type EmisorBody } from "@/lib/facturadorConfig";

// PUT: edita. certPem/keyPem vacíos conservan los guardados. `activo` da de baja o reactiva (baja lógica).
export const PUT = withAuth(async (req: NextRequest, _payload, ctx) => {
  const id = Number((await (ctx as { params: Promise<{ id: string }> }).params).id);
  const existente = await prisma.facturadorEmisor.findUnique({ where: { id } });
  if (!existente) return NextResponse.json({ error: "Emisor no encontrado" }, { status: 404 });
  const r = datosEmisor((await req.json()) as EmisorBody, existente);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  try {
    const e = await prisma.facturadorEmisor.update({ where: { id }, data: r.datos });
    return NextResponse.json({ emisor: emisorDto(e) });
  } catch (e) {
    if (esCuitRepetido(e)) return NextResponse.json({ error: "Ya existe un emisor con ese CUIT" }, { status: 409 });
    throw e;
  }
}, { roles: ["ADMIN"] });
```

- [ ] **Paso 4: Métodos** — `src/app/api/config/facturacion/metodos/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";

// PUT: asocia un método del POS a un emisor, o lo desasocia (emisorId null → borra la fila).
export const PUT = withAuth(async (req: NextRequest, payload) => {
  const b = (await req.json()) as { odooMetodoId: number; nombre: string; cajas: string; emisorId: number | null };
  const odooMetodoId = Number(b.odooMetodoId);
  if (!Number.isInteger(odooMetodoId)) return NextResponse.json({ error: "Método inválido" }, { status: 400 });
  if (b.emisorId == null) {
    await prisma.facturadorMetodo.deleteMany({ where: { odooMetodoId } });
    return NextResponse.json({ ok: true });
  }
  const emisor = await prisma.facturadorEmisor.findUnique({ where: { id: Number(b.emisorId) } });
  if (!emisor) return NextResponse.json({ error: "Emisor no encontrado" }, { status: 404 });
  const datos = { nombre: String(b.nombre).slice(0, 150), cajaNombre: String(b.cajas ?? "").slice(0, 150), emisorId: emisor.id };
  await prisma.facturadorMetodo.upsert({ where: { odooMetodoId }, create: { odooMetodoId, ...datos, creadoPorId: payload.employeeId }, update: datos });
  return NextResponse.json({ ok: true });
}, { roles: ["ADMIN"] });
```

- [ ] **Paso 5: Verificar** con `pnpm dev` corriendo y sesión de ADMIN en el navegador (cookie `auth_token`):

```bash
# como ADMIN (copiar la cookie del navegador)
curl -s -b "auth_token=<ADMIN>" localhost:3000/api/config/facturacion | head -c 400
curl -s -b "auth_token=<ADMIN>" -X POST localhost:3000/api/config/facturacion/emisores -H 'Content-Type: application/json' \
  -d '{"cuit":"33693450238","razonSocial":"X","puntoVenta":1,"entorno":"HOMOLOGACION","certPem":"a","keyPem":"b"}'
# como MANAGER
curl -s -o /dev/null -w '%{http_code}\n' -b "auth_token=<MANAGER>" localhost:3000/api/config/facturacion
```

Esperado: el GET de ADMIN trae `config` con los valores por defecto (`activo:false, horasEspera:72, tope:500000`) y `metodos` del POS; el POST devuelve 400 "CUIT inválido…"; el de MANAGER, **403** (por `withAuth`; el proxy se ajusta en la Tarea 9). Dar de alta el emisor de homologación real (Tarea 0) por curl con los PEM (`jq -Rs` para escapar) y confirmar que la respuesta tiene `tieneClave: true` y **no** tiene `claveCifrada`, `certPem` ni `keyPem`.

- [ ] **Paso 6: Checkpoint.** `feat(facturador): API de configuración`.

---

## Tarea 8: Pestaña "Facturación" en Configuración

**OpenSpec:** 3.6

**Archivos:**
- Modificar: `src/lib/queryKeys.ts`, `src/app/(app)/configuracion/page.tsx`
- Crear: `src/hooks/useFacturacionConfig.ts`, `src/components/facturador/ConfigFacturacion.tsx`, `src/components/facturador/ConfigFacturacion.module.css`, `src/components/facturador/EmisorModal.tsx`

**Interfaces:**
- Consume: API de la Tarea 7; tipos `ConfigFacturador`, `EmisorDto`, `EmisorBody`.
- Produce: `queryKeys.facturador.config()`, `queryKeys.facturador.pagos(filtros)`; hooks `useFacturacionConfig()`, `useGuardarConfigFacturador()`, `useGuardarEmisor()`, `useAsociarMetodo()`; componente `<ConfigFacturacion />`.

- [ ] **Paso 1: Query keys.** En `src/lib/queryKeys.ts`, dentro del objeto, junto a `estilos`:

```ts
  facturador: {
    config: () => ["facturador", "config"] as const,
    pagos: (filtros: object) => ["facturador", "pagos", filtros] as const,
  },
```

- [ ] **Paso 2: Hook** — `src/hooks/useFacturacionConfig.ts`:

```ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { ConfigFacturador, EmisorBody, EmisorDto } from "@/lib/facturadorConfig";

export type MetodoConfig = { odooMetodoId: number; nombre: string; cajas: string; emisorId: number | null };
export type FacturacionConfig = { config: ConfigFacturador; emisores: EmisorDto[]; metodos: MetodoConfig[]; errorOdoo?: string };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? "Error de red");
  return body as T;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function useFacturacionConfig() {
  return useQuery({ queryKey: queryKeys.facturador.config(), queryFn: () => api<FacturacionConfig>("/api/config/facturacion"), staleTime: 0 });
}

function useInvalidar() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["facturador"] });
}

export function useGuardarConfigFacturador() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (c: ConfigFacturador) => api("/api/config/facturacion", json("PUT", c)), onSuccess: invalidar });
}

export function useGuardarEmisor() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, ...b }: EmisorBody & { id?: number }) =>
      api<{ emisor: EmisorDto }>(id ? `/api/config/facturacion/emisores/${id}` : "/api/config/facturacion/emisores", json(id ? "PUT" : "POST", b)),
    onSuccess: invalidar,
  });
}

export function useAsociarMetodo() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (m: MetodoConfig) => api("/api/config/facturacion/metodos", json("PUT", m)), onSuccess: invalidar });
}
```

- [ ] **Paso 3: Modal de emisor** — `src/components/facturador/EmisorModal.tsx`:

```tsx
"use client";
import { useState } from "react";
import { Alert, Button, Group, Modal, NumberInput, Select, Stack, Textarea, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useGuardarEmisor } from "@/hooks/useFacturacionConfig";
import type { EmisorDto } from "@/lib/facturadorConfig";

/** Alta (emisor undefined) o edición. La clave nunca se muestra: vacía = conservar la actual. */
export function EmisorModal({ emisor, onClose }: { emisor?: EmisorDto; onClose: () => void }) {
  const guardar = useGuardarEmisor();
  const [f, setF] = useState({
    cuit: emisor?.cuit ?? "",
    razonSocial: emisor?.razonSocial ?? "",
    puntoVenta: emisor?.puntoVenta ?? 1,
    entorno: emisor?.entorno ?? "HOMOLOGACION",
    certPem: "",
    keyPem: "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string | number | null) => setF((x) => ({ ...x, [k]: v ?? "" }));

  const enviar = () => {
    setError(null);
    guardar.mutate(
      { id: emisor?.id, ...f },
      {
        onSuccess: () => {
          notifications.show({ color: "green", message: emisor ? "Emisor actualizado" : "Emisor dado de alta" });
          onClose();
        },
        onError: (e) => setError(e.message),
      },
    );
  };

  return (
    <Modal opened onClose={onClose} title={emisor ? `Editar ${emisor.razonSocial}` : "Nuevo emisor"} size="lg">
      <Stack>
        {error && <Alert color="red">{error}</Alert>}
        <TextInput label="CUIT" description="11 dígitos, sin guiones" value={f.cuit} onChange={(e) => set("cuit")(e.currentTarget.value)} required />
        <TextInput label="Razón social" value={f.razonSocial} onChange={(e) => set("razonSocial")(e.currentTarget.value)} required />
        <Group grow>
          <NumberInput label="Punto de venta de ARCA" min={1} value={f.puntoVenta} onChange={set("puntoVenta")} required />
          <Select
            label="Entorno"
            data={[{ value: "HOMOLOGACION", label: "Homologación (pruebas)" }, { value: "PRODUCCION", label: "Producción" }]}
            value={f.entorno}
            onChange={set("entorno")}
            allowDeselect={false}
          />
        </Group>
        <Textarea
          label="Certificado (PEM)"
          placeholder={emisor ? "Dejar vacío para conservar el actual" : "-----BEGIN CERTIFICATE-----"}
          autosize minRows={3} maxRows={8}
          value={f.certPem}
          onChange={(e) => set("certPem")(e.currentTarget.value)}
          required={!emisor}
        />
        <Textarea
          label="Clave privada (PEM)"
          description="Se guarda cifrada y no se vuelve a mostrar"
          placeholder={emisor ? "Dejar vacío para conservar la actual" : "-----BEGIN PRIVATE KEY-----"}
          autosize minRows={3} maxRows={8}
          value={f.keyPem}
          onChange={(e) => set("keyPem")(e.currentTarget.value)}
          required={!emisor}
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={enviar} loading={guardar.isPending}>Guardar</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
```

- [ ] **Paso 4: Pestaña** — `src/components/facturador/ConfigFacturacion.tsx`:

```tsx
"use client";
import { useState } from "react";
import { Alert, Badge, Button, Group, NumberInput, Select, Switch, Table, Text, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Pencil, Plus } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useAsociarMetodo, useFacturacionConfig, useGuardarConfigFacturador, useGuardarEmisor, type FacturacionConfig } from "@/hooks/useFacturacionConfig";
import type { ConfigFacturador, EmisorDto } from "@/lib/facturadorConfig";
import { EmisorModal } from "./EmisorModal";
import css from "./ConfigFacturacion.module.css";

const DIAS_AVISO = 30;
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-AR");

/** Configuración del Facturador (solo ADMIN): emisores, métodos de pago y facturación automática. */
export function ConfigFacturacion() {
  const { data, isLoading, error } = useFacturacionConfig();
  if (isLoading) return <LoadingSpinner size={20} label="Cargando configuración…" />;
  if (error || !data) return <Alert color="red">{(error as Error)?.message ?? "No se pudo cargar la configuración"}</Alert>;
  return (
    <div className={css.columna}>
      <Emisores emisores={data.emisores} />
      <Metodos data={data} />
      <Automatico inicial={data.config} />
    </div>
  );
}

function Emisores({ emisores }: { emisores: EmisorDto[] }) {
  const [modal, setModal] = useState<{ emisor?: EmisorDto } | null>(null);
  const guardar = useGuardarEmisor();
  const alternar = (e: EmisorDto) =>
    guardar.mutate(
      { id: e.id, cuit: e.cuit, razonSocial: e.razonSocial, puntoVenta: e.puntoVenta, entorno: e.entorno, activo: !e.activo },
      {
        onSuccess: () => notifications.show({ color: "green", message: e.activo ? "Emisor desactivado" : "Emisor reactivado" }),
        onError: (err) => notifications.show({ color: "red", message: err.message }),
      },
    );
  const porVencer = (iso: string) => new Date(iso).getTime() - Date.now() <= DIAS_AVISO * 86_400_000;

  return (
    <section className={css.seccion}>
      <Group justify="space-between">
        <h2 className={css.titulo}>Emisores</h2>
        <Button leftSection={<Plus size={16} />} onClick={() => setModal({})}>Nuevo emisor</Button>
      </Group>
      {emisores.length === 0 ? (
        <Text c="dimmed">Todavía no hay emisores. Cargá el CUIT, el punto de venta y el certificado de cada monotributista.</Text>
      ) : (
        <Table.ScrollContainer minWidth={700}>
          <Table>
            <Table.Thead>
              <Table.Tr><Table.Th>Razón social</Table.Th><Table.Th>CUIT</Table.Th><Table.Th>PV</Table.Th><Table.Th>Entorno</Table.Th><Table.Th>Certificado vence</Table.Th><Table.Th>Activo</Table.Th><Table.Th /></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {emisores.map((e) => (
                <Table.Tr key={e.id}>
                  <Table.Td>{e.razonSocial}</Table.Td>
                  <Table.Td>{e.cuit}</Table.Td>
                  <Table.Td>{e.puntoVenta}</Table.Td>
                  <Table.Td><Badge color={e.entorno === "PRODUCCION" ? "green" : "yellow"}>{e.entorno === "PRODUCCION" ? "Producción" : "Homologación"}</Badge></Table.Td>
                  <Table.Td>
                    {porVencer(e.certVence) ? <Badge color="red">{new Date(e.certVence) < new Date() ? "Venció" : "Vence"} {fecha(e.certVence)}</Badge> : fecha(e.certVence)}
                  </Table.Td>
                  <Table.Td><Switch checked={e.activo} onChange={() => alternar(e)} aria-label="Activo" /></Table.Td>
                  <Table.Td><Button variant="subtle" leftSection={<Pencil size={14} />} onClick={() => setModal({ emisor: e })}>Editar</Button></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {modal && <EmisorModal emisor={modal.emisor} onClose={() => setModal(null)} />}
    </section>
  );
}

function Metodos({ data }: { data: FacturacionConfig }) {
  const asociar = useAsociarMetodo();
  const opciones = [{ value: "", label: "Sin emisor" }, ...data.emisores.map((e) => ({ value: String(e.id), label: e.razonSocial }))];
  return (
    <section className={css.seccion}>
      <h2 className={css.titulo}>Métodos de pago</h2>
      <Text c="dimmed" size="sm">Solo se facturan los pagos de los métodos asociados a un emisor. Cada método es de una caja: podés facturar "MP Vale - Ruta" y no "MP Vale - Estribo".</Text>
      {data.errorOdoo && <Alert color="yellow">{data.errorOdoo}</Alert>}
      <Table.ScrollContainer minWidth={600}>
        <Table>
          <Table.Thead><Table.Tr><Table.Th>Método</Table.Th><Table.Th>Caja</Table.Th><Table.Th>Emisor</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {data.metodos.map((m) => (
              <Table.Tr key={m.odooMetodoId}>
                <Table.Td>{m.nombre}</Table.Td>
                <Table.Td>{m.cajas}</Table.Td>
                <Table.Td>
                  <Select
                    data={opciones}
                    value={m.emisorId ? String(m.emisorId) : ""}
                    allowDeselect={false}
                    onChange={(v) =>
                      asociar.mutate(
                        { ...m, emisorId: v ? Number(v) : null },
                        {
                          onSuccess: () => notifications.show({ color: "green", message: v ? "Método asociado" : "Método sin emisor" }),
                          onError: (e) => notifications.show({ color: "red", message: e.message }),
                        },
                      )
                    }
                  />
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </section>
  );
}

function Automatico({ inicial }: { inicial: ConfigFacturador }) {
  const [c, setC] = useState(inicial);
  const guardar = useGuardarConfigFacturador();
  const sinFecha = c.activo && !c.fechaInicio;
  const enviar = () =>
    guardar.mutate(c, {
      onSuccess: () => notifications.show({ color: "green", message: "Configuración guardada" }),
      onError: (e) => notifications.show({ color: "red", message: e.message }),
    });
  return (
    <section className={css.seccion}>
      <h2 className={css.titulo}>Facturación automática</h2>
      <Switch label={c.activo ? "Activa" : "Pausada"} checked={c.activo} onChange={(e) => setC({ ...c, activo: e.currentTarget.checked })} />
      <Group grow align="flex-start">
        <NumberInput label="Horas de espera desde el pago" min={0} max={720} allowDecimal={false} value={c.horasEspera} onChange={(v) => setC({ ...c, horasEspera: Number(v) })} />
        <NumberInput label="Tope por pago ($)" description="Los pagos mayores no se facturan" min={1} thousandSeparator="." decimalSeparator="," value={c.tope} onChange={(v) => setC({ ...c, tope: Number(v) })} />
        <TextInput
          type="date"
          label="Fecha de inicio"
          description="Los pagos anteriores no se facturan"
          value={c.fechaInicio ?? ""}
          onChange={(e) => setC({ ...c, fechaInicio: e.currentTarget.value || null })}
          error={sinFecha ? "Fijá la fecha de inicio para activar" : undefined}
        />
      </Group>
      <Group justify="flex-end"><Button onClick={enviar} loading={guardar.isPending} disabled={sinFecha}>Guardar</Button></Group>
    </section>
  );
}
```

`src/components/facturador/ConfigFacturacion.module.css`:

```css
.columna {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.seccion {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--cs-superficie);
  border: 1px solid var(--cs-borde);
  border-radius: var(--cs-radio-medio);
  padding: 16px;
}

.titulo {
  font-family: var(--cs-titulo-fuente);
  font-size: var(--cs-tam-titulo-seccion);
  color: var(--cs-texto);
  margin: 0;
}
```

- [ ] **Paso 5: Enchufar la pestaña** en `src/app/(app)/configuracion/page.tsx`:
  - import: `import { ConfigFacturacion } from "@/components/facturador/ConfigFacturacion";`
  - línea 101: `const tabInicial = tab === "tesoreria" || tab === "estilos" || tab === "facturacion" ? tab : "medios";`
  - en `Tabs.List`, después de la pestaña Estilos: `{me?.role === "ADMIN" && <Tabs.Tab value="facturacion">Facturación</Tabs.Tab>}`
  - después del panel de estilos (mismo patrón que el de `estilos`):

```tsx
        {me?.role === "ADMIN" && (
          <Tabs.Panel value="facturacion" keepMounted={false}>
            <ConfigFacturacion />
          </Tabs.Panel>
        )}
```

- [ ] **Paso 6: Verificar** (`pnpm dev`):
  - Como ADMIN: aparece la pestaña "Facturación"; alta de emisor válida → notificación verde; CUIT `33693450238` → error en el modal; certificado con otra clave → "La clave privada no corresponde al certificado"; editar solo la razón social con la clave vacía → guarda y conserva la clave (facturar en la Tarea 11 lo confirma); un certificado que vence en ≤30 días → badge rojo.
  - Asociar un método → notificación verde; volver a "Sin emisor" → la fila se borra en `facturador_metodos` (ver en `pnpm db:studio`).
  - Activar sin fecha → el campo marca error y Guardar queda deshabilitado.
  - Como MANAGER: la pestaña no aparece.

Run: `pnpm lint && pnpm estilos:check`
Esperado: sin errores nuevos; `estilos:check` sin literales en los archivos nuevos.

- [ ] **Paso 7: Checkpoint.** `feat(facturador): pestaña Facturación en Configuración`.

---

## Tarea 9: Permisos (proxy, Sidebar, matriz)

**OpenSpec:** 4.1, 4.2

**Archivos:**
- Modificar: `src/proxy.ts`, `src/components/layout/Sidebar.tsx`, `docs/arquitectura.md`
- Crear: `src/app/(app)/facturador/page.tsx` mínimo (lo completa la Tarea 14), para probar la redirección

- [ ] **Paso 1: Proxy.** En `src/proxy.ts`:
  - Debajo de `const SKIP_PATHS = ...`:

```ts
/** Solo ADMIN. Excepción a "MANAGER ve todo". */
const SOLO_ADMIN = ["/facturador", "/api/facturador", "/api/config/facturacion"];
```

  - Después del bloque `if (pathname.startsWith("/api/auth/")) {...}`:

```ts
  // Proceso automático del Facturador: se autentica con su propio token (lo valida la ruta), sin sesión
  if (pathname === "/api/facturador/procesar") {
    return NextResponse.next();
  }
```

  - Dentro del `try`, justo después de `const { payload } = await jwtVerify(token, secret);`:

```ts
      if (payload.role !== "ADMIN" && SOLO_ADMIN.some((p) => pathname.startsWith(p))) {
        if (pathname.startsWith("/api/")) {
          return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
        }
        const inicio = payload.role === "TESORERO" ? "/tesoreria" : payload.role === "EMPLEADO" ? "/orders/new" : "/existencias";
        return NextResponse.redirect(new URL(inicio, request.url));
      }
```

- [ ] **Paso 2: Sidebar.** En `src/components/layout/Sidebar.tsx`:
  - import: sumar `ReceiptText` a la lista de `lucide-react`.
  - en `NAV_ITEMS_TOP`, después de Tesorería: `{ href: "/facturador", label: "Facturador", icon: ReceiptText },`
  - en el `filter`, después de `if (it.href === "/tesoreria") return role === "ADMIN";`: `if (it.href === "/facturador") return role === "ADMIN";`

- [ ] **Paso 3: Página mínima** — `src/app/(app)/facturador/page.tsx`:

```tsx
import { PageHeader } from "@/components/ui/Base";

export default function FacturadorPage() {
  return <PageHeader titulo="Facturador" />;
}
```

- [ ] **Paso 4: Matriz** en `docs/arquitectura.md`:
  - Párrafo del proxy (línea ~41): agregar al final "; `/facturador`, `/api/facturador/**` y `/api/config/facturacion/**` solo para `ADMIN`, salvo `POST /api/facturador/procesar`, que no usa sesión y valida su propio token."
  - Tabla de páginas: `| /facturador | ✓ | — | — | — | — |` y `| /configuracion → pestaña Facturación | ✓ | — | — | — | — |`
  - Tabla de rutas API:

```markdown
| /api/config/facturacion/** | GET, POST, PUT | A |
| /api/facturador/pagos, /api/facturador/sincronizar, /api/facturador/pagos/[id]/facturar | GET, POST | A |
| /api/facturador/procesar | POST | Token `FACTURADOR_CRON_TOKEN` (sin sesión) |
```

- [ ] **Paso 5: Verificar** a mano con cada rol (`pnpm dev`):

| Rol | `/facturador` | `GET /api/facturador/pagos` y `/api/config/facturacion` | Menú |
|---|---|---|---|
| ADMIN | abre | pasa el proxy (404 hasta la Tarea 13 para `/pagos`; 200 en config) | muestra "Facturador" |
| MANAGER | redirige a `/existencias` | 403 `{"error":"Sin permisos"}` | no lo muestra |
| EMPLEADO | redirige a `/orders/new` | 403 | no |
| EMPLEADO_BASICO | redirige a `/existencias` | 403 | no |
| TESORERO | redirige a `/tesoreria` | 403 | no |

Y sin sesión: `curl -s -o /dev/null -w '%{http_code}' -X POST localhost:3000/api/facturador/procesar` → **404** (la ruta no existe todavía; lo importante es que no sea 401 del proxy). Se vuelve a probar en la Tarea 12.

- [ ] **Paso 6: Checkpoint.** `feat(facturador): permisos solo ADMIN`.

---

## Tarea 10: Sincronización de pagos desde Odoo

**OpenSpec:** 5.1

**Archivos:**
- Crear: `src/lib/facturadorSync.ts`

**Interfaces:**
- Consume: `idsPagosFacturables`, `leerPagos` (Tarea 6); `cargarConfigFacturador` (Tarea 7); `inicioDiaAR`.
- Produce: `sincronizarPagos(): Promise<{ nuevos: number }>`

- [ ] **Paso 1: Implementar** `src/lib/facturadorSync.ts`:

```ts
// Copia local de los pagos facturables (design D1): compara ids con Odoo y lee solo los nuevos.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import { inicioDiaAR } from "@/lib/facturadorReglas";
import { idsPagosFacturables, leerPagos } from "@/lib/odooFacturador";

export async function sincronizarPagos(): Promise<{ nuevos: number }> {
  const [cfg, metodos] = await Promise.all([cargarConfigFacturador(), prisma.facturadorMetodo.findMany({ select: { odooMetodoId: true } })]);
  if (!cfg.fechaInicio || !metodos.length) return { nuevos: 0 };

  const ids = await idsPagosFacturables(metodos.map((m) => m.odooMetodoId), inicioDiaAR(cfg.fechaInicio));
  if (!ids.length) return { nuevos: 0 };
  const existentes = await prisma.facturadorPago.findMany({ where: { odooPagoId: { in: ids } }, select: { odooPagoId: true } });
  const ya = new Set(existentes.map((e) => e.odooPagoId));
  const nuevos = ids.filter((id) => !ya.has(id));
  if (!nuevos.length) return { nuevos: 0 };

  const pagos = await leerPagos(nuevos);
  const r = await prisma.facturadorPago.createMany({
    data: pagos.map((p) => ({ ...p, ordenNombre: p.ordenNombre.slice(0, 64), cliente: p.cliente.slice(0, 150) })),
    skipDuplicates: true, // dos sincronizaciones en paralelo: @unique(odooPagoId) gana
  });
  return { nuevos: r.count };
}
```

- [ ] **Paso 2: Verificar** (requiere un método asociado y fecha de inicio guardada en la Tarea 8). Crear un script temporal en el scratchpad (no en el repo) o usar la ruta de la Tarea 13 cuando exista. Con un `node --env-file=.env` no se pueden importar módulos con `@/`, así que verificar por la API de la Tarea 13 (paso 4 allí) y, mientras tanto, solo `pnpm build`.

Criterios que se verifican en la Tarea 13:
- dos sincronizaciones seguidas → la segunda devuelve `nuevos: 0` y la cantidad de filas no cambia;
- una orden pagada parte con un método facturable y parte en efectivo → la fila tiene solo el monto del método facturable (comparar con el `pos.payment` en Odoo).

Run: `pnpm build` → compila.

- [ ] **Paso 3: Checkpoint.** `feat(facturador): sincronización de pagos`.

---

## Tarea 11: Emisión, recuperación y constancia en Odoo

**OpenSpec:** 5.2, 5.3

**Archivos:**
- Crear: `src/lib/facturadorEmitir.ts`

**Interfaces:**
- Consume: `crearClienteAfip`, `AfipError`, `textoError`, `fechaAR`, `CBTE_TIPO`, `DOC_TIPO` (núcleo); `almacenTokensPrisma`; `descifrar`; `cargarConfigFacturador`; `estadoVisible`, `motivoNoFacturable`, `numeroCompleto`, `lineaNota`, `conMutex`; `agregarNotaOrden`.
- Produce:
  - `type Origen = "MANUAL" | "AUTO"`
  - `type ResultadoEmision = { ok: true; numero: string } | { ok: false; error: string; status: number }`
  - `emitirPago(pagoId: number, opts: { empleadoId: number | null; origen: Origen }): Promise<ResultadoEmision>`
  - `repararEnProceso(): Promise<number>` (filas `EN_PROCESO` con más de 10 min)
  - `reintentarNotas(): Promise<number>`

- [ ] **Paso 1: Implementar** `src/lib/facturadorEmitir.ts`:

```ts
// Emisión de Factura C (design D3, D4, D7). Un comprobante por pago: reclamo atómico + mutex por emisor + FECompConsultar.
import { prisma } from "@/lib/prisma";
import { AfipError, CBTE_TIPO, DOC_TIPO, crearClienteAfip, fechaAR, textoError } from "@/lib/afip";
import { almacenTokensPrisma } from "@/lib/facturadorTokens";
import { descifrar } from "@/lib/facturadorCifrado";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import { conMutex, estadoVisible, lineaNota, motivoNoFacturable, numeroCompleto } from "@/lib/facturadorReglas";
import { agregarNotaOrden } from "@/lib/odooFacturador";
import type { FacturadorEmisor } from "../../prisma/generated/client";

export type Origen = "MANUAL" | "AUTO";
export type ResultadoEmision = { ok: true; numero: string } | { ok: false; error: string; status: number };

const MIN_EN_PROCESO = 10;

const clienteDe = (e: FacturadorEmisor) =>
  crearClienteAfip({ cuit: e.cuit, certPem: e.certPem, keyPem: descifrar(e.claveCifrada), entorno: e.entorno, almacenTokens: almacenTokensPrisma });

/** RED/XML = no sabemos qué pasó. En automático vuelve a Pendiente (próxima corrida); a mano, a Error para que se vea. */
const estadoTrasFalla = (e: unknown, origen: Origen) =>
  origen === "AUTO" && e instanceof AfipError && (e.tipo === "RED" || e.tipo === "XML") ? ("PENDIENTE" as const) : ("ERROR" as const);

async function liberar(pagoId: number, estado: "PENDIENTE" | "ERROR", mensaje: string): Promise<ResultadoEmision> {
  await prisma.facturadorPago.update({ where: { id: pagoId }, data: { estado, errorMensaje: mensaje, cbteNroIntento: null } });
  return { ok: false, error: mensaje, status: 502 };
}

async function registrarEmitida(
  pagoId: number,
  ptoVta: number,
  r: { numero: number; cae: string; caeVence: Date; fecha: string },
  empleadoId: number | null,
): Promise<ResultadoEmision> {
  await prisma.facturadorPago.update({
    where: { id: pagoId },
    data: {
      estado: "EMITIDA", cbteNro: r.numero, cae: r.cae, caeVence: r.caeVence, fechaCbte: r.fecha,
      emitidoPorId: empleadoId, emitidoEn: new Date(), notaOdooPendiente: true, errorMensaje: null,
    },
  });
  return { ok: true, numero: numeroCompleto(ptoVta, r.numero) };
}

export async function emitirPago(pagoId: number, { empleadoId, origen }: { empleadoId: number | null; origen: Origen }): Promise<ResultadoEmision> {
  const [pago, cfg] = await Promise.all([prisma.facturadorPago.findUnique({ where: { id: pagoId } }), cargarConfigFacturador()]);
  if (!pago) return { ok: false, error: "Pago no encontrado", status: 404 };
  const metodo = await prisma.facturadorMetodo.findUnique({ where: { odooMetodoId: pago.odooMetodoId }, include: { emisor: true } });
  const motivo = motivoNoFacturable(estadoVisible(pago.estado, Number(pago.monto), cfg.tope), metodo ? metodo.emisor.activo : null);
  if (motivo) return { ok: false, error: motivo, status: 409 };
  const emisor = metodo!.emisor;

  // Reclamo atómico: si otro proceso ya lo tomó, actualiza 0 filas.
  const tomado = await prisma.facturadorPago.updateMany({
    where: { id: pagoId, estado: { in: ["PENDIENTE", "ERROR"] } },
    data: { estado: "EN_PROCESO", emisorId: emisor.id, ptoVta: emisor.puntoVenta, cbteNroIntento: null, errorMensaje: null },
  });
  if (tomado.count === 0) return { ok: false, error: "El pago ya está en proceso o facturado", status: 409 };

  const r = await conMutex(`emisor-${emisor.id}`, () => emitirConNumero(pagoId, emisor, Number(pago.monto), empleadoId, origen));
  if (r.ok) await escribirNota(pagoId);
  return r;
}

/** Corre dentro del mutex del emisor: nadie más usa su numeración mientras tanto. */
async function emitirConNumero(pagoId: number, emisor: FacturadorEmisor, monto: number, empleadoId: number | null, origen: Origen): Promise<ResultadoEmision> {
  const afip = clienteDe(emisor);
  let numero: number;
  try {
    numero = (await afip.ultimoAutorizado(emisor.puntoVenta, CBTE_TIPO.FACTURA_C)) + 1;
  } catch (e) {
    return liberar(pagoId, estadoTrasFalla(e, origen), textoError(e)); // no se pidió CAE: liberar es seguro
  }
  // Antes de pedir el CAE queda guardado qué número se intentó (recuperación con FECompConsultar).
  await prisma.facturadorPago.update({ where: { id: pagoId }, data: { cbteNroIntento: numero } });
  try {
    const cae = await afip.solicitarCae({ ptoVta: emisor.puntoVenta, numero, monto, fecha: fechaAR() });
    return await registrarEmitida(pagoId, emisor.puntoVenta, cae, empleadoId);
  } catch (e) {
    if (e instanceof AfipError && (e.tipo === "RECHAZO" || e.tipo === "AUTH")) return liberar(pagoId, "ERROR", textoError(e));
    console.error("[facturador] resultado incierto, se consulta a ARCA", pagoId, e);
    return recuperar(pagoId, origen, empleadoId); // red, XML o error al guardar: ARCA pudo haber autorizado
  }
}

/** Debe correr dentro del mutex del emisor del pago. */
async function recuperar(pagoId: number, origen: Origen, empleadoId: number | null): Promise<ResultadoEmision> {
  const pago = await prisma.facturadorPago.findUnique({ where: { id: pagoId }, include: { emisor: true } });
  if (!pago || pago.estado !== "EN_PROCESO") return { ok: false, error: "El pago ya no está en proceso", status: 409 };
  const liberarA = origen === "AUTO" ? "PENDIENTE" : "ERROR";
  if (!pago.emisor || pago.ptoVta == null || pago.cbteNroIntento == null) {
    return liberar(pagoId, liberarA, "Se interrumpió antes de pedir el CAE; se puede reintentar");
  }
  let encontrado;
  try {
    encontrado = await clienteDe(pago.emisor).consultarComprobante(CBTE_TIPO.FACTURA_C, pago.ptoVta, pago.cbteNroIntento);
  } catch (e) {
    // Sigue EN_PROCESO: la corrida automática vuelve a consultar en unos minutos.
    return { ok: false, error: `No se pudo confirmar con ARCA si la factura se emitió (${textoError(e)}). Se revisa sola en unos minutos.`, status: 502 };
  }
  if (encontrado && encontrado.docTipo === DOC_TIPO.CONSUMIDOR_FINAL && Math.abs(encontrado.importe - Number(pago.monto)) < 0.005) {
    const r = await registrarEmitida(pagoId, pago.ptoVta, encontrado, empleadoId);
    await escribirNota(pagoId);
    return r;
  }
  return liberar(pagoId, liberarA, "ARCA no registró la factura; se puede reintentar");
}

/** EN_PROCESO de más de 10 minutos: el proceso que los tomó murió. */
export async function repararEnProceso(): Promise<number> {
  const viejos = await prisma.facturadorPago.findMany({
    where: { estado: "EN_PROCESO", actualizadoEn: { lt: new Date(Date.now() - MIN_EN_PROCESO * 60_000) } },
    select: { id: true, emisorId: true },
  });
  for (const p of viejos) {
    await conMutex(`emisor-${p.emisorId ?? 0}`, () => recuperar(p.id, "AUTO", null));
  }
  return viejos.length;
}

async function escribirNota(pagoId: number): Promise<boolean> {
  const p = await prisma.facturadorPago.findUnique({ where: { id: pagoId } });
  if (!p || !p.notaOdooPendiente || p.cae == null || p.cbteNro == null || p.ptoVta == null) return false;
  try {
    // Un mutex por orden: dos facturas de la misma orden (pago combinado) no se pisan la nota.
    await conMutex(`orden-${p.odooOrdenId}`, () =>
      agregarNotaOrden(p.odooOrdenId, lineaNota({ ptoVta: p.ptoVta!, numero: p.cbteNro!, cae: p.cae!, monto: Number(p.monto) })),
    );
    await prisma.facturadorPago.update({ where: { id: pagoId }, data: { notaOdooPendiente: false } });
    return true;
  } catch (e) {
    console.error("[facturador] nota en Odoo pendiente", pagoId, e instanceof Error ? e.message : e);
    return false;
  }
}

export async function reintentarNotas(): Promise<number> {
  const pendientes = await prisma.facturadorPago.findMany({ where: { estado: "EMITIDA", notaOdooPendiente: true }, select: { id: true }, take: 50 });
  let ok = 0;
  for (const p of pendientes) if (await escribirNota(p.id)) ok++;
  return ok;
}
```

- [ ] **Paso 2: Verificar.** Se prueba en homologación junto con el endpoint manual en la Tarea 12 (paso 3), porque no hay forma de llamar a este módulo sin la app. Ahora: `pnpm build` → compila.

- [ ] **Paso 3: Checkpoint.** `feat(facturador): emisión con recuperación`.

---

## Tarea 12: Facturación manual, proceso automático y cron

**OpenSpec:** 5.4, 5.5, 5.6

**Archivos:**
- Crear: `src/app/api/facturador/pagos/[id]/facturar/route.ts`, `src/lib/facturadorProceso.ts`, `src/app/api/facturador/procesar/route.ts`
- Modificar: `docs/arquitectura.md`

**Interfaces:**
- Consume: `emitirPago`, `repararEnProceso`, `reintentarNotas` (Tarea 11); `sincronizarPagos` (Tarea 10); `tokenIgual`.
- Produce:
  - `POST /api/facturador/pagos/[id]/facturar` → `200 { numero }` | `{ error }` con 404/409/502
  - `correrProceso(): Promise<{ sincronizados: number; errorSync?: string; reparados: number; notas: number; emitidos: number; errores: number; activo: boolean }>`
  - `POST /api/facturador/procesar` (header `Authorization: Bearer <FACTURADOR_CRON_TOKEN>`) → `200` con el resultado | `401`

- [ ] **Paso 1: Manual** — `src/app/api/facturador/pagos/[id]/facturar/route.ts`:

```ts
import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { emitirPago } from "@/lib/facturadorEmitir";

// POST: factura un pago ya, sin plazo y aunque el automático esté pausado.
export const POST = withAuth(async (_req, payload, ctx) => {
  const id = Number((await (ctx as { params: Promise<{ id: string }> }).params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Pago inválido" }, { status: 400 });
  const r = await emitirPago(id, { empleadoId: payload.employeeId, origen: "MANUAL" });
  return r.ok ? NextResponse.json({ numero: r.numero }) : NextResponse.json({ error: r.error }, { status: r.status });
}, { roles: ["ADMIN"] });
```

- [ ] **Paso 2: Proceso** — `src/lib/facturadorProceso.ts`:

```ts
// Corrida automática (design D6, D8): sincronizar → reparar → notas → emitir de a uno.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import { emitirPago, reintentarNotas, repararEnProceso } from "@/lib/facturadorEmitir";
import { inicioDiaAR } from "@/lib/facturadorReglas";
import { sincronizarPagos } from "@/lib/facturadorSync";

const MAX_POR_CORRIDA = 50;

export async function correrProceso() {
  const r = { sincronizados: 0, errorSync: undefined as string | undefined, reparados: 0, notas: 0, emitidos: 0, errores: 0, activo: false };
  try {
    r.sincronizados = (await sincronizarPagos()).nuevos;
  } catch (e) {
    r.errorSync = e instanceof Error ? e.message : String(e); // Odoo caído: igual se factura lo ya sincronizado
  }
  r.reparados = await repararEnProceso();
  r.notas = await reintentarNotas();

  const cfg = await cargarConfigFacturador();
  r.activo = cfg.activo;
  if (!cfg.activo || !cfg.fechaInicio) return r;

  const metodos = await prisma.facturadorMetodo.findMany({ where: { emisor: { activo: true } }, select: { odooMetodoId: true } });
  const candidatos = await prisma.facturadorPago.findMany({
    where: {
      estado: "PENDIENTE", // los Error no se reintentan solos
      monto: { lte: cfg.tope },
      odooMetodoId: { in: metodos.map((m) => m.odooMetodoId) },
      fechaPago: { gte: inicioDiaAR(cfg.fechaInicio), lte: new Date(Date.now() - cfg.horasEspera * 3_600_000) },
    },
    orderBy: { fechaPago: "asc" },
    take: MAX_POR_CORRIDA,
    select: { id: true },
  });
  for (const c of candidatos) {
    const e = await emitirPago(c.id, { empleadoId: null, origen: "AUTO" });
    if (e.ok) r.emitidos++;
    else r.errores++;
  }
  return r;
}
```

`src/app/api/facturador/procesar/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { correrProceso } from "@/lib/facturadorProceso";
import { tokenIgual } from "@/lib/facturadorReglas";

// POST: lo llama el crontab del VPS. Sin sesión: el proxy lo deja pasar y acá se valida el token.
export async function POST(req: NextRequest) {
  const dado = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!tokenIgual(dado, process.env.FACTURADOR_CRON_TOKEN ?? "")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await correrProceso());
}
```

- [ ] **Paso 3: Verificar en homologación** (`pnpm dev`, emisor de homologación asociado a un método, fecha de inicio cargada). Como todavía no hay botón "Actualizar" (Tarea 13), sincronizar corriendo el proceso **con el automático pausado**:

```bash
T=$(grep ^FACTURADOR_CRON_TOKEN .env | cut -d= -f2)
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3000/api/facturador/procesar                       # 401
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H "Authorization: Bearer x" localhost:3000/api/facturador/procesar  # 401
curl -s -X POST -H "Authorization: Bearer $T" localhost:3000/api/facturador/procesar
```

Esperado: 401, 401 y `{"sincronizados":N,...,"emitidos":0,"activo":false}` (pausado no emite). Repetir: `sincronizados: 0` (sin duplicados).

Con un id de `facturador_pagos` (ver en `pnpm db:studio`):

```bash
curl -s -b "auth_token=<ADMIN>" -X POST localhost:3000/api/facturador/pagos/<ID>/facturar   # {"numero":"000X-0000000N"}
curl -s -b "auth_token=<ADMIN>" -X POST localhost:3000/api/facturador/pagos/<ID>/facturar   # 409 {"error":"Ya está facturado"}
```

Esperado: la fila queda `EMITIDA` con `cae`, `cae_vence` (fecha informada por ARCA, no la de hoy), `fecha_cbte`, `emitido_por_id` y `nota_odoo_pendiente = 1` (con `FACTURADOR_ODOO_ESCRITURA=0`).

Escenarios del spec `facturador-emision`:
- **Doble pedido simultáneo:** lanzar dos `curl` de facturar sobre otro pago pendiente a la vez (`curl ... & curl ...; wait`) → uno devuelve `numero`, el otro 409; en ARCA hay un solo comprobante nuevo (`ultimoAutorizado` sube en 1).
- **Supera el tope:** bajar el tope en Configuración por debajo del monto de un pago → facturar responde 409 "Supera el tope". Volver a subirlo.
- **Emisor inactivo:** desactivar el emisor → 409 "El emisor está inactivo". Reactivar.
- **Recuperación (5.3):** en `emitirConNumero`, agregar temporalmente `throw new Error("prueba")` como primera línea dentro del `try` que sigue a `solicitarCae` (después de obtener `cae`, antes de `registrarEmitida`); facturar un pago → ARCA emite, la app falla al guardar y `recuperar` consulta y la registra como `EMITIDA` con el mismo número. Verificar que `ultimoAutorizado` subió **una sola vez**. **Quitar el `throw`.**
- **Reparación de EN_PROCESO:** poner a mano una fila en `EN_PROCESO` con `cbte_nro_intento` = último autorizado + 1 y `actualizado_en` de hace 15 minutos → correr el proceso → la fila vuelve a `PENDIENTE` con "ARCA no registró la factura" (`reparados: 1`).
- **Plazo (5.5):** activar el automático con 72 h; poner a mano `fecha_pago` de un pago pendiente en hace 73 h y la de otro en hace 70 h → correr el proceso → se emite solo el de 73 h.
- **Nota en Odoo:** dejar `FACTURADOR_ODOO_ESCRITURA=0` hasta la Tarea 15 (prueba integral, con autorización del usuario).

- [ ] **Paso 4: Documentar** en `docs/arquitectura.md`, nueva sección `## Facturador (ARCA)` antes de `## Deuda conocida`:

```markdown
## Facturador (ARCA)

- **Núcleo reutilizable** `src/lib/afip/`: `crearClienteAfip({ cuit, certPem, keyPem, entorno, almacenTokens })` devuelve `ultimoAutorizado`, `solicitarCae` y `consultarComprobante`. No importa Prisma, Next ni Odoo: para reusarlo en otro proyecto se copia la carpeta y se implementa `AlmacenTokens` (`leer`/`guardar` del ticket de WSAA por CUIT, servicio y entorno). El entorno (homologación o producción) es por emisor, nunca por `NODE_ENV`. Verificación: `pnpm afip:check`; prueba real: `scripts/afip-homo.mts`.
- **Dominio** `src/lib/facturador*.ts`: los pagos facturables se copian de Odoo a `facturador_pagos`. Un pago se factura una sola vez: reclamo atómico de la fila, un mutex en memoria por emisor para la numeración (una sola instancia de la app) y `FECompConsultar` para recuperar emisiones interrumpidas.
- **Proceso automático**: `POST /api/facturador/procesar` con `Authorization: Bearer $FACTURADOR_CRON_TOKEN`. Sincroniza, repara emisiones colgadas, reintenta notas en Odoo y, si está activo, factura hasta 50 pagos pendientes vencidos. En el VPS, `crontab -e` del host:

      */5 * * * * curl -fsS -m 300 -X POST -H "Authorization: Bearer <token>" https://<dominio>/api/facturador/procesar > /dev/null

- **Variables**: `FACTURADOR_CLAVE_CIFRADO` (32 bytes base64; cifra las claves privadas de los emisores; cambiarla obliga a recargarlas), `FACTURADOR_CRON_TOKEN`, `FACTURADOR_ODOO_ESCRITURA` (`1` habilita escribir la constancia en `pos.order.internal_note`).
```

Sumar las tres variables a la tabla de `## Servicios externos (variables de entorno)` con el mismo formato que las existentes.

Verificar que el `curl` documentado (con `localhost:3000` y el token local) responde 200.

- [ ] **Paso 5: Checkpoint.** `feat(facturador): facturación manual y proceso automático`.

---

## Tarea 13: API del listado y sincronización a pedido

**OpenSpec:** 6.1, 6.2

**Archivos:**
- Crear: `src/lib/facturadorListado.ts`, `src/app/api/facturador/pagos/route.ts`, `src/app/api/facturador/sincronizar/route.ts`

**Interfaces:**
- Consume: `cargarConfigFacturador`; `estadoVisible`, `motivoNoFacturable`, `numeroCompleto`, `agrupar`, `totales`, `inicioDiaAR`; `sincronizarPagos`.
- Produce:
  - `type FiltrosFacturador = { metodos: number[]; cajas: string[]; desde: string; hasta: string; estado: EstadoVisible | ""; vista: Vista; pagina: number }`
  - `type PagoFila = { id: number; fechaPago: string; metodoNombre: string; cajaNombre: string; ordenNombre: string; cliente: string; monto: number; estado: EstadoVisible; numero: string | null; cae: string | null; caeVence: string | null; errorMensaje: string | null; motivo: string | null }`
  - `type RespuestaListado = { filas: PagoFila[]; periodos: Periodo[]; paginas: number; totales: Totales; automatico: { activo: boolean; horasEspera: number }; sinFechaInicio: boolean; opciones: { metodos: { id: number; nombre: string }[]; cajas: string[] } }`
  - `listarPagos(f: FiltrosFacturador): Promise<RespuestaListado>`
  - `filtrosDe(sp: URLSearchParams): FiltrosFacturador` (default: mes actual, vista día, página 1)
  - `GET /api/facturador/pagos?metodos=1,2&cajas=A|B&desde=YYYY-MM-DD&hasta=YYYY-MM-DD&estado=PENDIENTE&vista=dia&pagina=1` → `RespuestaListado`
  - `POST /api/facturador/sincronizar` → `{ nuevos }` | `502 { error }`

- [ ] **Paso 1: Implementar** `src/lib/facturadorListado.ts`:

```ts
// Listado del Facturador (design D9). Se trae el filtrado completo (cientos de filas por mes) y se
// pagina/agrupa/totaliza en memoria. ponytail: si un año supera ~20.000 pagos, pasar agrupación y totales a SQL.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import {
  agrupar, diaAR, estadoVisible, inicioDiaAR, motivoNoFacturable, numeroCompleto, totales,
  type EstadoVisible, type Periodo, type Totales, type Vista,
} from "@/lib/facturadorReglas";

const POR_PAGINA = 100;
const ESTADOS: EstadoVisible[] = ["PENDIENTE", "SUPERA_TOPE", "EN_PROCESO", "EMITIDA", "ERROR"];

export type FiltrosFacturador = { metodos: number[]; cajas: string[]; desde: string; hasta: string; estado: EstadoVisible | ""; vista: Vista; pagina: number };

export type PagoFila = {
  id: number; fechaPago: string; metodoNombre: string; cajaNombre: string; ordenNombre: string; cliente: string; monto: number;
  estado: EstadoVisible; numero: string | null; cae: string | null; caeVence: string | null; errorMensaje: string | null; motivo: string | null;
};

export type RespuestaListado = {
  filas: PagoFila[]; periodos: Periodo[]; paginas: number; totales: Totales;
  automatico: { activo: boolean; horasEspera: number }; sinFechaInicio: boolean;
  opciones: { metodos: { id: number; nombre: string }[]; cajas: string[] };
};

const esFecha = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function filtrosDe(sp: URLSearchParams): FiltrosFacturador {
  const hoy = diaAR(new Date());
  const estado = sp.get("estado") as EstadoVisible;
  const vista = sp.get("vista");
  return {
    metodos: (sp.get("metodos") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    cajas: (sp.get("cajas") ?? "").split("|").filter(Boolean),
    desde: esFecha(sp.get("desde")) ? sp.get("desde")! : `${hoy.slice(0, 7)}-01`,
    hasta: esFecha(sp.get("hasta")) ? sp.get("hasta")! : hoy,
    estado: ESTADOS.includes(estado) ? estado : "",
    vista: vista === "mes" || vista === "anio" ? vista : "dia",
    pagina: Math.max(1, Number(sp.get("pagina")) || 1),
  };
}

export async function listarPagos(f: FiltrosFacturador): Promise<RespuestaListado> {
  const [cfg, asociados] = await Promise.all([
    cargarConfigFacturador(),
    prisma.facturadorMetodo.findMany({ include: { emisor: { select: { activo: true } } } }),
  ]);
  const activoDe = new Map(asociados.map((m) => [m.odooMetodoId, m.emisor.activo]));
  const hastaExcl = new Date(inicioDiaAR(f.hasta).getTime() + 86_400_000);

  const filas = await prisma.facturadorPago.findMany({
    where: {
      fechaPago: { gte: inicioDiaAR(f.desde), lt: hastaExcl },
      ...(f.metodos.length ? { odooMetodoId: { in: f.metodos } } : {}),
      ...(f.cajas.length ? { cajaNombre: { in: f.cajas } } : {}),
      // Visibles: lo emitido siempre; lo demás, solo si el método sigue asociado y es desde la fecha de inicio.
      OR: [
        { estado: "EMITIDA" },
        {
          odooMetodoId: { in: asociados.map((m) => m.odooMetodoId) },
          ...(cfg.fechaInicio ? { fechaPago: { gte: inicioDiaAR(cfg.fechaInicio) } } : {}),
        },
      ],
    },
    orderBy: { fechaPago: "desc" },
  });

  const todas: PagoFila[] = filas.map((p) => {
    const monto = Number(p.monto);
    const estado = estadoVisible(p.estado, monto, cfg.tope);
    return {
      id: p.id, fechaPago: p.fechaPago.toISOString(), metodoNombre: p.metodoNombre, cajaNombre: p.cajaNombre,
      ordenNombre: p.ordenNombre, cliente: p.cliente, monto, estado,
      numero: p.cbteNro != null && p.ptoVta != null ? numeroCompleto(p.ptoVta, p.cbteNro) : null,
      cae: p.cae, caeVence: p.caeVence?.toISOString() ?? null, errorMensaje: p.errorMensaje,
      motivo: motivoNoFacturable(estado, activoDe.has(p.odooMetodoId) ? activoDe.get(p.odooMetodoId)! : null),
    };
  });
  const filtradas = f.estado ? todas.filter((p) => p.estado === f.estado) : todas;
  const base = filtradas.map((p) => ({ monto: p.monto, estado: p.estado, fechaPago: new Date(p.fechaPago) }));

  return {
    filas: f.vista === "dia" ? filtradas.slice((f.pagina - 1) * POR_PAGINA, f.pagina * POR_PAGINA) : [],
    periodos: f.vista === "dia" ? [] : agrupar(base, f.vista),
    paginas: Math.max(1, Math.ceil(filtradas.length / POR_PAGINA)),
    totales: totales(base),
    automatico: { activo: cfg.activo, horasEspera: cfg.horasEspera },
    sinFechaInicio: !cfg.fechaInicio,
    opciones: {
      metodos: asociados.map((m) => ({ id: m.odooMetodoId, nombre: m.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
      cajas: [...new Set(asociados.flatMap((m) => m.cajaNombre.split(", ")).filter(Boolean))].sort(),
    },
  };
}
```

Nota: las opciones de caja salen de las cajas de los métodos asociados; si en los datos `cajaNombre` del pago (de `pos.order.config_id`) no coincide con esos nombres, cambiar `opciones.cajas` a un `findMany({ distinct: ["cajaNombre"] })` sobre `facturadorPago`.

`src/app/api/facturador/pagos/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { filtrosDe, listarPagos } from "@/lib/facturadorListado";

export const GET = withAuth(async (req: NextRequest) => NextResponse.json(await listarPagos(filtrosDe(req.nextUrl.searchParams))), { roles: ["ADMIN"] });
```

`src/app/api/facturador/sincronizar/route.ts`:

```ts
import { NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { sincronizarPagos } from "@/lib/facturadorSync";

// POST: botón "Actualizar" y apertura de la pantalla.
export const POST = withAuth(async () => {
  try {
    return NextResponse.json(await sincronizarPagos());
  } catch (e) {
    console.error("[facturador] sincronizar", e);
    return NextResponse.json({ error: "Odoo no respondió. Probá de nuevo en unos minutos." }, { status: 502 });
  }
}, { roles: ["ADMIN"] });
```

- [ ] **Paso 2: Verificar**

```bash
curl -s -b "auth_token=<ADMIN>" -X POST localhost:3000/api/facturador/sincronizar     # {"nuevos":N}
curl -s -b "auth_token=<ADMIN>" -X POST localhost:3000/api/facturador/sincronizar     # {"nuevos":0}
curl -s -b "auth_token=<ADMIN>" "localhost:3000/api/facturador/pagos?desde=2026-11-01&hasta=2026-11-30" | jq '.totales'
curl -s -b "auth_token=<ADMIN>" "localhost:3000/api/facturador/pagos?desde=2026-01-01&hasta=2026-12-31&vista=mes" | jq '.periodos'
```

Esperado:
- la segunda sincronización da `nuevos: 0`;
- `totales.monto` coincide con `SELECT SUM(monto) FROM facturador_pagos WHERE fecha_pago >= '2026-11-01 03:00:00' AND fecha_pago < '2026-12-01 03:00:00'` (con los métodos asociados y desde la fecha de inicio);
- `periodos` tiene una fila por mes, la más reciente primero;
- hacer un pago combinado en el POS (parte método facturable, parte efectivo), sincronizar y comprobar que la fila nueva tiene **solo** el monto del método facturable (6.2 y 5.1).

- [ ] **Paso 3: Checkpoint.** `feat(facturador): API del listado`.

---

## Tarea 14: Pantalla del Facturador

**OpenSpec:** 6.3, 6.4

**Archivos:**
- Crear: `src/hooks/useFacturador.ts`, `src/app/(app)/facturador/page.module.css`
- Modificar: `src/app/(app)/facturador/page.tsx` (reemplaza la página mínima de la Tarea 9)

**Interfaces:**
- Consume: `GET /api/facturador/pagos`, `POST /api/facturador/sincronizar`, `POST /api/facturador/pagos/[id]/facturar`; tipos `FiltrosFacturador`, `RespuestaListado`, `PagoFila`; `queryKeys.facturador.pagos`.
- Produce: `useFacturadorPagos(f)`, `useSincronizarFacturador()`, `useFacturarPago()`.

- [ ] **Paso 1: Hook** — `src/hooks/useFacturador.ts`:

```ts
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { FiltrosFacturador, RespuestaListado } from "@/lib/facturadorListado";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? "Error de red");
  return body as T;
}

const qs = (f: FiltrosFacturador) =>
  new URLSearchParams({
    metodos: f.metodos.join(","), cajas: f.cajas.join("|"), desde: f.desde, hasta: f.hasta,
    estado: f.estado, vista: f.vista, pagina: String(f.pagina),
  }).toString();

export function useFacturadorPagos(f: FiltrosFacturador, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.facturador.pagos(f),
    queryFn: () => api<RespuestaListado>(`/api/facturador/pagos?${qs(f)}`),
    staleTime: 0,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSincronizarFacturador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ nuevos: number }>("/api/facturador/sincronizar", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["facturador", "pagos"] }),
  });
}

export function useFacturarPago() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<{ numero: string }>(`/api/facturador/pagos/${id}/facturar`, { method: "POST" }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["facturador", "pagos"] }),
  });
}
```

- [ ] **Paso 2: Página** — `src/app/(app)/facturador/page.tsx`:

```tsx
"use client";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Group, MultiSelect, Pagination, SegmentedControl, Select, Table, Text, TextInput, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/Base";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useFacturadorPagos, useFacturarPago, useSincronizarFacturador } from "@/hooks/useFacturador";
import type { FiltrosFacturador, PagoFila } from "@/lib/facturadorListado";
import { diaAR, type EstadoVisible, type Totales } from "@/lib/facturadorReglas";
import css from "./page.module.css";

const ETIQUETA: Record<EstadoVisible, string> = {
  PENDIENTE: "Pendiente", SUPERA_TOPE: "Supera el tope", EN_PROCESO: "En proceso", EMITIDA: "Emitida", ERROR: "Error",
};
const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fechaHora = (iso: string) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });

function filtrosIniciales(): FiltrosFacturador {
  const hoy = diaAR(new Date());
  return { metodos: [], cajas: [], desde: `${hoy.slice(0, 7)}-01`, hasta: hoy, estado: "", vista: "dia", pagina: 1 };
}

export default function FacturadorPage() {
  const [f, setF] = useState<FiltrosFacturador>(filtrosIniciales);
  const sync = useSincronizarFacturador();
  const { data, isLoading, error } = useFacturadorPagos(f, sync.isSuccess || sync.isError);
  const cambiar = (c: Partial<FiltrosFacturador>) => setF((x) => ({ ...x, pagina: 1, ...c }));

  // Al abrir: traer de Odoo los pagos nuevos.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => sync.mutate(), []);

  const actualizar = () =>
    sync.mutate(undefined, {
      onSuccess: (r) => notifications.show({ color: "green", message: r.nuevos ? `${r.nuevos} pagos nuevos` : "No hay pagos nuevos" }),
    });

  return (
    <>
      <PageHeader
        titulo="Facturador"
        subtitulo="Factura C a consumidor final de los cobros con métodos de monotributistas"
        acciones={<Button leftSection={<RefreshCw size={16} />} onClick={actualizar} loading={sync.isPending}>Actualizar</Button>}
      />

      {data && (
        <Alert color={data.automatico.activo ? "green" : "yellow"} className={css.aviso}>
          {data.automatico.activo
            ? `Facturación automática activa: factura los pagos pendientes pasadas ${data.automatico.horasEspera} horas.`
            : "La facturación automática está pausada. Se puede facturar a mano desde cada fila."}
          {data.sinFechaInicio && " Falta fijar la fecha de inicio en Configuración → Facturación."}
        </Alert>
      )}

      <div className={css.filtros}>
        <MultiSelect label="Método de pago" placeholder="Todos" data={(data?.opciones.metodos ?? []).map((m) => ({ value: String(m.id), label: m.nombre }))}
          value={f.metodos.map(String)} onChange={(v) => cambiar({ metodos: v.map(Number) })} clearable />
        <MultiSelect label="Caja" placeholder="Todas" data={data?.opciones.cajas ?? []} value={f.cajas} onChange={(v) => cambiar({ cajas: v })} clearable />
        <TextInput type="date" label="Desde" value={f.desde} onChange={(e) => e.currentTarget.value && cambiar({ desde: e.currentTarget.value })} />
        <TextInput type="date" label="Hasta" value={f.hasta} onChange={(e) => e.currentTarget.value && cambiar({ hasta: e.currentTarget.value })} />
        <Select label="Estado" placeholder="Todos" clearable value={f.estado || null}
          data={(Object.keys(ETIQUETA) as EstadoVisible[]).map((e) => ({ value: e, label: ETIQUETA[e] }))}
          onChange={(v) => cambiar({ estado: (v ?? "") as EstadoVisible | "" })} />
        <SegmentedControl value={f.vista} onChange={(v) => cambiar({ vista: v as FiltrosFacturador["vista"] })}
          data={[{ value: "dia", label: "Por día" }, { value: "mes", label: "Por mes" }, { value: "anio", label: "Por año" }]} />
      </div>

      {sync.isError ? (
        <Alert color="red" title="No se pudo cargar desde Odoo">
          {sync.error.message}
          <Group mt="sm"><Button variant="default" onClick={actualizar}>Reintentar</Button></Group>
        </Alert>
      ) : error ? (
        <Alert color="red">{(error as Error).message}</Alert>
      ) : isLoading || !data ? (
        <LoadingSpinner size={20} label="Cargando pagos…" />
      ) : (
        <>
          {f.vista === "dia" ? <TablaPagos filas={data.filas} /> : <TablaPeriodos periodos={data.periodos} />}
          {f.vista === "dia" && data.paginas > 1 && (
            <Group justify="center" mt="md"><Pagination total={data.paginas} value={f.pagina} onChange={(p) => setF((x) => ({ ...x, pagina: p }))} /></Group>
          )}
          <PieTotales t={data.totales} />
        </>
      )}
    </>
  );
}

function EstadoArca({ p }: { p: PagoFila }) {
  if (p.estado === "EMITIDA") {
    return (
      <div className={css.estado}>
        <Badge color="green">Emitida</Badge>
        <Text size="xs">C {p.numero} · CAE {p.cae}{p.caeVence ? ` (vence ${fecha(p.caeVence)})` : ""}</Text>
      </div>
    );
  }
  return (
    <div className={css.estado}>
      <Badge color="red">{ETIQUETA[p.estado]}</Badge>
      {p.estado === "ERROR" && p.errorMensaje && <Text size="xs" className={css.error}>{p.errorMensaje}</Text>}
    </div>
  );
}

function BotonFacturar({ p }: { p: PagoFila }) {
  const facturar = useFacturarPago();
  const boton = (
    <Button size="xs" disabled={!!p.motivo} loading={facturar.isPending && facturar.variables === p.id}
      onClick={() => facturar.mutate(p.id, {
        onSuccess: (r) => notifications.show({ color: "green", message: `Factura C ${r.numero} emitida` }),
        onError: (e) => notifications.show({ color: "red", title: "No se pudo facturar", message: e.message }),
      })}>
      Facturar
    </Button>
  );
  return p.motivo ? <Tooltip label={p.motivo}><span>{boton}</span></Tooltip> : boton;
}

function TablaPagos({ filas }: { filas: PagoFila[] }) {
  if (!filas.length) return <Text c="dimmed">No hay pagos para estos filtros.</Text>;
  return (
    <Table.ScrollContainer minWidth={960}>
      <Table className={css.tabla}>
        <Table.Thead>
          <Table.Tr><Table.Th>Fecha</Table.Th><Table.Th>Método</Table.Th><Table.Th>Caja</Table.Th><Table.Th>Orden</Table.Th><Table.Th>Cliente</Table.Th><Table.Th className={css.num}>Monto</Table.Th><Table.Th>Estado ARCA</Table.Th><Table.Th /></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {filas.map((p) => (
            <Table.Tr key={p.id} data-rojo={p.estado === "SUPERA_TOPE" || undefined}>
              <Table.Td>{fechaHora(p.fechaPago)}</Table.Td>
              <Table.Td>{p.metodoNombre}</Table.Td>
              <Table.Td>{p.cajaNombre}</Table.Td>
              <Table.Td>{p.ordenNombre}</Table.Td>
              <Table.Td>{p.cliente || "—"}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.monto)}</Table.Td>
              <Table.Td><EstadoArca p={p} /></Table.Td>
              <Table.Td><BotonFacturar p={p} /></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function TablaPeriodos({ periodos }: { periodos: { periodo: string; cantidad: number; emitido: number; noEmitido: number; superaTope: number }[] }) {
  if (!periodos.length) return <Text c="dimmed">No hay pagos para estos filtros.</Text>;
  return (
    <Table.ScrollContainer minWidth={600}>
      <Table className={css.tabla}>
        <Table.Thead>
          <Table.Tr><Table.Th>Período</Table.Th><Table.Th className={css.num}>Pagos</Table.Th><Table.Th className={css.num}>Emitido</Table.Th><Table.Th className={css.num}>No emitido</Table.Th><Table.Th className={css.num}>Supera el tope</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {periodos.map((p) => (
            <Table.Tr key={p.periodo}>
              <Table.Td>{p.periodo}</Table.Td>
              <Table.Td className={css.num}>{p.cantidad}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.emitido)}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.noEmitido)}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.superaTope)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function PieTotales({ t }: { t: Totales }) {
  const item = (etiqueta: string, s: { cantidad: number; monto: number }) => (
    <div className={css.total}><span className={css.totalEtiqueta}>{etiqueta}</span><strong>{pesos.format(s.monto)}</strong><span>{s.cantidad} pagos</span></div>
  );
  return (
    <div className={css.totales}>
      {item("Total filtrado", t)}
      {item("Emitido", t.emitido)}
      {item("Pendiente (incluye Error)", t.pendiente)}
      {item("Supera el tope", t.superaTope)}
    </div>
  );
}
```

- [ ] **Paso 3: Estilos** — `src/app/(app)/facturador/page.module.css` (el breakpoint `639px` es el valor de `MQ_MOVIL` en `src/lib/breakpoints.ts`; si `estilos:check` exige otra forma para media queries en CSS, copiar la que usa `src/components/layout/Shell.module.css`):

```css
.aviso {
  margin-bottom: 16px;
}

.filtros {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 16px;
}

.tabla tr[data-rojo] td {
  background: color-mix(in srgb, var(--cs-error) 14%, transparent);
  color: var(--cs-error);
}

.num {
  text-align: right;
  font-family: var(--cs-numeros-fuente);
  white-space: nowrap;
}

.estado {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.error {
  color: var(--cs-error);
  max-width: 280px;
}

.totales {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
  padding: 12px 16px;
  background: var(--cs-superficie);
  border: 1px solid var(--cs-borde);
  border-radius: var(--cs-radio-medio);
}

.total {
  display: flex;
  flex-direction: column;
  font-size: var(--cs-tam-texto-chico);
  color: var(--cs-texto-secundario);
}

.total strong {
  font-family: var(--cs-numeros-fuente);
  font-size: var(--cs-tam-texto);
  color: var(--cs-texto);
}

.totalEtiqueta {
  font-size: var(--cs-tam-etiqueta);
}

@media (max-width: 639px) {
  .filtros > * {
    flex: 1 1 100%;
  }

  .totales {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
```

- [ ] **Paso 4: Verificar** escenarios de `specs/facturador-listado` (`pnpm dev`, ADMIN):
  - Abrir: sincroniza, muestra el mes actual del más reciente al más antiguo, con todas las columnas.
  - Pago combinado: la fila muestra solo el monto del método facturable.
  - Filtrar por caja + estado Pendiente: solo esas filas; los totales cambian y coinciden con la suma de las filas visibles.
  - Vista por mes / por año: una fila por período con cantidad, emitido, no emitido y supera el tope.
  - Emitida: badge verde con número y CAE. Error: badge rojo con el mensaje de ARCA y botón habilitado.
  - Supera el tope: toda la fila en rojo, leyenda "Supera el tope", botón deshabilitado con tooltip "Supera el tope".
  - Facturar un pendiente: el botón muestra carga, notificación verde con el número, la fila pasa a Emitida.
  - Automático pausado: aviso amarillo visible.
  - Odoo caído: poner temporalmente `ODOO_URL=http://localhost:9` en `.env`, reiniciar `pnpm dev`, abrir → `Alert` rojo "No se pudo cargar desde Odoo" con Reintentar en lugar de la tabla; los filtros siguen como estaban. Restaurar `ODOO_URL`.
  - Celular (6.4): DevTools en 390 px → filtros apilados, tabla con scroll horizontal, totales en 2 columnas.

Run: `pnpm lint && pnpm estilos:check`
Esperado: sin errores nuevos.

- [ ] **Paso 5: Checkpoint.** `feat(facturador): pantalla del Facturador`.

---

## Tarea 15: Integración y cierre

**OpenSpec:** 7.1, 7.2

- [ ] **Paso 1: Recorrido completo en homologación** (7.1). Con autorización del usuario para escribir en Odoo, `FACTURADOR_ODOO_ESCRITURA=1` y la orden de prueba de la Tarea 0:
  1. Configuración → Facturación: emisor de homologación cargado, el método de la orden de prueba asociado, fecha de inicio ≤ la fecha del pago.
  2. Facturador → Actualizar → aparece el pago.
  3. Facturar a mano → verde con número; en Odoo, la nota interna de la orden suma `Factura C 000X-0000000N · CAE … · $…`.
  4. Activar el automático con **0** horas; correr el `curl` del proceso → los pendientes bajo el tope se emiten (`emitidos > 0`) y sus notas se escriben.
  5. Volver a pausar el automático y poner `FACTURADOR_ODOO_ESCRITURA=0` si el usuario no quiere dejarlo activo.

- [ ] **Paso 2: Verificaciones finales** (7.2)

```bash
pnpm afip:check
pnpm lint
pnpm build
pnpm estilos:check
npx @fission-ai/openspec validate facturador --strict
```

Esperado: todo en verde (salvo los 6 errores de lint previos y ajenos a este cambio; confirmar que la cantidad no subió).

- [ ] **Paso 3: Revisión.** Correr el subagente `revisor` sobre el diff de la rama contra `main` y resolver lo que encuentre.

- [ ] **Paso 4: Checkpoint final.** Mostrar el resumen al usuario. Pendiente fuera de este plan (Workflow follow-up de `tasks.md`): pasar emisores a producción, cargar el `crontab` del VPS y archivar con `/opsx:archive`.

---

## Cobertura del spec

| Requisito | Tarea |
|---|---|
| Pestaña Facturación (solo ADMIN) | 8, 9 |
| Alta/edición de emisores, CUIT válido y único, cert/clave | 4, 7, 8 |
| Protección de la clave | 4 (cifrado), 7 (`emisorDto`, clave vacía conserva) |
| Vencimiento del certificado visible | 7 (`certVence`), 8 (badge ≤30 días) |
| Baja lógica de emisores | 7 (`activo`), 4 (`motivoNoFacturable`), 12 (automático filtra activos) |
| Asociación método → emisor | 6, 7, 8 |
| Parámetros automáticos (0–720 h, tope, pausado por defecto) | 5, 7, 8 |
| Fecha de inicio obligatoria para activar | 7, 8, 10, 13 |
| Pagos facturables (monto > 0, no cambio, desde inicio, pago combinado) | 6, 10 |
| Estados y Supera el tope (= tope es facturable) | 4, 13 |
| Contenido de la Factura C | 3 |
| Un comprobante por pago | 11 (reclamo + `@unique`), 12 (prueba simultánea) |
| Numeración correlativa por emisor | 4 (mutex), 11 |
| Recuperación ante fallas | 11, 12 |
| Rechazo de ARCA con códigos visibles y reintento | 3, 11, 14 |
| Datos del comprobante emitido | 5, 11, 14 |
| Constancia en Odoo con reintento | 6, 11, 12, 15 |
| Facturación manual | 12, 14 |
| Facturación automática + credencial propia | 9, 12 |
| Autenticación por emisor, ticket reutilizado | 2, 5, 11 |
| Listado, filtros, agrupación, indicador, botón, totales, aviso, Odoo caído | 13, 14 |
| Roles y permisos | 9 |
