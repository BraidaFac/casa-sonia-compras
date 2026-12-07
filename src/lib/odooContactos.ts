// Contactos ↔ Odoo: cliente con timeout, listado con saldos cacheado, búsqueda por documento y escrituras.
import { AsyncLocalStorage } from "node:async_hooks";
import { hoyAR } from "@/lib/tesoreria";
import {
  agruparResumen,
  type InfoComprobante,
  type LineaCxC,
  type Movimiento,
} from "@/lib/contactosResumen";
import type { CuentaCreditos } from "@/lib/contactosCreditosPlan";

const BASE_URL = `${process.env.ODOO_URL}/json/2`;
const TIMEOUT_MS = 30_000;

export class OdooContactosError extends Error {
  constructor(
    message: string,
    public tecnico: string,
  ) {
    super(message);
  }
}

const LECTURA = new Set([
  "search_read",
  "search_count",
  "search",
  "read",
  "fields_get",
  "formatted_read_group",
]);

const escrituras = new AsyncLocalStorage<{ hubo: boolean }>();
/** Corre `fn` y deja `reg.hubo = true` si alguna escritura en Odoo respondió bien (aunque `fn` falle después). */
export const registrarEscrituras = <T>(
  reg: { hubo: boolean },
  fn: () => Promise<T>,
) => escrituras.run(reg, fn);

export async function oc<T = unknown>(
  model: string,
  method: string,
  body: object = {},
): Promise<T> {
  if (!LECTURA.has(method) && process.env.CONTACTOS_ODOO_ESCRITURA !== "1") {
    throw new OdooContactosError(
      "La escritura de Contactos en Odoo está deshabilitada (CONTACTOS_ODOO_ESCRITURA).",
      `${model}.${method} bloqueado`,
    );
  }
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/${model}/${method}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.ODOO_API_KEY}`,
      },
      body: JSON.stringify({ context: { lang: "es_AR" }, ...body }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    throw new OdooContactosError(
      "Odoo no respondió.",
      `${model}.${method}: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg: string = err?.message || `HTTP ${res.status}`;
    console.error(`[contactos] ${model}.${method} falló`, msg);
    throw new OdooContactosError(msg, `${model}.${method}: ${msg}`);
  }
  const reg = escrituras.getStore();
  if (reg && !LECTURA.has(method)) reg.hubo = true;
  return res.json() as Promise<T>;
}

export const sr = <T>(
  model: string,
  domain: unknown[],
  fields: string[],
  options: object = {},
) => oc<T[]>(model, "search_read", { domain, fields, ...options });

export type M2O = [number, string] | false;
export const m2oId = (v: M2O) => (v ? v[0] : null);
export const m2oName = (v: M2O) => (v ? v[1] : "");

// ─── Campos de Studio para el score ─────────────────────────────────────────

export const CAMPO_SCORE = "x_studio_score_veraz";
export const CAMPO_FECHA_VERAZ = "x_studio_fecha_consulta_veraz";

let camposScore: Promise<boolean> | null = null;
/** true si existen los dos campos de Studio del score en res.partner (se consulta una vez por proceso). */
export function hayCamposScore(): Promise<boolean> {
  camposScore ??= oc<Record<string, unknown>>("res.partner", "fields_get", {
    attributes: ["type"],
  })
    .then((f) => CAMPO_SCORE in f && CAMPO_FECHA_VERAZ in f)
    .catch((e) => {
      camposScore = null;
      throw e;
    });
  return camposScore;
}

// ─── Exención de intereses (booleano de Studio) ─────────────────────────────

export const CAMPO_EXENTO = "x_studio_exento_interes";

/**
 * Pone la exención en `valor` a los contactos que no la tienen así. Devuelve los ids cambiados
 * (con su nombre) y los omitidos porque ya tenían ese valor.
 */
export async function setExentoInteres(
  ids: number[],
  valor: boolean,
): Promise<{ cambiados: { id: number; nombre: string }[]; omitidos: number[] }> {
  const actuales = await sr<PartnerRaw>(
    "res.partner",
    [["id", "in", ids]],
    ["name", CAMPO_EXENTO],
  );
  const cambiados = actuales
    .filter((p) => Boolean(p[CAMPO_EXENTO]) !== valor)
    .map((p) => ({ id: p.id, nombre: p.name }));
  const set = new Set(cambiados.map((c) => c.id));
  if (cambiados.length) {
    await oc("res.partner", "write", {
      ids: [...set],
      vals: { [CAMPO_EXENTO]: valor },
    });
    invalidarListado();
  }
  return { cambiados, omitidos: ids.filter((id) => !set.has(id)) };
}

// ─── Etiquetas (recategorización) ───────────────────────────────────────────

/** Etiquetas actuales de varios contactos, leídas de Odoo (no del caché). */
export async function etiquetasDe(ids: number[]): Promise<{ id: number; nombre: string; etiquetas: number[] }[]> {
  const ps = await sr<PartnerRaw>("res.partner", [["id", "in", ids]], ["name", "category_id"]);
  return ps.map((p) => ({ id: p.id, nombre: p.name, etiquetas: p.category_id }));
}

/** Deja a cada contacto exactamente con sus etiquetas: un `write` por conjunto final distinto. Invalida el caché del listado. */
export async function setEtiquetas(cambios: { id: number; etiquetas: number[] }[]): Promise<void> {
  const grupos = new Map<string, { etiquetas: number[]; ids: number[] }>();
  for (const c of cambios) {
    const etiquetas = [...new Set(c.etiquetas)].sort((a, b) => a - b);
    const k = etiquetas.join(",");
    const g = grupos.get(k) ?? { etiquetas, ids: [] };
    g.ids.push(c.id);
    grupos.set(k, g);
  }
  try {
    for (const g of grupos.values()) {
      await oc("res.partner", "write", { ids: g.ids, vals: { category_id: [[6, 0, g.etiquetas]] } });
    }
  } finally {
    if (cambios.length) invalidarListado();
  }
}

// ─── Intereses ──────────────────────────────────────────────────────────────

const DIARIO_INTERESES = "Intereses Cuentas Corrientes";
let diarioIntereses: Promise<number> | null = null;

/** Id del diario de intereses (por nombre; se consulta una vez por proceso). */
export function idDiarioIntereses(): Promise<number> {
  diarioIntereses ??= sr<{ id: number }>(
    "account.journal",
    [["name", "=", DIARIO_INTERESES]],
    ["id"],
    { limit: 1 },
  )
    .then(([d]) => {
      if (!d) throw new OdooContactosError(`No existe el diario "${DIARIO_INTERESES}" en Odoo.`, "diario de intereses");
      return d.id;
    })
    .catch((e) => {
      diarioIntereses = null;
      throw e;
    });
  return diarioIntereses;
}

export type InteresPendiente = {
  moveId: number;
  comprobante: string;
  partnerId: number;
  contacto: string;
  fecha: string;
  total: number;
  pendiente: number;
};

/** Intereses publicados y sin reversión de los contactos exentos (todos, sin importar la fecha). */
export async function interesesDeExentos(): Promise<InteresPendiente[]> {
  const diario = await idDiarioIntereses();
  const ms = await sr<{
    id: number;
    name: string;
    partner_id: M2O;
    date: string;
    amount_total: number;
    amount_residual: number;
  }>(
    "account.move",
    [
      ["journal_id", "=", diario],
      ["move_type", "=", "out_invoice"],
      ["state", "=", "posted"],
      ["reversal_move_ids", "=", false],
      [`partner_id.${CAMPO_EXENTO}`, "=", true],
    ],
    ["name", "partner_id", "date", "amount_total", "amount_residual"],
    { order: "partner_id asc, date asc" },
  );
  return ms.map((m) => ({
    moveId: m.id,
    comprobante: m.name,
    partnerId: m2oId(m.partner_id)!,
    contacto: m2oName(m.partner_id),
    fecha: m.date,
    total: m.amount_total,
    pendiente: m.amount_residual,
  }));
}

/**
 * Revierte un interés como el RINTER manual: nota de crédito en el mismo diario, publicada y conciliada
 * con el interés. Si el interés ya tiene reversión la adopta y solo completa lo que falte.
 * Devuelve el id de la reversión.
 */
export async function revertirInteres(moveId: number, fecha: string): Promise<number> {
  const leer = async () =>
    (
      await sr<{ id: number; journal_id: M2O; reversal_move_ids: number[] }>(
        "account.move",
        [["id", "=", moveId]],
        ["journal_id", "reversal_move_ids"],
      )
    )[0];
  const orig = await leer();
  if (!orig) throw new OdooContactosError("El interés no existe en Odoo.", `account.move ${moveId}`);

  let revId = orig.reversal_move_ids.at(-1);
  if (!revId) {
    const wiz = unId(
      await oc<number | number[]>("account.move.reversal", "create", {
        vals_list: [
          {
            move_ids: [[6, 0, [moveId]]],
            journal_id: m2oId(orig.journal_id),
            date: fecha,
            reason: "Exento de intereses",
          },
        ],
        context: { lang: "es_AR", active_model: "account.move", active_ids: [moveId] },
      }),
    );
    await oc("account.move.reversal", "refund_moves", { ids: [wiz] });
    revId = (await leer())?.reversal_move_ids.at(-1);
    if (!revId) throw new OdooContactosError("Odoo no creó la reversión.", `refund_moves ${moveId}`);
  }

  const [rev] = await sr<{ state: string }>("account.move", [["id", "=", revId]], ["state"]);
  if (rev?.state === "draft") await oc("account.move", "action_post", { ids: [revId] });

  const abiertas = await sr<{ id: number }>(
    "account.move.line",
    [
      ["move_id", "in", [moveId, revId]],
      ["account_id.account_type", "=", "asset_receivable"],
      ["reconciled", "=", false],
    ],
    ["id"],
  );
  if (abiertas.length > 1) await oc("account.move.line", "reconcile", { ids: abiertas.map((l) => l.id) });
  return revId;
}

// ─── Créditos por aplicar ───────────────────────────────────────────────────

export const CAMPO_CREDITOS = "x_studio_creditos_por_aplicar";


const CXC_ABIERTA = [
  ["account_id.account_type", "=", "asset_receivable"],
  ["parent_state", "=", "posted"],
  ["reconciled", "=", false],
];
const COMERCIAL = "partner_id.commercial_partner_id";

/**
 * Créditos y deudas abiertos por contacto comercial, de los contactos que tienen crédito (o de `partnerIds`).
 * Créditos: cualquier comprobante. Deudas: solo cuotas de facturas de cliente. Sin el diario de intereses para exentos.
 */
export async function lineasAbiertasCreditos(partnerIds?: number[]): Promise<CuentaCreditos[]> {
  const ids =
    partnerIds ??
    (
      await oc<Record<string, M2O>[]>("account.move.line", "formatted_read_group", {
        domain: [...CXC_ABIERTA, ["amount_residual", "<", 0], ["partner_id", "!=", false]],
        groupby: [COMERCIAL],
        aggregates: ["__count"],
      })
    )
      .map((g) => m2oId(g[COMERCIAL]))
      .filter((id): id is number => id != null);
  if (!ids.length) return [];

  const [lineas, partners, diarioIntereses] = await Promise.all([
    sr<{ id: number; move_name: string; move_type: string; journal_id: M2O; partner_id: M2O; date: string; date_maturity: string | false; amount_residual: number }>(
      "account.move.line",
      [...CXC_ABIERTA, [COMERCIAL, "in", ids], ["amount_residual", "!=", 0]],
      ["move_name", "move_type", "journal_id", "partner_id", "date", "date_maturity", "amount_residual"],
      { order: "date_maturity asc, id asc" },
    ),
    sr<{ id: number; name: string; [CAMPO_EXENTO]: boolean }>("res.partner", [["id", "in", ids]], ["name", CAMPO_EXENTO]),
    idDiarioIntereses(),
  ]);
  // partner de la línea → comercial (las líneas pueden estar a nombre de un contacto hijo)
  const hijos = [...new Set(lineas.map((l) => m2oId(l.partner_id)!))];
  const comercial = new Map(
    (await sr<{ id: number; commercial_partner_id: M2O }>("res.partner", [["id", "in", hijos]], ["commercial_partner_id"])).map((p) => [
      p.id,
      m2oId(p.commercial_partner_id) ?? p.id,
    ]),
  );

  const cuentas = new Map(
    partners.map((p) => [p.id, { cuenta: { partnerId: p.id, contacto: p.name, creditos: [], deudas: [] } as CuentaCreditos, exento: Boolean(p[CAMPO_EXENTO]) }]),
  );
  for (const l of lineas) {
    const c = cuentas.get(comercial.get(m2oId(l.partner_id)!)!);
    // Intereses de exentos (y sus reversiones sin conciliar) quedan para la reversión de intereses.
    if (!c || (c.exento && m2oId(l.journal_id) === diarioIntereses)) continue;
    const linea = { id: l.id, comprobante: l.move_name, vencimiento: l.date_maturity || l.date, saldo: l.amount_residual };
    if (l.amount_residual < 0) c.cuenta.creditos.push(linea);
    else if (l.move_type === "out_invoice") c.cuenta.deudas.push(linea);
  }
  return [...cuentas.values()].map((c) => c.cuenta);
}

/** Concilia una línea de crédito con una de deuda: Odoo aplica el menor de los dos saldos (conciliación parcial). */
export const conciliarPar = (creditoLineId: number, deudaLineId: number) =>
  oc("account.move.line", "reconcile", { ids: [creditoLineId, deudaLineId] });

/** Deja `x_studio_creditos_por_aplicar` como el ir.cron «Créditos» de Odoo: true si le queda crédito abierto. */
export async function actualizarCreditosPorAplicar(partnerId: number): Promise<void> {
  const [quedan, [p]] = await Promise.all([
    oc<number>("account.move.line", "search_count", { domain: [...CXC_ABIERTA, [COMERCIAL, "=", partnerId], ["amount_residual", "<", 0]] }),
    sr<{ id: number; [CAMPO_CREDITOS]: boolean }>("res.partner", [["id", "=", partnerId]], [CAMPO_CREDITOS]),
  ]);
  if (p && Boolean(p[CAMPO_CREDITOS]) !== quedan > 0) {
    await oc("res.partner", "write", { ids: [partnerId], vals: { [CAMPO_CREDITOS]: quedan > 0 } });
  }
}

// ─── Catálogos ──────────────────────────────────────────────────────────────

export type Opcion = { id: number; nombre: string };

export const etiquetasOdoo = async (): Promise<Opcion[]> =>
  (
    await sr<{ id: number; name: string }>(
      "res.partner.category",
      [],
      ["name"],
      { order: "name asc" },
    )
  ).map((e) => ({ id: e.id, nombre: e.name }));

export const plazosPagoOdoo = async (): Promise<Opcion[]> =>
  (
    await sr<{ id: number; name: string }>(
      "account.payment.term",
      [],
      ["name"],
      { order: "name asc" },
    )
  ).map((e) => ({ id: e.id, nombre: e.name }));

export const responsabilidadesOdoo = async (): Promise<Opcion[]> =>
  (
    await sr<{ id: number; name: string }>(
      "l10n_ar.afip.responsibility.type",
      [],
      ["name"],
      { order: "name asc" },
    )
  ).map((e) => ({ id: e.id, nombre: e.name }));

export const provinciasOdoo = async (): Promise<Opcion[]> =>
  (
    await sr<{ id: number; name: string }>(
      "res.country.state",
      [["country_id.code", "=", "AR"]],
      ["name"],
      { order: "name asc" },
    )
  ).map((e) => ({ id: e.id, nombre: e.name }));

// ─── Listado con saldos (caché 5 min) ───────────────────────────────────────

export type ContactoFila = {
  id: number;
  nombre: string;
  vat: string;
  telefono: string;
  ciudad: string;
  limite: number;
  etiquetas: number[];
  score: number | null;
  deuda: number;
  vencido: number;
  exento: boolean;
  /** Fecha (YYYY-MM-DD) de la última factura de cliente confirmada; null = nunca facturó. */
  ultimaFactura: string | null;
};

type PartnerRaw = {
  id: number;
  name: string;
  vat: string | false;
  phone: string | false;
  city: string | false;
  credit_limit: number;
  category_id: number[];
  [k: string]: unknown;
};

const CACHE_MS = 5 * 60_000;
let cache: { en: number; filas: Promise<ContactoFila[]> } | null = null;

export const invalidarListado = () => {
  cache = null;
};

/** Saldo pendiente de cuentas a cobrar por contacto. `vencido` = solo con vencimiento anterior a hoy. */
export async function saldosPorContacto(
  vencido: boolean,
  partnerIds?: number[],
): Promise<Map<number, number>> {
  const domain: unknown[] = [
    ["account_id.account_type", "=", "asset_receivable"],
    ["parent_state", "=", "posted"],
    ["reconciled", "=", false],
    ["partner_id", "!=", false],
  ];
  if (vencido) domain.push(["date_maturity", "<", hoyAR()]);
  if (partnerIds) domain.push(["partner_id", "in", partnerIds]);
  const grupos = await oc<{ partner_id: M2O; "amount_residual:sum": number }[]>(
    "account.move.line",
    "formatted_read_group",
    {
      domain,
      groupby: ["partner_id"],
      aggregates: ["amount_residual:sum"],
    },
  );
  return new Map(
    grupos
      .filter((g) => g.partner_id)
      .map((g) => [m2oId(g.partner_id)!, g["amount_residual:sum"] ?? 0]),
  );
}

/**
 * Fecha de la última factura de cliente confirmada por contacto comercial. No cuentan notas de crédito
 * ni los intereses, que Odoo emite como facturas de cliente pero no son compras.
 */
async function ultimasFacturas(): Promise<Map<number, string>> {
  const grupos = await oc<{ commercial_partner_id: M2O; "invoice_date:max": string | false }[]>(
    "account.move",
    "formatted_read_group",
    {
      domain: [
        ["move_type", "=", "out_invoice"],
        ["state", "=", "posted"],
        ["journal_id", "!=", await idDiarioIntereses()],
      ],
      groupby: ["commercial_partner_id"],
      aggregates: ["invoice_date:max"],
    },
  );
  return new Map(
    grupos
      .filter((g) => g.commercial_partner_id && g["invoice_date:max"])
      .map((g) => [m2oId(g.commercial_partner_id)!, g["invoice_date:max"] as string]),
  );
}

async function cargarListado(
  scoresLocales: () => Promise<Map<number, number>>,
): Promise<ContactoFila[]> {
  const conScore = await hayCamposScore();
  const campos = [
    "name",
    "vat",
    "phone",
    "city",
    "credit_limit",
    "category_id",
    CAMPO_EXENTO,
    ...(conScore ? [CAMPO_SCORE] : []),
  ];
  const partners: PartnerRaw[] = [];
  for (let offset = 0; ; offset += 2000) {
    const page = await sr<PartnerRaw>(
      "res.partner",
      [["parent_id", "=", false]],
      campos,
      { order: "name asc", limit: 2000, offset },
    );
    partners.push(...page);
    if (page.length < 2000) break;
  }
  const [deuda, vencido, locales, facturas] = await Promise.all([
    saldosPorContacto(false),
    saldosPorContacto(true),
    conScore ? null : scoresLocales(),
    ultimasFacturas(),
  ]);
  return partners.map((p) => ({
    id: p.id,
    nombre: p.name,
    vat: p.vat || "",
    telefono: p.phone || "",
    ciudad: p.city || "",
    limite: p.credit_limit ?? 0,
    etiquetas: p.category_id,
    score: conScore
      ? (p[CAMPO_SCORE] as number) || null
      : (locales?.get(p.id) ?? null),
    deuda: deuda.get(p.id) ?? 0,
    vencido: vencido.get(p.id) ?? 0,
    exento: Boolean(p[CAMPO_EXENTO]),
    ultimaFactura: facturas.get(p.id) ?? null,
  }));
}

/** Listado completo cacheado. `forzar` recarga aunque el caché esté vigente. */
export function listadoContactos(
  scoresLocales: () => Promise<Map<number, number>>,
  forzar = false,
): Promise<ContactoFila[]> {
  if (!forzar && cache && Date.now() - cache.en < CACHE_MS) return cache.filas;
  const filas = cargarListado(scoresLocales);
  cache = { en: Date.now(), filas };
  filas.catch(() => {
    if (cache?.filas === filas) cache = null;
  });
  return filas;
}

// ─── Búsqueda por documento ─────────────────────────────────────────────────

export type ContactoEncontrado = {
  id: number;
  nombre: string;
  vat: string;
  limite: number;
  etiquetas: number[];
  deuda: number;
};

export async function buscarPorVat(
  variantes: string[],
): Promise<ContactoEncontrado[]> {
  if (!variantes.length) return [];
  const ps = await sr<PartnerRaw>(
    "res.partner",
    [
      ["vat", "in", variantes],
      ["parent_id", "=", false],
    ],
    ["name", "vat", "credit_limit", "category_id"],
  );
  if (!ps.length) return [];
  const deuda = await saldosPorContacto(
    false,
    ps.map((p) => p.id),
  );
  return ps.map((p) => ({
    id: p.id,
    nombre: p.name,
    vat: p.vat || "",
    limite: p.credit_limit ?? 0,
    etiquetas: p.category_id,
    deuda: deuda.get(p.id) ?? 0,
  }));
}

// ─── Ficha ──────────────────────────────────────────────────────────────────

export type FichaOdoo = {
  id: number;
  nombre: string;
  vat: string;
  tipoDocumento: string;
  empresa: boolean;
  condicionIva: string;
  telefono: string;
  email: string;
  calle: string;
  ciudad: string;
  provincia: string;
  cp: string;
  etiquetas: number[];
  limite: number;
  toleranciaDias: number;
  plazoPago: string;
  score: number | null;
  fechaVeraz: string | null;
  adjuntosVeraz: { id: number; nombre: string; fecha: string }[];
  exentoInteres: boolean;
};

export async function fichaContacto(id: number): Promise<FichaOdoo | null> {
  const conScore = await hayCamposScore();
  const [p] = await sr<PartnerRaw>(
    "res.partner",
    [["id", "=", id]],
    [
      "name",
      "vat",
      "l10n_latam_identification_type_id",
      "is_company",
      "l10n_ar_afip_responsibility_type_id",
      "phone",
      "email",
      "street",
      "city",
      "state_id",
      "zip",
      "category_id",
      "credit_limit",
      "credit_tolerance_days",
      "property_payment_term_id",
      CAMPO_EXENTO,
      ...(conScore ? [CAMPO_SCORE, CAMPO_FECHA_VERAZ] : []),
    ],
  );
  if (!p) return null;
  const adj = await sr<{ id: number; name: string; create_date: string }>(
    "ir.attachment",
    [
      ["res_model", "=", "res.partner"],
      ["res_id", "=", id],
      ["name", "ilike", "veraz"],
      ["mimetype", "=", "application/pdf"],
    ],
    ["name", "create_date"],
    { order: "create_date desc" },
  );
  const s = (k: string) => (p[k] as string | false) || "";
  return {
    id: p.id,
    nombre: p.name,
    vat: p.vat || "",
    tipoDocumento: m2oName(p.l10n_latam_identification_type_id as M2O),
    empresa: Boolean(p.is_company),
    condicionIva: m2oName(p.l10n_ar_afip_responsibility_type_id as M2O),
    telefono: p.phone || "",
    email: s("email"),
    calle: s("street"),
    ciudad: p.city || "",
    provincia: m2oName(p.state_id as M2O),
    cp: s("zip"),
    etiquetas: p.category_id,
    limite: p.credit_limit ?? 0,
    toleranciaDias: (p.credit_tolerance_days as number) ?? 0,
    plazoPago: m2oName(p.property_payment_term_id as M2O),
    score: conScore ? (p[CAMPO_SCORE] as number) || null : null,
    fechaVeraz: conScore ? (p[CAMPO_FECHA_VERAZ] as string) || null : null,
    adjuntosVeraz: adj.map((a) => ({
      id: a.id,
      nombre: a.name,
      fecha: a.create_date,
    })),
    exentoInteres: Boolean(p[CAMPO_EXENTO]),
  };
}

export async function descargarAdjunto(
  id: number,
  partnerId: number,
): Promise<{ nombre: string; mimetype: string; datos: Buffer } | null> {
  const [a] = await sr<{ name: string; mimetype: string; datas: string }>(
    "ir.attachment",
    [
      ["id", "=", id],
      ["res_model", "=", "res.partner"],
      ["res_id", "=", partnerId],
      ["mimetype", "=", "application/pdf"],
    ],
    ["name", "mimetype", "datas"],
  );
  return a
    ? {
        nombre: a.name,
        mimetype: a.mimetype,
        datos: Buffer.from(a.datas, "base64"),
      }
    : null;
}

// ─── Escrituras ─────────────────────────────────────────────────────────────

const unId = (r: number | number[]) => (Array.isArray(r) ? r[0] : r);

export async function crearPartner(
  vals: Record<string, unknown>,
): Promise<number> {
  return unId(
    await oc<number | number[]>("res.partner", "create", { vals_list: [vals] }),
  );
}

export async function actualizarPartner(
  id: number,
  vals: Record<string, unknown>,
): Promise<void> {
  await oc("res.partner", "write", { ids: [id], vals });
}

export async function buscarPorRef(ref: string): Promise<number | null> {
  const [p] = await sr<{ id: number }>(
    "res.partner",
    [["ref", "=", ref]],
    ["id"],
    { limit: 1 },
  );
  return p?.id ?? null;
}

export async function adjuntarPdf(
  partnerId: number,
  nombre: string,
  pdf: Buffer,
): Promise<number> {
  return unId(
    await oc<number | number[]>("ir.attachment", "create", {
      vals_list: [
        {
          name: nombre,
          res_model: "res.partner",
          res_id: partnerId,
          mimetype: "application/pdf",
          datas: pdf.toString("base64"),
        },
      ],
    }),
  );
}

export async function buscarAdjunto(
  partnerId: number,
  nombre: string,
): Promise<number | null> {
  const [a] = await sr<{ id: number }>(
    "ir.attachment",
    [
      ["res_model", "=", "res.partner"],
      ["res_id", "=", partnerId],
      ["name", "=", nombre],
    ],
    ["id"],
    { limit: 1 },
  );
  return a?.id ?? null;
}

/** Ids fijos de l10n_latam.identification.type en Odoo AR. */
export const TIPO_IDENT = { CUIT: 4, DNI: 5, CUIL: 6 } as const;

// ─── Resumen de cuenta corriente ────────────────────────────────────────────

type AmlRaw = {
  id: number;
  move_id: M2O;
  move_type: string;
  journal_id: M2O;
  account_id: M2O;
  date: string;
  date_maturity: string | false;
  matching_number: string | false;
  debit: number;
  credit: number;
  amount_residual: number;
  name: string | false;
};

const CAMPOS_AML = [
  "move_id",
  "move_type",
  "journal_id",
  "account_id",
  "date",
  "date_maturity",
  "matching_number",
  "debit",
  "credit",
  "amount_residual",
  "name",
];
const cxc = (partnerId: number): unknown[] => [
  ["partner_id", "=", partnerId],
  ["account_id.account_type", "=", "asset_receivable"],
  ["parent_state", "=", "posted"],
];

const aLinea = (l: AmlRaw): LineaCxC => ({
  id: l.id,
  moveId: m2oId(l.move_id)!,
  comprobante: m2oName(l.move_id).replace(/\s*\(.*\)$/, ""),
  moveType: l.move_type,
  diario: m2oName(l.journal_id),
  cuenta: m2oName(l.account_id).split(" ")[0],
  fecha: l.date,
  fechaLimite: l.date_maturity || null,
  conciliacion: l.matching_number || null,
  debe: l.debit,
  haber: l.credit,
  pendiente: l.amount_residual,
  nombre: l.name || "",
});

export type ResumenCuenta = {
  desde: string;
  hasta: string;
  saldoAnterior: number;
  movimientos: Movimiento[];
  totales: { saldo: number; vencido: number; porVencer: number };
};

export async function resumenCuenta(
  partnerId: number,
  desde: string,
  hasta: string,
): Promise<ResumenCuenta> {
  const [lineasRaw, anterior, deuda, vencido] = await Promise.all([
    sr<AmlRaw>(
      "account.move.line",
      [...cxc(partnerId), ["date", ">=", desde], ["date", "<=", hasta]],
      CAMPOS_AML,
      { order: "date asc, id asc" },
    ),
    oc<{ "balance:sum": number }[]>(
      "account.move.line",
      "formatted_read_group",
      {
        domain: [...cxc(partnerId), ["date", "<", desde]],
        groupby: [],
        aggregates: ["balance:sum"],
      },
    ),
    saldosPorContacto(false, [partnerId]),
    saldosPorContacto(true, [partnerId]),
  ]);
  const lineas = lineasRaw.map(aLinea);

  // Líneas de otros períodos que comparten conciliación (para "aplicado a" y compensaciones)
  const nums = [
    ...new Set(
      lineas.map((l) => l.conciliacion).filter((x): x is string => !!x),
    ),
  ];
  const grupos = nums.length
    ? (
        await sr<AmlRaw>(
          "account.move.line",
          [...cxc(partnerId), ["matching_number", "in", nums]],
          CAMPOS_AML,
        )
      ).map(aLinea)
    : [];

  // Datos de los comprobantes: fecha de factura, reversión, POS de origen
  const moveIds = [...new Set(lineas.map((l) => l.moveId))];
  type MoveRaw = {
    id: number;
    invoice_date: string | false;
    reversed_entry_id: M2O;
    amount_total: number;
    amount_residual: number;
    pos_order_ids: number[];
  };
  const leerMoves = (ids: number[]) =>
    ids.length
      ? sr<MoveRaw>(
          "account.move",
          [["id", "in", ids]],
          [
            "invoice_date",
            "reversed_entry_id",
            "amount_total",
            "amount_residual",
            "pos_order_ids",
          ],
        )
      : Promise.resolve([]);
  const moves = await leerMoves(moveIds);
  const faltan = moves
    .map((m) => m2oId(m.reversed_entry_id))
    .filter((id): id is number => id != null && !moveIds.includes(id));
  const todos = [...moves, ...(await leerMoves(faltan))];

  const posIds = [...new Set(todos.flatMap((m) => m.pos_order_ids))];
  const pedidos = posIds.length
    ? await sr<{ id: number; config_id: M2O; payment_ids: number[] }>(
        "pos.order",
        [["id", "in", posIds]],
        ["config_id", "payment_ids"],
      )
    : [];
  const pagoIds = pedidos.flatMap((p) => p.payment_ids);
  const pagos = pagoIds.length
    ? await sr<{ id: number; payment_method_id: M2O }>(
        "pos.payment",
        [["id", "in", pagoIds]],
        ["payment_method_id"],
      )
    : [];
  const metodoDe = new Map(
    pagos.map((p) => [p.id, m2oName(p.payment_method_id)]),
  );
  const pedidoDe = new Map(pedidos.map((p) => [p.id, p]));

  const info = new Map<number, InfoComprobante>(
    todos.map((m) => {
      const ps = m.pos_order_ids
        .map((id) => pedidoDe.get(id))
        .filter((p) => !!p);
      return [
        m.id,
        {
          fechaFactura: m.invoice_date || null,
          revierteA: m2oId(m.reversed_entry_id),
          total: m.amount_total,
          pendiente: m.amount_residual,
          sucursal: ps[0] ? m2oName(ps[0].config_id) : null,
          metodos: [
            ...new Set(
              ps
                .flatMap((p) =>
                  p.payment_ids.map((id) => metodoDe.get(id) ?? ""),
                )
                .filter(Boolean),
            ),
          ],
        },
      ];
    }),
  );

  const saldoAnterior =
    Math.round((anterior[0]?.["balance:sum"] ?? 0) * 100) / 100;
  const movimientos = agruparResumen(lineas, grupos, info, saldoAnterior);
  const saldo = movimientos.length
    ? movimientos[movimientos.length - 1].saldo
    : saldoAnterior;
  const deudaTotal = deuda.get(partnerId) ?? 0;
  const vencidoTotal = vencido.get(partnerId) ?? 0;
  return {
    desde,
    hasta,
    saldoAnterior,
    movimientos,
    totales: {
      saldo,
      vencido: vencidoTotal,
      porVencer: Math.round((deudaTotal - vencidoTotal) * 100) / 100,
    },
  };
}

export type Articulo = {
  producto: string;
  cantidad: number;
  precio: number;
  descuento: number;
  subtotal: number;
};

export async function articulosDeComprobante(
  partnerId: number,
  moveId: number,
): Promise<Articulo[]> {
  const ls = await sr<{
    product_id: M2O;
    name: string | false;
    quantity: number;
    price_unit: number;
    discount: number;
    price_total: number;
  }>(
    "account.move.line",
    [
      ["move_id", "=", moveId],
      ["move_id.partner_id", "=", partnerId],
      ["display_type", "=", "product"],
    ],
    ["product_id", "name", "quantity", "price_unit", "discount", "price_total"],
    { order: "sequence asc, id asc" },
  );
  return ls.map((l) => ({
    producto: m2oName(l.product_id) || l.name || "",
    cantidad: l.quantity,
    precio: l.price_unit,
    descuento: l.discount,
    subtotal: l.price_total,
  }));
}
