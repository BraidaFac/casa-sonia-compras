/* eslint-disable @typescript-eslint/no-explicit-any -- respuestas SOAP sin esquema */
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
