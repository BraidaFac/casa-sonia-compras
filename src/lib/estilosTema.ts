// Registro de tokens del tema y lógica pura (sin imports: se verifica con node scripts/verificar-estilos.mts).
// Fuente única de verdad: de acá salen defaults, validación, formulario de Configuración → Estilos, CSS y paletas de Mantine.

export type TipoToken = "color" | "fuente" | "px" | "peso" | "sombra";
export type GrupoToken = "colores" | "tipografia" | "tamanos" | "componentes";
export type ValorToken = string | number;
export type Overrides = Record<string, ValorToken>;
export type Tema = Record<string, ValorToken>;

export interface DefToken {
  clave: string;
  etiqueta: string;
  grupo: GrupoToken;
  /** Subgrupo visual dentro de "componentes" (Botones, Cards, …). */
  seccion?: string;
  tipo: TipoToken;
  porDefecto?: ValorToken;
  /** Si no tiene valor propio, toma el del token indicado. */
  heredaDe?: string;
  min?: number;
  max?: number;
}

const C = "colores", T = "tipografia", M = "tamanos", K = "componentes";

export const TOKENS: DefToken[] = [
  // ── Colores ────────────────────────────────────────────────
  { clave: "fondo", etiqueta: "Fondo de la app", grupo: C, tipo: "color", porDefecto: "#1c1917" },
  { clave: "superficie", etiqueta: "Fondo de paneles, ventanas y menú", grupo: C, tipo: "color", porDefecto: "#242220" },
  { clave: "superficie2", etiqueta: "Fondo de campos y celdas", grupo: C, tipo: "color", porDefecto: "#2c2a27" },
  { clave: "superficie3", etiqueta: "Fondo al pasar el mouse", grupo: C, tipo: "color", porDefecto: "#343230" },
  { clave: "borde", etiqueta: "Color de líneas y bordes", grupo: C, tipo: "color", porDefecto: "#3a3835" },
  { clave: "borde2", etiqueta: "Color de bordes destacados", grupo: C, tipo: "color", porDefecto: "#4a4845" },
  { clave: "texto", etiqueta: "Color del texto principal", grupo: C, tipo: "color", porDefecto: "#f5f0eb" },
  { clave: "textoSecundario", etiqueta: "Color del texto secundario (aclaraciones)", grupo: C, tipo: "color", porDefecto: "#a89880" },
  { clave: "textoAtenuado", etiqueta: "Color del texto apagado (ayudas y datos vacíos)", grupo: C, tipo: "color", porDefecto: "#6b5e52" },
  { clave: "acento", etiqueta: "Color principal de la app (resaltados y selección)", grupo: C, tipo: "color", porDefecto: "#d97706" },
  { clave: "exito", etiqueta: "Color de éxito (confirmaciones y montos a favor)", grupo: C, tipo: "color", porDefecto: "#22c55e" },
  { clave: "error", etiqueta: "Color de error (fallas y montos en contra)", grupo: C, tipo: "color", porDefecto: "#ef4444" },
  { clave: "advertencia", etiqueta: "Color de advertencia", grupo: C, tipo: "color", porDefecto: "#fab005" },
  { clave: "info", etiqueta: "Color de mensajes informativos", grupo: C, tipo: "color", porDefecto: "#228be6" },

  // ── Tipografía ─────────────────────────────────────────────
  { clave: "tituloFuente", etiqueta: "Letra de los títulos", grupo: T, tipo: "fuente", porDefecto: "syne" },
  { clave: "tituloColor", etiqueta: "Color de los títulos", grupo: T, tipo: "color", heredaDe: "texto" },
  { clave: "subtituloFuente", etiqueta: "Letra de los subtítulos", grupo: T, tipo: "fuente", heredaDe: "textoFuente" },
  { clave: "subtituloColor", etiqueta: "Color de los subtítulos", grupo: T, tipo: "color", heredaDe: "textoAtenuado" },
  { clave: "textoFuente", etiqueta: "Letra del texto general", grupo: T, tipo: "fuente", porDefecto: "dm-sans" },
  { clave: "numerosFuente", etiqueta: "Letra de números y montos", grupo: T, tipo: "fuente", porDefecto: "dm-mono" },

  // ── Tamaños y radios ───────────────────────────────────────
  { clave: "tamTituloPagina", etiqueta: "Tamaño del título de cada pantalla", grupo: M, tipo: "px", porDefecto: 20, min: 8, max: 64 },
  { clave: "tamTituloSeccion", etiqueta: "Tamaño de los títulos de sección", grupo: M, tipo: "px", porDefecto: 15, min: 8, max: 64 },
  { clave: "tamSubtitulo", etiqueta: "Tamaño de los subtítulos", grupo: M, tipo: "px", porDefecto: 12, min: 8, max: 64 },
  { clave: "tamTexto", etiqueta: "Tamaño del texto general", grupo: M, tipo: "px", porDefecto: 14, min: 8, max: 64 },
  { clave: "tamTextoChico", etiqueta: "Tamaño del texto chico", grupo: M, tipo: "px", porDefecto: 12, min: 8, max: 64 },
  { clave: "tamEtiqueta", etiqueta: "Tamaño de etiquetas y encabezados de tabla", grupo: M, tipo: "px", porDefecto: 11, min: 8, max: 64 },
  { clave: "radioChico", etiqueta: "Redondeo de esquinas chico", grupo: M, tipo: "px", porDefecto: 4, min: 0, max: 32 },
  { clave: "radioMedio", etiqueta: "Redondeo de esquinas mediano", grupo: M, tipo: "px", porDefecto: 8, min: 0, max: 32 },
  { clave: "radioGrande", etiqueta: "Redondeo de esquinas grande", grupo: M, tipo: "px", porDefecto: 16, min: 0, max: 32 },

  // ── Componentes (heredan de los semánticos) ────────────────
  { clave: "botonColor", etiqueta: "Color de los botones", grupo: K, seccion: "Botones", tipo: "color", heredaDe: "acento" },
  { clave: "botonRadio", etiqueta: "Redondeo de los botones", grupo: K, seccion: "Botones", tipo: "px", heredaDe: "radioMedio", min: 0, max: 32 },
  { clave: "botonPeso", etiqueta: "Grosor de la letra de los botones", grupo: K, seccion: "Botones", tipo: "peso", porDefecto: 600 },
  { clave: "cardFondo", etiqueta: "Fondo de las tarjetas", grupo: K, seccion: "Tarjetas", tipo: "color", heredaDe: "superficie" },
  { clave: "cardBorde", etiqueta: "Borde de las tarjetas", grupo: K, seccion: "Tarjetas", tipo: "color", heredaDe: "borde" },
  { clave: "cardRadio", etiqueta: "Redondeo de las tarjetas", grupo: K, seccion: "Tarjetas", tipo: "px", heredaDe: "radioMedio", min: 0, max: 32 },
  { clave: "cardSombra", etiqueta: "Sombra de las tarjetas", grupo: K, seccion: "Tarjetas", tipo: "sombra", porDefecto: "ninguna" },
  { clave: "tablaEncabezadoFondo", etiqueta: "Fondo del encabezado de las tablas", grupo: K, seccion: "Tablas", tipo: "color", porDefecto: "rgba(0, 0, 0, 0)" },
  { clave: "tablaEncabezadoColor", etiqueta: "Texto del encabezado de las tablas", grupo: K, seccion: "Tablas", tipo: "color", heredaDe: "texto" },
  { clave: "tablaBorde", etiqueta: "Líneas de las tablas", grupo: K, seccion: "Tablas", tipo: "color", heredaDe: "borde" },
  { clave: "tablaFilaHover", etiqueta: "Fila de tabla al pasar el mouse", grupo: K, seccion: "Tablas", tipo: "color", heredaDe: "superficie3" },
  { clave: "inputFondo", etiqueta: "Fondo de los campos", grupo: K, seccion: "Campos de formulario", tipo: "color", heredaDe: "superficie2" },
  { clave: "inputBorde", etiqueta: "Borde de los campos", grupo: K, seccion: "Campos de formulario", tipo: "color", heredaDe: "borde" },
  { clave: "inputRadio", etiqueta: "Redondeo de los campos", grupo: K, seccion: "Campos de formulario", tipo: "px", heredaDe: "radioMedio", min: 0, max: 32 },
  { clave: "sidebarFondo", etiqueta: "Fondo del menú lateral", grupo: K, seccion: "Menú lateral", tipo: "color", heredaDe: "superficie" },
  { clave: "sidebarActivo", etiqueta: "Color de la opción seleccionada del menú", grupo: K, seccion: "Menú lateral", tipo: "color", heredaDe: "acento" },
  { clave: "badgeRadio", etiqueta: "Redondeo de las etiquetas de estado", grupo: K, seccion: "Etiquetas de estado", tipo: "px", porDefecto: 32, min: 0, max: 32 },
  { clave: "arranqueCarton", etiqueta: "Color del cartón de la etiqueta", grupo: K, seccion: "Pantalla de carga", tipo: "color", porDefecto: "#cfae80" },
  { clave: "arranqueTinta", etiqueta: "Color de la tinta de la etiqueta", grupo: K, seccion: "Pantalla de carga", tipo: "color", porDefecto: "#2a1f15" },
  { clave: "arranqueSello", etiqueta: "Color del sello", grupo: K, seccion: "Pantalla de carga", tipo: "color", porDefecto: "#a8321c" },
  { clave: "arranqueFuenteEditorial", etiqueta: "Letra de la etiqueta", grupo: K, seccion: "Pantalla de carga", tipo: "fuente", porDefecto: "instrument-serif" },
];

export const TOKEN_POR_CLAVE: Record<string, DefToken> = Object.fromEntries(TOKENS.map((t) => [t.clave, t]));

export const cssVar = (clave: string) => `--cs-${clave.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`)}`;

export const PESOS = [400, 500, 600, 700, 800] as const;
export const SOMBRAS: Record<string, string> = {
  ninguna: "none",
  suave: "0 1px 3px rgba(0, 0, 0, 0.3)",
  media: "0 4px 12px rgba(0, 0, 0, 0.35)",
  fuerte: "0 8px 24px rgba(0, 0, 0, 0.45)",
};

// ── Fuentes ──────────────────────────────────────────────────
export interface FuenteCatalogo { id: string; nombre: string; respaldo: "sans-serif" | "serif" | "monospace" }

/** Catálogo precargado (los archivos los sirve next/font, ver src/lib/estilosFuentes.ts). */
export const FUENTES_PRECARGADAS: FuenteCatalogo[] = [
  { id: "syne", nombre: "Syne", respaldo: "sans-serif" },
  { id: "dm-sans", nombre: "DM Sans", respaldo: "sans-serif" },
  { id: "dm-mono", nombre: "DM Mono", respaldo: "monospace" },
  { id: "inter", nombre: "Inter", respaldo: "sans-serif" },
  { id: "roboto", nombre: "Roboto", respaldo: "sans-serif" },
  { id: "montserrat", nombre: "Montserrat", respaldo: "sans-serif" },
  { id: "poppins", nombre: "Poppins", respaldo: "sans-serif" },
  { id: "lato", nombre: "Lato", respaldo: "sans-serif" },
  { id: "source-sans-3", nombre: "Source Sans 3", respaldo: "sans-serif" },
  { id: "playfair-display", nombre: "Playfair Display", respaldo: "serif" },
  { id: "jetbrains-mono", nombre: "JetBrains Mono", respaldo: "monospace" },
  { id: "instrument-serif", nombre: "Instrument Serif", respaldo: "serif" },
];

export type FormatoFuente = "woff2" | "woff" | "ttf" | "otf";

/** Detecta el formato por magic bytes. `null` si no es una fuente reconocida. */
export function formatoFuente(buf: Uint8Array): FormatoFuente | null {
  if (buf.length < 12) return null;
  const sig = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]);
  if (sig === "wOF2") return "woff2";
  if (sig === "wOFF") return "woff";
  if (sig === "OTTO") return "otf";
  if (sig === "true" || (buf[0] === 0 && buf[1] === 1 && buf[2] === 0 && buf[3] === 0)) return "ttf";
  return null;
}

export const idFuenteSubida = (id: number) => `subida:${id}`;
export const familiaSubida = (id: number) => `cs-subida-${id}`;

/** Valor CSS de `font-family` para un id de fuente. `null` si el id no existe. */
export function familiaDe(id: string, subidas: number[]): string | null {
  const m = /^subida:(\d+)$/.exec(id);
  if (m) return subidas.includes(Number(m[1])) ? `"${familiaSubida(Number(m[1]))}", sans-serif` : null;
  const f = FUENTES_PRECARGADAS.find((x) => x.id === id);
  return f ? `var(--cs-ff-${f.id}), ${f.respaldo}` : null;
}

// ── Colores ──────────────────────────────────────────────────
type RGBA = [number, number, number, number];

/** Acepta #rgb, #rrggbb, #rrggbbaa, rgb() y rgba(). */
export function parsearColor(v: string): RGBA | null {
  const s = v.trim().toLowerCase();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+|1\.0+)\s*)?\)$/.exec(s);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map(Number);
    if (r > 255 || g > 255 || b > 255) return null;
    return [r, g, b, m[4] === undefined ? 1 : Number(m[4])];
  }
  return null;
}

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
const aHex = ([r, g, b]: RGBA) => `#${hex(r)}${hex(g)}${hex(b)}`;
const mezclar = (a: RGBA, b: RGBA, t: number): RGBA => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];

/** 10 tonos estilo Mantine con el color base en el índice 6. */
export function paletaDesde(color: string): string[] {
  const base = parsearColor(color);
  if (!base) throw new Error(`Color inválido: ${color}`);
  const blanco: RGBA = [255, 255, 255, 1], negro: RGBA = [0, 0, 0, 1];
  const claros = [0.92, 0.8, 0.64, 0.48, 0.32, 0.16].map((t) => aHex(mezclar(base, blanco, t)));
  const oscuros = [0.17, 0.34, 0.5].map((t) => aHex(mezclar(base, negro, t)));
  return [...claros, aHex(base), ...oscuros];
}

function luminancia([r, g, b]: RGBA): number {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Relación de contraste WCAG (1–21). `null` si algún color no se puede leer. */
export function contraste(a: string, b: string): number | null {
  const x = parsearColor(a), y = parsearColor(b);
  if (!x || !y) return null;
  const [l1, l2] = [luminancia(x), luminancia(y)].sort((p, q) => q - p);
  return (l1 + 0.05) / (l2 + 0.05);
}

// ── Tema efectivo ────────────────────────────────────────────

/** Resuelve defaults y herencia. Ignora claves que no están en el registro. */
export function temaEfectivo(overrides: Overrides | null | undefined): Tema {
  const o = overrides ?? {};
  const tema: Tema = {};
  const resolver = (clave: string, visitados: string[] = []): ValorToken => {
    if (clave in tema) return tema[clave];
    const def = TOKEN_POR_CLAVE[clave];
    const propio = Object.prototype.hasOwnProperty.call(o, clave) ? o[clave] : undefined;
    let v: ValorToken;
    if (propio !== undefined) v = propio;
    else if (def.heredaDe && !visitados.includes(def.heredaDe)) v = resolver(def.heredaDe, [...visitados, clave]);
    else v = def.porDefecto as ValorToken;
    tema[clave] = v;
    return v;
  };
  for (const t of TOKENS) resolver(t.clave);
  return tema;
}

export class ErrorTema extends Error {
  clave: string;
  constructor(clave: string, mensaje: string) {
    super(mensaje);
    this.clave = clave;
  }
}

/** Valida y normaliza overrides. Lanza ErrorTema con la clave del primer token inválido. */
export function validarOverrides(input: unknown, subidas: number[]): Overrides {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ErrorTema("", "El tema debe ser un objeto");
  const out: Overrides = {};
  for (const [clave, valor] of Object.entries(input as Record<string, unknown>)) {
    const def = Object.hasOwn(TOKEN_POR_CLAVE, clave) ? TOKEN_POR_CLAVE[clave] : undefined;
    if (!def) throw new ErrorTema(clave, `Token desconocido: ${clave}`);
    const nombre = def.etiqueta;
    switch (def.tipo) {
      case "color":
        if (typeof valor !== "string" || !parsearColor(valor)) throw new ErrorTema(clave, `${nombre}: color inválido (usar #hex o rgb/rgba)`);
        out[clave] = valor.trim();
        break;
      case "px": {
        const n = Number(valor);
        if (!Number.isFinite(n) || n < (def.min ?? 0) || n > (def.max ?? 64))
          throw new ErrorTema(clave, `${nombre}: debe estar entre ${def.min ?? 0} y ${def.max ?? 64} px`);
        out[clave] = Math.round(n);
        break;
      }
      case "peso":
        if (!PESOS.includes(Number(valor) as (typeof PESOS)[number])) throw new ErrorTema(clave, `${nombre}: peso inválido`);
        out[clave] = Number(valor);
        break;
      case "sombra":
        if (typeof valor !== "string" || !(valor in SOMBRAS)) throw new ErrorTema(clave, `${nombre}: sombra inválida`);
        out[clave] = valor;
        break;
      case "fuente":
        if (typeof valor !== "string" || !familiaDe(valor, subidas)) throw new ErrorTema(clave, `${nombre}: la fuente no existe en el catálogo`);
        out[clave] = valor;
        break;
    }
  }
  return out;
}

/** Valor CSS de un token resuelto. */
function valorCss(def: DefToken, v: ValorToken, subidas: number[]): string {
  switch (def.tipo) {
    case "px": return `${v}px`;
    case "sombra": return SOMBRAS[String(v)] ?? "none";
    case "fuente": return familiaDe(String(v), subidas) ?? familiaDe(String(def.porDefecto ?? "dm-sans"), subidas)!;
    default: return String(v);
  }
}

/**
 * Declaraciones CSS de las variables del tema (sin el selector).
 * Los tokens heredados sin valor propio se emiten como `var(--cs-padre)` para que la vista previa propague sola.
 */
export function declaracionesTema(overrides: Overrides | null | undefined, subidas: number[]): Record<string, string> {
  const o = overrides ?? {};
  const tema = temaEfectivo(o);
  const decl: Record<string, string> = {};
  for (const def of TOKENS) {
    const propio = Object.prototype.hasOwnProperty.call(o, def.clave);
    decl[cssVar(def.clave)] = !propio && def.heredaDe ? `var(${cssVar(def.heredaDe)})` : valorCss(def, tema[def.clave], subidas);
  }
  // Derivados (no editables)
  decl["--cs-acento-hover"] = paletaDesde(String(tema.acento))[7];
  decl["--cs-acento-fondo"] = "color-mix(in srgb, var(--cs-acento) 10%, transparent)";
  const activo = String(tema.sidebarActivo);
  decl["--cs-sidebar-activo-texto"] = (activo === TOKEN_POR_CLAVE.acento.porDefecto ? AMBER : paletaDesde(activo))[4];
  return decl;
}

export function cssDeTema(overrides: Overrides | null | undefined, subidas: number[]): string {
  const d = declaracionesTema(overrides, subidas);
  return `:root{${Object.entries(d).map(([k, v]) => `${k}:${v}`).join(";")}}`;
}

// ── Paletas de Mantine ───────────────────────────────────────

/** Paletas actuales: se usan tal cual mientras el token correspondiente no se cambie (aspecto idéntico al previo). */
const AMBER = ["#fffbeb", "#fef3c7", "#fde68a", "#fcd34d", "#fbbf24", "#f59e0b", "#d97706", "#b45309", "#92400e", "#78350f"];

export interface PaletasMantine { [nombre: string]: string[] }

/**
 * Paletas para createTheme. `dark` siempre sale de los tokens; las de estado solo se generan si su token
 * difiere del default (si no, se usa la paleta de Mantine para no cambiar el aspecto).
 */
export function paletasMantine(overrides: Overrides | null | undefined): PaletasMantine {
  const t = temaEfectivo(overrides);
  const s = (k: string) => String(t[k]);
  const fondo = parsearColor(s("fondo"))!;
  const p: PaletasMantine = {
    dark: [s("texto"), s("textoSecundario"), s("textoAtenuado"), s("borde2"), s("borde"), s("superficie3"), s("superficie2"), s("superficie"), s("fondo"), aHex(mezclar(fondo, [0, 0, 0, 1], 0.45))],
    amber: s("acento") === TOKEN_POR_CLAVE.acento.porDefecto ? AMBER : paletaDesde(s("acento")),
  };
  p.boton = s("botonColor") === s("acento") ? p.amber : paletaDesde(s("botonColor"));
  const estado: [string, string][] = [["red", "error"], ["green", "exito"], ["yellow", "advertencia"], ["orange", "advertencia"], ["blue", "info"], ["gray", "textoSecundario"]];
  for (const [nombre, clave] of estado) {
    if (s(clave) !== TOKEN_POR_CLAVE[clave].porDefecto) p[nombre] = paletaDesde(s(clave));
  }
  return p;
}

export type EsquemaColor = "light" | "dark";

/**
 * Esquema de Mantine según lo claro que sea el fondo: claro si el texto negro contrasta más que el blanco
 * (luminancia > ~0.18). Mantine elige tonos de íconos, etiquetas y bordes según el esquema.
 */
export function esquemaDeColor(overrides: Overrides | null | undefined): EsquemaColor {
  const fondo = parsearColor(String(temaEfectivo(overrides).fondo));
  return fondo && luminancia(fondo) > 0.179 ? "light" : "dark";
}

/** Tokens de color/fondo sobre los que se mide el contraste del texto. */
export const PARES_CONTRASTE: [string, string][] = [["texto", "fondo"], ["texto", "superficie"], ["textoSecundario", "fondo"], ["textoSecundario", "superficie"]];
export const CONTRASTE_MINIMO = 4.5;

/** Descarta los overrides inválidos de a uno (para datos leídos de la DB). */
export function sanearOverrides(o: unknown, subidas: number[]): Overrides {
  if (!o || typeof o !== "object" || Array.isArray(o)) return {};
  const out: Overrides = {};
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    try {
      Object.assign(out, validarOverrides({ [k]: v }, subidas));
    } catch {
      /* token inválido o desconocido: se usa su default */
    }
  }
  return out;
}
