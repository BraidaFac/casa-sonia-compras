// Reglas puras de Contactos: documento, configuración de crédito y evaluación de cuenta corriente.
// Sin dependencias de servidor: se usan en la API, en la UI y en scripts de verificación.

// ─── Documento ──────────────────────────────────────────────────────────────

export type Sexo = "M" | "F";

const PESOS_CUIT = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Dígito verificador de los primeros 10 dígitos de un CUIT/CUIL (10 = inválido). */
function digitoCuit(base10: string): number {
  const suma = PESOS_CUIT.reduce((s, p, i) => s + p * Number(base10[i]), 0);
  const r = 11 - (suma % 11);
  return r === 11 ? 0 : r;
}

export const soloDigitos = (s: string) => s.replace(/\D/g, "");

export function cuitValido(doc: string): boolean {
  const d = soloDigitos(doc);
  return d.length === 11 && digitoCuit(d.slice(0, 10)) === Number(d[10]);
}

export const esEmpresa = (doc: string) => /^(30|33|34)\d{9}$/.test(soloDigitos(doc));

/**
 * Teléfono argentino → 10 dígitos (característica + número) o null si no cierra.
 * Quita +54, el 9 de celulares, el 0 inicial y el 15 tras la característica (de 2 a 4 dígitos) solo si así quedan 10.
 */
export function normalizarTelefonoAR(entrada: string): string | null {
  let d = soloDigitos(entrada);
  if (d.startsWith("54") && d.length > 10) d = d.slice(2);
  if (d.startsWith("9") && d.length === 11) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12) {
    const k = [2, 3, 4].find((k) => d.slice(k, k + 2) === "15");
    if (k) d = d.slice(0, k) + d.slice(k + 2);
  }
  return d.length === 10 ? d : null;
}

export const formatearCuit =(d: string) => (d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d[10]}` : d);

/** CUIL de una persona a partir de DNI y sexo (regla de ARCA: 20/27, o 23 si el verificador da 10). */
export function cuilDesdeDni(dni: string, sexo: Sexo): string {
  const d = soloDigitos(dni).padStart(8, "0");
  const pref = sexo === "M" ? "20" : "27";
  const v = digitoCuit(pref + d);
  if (v !== 10) return `${pref}${d}${v}`;
  return `23${d}${sexo === "M" ? 9 : 4}`;
}

export type Documento = { digitos: string; tipo: "CUIT" | "DNI"; empresa: boolean; dni: string | null };

/** Interpreta lo que tipea el usuario. `null` = no es un CUIT/CUIL válido ni un DNI. */
export function parsearDocumento(entrada: string): Documento | null {
  const d = soloDigitos(entrada);
  if (d.length === 11) {
    if (!cuitValido(d)) return null;
    const empresa = esEmpresa(d);
    return { digitos: d, tipo: "CUIT", empresa, dni: empresa ? null : String(Number(d.slice(2, 10))) };
  }
  if (d.length >= 7 && d.length <= 8) return { digitos: d, tipo: "DNI", empresa: false, dni: String(Number(d)) };
  return null;
}

/** Formas en que el documento puede estar guardado en `vat` de Odoo (con y sin guiones, CUIT o DNI). */
export function variantesVat(doc: Documento, sexo?: Sexo): string[] {
  const out = new Set<string>();
  const cuits = doc.tipo === "CUIT" ? [doc.digitos] : sexo ? [cuilDesdeDni(doc.digitos, sexo)] : [];
  for (const c of cuits) {
    out.add(c);
    out.add(formatearCuit(c));
  }
  if (doc.dni) {
    out.add(doc.dni);
    out.add(doc.dni.padStart(8, "0"));
  }
  return [...out];
}

// ─── Informe Veraz (formato interno) ────────────────────────────────────────

export type InformeVeraz = {
  documento: string; // CUIT/CUIL, solo dígitos
  empresa: boolean;
  nombre: string;
  sexo: Sexo | null;
  fechaNacimiento: string | null; // YYYY-MM-DD
  condicionIva: string | null;
  domicilios: { calle: string; ciudad: string; provincia: string; cp: string }[];
  telefonos: string[];
  score: number | null; // 1–999
  bcra: { periodo: string; entidad: string; situacion: number; monto: number }[]; // periodo YYYY-MM
  chequesRechazados: { fecha: string; monto: number; causal: string }[];
  juicios: { fecha: string; tipo: string; monto: number | null }[];
};

// ─── Configuración ──────────────────────────────────────────────────────────

export type Tramo = { desde: number; hasta: number; limite: number };
export type Condicion = { habilitada: boolean; meses: number };

export type ReglasCredito = {
  tramos: Tramo[];
  edad: { minima: number; tope: number };
  condiciones: { bcra: Condicion; cheques: Condicion; juicios: Condicion };
  toleranciaDias: number;
  validezConsultaDias: number;
  etiquetas: {
    cuentaAbierta: number | null;
    sinCuenta: number | null;
    listaNegra: number | null;
    afectados: number | null;
    proveedores: number[];
  };
  plazoPagoId: number | null;
  /** Etiqueta que la recategorización automática deja a los clientes sin compras hace un año o más; null = no corre. */
  recategorizacion: { etiquetaId: number | null };
};

export const REGLAS_DEFAULT: ReglasCredito = {
  tramos: [
    { desde: 1, hasta: 499, limite: 0 },
    { desde: 500, hasta: 649, limite: 300_000 },
    { desde: 650, hasta: 799, limite: 600_000 },
    { desde: 800, hasta: 899, limite: 1_200_000 },
    { desde: 900, hasta: 999, limite: 2_000_000 },
  ],
  edad: { minima: 22, tope: 300_000 },
  condiciones: {
    bcra: { habilitada: true, meses: 24 },
    cheques: { habilitada: true, meses: 12 },
    juicios: { habilitada: true, meses: 60 },
  },
  toleranciaDias: 20,
  validezConsultaDias: 30,
  // ids de res.partner.category en producción
  etiquetas: { cuentaAbierta: 6, sinCuenta: 13, listaNegra: 12, afectados: 9, proveedores: [100, 99] },
  plazoPagoId: 8,
  recategorizacion: { etiquetaId: null },
};

/** Devuelve el error para el usuario o null si los tramos cubren 1–999 sin huecos ni superposición. */
export function validarTramos(tramos: Tramo[]): string | null {
  if (!tramos.length) return "Cargá al menos un tramo.";
  const ts = [...tramos].sort((a, b) => a.desde - b.desde);
  for (const t of ts) {
    if (![t.desde, t.hasta, t.limite].every(Number.isFinite)) return "Hay valores vacíos en los tramos.";
    if (t.desde > t.hasta) return `El tramo ${t.desde}–${t.hasta} está invertido.`;
    if (t.limite < 0) return "Un límite no puede ser negativo.";
  }
  if (ts[0].desde !== 1) return "El primer tramo debe empezar en 1.";
  if (ts[ts.length - 1].hasta !== 999) return "El último tramo debe terminar en 999.";
  for (let i = 1; i < ts.length; i++) {
    if (ts[i].desde <= ts[i - 1].hasta) return `Los tramos ${ts[i - 1].desde}–${ts[i - 1].hasta} y ${ts[i].desde}–${ts[i].hasta} se superponen.`;
    if (ts[i].desde !== ts[i - 1].hasta + 1) return `Falta cubrir del ${ts[i - 1].hasta + 1} al ${ts[i].desde - 1}.`;
  }
  return null;
}

export function validarReglas(r: ReglasCredito): string | null {
  const err = validarTramos(r.tramos);
  if (err) return err;
  const enteros = [r.edad.minima, r.edad.tope, r.toleranciaDias, r.validezConsultaDias, r.condiciones.bcra.meses, r.condiciones.cheques.meses, r.condiciones.juicios.meses];
  if (enteros.some((n) => !Number.isInteger(n) || n < 0)) return "Edad, tope, días y meses deben ser enteros no negativos.";
  return null;
}

/** Completa una configuración guardada con los valores por defecto (por si se agregan campos). */
export function conDefaults(guardado: Partial<ReglasCredito> | null | undefined): ReglasCredito {
  const g = guardado ?? {};
  return {
    ...REGLAS_DEFAULT,
    ...g,
    edad: { ...REGLAS_DEFAULT.edad, ...g.edad },
    condiciones: {
      bcra: { ...REGLAS_DEFAULT.condiciones.bcra, ...g.condiciones?.bcra },
      cheques: { ...REGLAS_DEFAULT.condiciones.cheques, ...g.condiciones?.cheques },
      juicios: { ...REGLAS_DEFAULT.condiciones.juicios, ...g.condiciones?.juicios },
    },
    etiquetas: { ...REGLAS_DEFAULT.etiquetas, ...g.etiquetas },
    recategorizacion: { ...REGLAS_DEFAULT.recategorizacion, ...g.recategorizacion },
  };
}

// ─── Evaluación ─────────────────────────────────────────────────────────────

/** Límite 0 o 1 = sin cuenta corriente (1 es la convención de Odoo para "crédito anulado"). */
export const tieneCuenta = (limite: number) => limite > 1;

/**
 * Estado de la cuenta corriente para mostrar. Límite 1 = sin crédito; la etiqueta "sin cuenta"
 * (la que pone el alta cuando no califica) distingue "nunca se abrió" de "se cerró".
 */
export type EstadoCuenta = "CON" | "SIN" | "NUNCA" | "NEGRA";
export function estadoCuenta(limite: number, etiquetas: number[], e: { listaNegra: number | null; sinCuenta: number | null }): EstadoCuenta {
  if (e.listaNegra != null && etiquetas.includes(e.listaNegra)) return "NEGRA";
  if (tieneCuenta(limite)) return "CON";
  return e.sinCuenta != null && etiquetas.includes(e.sinCuenta) ? "NUNCA" : "SIN";
}

export const tramoDe = (score: number, tramos: Tramo[]) => tramos.find((t) => score >= t.desde && score <= t.hasta) ?? null;

export const scoreMinimo = (tramos: Tramo[]) =>
  [...tramos].sort((a, b) => a.desde - b.desde).find((t) => t.limite > 0)?.desde ?? null;

/** Fecha (YYYY-MM-DD) n meses antes de hoy. */
export function mesesAtras(hoy: string, n: number): string {
  const [y, m, d] = hoy.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 - n, d));
  return t.toISOString().slice(0, 10);
}

export function edadEn(fechaNacimiento: string, hoy: string): number {
  const [y, m, d] = fechaNacimiento.split("-").map(Number);
  const [hy, hm, hd] = hoy.split("-").map(Number);
  return hy - y - (hm < m || (hm === m && hd < d) ? 1 : 0);
}

export type ContactoOdooCredito = { limite: number; etiquetas: number[]; deuda: number };

export type Caso = "NUEVO" | "SIN_CUENTA" | "CON_CUENTA" | "LISTA_NEGRA";

export type ReglaResultado = { clave: string; nombre: string; ok: boolean; detalle: string; bloquea: boolean };

export type Evaluacion = {
  caso: Caso;
  califica: boolean;
  limite: number; // límite que le corresponde (0 si no califica)
  tramo: Tramo | null;
  reglas: ReglaResultado[];
  motivos: string[]; // reglas que bloquean y fallaron
  avisos: string[];
};

const pesos = (n: number) => `$ ${n.toLocaleString("es-AR")}`;

export function casoDe(contacto: ContactoOdooCredito | null, r: ReglasCredito): Caso {
  if (!contacto) return "NUEVO";
  if (r.etiquetas.listaNegra != null && contacto.etiquetas.includes(r.etiquetas.listaNegra)) return "LISTA_NEGRA";
  if (tieneCuenta(contacto.limite) || (r.etiquetas.afectados != null && contacto.etiquetas.includes(r.etiquetas.afectados))) return "CON_CUENTA";
  return "SIN_CUENTA";
}

/**
 * Calcula si el contacto califica para cuenta corriente y con qué límite.
 * `informe` null = Veraz sin datos o no disponible: nunca califica.
 * La usan el aviso temprano y la evaluación final, así nunca se contradicen.
 */
export function evaluarCredito(
  informe: InformeVeraz | null,
  contacto: ContactoOdooCredito | null,
  r: ReglasCredito,
  hoy: string,
): Evaluacion {
  const caso = casoDe(contacto, r);
  const reglas: ReglaResultado[] = [];
  const avisos: string[] = [];
  const add = (clave: string, nombre: string, ok: boolean, detalle: string, bloquea = true) => reglas.push({ clave, nombre, ok, detalle, bloquea });

  add("listaNegra", "Lista negra", caso !== "LISTA_NEGRA", caso === "LISTA_NEGRA" ? "Está en la lista negra" : "No está en la lista negra");

  if (contacto && !tieneCuenta(contacto.limite)) {
    const debe = contacto.deuda > 0.005;
    add("deuda", "Deuda previa", !debe, debe ? `Debe ${pesos(contacto.deuda)}: tiene que saldarla antes de abrir la cuenta` : "Sin deuda");
  }

  let limite = 0;
  let tramo: Tramo | null = null;
  if (!informe) {
    add("veraz", "Informe Veraz", false, "Sin informe de Veraz");
  } else {
    if (informe.score == null) {
      add("score", "Score", false, "Veraz no informa score");
    } else {
      tramo = tramoDe(informe.score, r.tramos);
      limite = tramo?.limite ?? 0;
      const min = scoreMinimo(r.tramos);
      add("score", "Score", limite > 0, limite > 0 ? `Score ${informe.score}: ${pesos(limite)}` : `Score ${informe.score} (mínimo ${min ?? "—"})`);
    }

    const { bcra, cheques, juicios } = r.condiciones;
    const desdeMes = mesesAtras(hoy, bcra.meses).slice(0, 7);
    const peor = informe.bcra.filter((b) => b.periodo >= desdeMes).reduce((m, b) => Math.max(m, b.situacion), 1);
    add("bcra", "Situación BCRA", peor < 2, peor < 2 ? `Normal en los últimos ${bcra.meses} meses` : `Situación BCRA ${peor} en los últimos ${bcra.meses} meses`, bcra.habilitada);
    const nCh = informe.chequesRechazados.filter((c) => c.fecha >= mesesAtras(hoy, cheques.meses)).length;
    add("cheques", "Cheques rechazados", nCh === 0, nCh ? `${nCh} cheque${nCh > 1 ? "s" : ""} rechazado${nCh > 1 ? "s" : ""} en los últimos ${cheques.meses} meses` : `Ninguno en los últimos ${cheques.meses} meses`, cheques.habilitada);
    const nJ = informe.juicios.filter((j) => j.fecha >= mesesAtras(hoy, juicios.meses)).length;
    add("juicios", "Juicios", nJ === 0, nJ ? `${nJ} juicio${nJ > 1 ? "s" : ""} en los últimos ${juicios.meses} meses` : `Ninguno en los últimos ${juicios.meses} meses`, juicios.habilitada);

    if (!informe.empresa) {
      const edad = informe.fechaNacimiento ? edadEn(informe.fechaNacimiento, hoy) : null;
      const joven = edad == null || edad < r.edad.minima;
      if (joven && limite > r.edad.tope) {
        limite = r.edad.tope;
        avisos.push(edad == null ? `Edad desconocida: se aplica el tope de ${pesos(r.edad.tope)}` : `Tope por edad (${edad} años): ${pesos(r.edad.tope)}`);
      }
      add("edad", "Edad", !joven, edad == null ? "Veraz no informa la fecha de nacimiento" : `${edad} años${joven ? ` (menor de ${r.edad.minima}: tope ${pesos(r.edad.tope)})` : ""}`, false);
    }
  }

  const motivos = reglas.filter((x) => x.bloquea && !x.ok).map((x) => x.detalle);
  const califica = motivos.length === 0 && limite > 0;
  return { caso, califica, limite: califica ? limite : 0, tramo, reglas, motivos, avisos };
}
