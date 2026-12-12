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
