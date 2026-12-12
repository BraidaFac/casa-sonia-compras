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
