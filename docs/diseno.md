# Casa Sonia Compras — Design system

Todo el aspecto visual sale de **tokens** centralizados que el admin puede editar en **Configuración → Estilos**. El tema es global: uno solo para todos los usuarios y para `/login`.

## Cómo funciona

```
src/lib/estilosTema.ts      registro de tokens (fuente única de verdad): defaults, herencia, validación, CSS, paletas
        │
        ├─ DB (EstilosConfig) guarda solo los tokens que difieren del default
        │
src/app/layout.tsx          inyecta <style id="cs-tema">:root{--cs-…}</style> + @font-face de fuentes subidas
src/providers/AppMantineProvider.tsx   paletas de Mantine generadas del tema; radios, tamaños y fuentes → var(--cs-…)
src/styles/mantine.css      tokens de componente aplicados a Mantine (botones, campos, tablas, badges, cards)
```

- **Agregar un token**: una entrada en `TOKENS` (`src/lib/estilosTema.ts`). El formulario de la pestaña, la validación y el CSS lo toman solos. Variable CSS: `--cs-` + clave en kebab-case (`tablaEncabezadoFondo` → `--cs-tabla-encabezado-fondo`).
- **Herencia**: un token con `heredaDe` y sin valor propio se emite como `var(--cs-padre)`. Ejemplo: el fondo de cards sigue a la superficie hasta que el admin le da un valor propio.
- **Derivados no editables**: `--cs-acento-hover`, `--cs-acento-fondo`, `--cs-sidebar-activo-texto`.
- **Paletas de estado de Mantine**: `red` ← error, `green` ← éxito, `yellow`/`orange` ← advertencia, `blue` ← info, `gray` ← texto secundario, `amber` ← acento, `boton` ← color de botón, `dark` ← fondos, bordes y textos. Mientras el token no cambie, se usa la paleta original de Mantine (aspecto idéntico). Paletas permitidas por nombre: `amber`, `red`, `green`, `yellow`, `orange`, `blue`, `gray`, `dark` (y `c="dimmed"`).

## Tokens

| Grupo | Tokens (variable `--cs-…`) |
|---|---|
| Colores | `fondo`, `superficie`, `superficie-2`, `superficie-3`, `borde`, `borde-2`, `texto`, `texto-secundario`, `texto-atenuado`, `acento`, `exito`, `error`, `advertencia`, `info` |
| Tipografía | `titulo-fuente`, `titulo-color`, `subtitulo-fuente`, `subtitulo-color`, `texto-fuente`, `numeros-fuente` |
| Tamaños y radios | `tam-titulo-pagina`, `tam-titulo-seccion`, `tam-subtitulo`, `tam-texto` (= Mantine `sm`), `tam-texto-chico` (= `xs`), `tam-etiqueta`, `radio-chico` (= Mantine `sm`), `radio-medio` (= Mantine `md`, radio por defecto de Mantine 9: botones y campos heredan de este), `radio-grande` |
| Componentes | `boton-color`, `boton-radio`, `boton-peso`, `card-fondo`, `card-borde`, `card-radio`, `card-sombra`, `tabla-encabezado-fondo`, `tabla-encabezado-color`, `tabla-borde`, `tabla-fila-hover`, `input-fondo`, `input-borde`, `input-radio`, `sidebar-fondo`, `sidebar-activo`, `badge-radio`, `arranque-carton`, `arranque-tinta`, `arranque-sello`, `arranque-fuente-editorial` (pantalla de carga) |

Los valores por defecto reproducen el tema original: oscuro, acento ámbar `#d97706`, Syne (títulos) / DM Sans (texto) / DM Mono (números).

## Fuentes

- **Catálogo precargado** (`src/lib/estilosFuentes.ts`, auto-hospedado con `next/font`; el navegador solo descarga las que el tema usa): Syne, DM Sans, DM Mono, Inter, Roboto, Montserrat, Poppins, Lato, Source Sans 3, Playfair Display, JetBrains Mono, Instrument Serif. Al agregar una, sumarla también a `FUENTES_PRECARGADAS` en `estilosTema.ts`.
- **Fuentes subidas**: woff2/woff/ttf/otf hasta 2 MB, validadas por contenido. Se guardan en `public/uploads/fuentes/<uuid>.<ext>` y se declaran como `cs-subida-<id>`.

## Componentes base (`src/components/ui/Base.tsx`)

| Componente | Uso |
|---|---|
| `PageHeader` | Encabezado de página: `titulo`, `subtitulo`, `junto` (al lado del título), `acciones`, `children` (debajo). `compacto` quita el margen inferior. |
| `PageTitle` | Solo el `<h1>` de página, para encabezados con estructura propia. |
| `SectionTitle` | Título de sección (`h2` por defecto). |
| `Subtitle` | Texto secundario bajo un título. |
| `Card` | Superficie con fondo, borde, radio y sombra de card. |

Todo título de página usa `PageHeader` o `PageTitle`: así un cambio de color, fuente o tamaño de título llega a todas las pantallas.

## Tablas de listado (`src/components/ui/TablaDatos.tsx`)

`TablaDatos` se define por columnas y da el aspecto común (encabezado en mayúscula chica, `fila-hover`, números a la derecha en la fuente de números, estado vacío punteado, scroll horizontal) y el orden por columna.

```tsx
const COLUMNAS: Columna<Pago>[] = [
  { id: "fecha", titulo: "Fecha", valor: (p) => p.fechaPago, primerDir: "desc", render: (p) => fechaHora(p.fechaPago) },
  { id: "monto", titulo: "Monto", valor: (p) => p.monto, numero: true, render: (p) => pesos.format(p.monto) },
  { id: "accion", titulo: "", render: (p) => <BotonFacturar p={p} /> }, // sin `valor`: no se ordena
];

<TablaDatos filas={pagos} columnas={COLUMNAS} claveFila={(p) => p.id} vacio="No hay pagos" ordenInicial={{ id: "fecha", dir: "desc" }} />
```

- **Orden**: toda columna con `valor` es ordenable. Solo las casillas y las acciones van sin `valor` (u `ordenable: false`). El primer click ordena descendente los números (`numero`) y ascendente el resto; `primerDir` lo cambia (fechas: `"desc"`). El comparador común es `src/lib/ordenTabla.ts` (números, fechas, textos en español sin acentos ni mayúsculas, vacíos al final).
- **Modo interno** (`ordenInicial`): el componente ordena las filas. Para listas que llegan completas.
- **Modo controlado** (`orden` + `onOrden`): el componente solo muestra el estado y avisa. Para listados paginados en el servidor (que ordenan con `ordenarPor` de `ordenTabla.ts` antes de paginar y vuelven a la página 1) o con reglas propias.
- **Otras props**: `onFilaClick`, `atributosFila` (`data-*` para resaltar filas desde el CSS de la pantalla), `detalle` (fila desplegable), `antes` (filas fijas arriba), `anchoMinimo` (px antes de desplazarse), `className` por columna (solo celdas).

## Reglas

1. **Ningún valor visual literal en `style={{}}`**: colores, fuentes, tamaños de fuente, radios, sombras y bordes salen de `var(--cs-…)` (también dentro de `calc()` o `color-mix()`) o de una clase de CSS Module. ESLint lo marca como **error** (`no-restricted-syntax`).
2. **Estilos nuevos en CSS Modules** (`Componente.module.css`) leyendo tokens. Estados con `data-*` y `:hover` en CSS, no `onMouseEnter`.
   - **Inline permitido solo para valores de runtime**: los que dependen del estado o de datos (`activo ? var(--cs-acento) : var(--cs-borde)`, anchos calculados, el color de un artículo). Todo lo estático va a la clase.
   - **Tamaños y radios relativos a tokens** (así el admin escala todo): 11 → `var(--cs-tam-etiqueta)`, 12 → `var(--cs-tam-texto-chico)`, 13 → `calc(var(--cs-tam-texto) - 1px)`, 14 → `var(--cs-tam-texto)`, 15 → `var(--cs-tam-titulo-seccion)`; radios 4 → `var(--cs-radio-chico)`, 8 → `var(--cs-radio-medio)`, 16 → `var(--cs-radio-grande)` (intermedios con `calc`). Formas (`50%`, píldoras) literales.
   - Para ganarle a los estilos de un componente de Mantine o a otra clase, usar selector doble (`.x.x`).
3. **Colores traslúcidos**: `color-mix(in srgb, var(--cs-…) N%, transparent)`. El negro traslúcido de sombras y velos (`rgba(0,0,0,a)`) se considera neutro.
4. **Colores que son datos** (hex de un artículo, fondo blanco detrás de logos de bancos) llevan el comentario `estilos-ok` en la línea.
5. **Breakpoints**: solo dos. Móvil hasta 639 px (`MQ_MOVIL`) y tablet hasta 1023 px (`MQ_TABLET`), en `src/lib/breakpoints.ts`. En CSS se escriben los literales `639px` / `1023px`. Mantine: `sm` = 40em, `md` = 64em.
6. `pnpm estilos:check` falla si aparece un color, fuente, paleta o breakpoint literal, o un `style` inline en el Shell; también lista los `style` inline pendientes por módulo.
7. **Tablas**: todo listado nuevo usa `TablaDatos`. No armar `<table>` con clases propias ni otra librería de grillas.
8. **Feedback al usuario**: el resultado de una acción (guardar, ejecutar, marcar en lote, borrar) se informa **siempre** con `notifications.show` de `@mantine/notifications` (ya montado en `AppMantineProvider`): `color: "green"` en éxito, `"red"` en error, `title` opcional y `message` corto. No usar `Alert` ni estados `aviso`/`res` para eso.
   - `Alert` en la página solo para estados que reemplazan contenido (no se pudo cargar una grilla o una vista previa), advertencias permanentes del contexto (p. ej. "coincide con Veraz") y errores de validación dentro de un modal o formulario abierto.

## Impresión (fuera del tema)

Los HTML/PDF para papel tienen paleta clara propia y no siguen el tema: `htmlPromociones.ts`, `htmlChequesPropios.ts`, `htmlResumenCuenta.ts` y `PROMO_TOKENS_PDF` en `src/lib/promoTokens.ts`. `PROMO_TOKENS_PAGE` (la vista de promociones en pantalla) sí usa tokens.
