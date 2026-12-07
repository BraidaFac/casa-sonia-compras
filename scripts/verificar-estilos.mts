// Verificación del registro de tokens: node scripts/verificar-estilos.mts
import assert from "node:assert/strict";
import {
  TOKENS, cssVar, formatoFuente, temaEfectivo, validarOverrides, declaracionesTema, paletaDesde, paletasMantine, contraste, familiaDe, ErrorTema,
} from "../src/lib/estilosTema.ts";

// Registro consistente: todo token tiene default o padre existente.
for (const t of TOKENS) {
  assert.ok(t.porDefecto !== undefined || TOKENS.some((p) => p.clave === t.heredaDe), `${t.clave} sin default ni padre`);
}
assert.equal(cssVar("tablaEncabezadoFondo"), "--cs-tabla-encabezado-fondo");
assert.equal(cssVar("superficie2"), "--cs-superficie-2");

// Defaults y herencia
const def = temaEfectivo(null);
assert.equal(def.fondo, "#1c1917");
assert.equal(def.tituloColor, def.texto);
assert.equal(def.cardFondo, def.superficie);
const conSup = temaEfectivo({ superficie: "#101010" });
assert.equal(conSup.cardFondo, "#101010", "card hereda superficie");
assert.equal(temaEfectivo({ superficie: "#101010", cardFondo: "#202020" }).cardFondo, "#202020");
assert.equal(temaEfectivo({ claveVieja: "x" } as never).fondo, "#1c1917", "ignora claves desconocidas al leer");

// CSS: heredados sin override como var(padre)
const d = declaracionesTema(null, []);
assert.equal(d["--cs-card-fondo"], "var(--cs-superficie)");
assert.equal(d["--cs-fondo"], "#1c1917");
assert.equal(d["--cs-tam-titulo-pagina"], "20px");
assert.equal(d["--cs-titulo-fuente"], "var(--cs-ff-syne), sans-serif");
assert.match(d["--cs-acento-hover"], /^#[0-9a-f]{6}$/);
assert.equal(declaracionesTema({ cardFondo: "#202020" }, [])["--cs-card-fondo"], "#202020");

// Validación
const err = (fn: () => unknown, clave: string) =>
  assert.throws(fn, (e: unknown) => e instanceof ErrorTema && e.clave === clave, `esperaba error en ${clave}`);
err(() => validarOverrides({ tituloColor: "azulito" }, []), "tituloColor");
err(() => validarOverrides({ tamTexto: 100 }, []), "tamTexto");
err(() => validarOverrides({ radioChico: -1 }, []), "radioChico");
err(() => validarOverrides({ noExiste: 1 }, []), "noExiste");
err(() => validarOverrides({ tituloFuente: "comic-sans" }, []), "tituloFuente");
err(() => validarOverrides({ tituloFuente: "subida:9" }, [3]), "tituloFuente");
err(() => validarOverrides({ botonPeso: 450 }, []), "botonPeso");
assert.deepEqual(validarOverrides({ tituloColor: " #FFF ", tamTexto: "15", tituloFuente: "subida:3" }, [3]), {
  tituloColor: "#FFF", tamTexto: 15, tituloFuente: "subida:3",
});
assert.ok(validarOverrides({ error: "rgba(255, 0, 0, 0.5)" }, []));
assert.equal(familiaDe("subida:3", [3]), `"cs-subida-3", sans-serif`);

// Paletas
const p = paletaDesde("#d97706");
assert.equal(p.length, 10);
assert.equal(p[6], "#d97706", "tono 6 = base");
assert.equal(paletasMantine(null).amber[6], "#d97706");
assert.equal(paletasMantine(null).red, undefined, "sin cambios no pisa paletas de estado");
assert.equal(paletasMantine({ error: "#ff0000" }).red[6], "#ff0000");
assert.equal(paletasMantine(null).dark[7], "#242220");
assert.equal(paletasMantine({ acento: "#2563eb" }).boton[6], "#2563eb", "botón hereda acento");

// Contraste
assert.ok(Math.abs(contraste("#000000", "#ffffff")! - 21) < 0.01);
assert.ok(contraste("#f5f0eb", "#1c1917")! >= 4.5, "defaults legibles");
assert.ok(contraste("#333333", "#000000")! < 4.5);

console.log("estilos: OK");

// Formato de fuente por magic bytes
const bytes = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)).concat(new Array(12).fill(0)));
assert.equal(formatoFuente(bytes("wOF2")), "woff2");
assert.equal(formatoFuente(bytes("wOFF")), "woff");
assert.equal(formatoFuente(bytes("OTTO")), "otf");
assert.equal(formatoFuente(bytes("true")), "ttf");
assert.equal(formatoFuente(new Uint8Array([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), "ttf");
assert.equal(formatoFuente(bytes("<htm")), null, "HTML disfrazado de fuente");
assert.equal(formatoFuente(new Uint8Array([0x77])), null, "archivo corto");
console.log("fuentes: OK");
assert.equal(declaracionesTema(null, [])["--cs-sidebar-activo-texto"], "#fbbf24", "texto activo del menú = amber-4 actual");
console.log("derivados: OK");
