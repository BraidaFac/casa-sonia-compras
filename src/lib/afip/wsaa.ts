/* eslint-disable @typescript-eslint/no-explicit-any -- cuerpos SOAP sin esquema */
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
