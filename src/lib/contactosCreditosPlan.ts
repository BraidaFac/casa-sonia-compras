// Aplicación de créditos de clientes: plan puro (qué crédito cancela qué cuota) y recorrido de cuentas con Odoo inyectado.
// Sin imports para que el script de verificación lo corra con node.

/** Línea abierta de cuentas a cobrar. `saldo` < 0 = crédito, > 0 = deuda. */
export type LineaAbierta = { id: number; comprobante: string; vencimiento: string; saldo: number };
export type CuentaCreditos = { partnerId: number; contacto: string; creditos: LineaAbierta[]; deudas: LineaAbierta[] };

export type Aplicacion = {
  creditoLineId: number;
  creditoComprobante: string;
  deudaLineId: number;
  deudaComprobante: string;
  vencimiento: string;
  importe: number;
};

const orden = (a: LineaAbierta, b: LineaAbierta) => a.vencimiento.localeCompare(b.vencimiento) || a.id - b.id;
const centavos = (n: number) => Math.round(Math.abs(n) * 100);

/** Créditos del más viejo al más nuevo contra cuotas por vencimiento; cada par por el menor de los dos saldos. */
export function planificarAplicaciones(creditos: LineaAbierta[], deudas: LineaAbierta[]): Aplicacion[] {
  const cs = creditos.filter((l) => l.saldo < 0).sort(orden).map((l) => ({ l, resto: centavos(l.saldo) }));
  const ds = deudas.filter((l) => l.saldo > 0).sort(orden).map((l) => ({ l, resto: centavos(l.saldo) }));
  const out: Aplicacion[] = [];
  let i = 0;
  let j = 0;
  while (i < cs.length && j < ds.length) {
    const c = cs[i];
    const d = ds[j];
    const m = Math.min(c.resto, d.resto);
    if (m > 0) {
      out.push({
        creditoLineId: c.l.id,
        creditoComprobante: c.l.comprobante,
        deudaLineId: d.l.id,
        deudaComprobante: d.l.comprobante,
        vencimiento: d.l.vencimiento,
        importe: m / 100,
      });
    }
    c.resto -= m;
    d.resto -= m;
    if (!c.resto) i++;
    if (!d.resto) j++;
  }
  return out;
}

export type ResultadoCuenta = { partnerId: number; contacto: string; aplicadas: Aplicacion[]; error?: { aplicacion?: Aplicacion; mensaje: string } };

export type OdooCreditos = {
  /** Créditos y deudas abiertos actuales de un contacto (se relee antes de aplicar). */
  leer: (partnerId: number) => Promise<CuentaCreditos | undefined>;
  conciliar: (creditoLineId: number, deudaLineId: number) => Promise<unknown>;
  actualizarCampo: (partnerId: number) => Promise<void>;
};

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 2000);

/**
 * Aplica los créditos de cada contacto. Un error corta ese contacto (los pares siguientes dependen de los saldos)
 * pero no los demás. Al final de cada contacto actualiza el campo «créditos por aplicar» y llama a `alTerminarContacto`
 * (registro y renovación del lock).
 */
export async function aplicarCuentas(
  partnerIds: number[],
  odoo: OdooCreditos,
  alTerminarContacto: (r: ResultadoCuenta) => Promise<unknown> = async () => {},
): Promise<ResultadoCuenta[]> {
  const out: ResultadoCuenta[] = [];
  for (const partnerId of partnerIds) {
    const r: ResultadoCuenta = { partnerId, contacto: String(partnerId), aplicadas: [] };
    out.push(r);
    let aplicacion: Aplicacion | undefined;
    try {
      const cuenta = await odoo.leer(partnerId); // undefined = contacto archivado: no hay nada que aplicar
      if (cuenta) r.contacto = cuenta.contacto;
      for (aplicacion of cuenta ? planificarAplicaciones(cuenta.creditos, cuenta.deudas) : []) {
        await odoo.conciliar(aplicacion.creditoLineId, aplicacion.deudaLineId);
        r.aplicadas.push(aplicacion);
      }
      aplicacion = undefined;
    } catch (e) {
      r.error = { aplicacion, mensaje: mensaje(e) };
    }
    try {
      await odoo.actualizarCampo(partnerId);
    } catch (e) {
      r.error ??= { mensaje: `No se pudo actualizar «créditos por aplicar»: ${mensaje(e)}` };
    }
    await alTerminarContacto(r);
  }
  return out;
}
