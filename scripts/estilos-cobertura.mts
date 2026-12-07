// Cobertura del sistema de estilos: node scripts/estilos-cobertura.mts  (pnpm estilos:check)
// Falla (exit 1) si queda algún color, fuente, paleta o breakpoint literal, o `style` inline en el Shell.
// Los `style` inline del resto se reportan como pendientes de la etapa 2.
// Un color que es dato (p. ej. el hex de un artículo) se exceptúa con el comentario `estilos-ok` en la misma línea.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const RAIZ = join(import.meta.dirname, "..", "src");
const EXCLUIDOS = [
  "lib/htmlPromociones.ts", "lib/htmlChequesPropios.ts", "lib/htmlResumenCuenta.ts", "lib/promoTokens.ts",
  "app/manifest.ts", "types/index.ts", "app/api/suggest-hex/route.ts", "lib/estilosTema.ts",
];

const MODULOS: [string, RegExp][] = [
  ["Shell y comunes", /^(app\/\(app\)\/(layout|loading)\.tsx|app\/(layout|page)\.tsx|app\/\(auth\)\/|components\/(layout|auth|ui)\/|providers\/|components\/ServiceWorker|styles\/|app\/globals\.css)/],
  ["Órdenes de compra", /(orders|odoo-orders)/],
  ["Inventario", /inventario/],
  ["Tesorería", /tesoreria/],
  ["Existencias", /existencias/],
  ["Contactos", /contactos/],
  ["Promociones", /promociones/],
  ["Empleados", /empleados/],
  ["Configuración", /(configuracion|components\/config)/],
];

const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(/;
const FUENTE = /fontFamily:\s*["'`](?!var\()/;
const PALETA = /\b(color|c|bg)=["'](violet|teal|cyan|grape|indigo|lime|pink|white|black)\b|--mantine-color-(violet|teal|cyan|grape|indigo|lime|pink)-/;
// Negro traslúcido (sombras y velos neutros) no es un color del tema.
const NEUTRO = /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*[\d.]+\s*\)/g;
const BREAKPOINT = /\((max|min)-width:\s*(\d+)px\)/g;
const BP_OK = new Set(["639", "1023", "640", "1024"]); // 640/1024 = min-width complementarios

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.(tsx|ts|css)$/.test(n) ? [p] : [];
  });
}

interface Fila { archivos: number; inline: number; pendientes: number }
const filas = new Map<string, Fila>(MODULOS.map(([m]) => [m, { archivos: 0, inline: 0, pendientes: 0 }]));
const errores: string[] = [];

for (const abs of archivos(RAIZ)) {
  const rel = relative(RAIZ, abs).split(sep).join("/");
  if (EXCLUIDOS.includes(rel)) continue;
  const esCss = rel.endsWith(".css");
  if (!esCss && !rel.endsWith(".tsx") && !/media|style/i.test(readFileSync(abs, "utf8"))) continue;
  const modulo = MODULOS.find(([, re]) => re.test(rel))?.[0] ?? "Shell y comunes";
  const fila = filas.get(modulo)!;
  const lineas = readFileSync(abs, "utf8").split(/\r?\n/);
  let inline = 0;
  lineas.forEach((l, i) => {
    const donde = `${rel}:${i + 1}`;
    if (l.includes("estilos-ok")) return;
    if (rel.endsWith(".tsx") || esCss) {
      if (COLOR.test(l.replace(NEUTRO, "")) &&!/^\s*(\/\/|\*)/.test(l)) errores.push(`${donde}  color literal: ${l.trim().slice(0, 90)}`);
    }
    if (FUENTE.test(l)) errores.push(`${donde}  fuente literal: ${l.trim().slice(0, 90)}`);
    if (PALETA.test(l)) errores.push(`${donde}  paleta no permitida: ${l.trim().slice(0, 90)}`);
    for (const m of l.matchAll(BREAKPOINT)) if (!BP_OK.has(m[2])) errores.push(`${donde}  breakpoint ${m[2]}px (usar 639/1023)`);
    if (/useMediaQuery\(\s*["'`]/.test(l)) errores.push(`${donde}  useMediaQuery con literal (usar MQ_MOVIL / MQ_TABLET)`);
    inline += (l.match(/style=\{\{/g) ?? []).length;
  });
  if (rel.endsWith(".tsx")) fila.archivos++;
  fila.inline += inline;
  if (inline > 0) {
    fila.pendientes++;
    if (modulo === "Shell y comunes") errores.push(`${rel}  ${inline} style inline en el Shell`);
  }
}

console.log("Módulo                 Archivos  Con inline  Inline");
let total = 0;
for (const [m, f] of filas) {
  total += f.inline;
  console.log(`${m.padEnd(22)} ${String(f.archivos).padStart(8)}  ${String(f.pendientes).padStart(10)}  ${String(f.inline).padStart(6)}`);
}
console.log(`Total style inline pendientes (etapa 2): ${total}`);

if (errores.length) {
  console.log(`\n${errores.length} problema(s):`);
  for (const e of errores) console.log("  " + e);
  process.exit(1);
}
console.log("\nSin colores, fuentes, paletas ni breakpoints literales.");
