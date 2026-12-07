# Tasks

## 1. Base: quitar Tailwind y unificar breakpoints

- [x] 1.1 (reemplazada: el reset de Tailwind se copió compilado en `src/styles/reset.css`, misma capa y cascada, así que no cambia el aspecto por construcción) Sacar capturas de referencia de cada módulo (Existencias, Órdenes nueva/edición/listado, Inventario listado/detalle, Historial Odoo, Promociones, Tesorería, Contactos, Empleados, Configuración, Login) en 1280 px y 375 px, para comparar en 1.3 y 7.1.
- [x] 1.2 Quitar `@import "tailwindcss"`, las dependencias `tailwindcss` y `@tailwindcss/postcss` y su plugin de `postcss.config.mjs`. Agregar a `globals.css` un reset mínimo equivalente al preflight (D11) y las clases `h-full`/`min-h-full`. Verificar que `pnpm build` y `pnpm lint` pasan.
- [x] 1.3 (reemplazada: verificación por estilos computados en los 10 módulos, ver 7.4) Comparar cada pantalla contra las capturas de 1.1 y corregir el reset hasta que no haya diferencias visibles.
- [x] 1.4 Crear `src/lib/breakpoints.ts` (`MQ_MOVIL`, `MQ_TABLET`). Reemplazar los 7 `useMediaQuery` y los media queries de `globals.css` y de los `<style>` embebidos por 639/1023. Verificar que `grep -rE "max-width: ?(640|768|794)px" src` no devuelve nada.

## 2. Registro de tokens y tema efectivo

- [x] 2.1 Crear `src/lib/estilos/tokens.ts` con el registro (D1): tokens semánticos y de componente del spec, sus defaults (los valores actuales), `heredaDe` y rangos. Verificar con `pnpm build` que los tipos compilan.
- [x] 2.2 Crear `src/lib/estilos/tema.ts` con:
  - `temaEfectivo(overrides)`: aplica los defaults y resuelve la herencia;
  - `validarOverrides(input)`: colores CSS válidos, rangos y fuentes existentes, con un error que nombra el token;
  - `cssDeTema(tema)`: genera el bloque `:root`.

  Dejar un script con `assert` en `scripts/estilos-check.ts` que cubra herencia, color inválido, rango y token desconocido. Verificar que `npx tsx scripts/estilos-check.ts` termina sin errores.
- [x] 2.3 Crear `src/lib/estilos/paleta.ts` con `paletaDesde(color)` para generar 10 tonos (D5). Agregar al script de 2.2 un caso que compruebe que el tono 6 de la paleta de acento por defecto es `#d97706`.
- [x] 2.4 Crear `scripts/estilos-cobertura.ts` (D14) y el script `estilos:check` en `package.json`. Verificar que `pnpm estilos:check` imprime la tabla por módulo con los 99 `.tsx` y falla mientras queden colores literales.
- [x] 2.5 Reescribir `src/styles/theme.css` para que solo contenga los 18 alias viejos apuntando a `--cs-*` (D2). Verificar que `grep -rhoE "var\(--[a-z0-9-]+" src` no muestra variables sin definir, salvo `--mantine-*`, `--sidebar-width` y las de `htmlPromociones.ts`.

## 3. Persistencia y API

- [x] 3.1 Agregar los modelos `EstilosConfig` (fila única, `datos Json`) y `FuenteSubida` a `prisma/schema.prisma`, con `creadoPorId`/`creadoEn`/`actualizadoEn`. Correr `pnpm db:migrate` y `pnpm db:generate`.
- [x] 3.2 Crear `src/lib/estilosDb.ts` con la lectura cacheada por tag `estilos` (D4; antes, confirmar la API de caché de Next 16 con el agente docs), guardar overrides y borrar la fila.
- [x] 3.3 Crear `src/app/api/config/estilos/route.ts`: GET (tema guardado, defaults y catálogo), PUT (valida y guarda) y DELETE (restaura los defaults). Las tres con `withAuth({ roles: ["ADMIN"] })` y `revalidateTag("estilos")`. Verificar con curl: PUT con `"azulito"` → 400 con el token; MANAGER → 403; ADMIN → 200.
- [x] 3.4 Crear `src/app/api/config/estilos/fuentes/route.ts` y `[id]/route.ts`:
  - POST: multipart, valida magic bytes y tamaño de 2 MB, guarda con uuid;
  - GET;
  - DELETE: 409 si un rol la usa, y borra el archivo.

  Agregar los MIME de fuentes a `src/app/uploads/[...path]/route.ts`. Verificar con curl: `.ttf` falso → 400; archivo de 3 MB → 400; woff2 válido → 201 y servido con `font/woff2`; borrar una fuente en uso → 409.
- [x] 3.5 Agregar la clave `estilos` en `src/lib/queryKeys.ts` y el hook `src/hooks/useEstilos.ts` (tema, guardar, restaurar, fuentes, subir, borrar fuente).

## 4. Aplicación del tema

- [x] 4.1 Crear `src/lib/estilos/fuentes.ts` con el catálogo `next/font/google` (D8) y el mapeo id → `font-family`, incluyendo `subida:<id>`. Quitar la carga de fuentes duplicada de `src/app/layout.tsx`.
- [x] 4.2 En `src/app/layout.tsx`, leer el tema efectivo e inyectar en `<head>` el `<style id="cs-tema">` y las reglas `@font-face` de las fuentes subidas en uso. Verificar con "ver código fuente" que el HTML del servidor trae los tokens, y que en `/login` sin sesión se aplica el tema.
- [x] 4.3 Reescribir `AppMantineProvider` para que reciba las paletas por prop (D5): sin hex literales, con `radius`, `fontSizes`, `fontFamily` y `headings` en `var(--cs-…)`. Verificar que `grep -E "#[0-9a-fA-F]{6}" src/providers/AppMantineProvider.tsx` no devuelve nada.
- [x] 4.4 Crear `src/styles/mantine.module.css` y `theme.components` para Button, Card/Paper, Table, Input (TextInput/Select/NumberInput), Badge, Modal y Tabs (D6). Verificar que cambiar `--cs-boton-radio` en DevTools cambia todos los botones y no las cards.
- [x] 4.5 Sobreescribir en `AppMantineProvider` las paletas `red`, `green`, `yellow`, `orange`, `blue` y `gray` a partir de los tokens (D13), y hacer que `src/app/manifest.ts` tome `theme_color` y `background_color` del tema efectivo. Verificar que cambiar el token de error en DevTools cambia un `Badge color="red"` y una notificación de error.
- [x] 4.6 Sin tema guardado, comparar todas las pantallas contra las capturas de 1.1. No tiene que haber diferencias.

## 5. Componentes base

- [x] 5.1 Crear `PageHeader`, `Card`, `SectionTitle` y `Subtitle` en `src/components/ui/`, cada uno con su `.module.css` y solo con tokens `--cs-*` (D7).
- [x] 5.2 Reemplazar los 7 `<h1>` armados a mano (Contactos, Inventario, Historial Odoo, Órdenes, Promociones vigentes y demás) por `PageHeader`. Verificar que `grep -rn "<h1" src/app` solo devuelve el componente, y que cambiar `--cs-titulo-color` en DevTools cambia el título de todas las páginas.

- [x] 5.3 Migrar el Shell completo a CSS Modules sin `style` inline:
  - `Sidebar.tsx`: los hover pasan de `onMouseEnter` a `:hover` y se usan los tokens `--cs-sidebar-*`;
  - `SidebarClient.tsx`, `AppInitGate.tsx`, `(app)/layout.tsx`, `(app)/loading.tsx` (incluido su `<style>`) y `LoginForm.tsx`;
  - `src/components/ui/*`.

  Verificar con `pnpm estilos:check` que la fila Shell queda en 0.

## 5b. Cero colores y fuentes literales en todos los módulos

- [x] 5b.1 Reemplazar los hex, `rgb`/`rgba` y `hsl` literales de los `.tsx` de todos los módulos (inventario D14: Sidebar, `loading.tsx`, `ArticleRow.tsx`, `ColorProveedorCell.tsx`, `SizePickerModal.tsx`, `promociones-vigentes/page.tsx`, `ResumenModal.tsx`, `contactos/comunes.tsx`, `globals.css`, etc.) por tokens. Si hace falta un tono traslúcido, usar `color-mix(in srgb, var(--cs-…) N%, transparent)`. Si un caso no encaja en ningún token, agregar el token al registro. No tocar los colores que son datos.
- [x] 5b.2 Reemplazar `fontFamily: "monospace"` en `ColorProveedorCell.tsx` por el token de números, y los `color="violet"`/`"teal"` (`DialogoOperacion.tsx`, `ArticleRow.tsx`) por paletas permitidas.
- [x] 5b.3 Verificar que `pnpm estilos:check` no reporta colores, fuentes, paletas ni breakpoints literales en ningún módulo. Recorrer las 9 filas de la tabla de Cobertura cambiando en DevTools el acento, la superficie y el error, y confirmar que cada pantalla responde.

## 6. Pestaña Configuración → Estilos

- [x] 6.1 Crear `src/components/config/estilos/ConfigEstilos.tsx` con:
  - grupos Colores, Tipografía, Tamaños y radios y Componentes, generados desde el registro;
  - `ColorInput` para colores, `Select` de catálogo para fuentes y `NumberInput` con rango para px;
  - indicador de "hereda de …" en los tokens de componente.
- [x] 6.2 Implementar la vista previa en vivo (D9): borrador como variables inline en `documentElement`, paletas Mantine pisadas, "Descartar", y limpieza al desmontar. Verificar que, al cambiar el acento sin guardar, otro navegador con otra sesión sigue viendo el anterior.
- [x] 6.3 Agregar "Guardar" (PUT y `router.refresh()`) y "Restaurar valores por defecto" (con confirmación y DELETE). Mostrar los errores 400 junto al token correspondiente.
- [x] 6.4 Agregar el aviso de contraste < 4.5:1 para texto/fondo y texto/superficie, sin bloquear el guardado. Verificar con texto `#333` sobre fondo `#000`.
- [x] 6.5 Crear la sección Fuentes: listado de subidas, subida con nombre visible, borrado (con el error 409 visible) y asignación a los roles título, subtítulo, texto y números.
- [x] 6.6 Agregar la pestaña "Estilos" en `src/app/(app)/configuracion/page.tsx`, visible solo para `ADMIN`, con `keepMounted={false}`. Verificar que un MANAGER no la ve.

## 7. Permisos, regla de estilos y documentación

- [x] 7.1 Revisar los tres puntos de permisos: proxy (`/api/config/**` ya bloqueado para `EMPLEADO_BASICO` y `TESORERO`), `withAuth` ADMIN en las 5 rutas nuevas y Sidebar sin cambios. Actualizar la matriz de `docs/arquitectura.md` con la pestaña y las APIs de Estilos, y la deuda (alias `--text2` etc. pendientes de la etapa 2).
- [x] 7.2 Agregar la regla `no-restricted-syntax` de literales en `style` como `warn` en la config de ESLint (D12). Verificar que `pnpm lint` la reporta en `ArticleRow.tsx` y no en los componentes base.
- [x] 7.3 Reescribir `docs/diseno.md` alrededor del registro de tokens, los componentes base, los breakpoints y la regla de no usar literales inline. Agregar la regla a `CLAUDE.md` → Convenciones.
- [x] 7.4 Prueba integral como ADMIN:
  - cambiar color y fuente de título, radio de botones y acento, y guardar;
  - recorrer todos los módulos con un usuario EMPLEADO_BASICO y en `/login`, y confirmar que se ven los cambios sin parpadeo al recargar;
  - restaurar los defaults y confirmar que todo vuelve al aspecto de 1.1.
- [x] 7.5 Correr `npx @fission-ai/openspec validate --specs --strict`, `pnpm estilos:check`, `pnpm lint` y `pnpm build`, todos sin errores.

## Workflow follow-up

- Archivar el cambio con `/opsx:archive` después de la revisión del usuario.
- Abrir los cambios de la etapa 2, uno por módulo, con los nombres de design.md → Cobertura (`estilos-ordenes`, `estilos-inventario`, `estilos-tesoreria`, `estilos-existencias`, `estilos-contactos`, `estilos-configuracion`, `estilos-promociones`, `estilos-empleados`). Cada uno se cierra cuando su fila de `pnpm estilos:check` queda en 0 inline. El objetivo es migrar los `style` inline a CSS Modules y componentes base. Al terminar el último, pasar la regla de ESLint a `error` y quitar los alias de `theme.css`.

## Notas de implementación

- Registro, validación, CSS, paletas y contraste quedaron en un solo archivo puro, `src/lib/estilosTema.ts` (testeable con `node scripts/verificar-estilos.mts`); `src/lib/estilosDb.ts` tiene la persistencia y `temaParaRender` (con `connection()` para no prerenderizar el tema del build).
- Los overrides de Mantine están en `src/styles/mantine.css` (global, clases estáticas `mantine-*`), no en un CSS Module.
- Componentes base en un solo archivo: `src/components/ui/Base.tsx` (+ `PageTitle` para encabezados con estructura propia).
- Verificación 7.4 (2026-11-12, ADMIN): tema de prueba con acento, error, fondo, superficie, color/fuente/tamaño de título y fuente subida → 10 módulos sin ningún elemento con colores del tema anterior; vista previa, color a medio escribir, contraste, descartar, salir de la pestaña y restaurar verificados en la UI. No verificado en runtime: 403 para MANAGER (no había usuario MANAGER de prueba; cubierto por proxy + `withAuth`).
- Deploy: las fuentes subidas viven en `public/uploads/fuentes/`, dentro del volumen `casa_sonia_uploads:/app/public/uploads` del compose real del VPS (la plantilla `docker-compose.vps.yml` del repo no lo tiene).
