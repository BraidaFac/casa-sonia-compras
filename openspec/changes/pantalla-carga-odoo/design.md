# Design

## Context

- `(app)/layout.tsx` monta `WarmupTierA` (14 hooks de React Query con `staleTime: Infinity`, salvo configuración vigente) y envuelve las páginas en `AppInitGate`, que espera a que `useIsFetching()` vuelva a 0 y mientras tanto pinta un skeleton de Existencias.
- `useFilterOptions` ya agrega categorías, marcas, talles, colores y seis atributos (`corte`, `modelo`, `calce`, `fit`, `material`, `diseno`), con `colors[].hexColor` real: sirve de fuente para las escenas.
- El tema es oscuro (`--cs-fondo` #1c1917) y configurable desde Configuración → Estilos (`src/lib/estilosTema.ts`, fuentes en `src/lib/estilosFuentes.ts`). Prohibido `style={{}}` con valores visuales literales; breakpoints `MQ_MOVIL`/`MQ_TABLET`.
- `framer-motion` ya está en `package.json`.
- Referencia visual aprobada: artboard "MockupEtiqueta" del tablero https://claude.ai/artifact/CgGvawdbkBqnm59nCjrZNP.

## Goals / Non-Goals

**Goals:**
- Progreso derivado del estado real de cada query, agrupado en 6 etapas con datos reales.
- Pantalla independiente de la ruta y del rol; no aparece con caché caliente.
- Sin dependencias nuevas, sin estilos literales, con movimiento reducido.

**Non-Goals:**
- Precarga por rol, persistencia del caché, spinner de rutas, mapa geográfico real.

## Decisions

### D1. Un hook `useArranque` reemplaza a `WarmupTierA`
`src/hooks/useArranque.ts` llama los mismos hooks que hoy llama `WarmupTierA` (así mantiene la precarga y las suscripciones) y devuelve:

```ts
type EstadoEtapa = "pendiente" | "cargando" | "lista" | "error";
interface Etapa { id: IdEtapa; titulo: string; estado: EstadoEtapa; resumen?: string; reintentar: () => void }
interface Arranque { etapas: Etapa[]; avance: number; todoListo: boolean; habiaCache: boolean; datos: DatosVitrina }
```

La definición de etapas (qué hooks/queries integran cada una y cómo se resume) vive en `src/lib/arranque.ts`:

| Etapa | Queries | Resumen / datos de vitrina |
|---|---|---|
| Colección | categories, config.categorias, productTypes, brand | N categorías · nombres de categorías raíz |
| Paleta | attributes.color, colorBaseOptions | N colores · `colors` de `useFilterOptions` (nombre + hex) |
| Talles | attributes.size, attributes.all | N talles · `talles` (equivalencias) |
| Telas y cortes | corte, modelo, calce, fit, material, diseno | N atributos · muestra de valores con su tipo |
| Proveedores | suppliers, compradora | N proveedores |
| Depósitos | warehouses, locations, config.vigente | N depósitos · nombres de almacenes |

`habiaCache` se calcula una sola vez al montar: `true` si todas las queries ya tenían `data`. Alternativa descartada: leer el `QueryCache` con `useIsFetching` por clave — más indirecto y no da los datos para la vitrina.

### D2. `AppInitGate` orquesta un "cabezal" de reproducción
El estado real (`etapas`) y lo que se muestra se separan: un índice `mostradas` avanza de a una etapa sólo si esa etapa está `lista` **y** la escena en pantalla cumplió su duración mínima (`DURACION_ESCENA_MS` en `Escenas.tsx`: su animación + una pausa + la salida, entre 1,6 y 2,9 s). Sin aceleración: así la animación nunca adelanta a los datos ni se corta cuando Odoo responde rápido. La escena de la última etapa también cumple su mínimo antes del cierre. Después: cierre ≈1,4 s (escaneo + sello + "Todo listo") y luego se desmonta la pantalla con un fundido. Si `habiaCache`, el gate renderiza `children` directo.

Los `children` se montan detrás de la pantalla recién al cierre (evita que la página dispare sus propias queries pesadas compitiendo con la precarga, como hoy).

### D2b. Solo roles con acceso a los datos
`(app)/layout.tsx` pasa el rol del token a `AppInitGate`. Si el rol no está en `ROLES_CON_PRECARGA` (ADMIN, MANAGER, EMPLEADO), el gate devuelve `children` sin montar `useArranque`: Tesorero y Empleado básico reciben 403 en esas APIs. Antes `WarmupTierA` las pedía igual y fallaban en silencio.

### D2c. Render en el servidor
`PantallaCarga` se importa directo (no con `next/dynamic`): el HTML inicial ya trae la etiqueta, sin pantalla intermedia mientras baja el JS. El servidor y el cliente arrancan con caché vacío, así que coinciden.

### D2d. Modos según el contexto
El gate maneja `modo` (`espera` | `compacta` | `completa`) y `fase` (`cargando` | `cierre` | `fin`):
- **Señal de login**: `/api/auth/login` setea la cookie `cs_bienvenida` (no httpOnly, 5 min). `(app)/layout.tsx` la lee y pasa `bienvenida` al gate, que la borra al montar. Con cookie, el servidor ya renderiza la experiencia completa; sin cookie, renderiza el fondo vacío (`espera`). Alternativa descartada: `sessionStorage`, que el servidor no ve y obliga a un primer render distinto al del cliente.
- **espera**: fondo liso, sin etiqueta. Si todo resuelve antes de 600 ms, `fin`; si no, `compacta`.
- **compacta**: etiqueta sola y centrada; cada renglón avanza cuando su etapa está lista con un mínimo de 200 ms; cierre de 1,1 s (láser + sello). Es el modo de toda carga que no viene del login, por lenta que sea: la experiencia completa (≈16 s de escenas) solo tiene sentido como bienvenida, no en cada recarga.
- **completa**: la experiencia actual con `DURACION_ESCENA_MS` y cierre de 2,3 s.

### D3. Pantalla a pantalla completa, por encima del sidebar
`position: fixed; inset: 0` con `z-index` por encima del shell. El sidebar también depende del rol y parpadearía; cubrirlo da una entrada limpia. El nombre del destino sale de las etiquetas de navegación exportadas por `Sidebar.tsx` (match por prefijo del `pathname`; si no hay match, "Entrando…").

### D4. Componentes
```
src/components/arranque/
  PantallaCarga.tsx        // layout, AnimatePresence de escenas, aria
  Etiqueta.tsx             // kraft, ojal, hilo, renglones, avance, código de barras, sello
  Costura.tsx              // progreso con aguja
  escenas/Intro.tsx, Coleccion.tsx, Paleta.tsx, Talles.tsx, Telas.tsx, Proveedores.tsx, Depositos.tsx, Cierre.tsx
  PantallaCarga.module.css
```
Motion con framer-motion: `AnimatePresence mode="wait"` entre escenas; `staggerChildren` para listas; `useSpring`/`animate` para el contador rodante; `pathLength` para tildes y rutas del mapa; variantes con rebote para las etiquetas de talle. El vaivén continuo y la textura del cartón quedan en CSS (keyframes y `feTurbulence`), más baratos que JS por frame.

Datos de cada escena: se limitan a lo que entra (8 categorías, 12 colores, 6 talles, 6 valores de tela) eligiendo los primeros por orden alfabético; nunca datos inventados. Texturas de telas: mapa nombre→patrón CSS para valores conocidos (denim, lino, rayado, vichy/cuadros, espiga, lunares); el resto usa un tejido liso genérico.

### D5. Tokens y fuente
Nuevos tokens de componente en `estilosTema.ts`, sección "Pantalla de carga": `arranqueCarton` (#cfae80), `arranqueTinta` (#2a1f15), `arranqueSello` (#a8321c), `arranqueFuenteEditorial` (fuente, por defecto `instrument-serif`). Se agrega Instrument Serif al catálogo de `estilosFuentes.ts`. Todo lo demás reutiliza `fondo`, `texto*`, `acento`, `tituloFuente`, `textoFuente`, `numerosFuente`. Las texturas usan valores con `color-mix()` sobre esos tokens.

### D6. Responsivo
Con `MQ_TABLET`, etiqueta y vitrina se apilan y la vitrina reduce escenas (paleta en grilla en vez de abanico). Con `MQ_MOVIL`, sólo la etiqueta escalada y el título de la etapa.

### D7. Accesibilidad
`role="progressbar"` con `aria-valuenow`; una región `aria-live="polite"` anuncia "Paleta lista: 48 colores". Botones reales para "Reintentar" y "Entrar igual". `useReducedMotion()` de framer-motion + media query CSS anulan vaivén, rebotes y giros.

## Risks / Trade-offs

- **Ritmo mínimo alarga la entrada**: con Odoo instantáneo la pantalla dura ≈16 s (escenas ≈14 s + cierre 2,3 s), solo en el primer ingreso o al recargar. Si resulta largo, se acortan los valores de `DURACION_ESCENA_MS` junto con las demoras de cada escena.
- **Etapa con muchas queries falla parcialmente** → "Reintentar" sólo refetchea las fallidas; "Entrar igual" siempre disponible ante error.
- **Montar `children` al cierre** retrasa unos cientos de ms la primera query de la página → aceptable; hoy compiten por red con la precarga.
- **Peso**: framer-motion ya está en el bundle; la pantalla se incluye en el JS del layout (unos KB) a cambio de pintarse desde el primer HTML.
- **Fuente nueva** suma ~30 KB → se carga con `next/font` sólo con `display: swap`.
