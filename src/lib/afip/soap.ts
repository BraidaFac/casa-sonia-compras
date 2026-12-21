/* eslint-disable @typescript-eslint/no-explicit-any -- cuerpos SOAP sin esquema */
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
