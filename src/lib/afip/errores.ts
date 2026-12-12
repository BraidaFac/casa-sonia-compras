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
