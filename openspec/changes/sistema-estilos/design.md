# Design

## Context

La motivación está en proposal.md → Why. Estado actual relevante:

- **Tokens**: 18 variables de paleta en `src/styles/theme.css` (`--bg`, `--surface*`, `--text*`, `--accent*`…). Hay ~975 usos de `var(--…)` en componentes, casi todos dentro de `style={{}}` inline.
- **Mantine**: `AppMantineProvider` duplica a mano los mismos hex en las paletas `dark` y `amber`. No define `components`, `radius` ni `fontSizes`.
- **Fuentes**: Syne, DM Sans y DM Mono, cargadas con `next/font/google` en `src/app/layout.tsx`, que expone `--font-display`, `--font-sans` y `--font-mono`.
- **Tailwind 4**: entra por `@import "tailwindcss"` en `globals.css`. Se usa solo en `h-full` y `min-h-full`, pero su preflight (reset CSS) afecta a todos los elementos HTML.
- **Persistencia de configuración**: hoy se guarda en filas únicas con `datos Json` (por ejemplo `ContactosConfig`). Los archivos subidos van a `public/uploads/`, servidos por `src/app/uploads/[...path]/route.ts`, que el proxy deja pasar sin sesión (`SKIP_PATHS`).
- **Pestañas solo ADMIN** en `/configuracion`: Tesorería y Contactos. Siguen el mismo patrón (tab condicionada al rol, API con `withAuth({ roles: ["ADMIN"] })`).

## Goals / Non-Goals

**Goals:**

- Que la definición de cada token viva en un solo lugar: el registro de tokens. De ahí salen los valores por defecto, la validación, la UI de edición, el CSS y la paleta de Mantine.
- Que las ~975 referencias `var(--bg)`, `var(--text2)`… existentes sigan funcionando y tomen el tema guardado sin tocarlas.
- Que los componentes de Mantine tomen los tokens de componente globalmente, sin props por pantalla.

**Non-Goals:**

- Eliminar los `style={{}}` inline existentes (etapa 2).
- Un editor visual libre de CSS. Solo se editan los tokens del registro.

## Decisions

### D1. Registro de tokens tipado como fuente única

`src/lib/estilos/tokens.ts` exporta un arreglo de definiciones con esta forma:

```ts
{ clave: "tituloColor", cssVar: "--cs-titulo-color", grupo: "tipografia",
  tipo: "color" | "fuente" | "px", porDefecto: "#f5f0eb", heredaDe?: "texto", min?, max? }
```

De este registro se derivan:
- la validación del PUT;
- el formulario de la pestaña, que se agrupa y renderiza por `tipo`;
- el bloque CSS `:root { … }`;
- los defaults.

Agregar un token nuevo es agregar una entrada al arreglo.

**Alternativa descartada**: un JSON Schema o tipos sueltos más un `theme.css` escrito a mano. Se descarta porque vuelve a duplicar la fuente de verdad.

### D2. Prefijo `--cs-` y alias de las variables viejas

Los tokens nuevos usan el prefijo `--cs-` para no chocar con `--mantine-*`. Las 18 variables actuales quedan como alias de los tokens semánticos, por ejemplo `--text2: var(--cs-texto-secundario)` y `--font-display: var(--cs-titulo-fuente)`.

Así, todo lo que hoy lee `var(--text2)` toma el tema guardado sin migración. Los alias se eliminan al final de la etapa 2.

### D3. Persistencia: solo overrides

El modelo `EstilosConfig` es una fila única (`id = 1`) con `datos Json` = `Record<clave, valor>`, y guarda solo los tokens que difieren del default. El patrón es el mismo que `ContactosConfig`, con `creadoPorId`, `creadoEn` y `actualizadoEn`.

Al leer, el tema efectivo se calcula así: `defaults ⊕ overrides`, y luego se resuelve `heredaDe`. Restaurar los defaults equivale a borrar la fila.

Un token que se agrega al registro en el futuro toma su default automáticamente. Un token que desaparece del registro se ignora al leer.

### D4. Inyección server-side en el layout raíz

`src/app/layout.tsx` lee el tema efectivo con una función cacheada por tag `estilos` (`unstable_cache` o `"use cache"` más `cacheTag`, según lo que soporte la config de Next 16 del repo; se verifica con el agente **docs** antes de implementar). El layout renderiza en `<head>`:

1. `<style id="cs-tema">:root{--cs-…}</style>`;
2. las reglas `@font-face` de las fuentes subidas que el tema usa.

El PUT, el DELETE y la gestión de fuentes llaman a `revalidateTag("estilos")`.

**Alternativas descartadas**: leer el tema en el cliente y aplicarlo con JavaScript (produce parpadeo), y generar un archivo CSS estático en build (no permite editar en runtime).

### D5. Paleta de Mantine generada desde el tema

Una función pura `paletaDesde(colorBase): string[10]` en `src/lib/estilos/paleta.ts` genera las paletas:
- la de acento, con aclarados y oscurecidos en HSL;
- la `dark`, a partir de fondo, superficies, bordes y textos.

La función corre en el servidor y el layout le pasa las paletas como prop a `AppMantineProvider`, que arma `createTheme` con valores hex concretos.

`theme.radius`, `theme.fontSizes`, `fontFamily` y `headings` apuntan a `var(--cs-…)`.

**Alternativa descartada**: poner `var(--cs-…)` dentro de las paletas. Mantine calcula variantes (alpha, light, hover) a partir de los valores de la paleta y con variables CSS el resultado es poco confiable.

### D6. Tokens de componente vía `theme.components`

Los tokens de componente se aplican en `src/styles/mantine.css` (global, sobre las clases estáticas `mantine-*` con la misma especificidad que Mantine): botones, campos, tablas, badges y radio de Card. `theme.components` solo fija el color por defecto de Button (paleta `boton`).

El cambio aplica en toda la app de una vez, sin tocar cada uso.

### D7. Componentes base propios

En `src/components/ui/`, cada uno con su `*.module.css`:

| Componente | Qué hace |
|---|---|
| `PageHeader` | Título, subtítulo opcional y slot de acciones |
| `Card` | Superficie, borde, radio y sombra de card |
| `SectionTitle` | Título de sección |
| `Subtitle` | Subtítulo |

Los 7 `<h1>` actuales se reemplazan por `PageHeader`. Los componentes no aceptan `style` con colores ni tamaños, solo `className` para layout.

### D8. Fuentes: catálogo precargado con `next/font` y fuentes subidas con `@font-face`

**Catálogo precargado.** `src/lib/estilos/fuentes.ts` carga con `next/font/google` (auto-hospedado: no hay pedidos a Google en runtime) un catálogo fijo:
- las 3 actuales;
- unas 8 más: Inter, Roboto, Montserrat, Poppins, Lato, Source Sans 3, Playfair Display, JetBrains Mono.

Las 3 actuales llevan `preload: true` y el resto `preload: false`. El navegador solo descarga los archivos de las fuentes que el tema usa. El token guarda un id (`"syne"`, `"subida:12"`) y el layout lo traduce a la `font-family`.

**Fuentes subidas.** Modelo `FuenteSubida`: `id`, `nombre`, `archivo`, `formato`, `bytes`, más los campos de autoría. El archivo se guarda en `public/uploads/fuentes/<uuid>.<ext>` y se declara con `@font-face { font-family: "cs-subida-<id>"; src: url(/uploads/fuentes/…) format(…); font-display: swap }`.

Validación por magic bytes:

| Formato | Magic bytes |
|---|---|
| woff2 | `wOF2` |
| woff | `wOFF` |
| ttf | `00 01 00 00` o `true` |
| otf | `OTTO` |

Límite de 2 MB. Se agregan los MIME de fuentes a la ruta `/uploads/[...path]`. Las fuentes quedan públicas, igual que las imágenes de uploads, porque `/login` también las necesita.

### D9. Vista previa en el cliente

La pestaña Estilos mantiene un borrador de overrides y lo aplica como variables inline sobre `document.documentElement`, que tienen precedencia sobre el `<style>` del `<head>`. Las paletas de Mantine se pisan escribiendo directamente `--mantine-color-amber-*` y `--mantine-color-dark-*` con la misma `paletaDesde`.

"Descartar" y el desmontaje de la pestaña quitan esas variables inline. "Guardar" hace el PUT y después `router.refresh()`.

### D10. Breakpoints

`src/lib/breakpoints.ts` exporta `MQ_MOVIL = "(max-width: 639px)"` y `MQ_TABLET = "(max-width: 1023px)"`. Los 7 `useMediaQuery` pasan a usar esas constantes.

Los media queries de CSS no aceptan variables, así que en `.module.css` se escriben los literales `639px` y `1023px`. Son los únicos valores permitidos y quedan documentados en `docs/diseno.md`.

### D11. Quitar Tailwind y reemplazar su preflight

Se quitan `@import "tailwindcss"`, `@tailwindcss/postcss`, `tailwindcss` y `postcss.config.mjs` (si queda vacío). `h-full` y `min-h-full` pasan a `globals.css`.

El preflight de Tailwind hoy resetea márgenes de `h1`–`h6`, `p`, `ul`, bordes de `button`, `img { display:block }`, etc., y hay UI que depende de eso. Para no cambiar el aspecto, se agrega a `globals.css` un reset mínimo equivalente con solo las reglas que la app usa.

### D12. Regla "sin literales inline"

Se agrega a ESLint una regla `no-restricted-syntax` sobre `JSXAttribute[name.name="style"]` que marca propiedades de color, tamaño de fuente, familia de fuente, radio, sombra y borde con valor literal. Arranca como `warn`, porque hoy hay ~954 casos, y pasa a `error` al cerrar la etapa 2. La regla se documenta en `CLAUDE.md`.

### D13. Paletas de estado de Mantine derivadas de tokens

Hoy hay ~170 usos de paletas de Mantine por nombre: `color="red"` (55), `"gray"` (56), `"yellow"` (15), `"green"` (5), `"blue"` (4), `c="red"` (13), `orange` (3), y notificaciones con `color: "red" | "green" | "yellow"`.

En lugar de tocar cada uso, `AppMantineProvider` sobreescribe esas paletas con `paletaDesde(token)`:

| Paleta | Token |
|---|---|
| `red` | error |
| `green` | éxito |
| `yellow`, `orange` | advertencia |
| `blue` | info |
| `gray` | escala neutra (la misma de `dark`) |

Los 4 usos de `violet` y `teal` se cambian a `blue` o `green`. `c="dimmed"` ya resuelve a `--mantine-color-dimmed`, que se define como el texto atenuado.

Una prueba en el script de chequeo (`pnpm estilos:check`) falla si aparece en `.tsx` un `color=`/`c=` con una paleta que no está en esta lista.

### D14. Cobertura y chequeo automático

`scripts/estilos-cobertura.ts` recorre los `.tsx` de `src/` y, por archivo, cuenta:
- `style` inline;
- colores literales (hex, `rgb`/`rgba`, `hsl`);
- fuentes literales;
- paletas de Mantine no permitidas;
- `useMediaQuery` con un breakpoint no permitido;
- bloques `<style>`.

Imprime una tabla por módulo y termina con código distinto de 0 si queda **un solo** color, fuente o breakpoint literal, o si un archivo del Shell tiene `style` inline. Los `style` inline del resto se reportan como pendientes de la etapa 2, sin fallar.

Exclusiones explícitas, listadas en el script: `htmlPromociones.ts`, `htmlChequesPropios.ts`, `htmlResumenCuenta.ts`, `promoTokens.ts`, `manifest.ts` (lee el tema por otro camino, ver tarea 4.5) y los colores de datos de artículos (`types/index.ts`, `suggest-hex`).

### Cobertura

Inventario al 2026-11-12: 99 `.tsx`, 82 con estilos propios y 954 `style` inline.

| Módulo | Archivos (con estilos) | Inline | Etapa 1 | Etapa 2 |
|---|---|---|---|---|
| Shell y comunes: layouts, loading, Sidebar, AppInitGate, LoginForm, `ui/*`, providers | 19 (10) | 43 | Migración completa | — |
| Órdenes de compra: `orders/**`, `odoo-orders`, `components/orders/*` | 26 (21) | 294 | Colores, fuentes y título | `estilos-ordenes` |
| Inventario: `inventario/**`, `components/inventario/*` | 8 (6) | 194 | Colores, fuentes y título | `estilos-inventario` |
| Tesorería: `tesoreria/**`, `components/tesoreria/*` | 14 (14) | 154 | Colores, fuentes y título | `estilos-tesoreria` |
| Existencias: `existencias`, `components/existencias/**` | 16 (16) | 133 | Colores, fuentes y título | `estilos-existencias` |
| Contactos: `contactos/**`, `components/contactos/*` | 7 (7) | 99 | Colores, fuentes y título | `estilos-contactos` |
| Configuración: `configuracion`, `components/config/*` | 6 (5) | 56 | Colores, fuentes y título | `estilos-configuracion` |
| Promociones vigentes | 1 (1) | 45 | Colores, fuentes y título | `estilos-promociones` |
| Empleados: página y `EmployeeModal` | 2 (2) | 16 | Colores, fuentes y título | `estilos-empleados` |

"Título" = el `<h1>` de cada página pasa a `PageHeader`.

El detalle archivo por archivo lo regenera `pnpm estilos:check`. Cada cambio de la etapa 2 se cierra cuando su módulo queda en 0 `style` inline en ese reporte.

## Risks / Trade-offs

- **[Riesgo] Quitar el preflight de Tailwind cambia márgenes y bordes en pantallas con estilos inline.**
  → Mitigación: reset equivalente en `globals.css` (D11) y recorrida visual de cada módulo antes y después.
- **[Riesgo] Leer la DB en el layout raíz vuelve dinámicas todas las páginas o suma latencia.**
  → Mitigación: lectura cacheada por tag (D4), que solo se invalida al guardar.
- **[Riesgo] El admin elige combinaciones ilegibles.**
  → Mitigación: aviso de contraste, "Restaurar valores por defecto" siempre visible y defaults reproducibles.
- **[Riesgo] Una fuente subida maliciosa o corrupta.**
  → Mitigación: validación por magic bytes, límite de tamaño, nombre de archivo generado (nunca el original) y MIME fijo por formato al servirla.
- **[Trade-off] Hasta terminar la etapa 2, las pantallas no migradas respetan colores y fuentes (vía alias), pero no los tamaños ni radios nuevos.**
  → Mitigación: aceptado y declarado fuera de alcance. Los tokens de tamaño y radio afectan de inmediato a Mantine y a los componentes base.
- **[Trade-off] Los archivos en `public/uploads/fuentes` no se versionan ni se respaldan con la DB.**
  → Mitigación: mismo criterio que las imágenes actuales. Si falta el archivo de una fuente, el navegador cae a la fuente de respaldo de la pila (`sans-serif` o `monospace`).

## Migration Plan

1. Migración Prisma: tablas `estilos_config` y `fuente_subida`. Sin datos iniciales, así que la app arranca con los defaults, que reproducen el aspecto actual.
2. Deploy. Verificar que el aspecto es idéntico al anterior, sin ningún tema guardado.
3. **Rollback**: revertir el código. Las tablas nuevas no afectan a la versión anterior y se pueden dejar o borrar.

## Open Questions

- Lista final del catálogo de fuentes precargadas, más allá de las 3 actuales. Se puede ajustar en la implementación sin cambiar specs ni tareas.
