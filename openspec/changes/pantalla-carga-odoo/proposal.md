# Proposal

## Why

Al entrar a la app, `AppInitGate` muestra el skeleton de Existencias (filtros + grilla) mientras se precargan los datos de referencia de Odoo, sin importar a qué ruta entra el usuario: un Tesorero que aterriza en Tesorería ve una pantalla que no le corresponde y después salta. Además la espera (unos segundos) no da ningún feedback de qué se está cargando ni cuánto falta.

## What Changes

- Reemplazar el skeleton de `AppInitGate` por una **pantalla de carga propia, a pantalla completa y neutral a la ruta**, con el concepto aprobado en el mockup "Etiqueta + Muestrario":
  - **Etiqueta**: una etiqueta colgante de cartón kraft (ojal metálico, hilo, costura, vaivén) que imprime un renglón por etapa con su dato real, muestra el avance como si fuera el precio y cierra con escaneo del código de barras y un sello "LISTO".
  - **Vitrina**: al costado, una escena animada por etapa con **datos reales recién llegados de Odoo**: nombres de categorías, abanico de muestras con los colores base, etiquetas tejidas con los talles, fichas de telas/cortes/diseños con textura, contador rodante de proveedores y mini-mapa de depósitos.
  - Una costura con aguja como barra de progreso y un cierre "Todo listo · Entrando a <sección>".
- **Progreso real**: las 14 queries de precarga (hoy en `WarmupTierA`) se agrupan en 6 etapas (Colección, Paleta, Talles, Telas y cortes, Proveedores, Depósitos). Cada etapa avanza cuando resuelven sus queries, no con un temporizador falso.
- **No mostrarla si no hace falta**: si todos los datos ya están en caché al montar, la app entra directo.
- **Errores visibles**: una etapa que falla queda marcada con "Reintentar"; el usuario puede reintentar o entrar igual.
- **Accesibilidad**: con `prefers-reduced-motion` la misma información aparece solo con fundidos; progreso anunciado a lectores de pantalla.
- **Tema**: colores y fuentes salen de tokens `--cs-*`; se suman tokens de componente para la pantalla de carga (cartón, tinta, sello, fuente editorial) y una fuente serif al catálogo.
- Se elimina `WarmupTierA` (su precarga pasa al nuevo hook de arranque) y el skeleton de `AppInitGate`.

**Roles**: ADMIN, MANAGER y EMPLEADO ven la pantalla al iniciar sesión o recargar. TESORERO y EMPLEADO_BASICO no tienen acceso a las APIs de referencia (`src/proxy.ts` responde 403), así que entran directo, sin precarga. No hay rutas, APIs ni permisos nuevos; la matriz de permisos no cambia.

**Odoo**: no se agregan lecturas ni escrituras. Se reutilizan las mismas APIs de referencia que ya precarga `WarmupTierA` (lectura de `product.category`, `product.attribute`/`product.attribute.value`, `res.partner`, `stock.warehouse`, `stock.location` y configuración local).

## Fuera de alcance

- Precarga parcial por rol: un rol precarga todo o nada.
- El spinner de transición entre rutas (`(app)/loading.tsx`).
- Persistir el caché entre recargas del navegador.
- Mapa geográfico real de sucursales: el mini-mapa es esquemático.

## Capabilities

### New Capabilities
- `arranque`: experiencia de inicio de la app autenticada: precarga de datos de referencia de Odoo, pantalla de carga con progreso real por etapa, manejo de errores y salida hacia la sección pedida.

### Modified Capabilities
<!-- Ninguna: el comportamiento de los módulos existentes no cambia. -->

## Impact

- `src/components/layout/AppInitGate.tsx` (reescrito), `src/components/layout/WarmupTierA.tsx` (eliminado), `src/app/(app)/layout.tsx`.
- Nuevos: `src/lib/arranque.ts`, `src/hooks/useArranque.ts`, `src/components/arranque/*` (+ CSS Module).
- `src/lib/estilosTema.ts` y catálogo de fuentes (`src/lib/estilosFuentes.ts`): tokens y fuente nuevos.
- `src/components/layout/Sidebar.tsx`: exportar las etiquetas de navegación para nombrar el destino (sin cambiar filtros de rol).
- Dependencias: ninguna nueva; usa `framer-motion` ya instalado.
- Docs: `docs/diseno.md` (tokens nuevos), `docs/arquitectura.md` (flujo de arranque).
