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

/** Verifica que ambos PEM se lean, que la clave sea la del certificado y que el certificado sea del CUIT dado. Devuelve el vencimiento. */
export function validarCertificado(certPem: string, keyPem: string, cuit: string): { vence: Date } {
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
  if (!pub.n || !key?.n || pub.n.compareTo(key.n) !== 0) throw new Error("La clave privada no corresponde al certificado");
  // ARCA pone el titular en el subject como serialNumber = "CUIT 20123456786".
  const titular = String(cert.subject.getField({ type: "2.5.4.5" })?.value ?? "").replace(/\D/g, "");
  if (!titular) throw new Error("El certificado no indica a qué CUIT pertenece");
  if (titular !== cuit) throw new Error(`El certificado es del CUIT ${titular}, no del ${cuit}`);
  return { vence: cert.validity.notAfter };
}
