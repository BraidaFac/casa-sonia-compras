# Proposal

## Why

El aspecto visual de la app está repartido en ~954 `style={{…}}` inline con tamaños, radios y fuentes escritos a mano en cada pantalla. Cambiar, por ejemplo, el color o la fuente de los títulos exige tocar decenas de archivos y siempre queda alguno afuera. El admin necesita poder personalizar el estilo de la app desde Configuración, y eso solo funciona si cada valor visual sale de un único lugar.

Este cambio es la **etapa 1**: crea el sistema de tokens, los componentes base y la pantalla de Estilos. La migración de los estilos inline de cada módulo queda para la etapa 2, con un cambio por módulo.

## What Changes

- **Tokens semánticos** como variables CSS con nombre de rol:
  - colores y fuentes de título, subtítulo, texto y números;
  - fondos, superficies, bordes, acento, éxito, error y advertencia;
  - radios y escala de tamaños de fuente.
  - Hoy hay 18 variables de paleta (`--bg`, `--text2`…) sin rol semántico.
- **Tokens por componente principal**: botones, cards, tablas, inputs, sidebar y badges. Los componentes de Mantine leen estos tokens desde el tema global, así que un cambio impacta en toda la app.
- **Tema persistido**: el tema vive en MariaDB (una sola fila, global para todos los usuarios) y se aplica server-side en el layout raíz, sin parpadeo. Si no hay tema guardado, se usan los valores por defecto actuales (oscuro y ámbar).
- **Nueva pestaña Configuración → Estilos**, solo para `ADMIN`:
  - editar tokens con vista previa en vivo;
  - guardar, descartar y restaurar los valores por defecto;
  - aviso cuando el contraste entre texto y fondo es insuficiente.
- **Fuentes**:
  - el admin elige, para cada rol tipográfico, una fuente del catálogo precargado;
  - también puede subir una fuente propia (woff2, woff, ttf u otf). Se valida su tipo real y su tamaño, se guarda en el servidor y queda disponible en el catálogo;
  - una fuente subida se puede borrar solo si ningún rol la usa.
- **`AppMantineProvider`** deja de repetir los hex de `theme.css` y construye la paleta de Mantine a partir del tema guardado.
- **Breakpoints unificados** en 639px y 1023px, tanto en CSS como en `useMediaQuery`. Hoy conviven 639, 640, 768, 794 y 1023.
- **BREAKING (dev)**: se quita Tailwind (hoy solo `h-full` y `min-h-full`). Los estilos nuevos se escriben con CSS Modules y la Styles API de Mantine, siempre leyendo tokens.
- **Componentes base** en `src/components/ui`: `PageHeader`, `Card`, `SectionTitle` y `Subtitle`. Los títulos de las 7 páginas que hoy arman su `<h1>` a mano pasan a usar `PageHeader`.
- **Colores 100 % tematizados en todas las pantallas desde la etapa 1**:
  - se eliminan los ~80 hex y `rgba` literales de los 99 componentes `.tsx`;
  - las paletas de Mantine que se usan por nombre (`red`, `green`, `yellow`, `orange`, `blue`, `gray`, más 4 usos de `violet` y `teal`) pasan a derivarse de los tokens error, éxito, advertencia, info y neutro.

  Así, un cambio de color llega a todas las pantallas aunque el módulo todavía no esté migrado.
- **Shell migrado por completo**: Sidebar, layouts, loading, AppInitGate, LoginForm y `src/components/ui/*` quedan sin `style` inline, porque se ven en todas las pantallas.
- **Inventario de cobertura**: los 99 `.tsx` quedan asignados a esta etapa o a un cambio de la etapa 2 (ver design.md → Cobertura), con un chequeo automático que lista lo que falta.
- **Nueva regla del repo**: se prohíbe `style` inline con valores literales (colores, tamaños, radios, fuentes); todo pasa por tokens. Se documenta en `CLAUDE.md` y `docs/diseno.md`.

**Roles**: solo `ADMIN` ve y edita la pestaña Estilos y sus APIs. Todos los roles, incluso sin sesión en `/login`, ven el tema aplicado.

**Odoo**: no se leen ni escriben modelos de Odoo.

## Capabilities

### New Capabilities

- `estilos`: tema visual global configurable. Cubre tokens semánticos y por componente, aplicación consistente en toda la app, edición por el admin con vista previa, valores por defecto y gestión de fuentes (catálogo precargado y fuentes subidas).

### Modified Capabilities

- `roles-permisos`: Configuración → Estilos y sus APIs quedan restringidas a `ADMIN`, igual que las pestañas Tesorería y Contactos.

## Fuera de alcance

- Migrar los tamaños, radios y espaciados inline de cada módulo (Órdenes, Inventario, Existencias, Tesorería, Contactos, Promociones, Empleados y Configuración). Es la etapa 2, con un cambio OpenSpec por módulo. Hasta entonces, las pantallas no migradas ya responden a **todos** los tokens de color y fuente, pero no a los de tamaño y radio fuera de los componentes de Mantine.
- Los HTML de impresión (`htmlPromociones.ts`, `htmlChequesPropios.ts`, `htmlResumenCuenta.ts` y `promoTokens.ts`) usan una paleta clara propia para papel.
- Los colores que son datos, como el hex del color de un artículo o una muestra de color de proveedor.
- Tema por usuario o modo claro/oscuro elegible por cada usuario.
- Historial y versionado de temas, o múltiples temas guardados.
- Personalizar el HTML de impresión de Promociones (`src/lib/htmlPromociones.ts`), que tiene sus propios estilos.
- Logo y favicon configurables.

## Impact

- **Base de datos**: modelo nuevo `EstilosConfig` (fila única) y `FuenteSubida`, con su migración Prisma.
- **API nueva**: `/api/config/estilos` (GET/PUT/DELETE para restaurar) y `/api/config/estilos/fuentes` (GET/POST/DELETE), solo `ADMIN`.
- **Archivos**:
  - fuentes subidas en `public/uploads/fuentes/`, servidas por `src/app/uploads/[...path]/route.ts` (se agregan los MIME de fuentes);
  - cambian `src/app/layout.tsx`, `src/providers/AppMantineProvider.tsx`, `src/styles/theme.css`, `src/app/globals.css`, `src/app/(app)/configuracion/page.tsx` y las 7 páginas con `<h1>` propio;
  - cambian los 7 usos de `useMediaQuery`.
- **Dependencias**: se quitan `tailwindcss` y `@tailwindcss/postcss`. No se agregan dependencias.
- **Docs**: matriz de permisos en `docs/arquitectura.md`, `docs/diseno.md` reescrito alrededor de los tokens y regla nueva en `CLAUDE.md`.
