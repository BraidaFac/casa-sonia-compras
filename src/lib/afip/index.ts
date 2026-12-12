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
export { cuitValido, validarCertificado } from "./validar.ts";
