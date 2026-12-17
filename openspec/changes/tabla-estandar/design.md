# Design

## Context

- No hay un componente de tabla compartido. Cada pantalla arma la suya con un `<table>` y clases propias, o con la `Table` de Mantine. Las tablas de Contactos comparten clases (`TH`, `TD`, `NUM` en `src/components/contactos/comunes.tsx`) y un encabezado ordenable (`ThOrden`) con un ordenador genérico (`ordenar`).
- Formas de ordenar que hay hoy:
  - **Listado de Contactos:** paginado, ordena en el servidor. `GET /api/contactos` tiene una lista blanca de columnas (`COLUMNAS`).
  - **Créditos y selección de contactos:** ordenan en el navegador.
  - **Resumen de cuenta:** ordena en el navegador, pero "fecha ascendente" deja el orden contable original, que es el del saldo acumulado. Además tiene filas desplegables con el detalle y una fila fija de "Saldo anterior" antes de los movimientos.
- **Facturador:** `listarPagos` (`src/lib/facturadorListado.ts`) ya trae todas las filas del filtro, las ordena por fecha y pagina en memoria. Ordenar en el servidor es ordenar ese arreglo antes de cortar la página.
- `OrdersTable.tsx` (AG Grid) no se importa en ningún lado.
- Reglas de estilos en `docs/diseno.md`: tokens `--cs-*`, CSS Modules, sin `style` con literales.

## Goals / Non-Goals

**Goals:**
- Una sola implementación del encabezado ordenable, del comparador y del aspecto de tabla.
- El mismo comparador en el navegador y en el servidor, para que un listado paginado ordene igual que uno completo.

**Non-Goals:**
- Paginación dentro del componente: cada pantalla sigue usando `Pagination` o `PaginationControls`.
- Selección de filas con casillas como función del componente: la casilla se define como una columna más, no ordenable.
- Virtualización para listas muy largas.

## Decisions

### 1. Componente `TablaDatos` definido por columnas
`src/components/ui/TablaDatos.tsx`, genérico en el tipo de fila:

- `columnas`: lista de `{ id, titulo, render(fila), valor?(fila), numero?, ordenable?, className? }`.
  - `valor` es lo que se compara al ordenar. Si falta, la columna no es ordenable.
  - `ordenable` es `true` por defecto cuando hay `valor`.
  - `numero` alinea a la derecha con la fuente de números.
- `filas`, `claveFila(fila)`.
- `vacio`: el mensaje del estado vacío.
- `onFilaClick?`, `atributosFila?(fila)` (devuelve atributos `data-*`), `anchoMinimo?`.
- `detalle?(fila)`: contenido de una fila desplegable debajo. El componente maneja el botón y `aria-expanded`.
- `antes?`: filas fijas que van antes de las filas ordenadas, como el "Saldo anterior" del resumen de cuenta.

**Alternativa descartada:** solo exportar piezas sueltas (`Th`, `Td`, encabezado ordenable). Es lo que hay hoy en Contactos, y cada pantalla terminó con su propio CSS. Definir la tabla por columnas es lo que asegura que se vean todas igual.

### 2. Dos modos de orden: interno y controlado
- **Interno (por defecto):** el componente guarda `{ id, dir }` desde `ordenInicial` y ordena las filas con el comparador común.
- **Controlado:** si recibe `orden` y `onOrden`, solo muestra el estado y avisa los clicks. No reordena nada: las filas llegan ordenadas desde afuera.
  - Lo usan los listados paginados en el servidor (Facturador vista por día, listado de Contactos) y el resumen de cuenta, que conserva su regla de orden contable.
- **Ciclo de click:**
  - en una columna nueva, ascendente para texto y descendente para números y fechas, que es lo que se suele buscar primero;
  - en la misma columna, invierte el sentido.

**Alternativa descartada:** que el componente pida los datos al servidor. Lo ataría a React Query y a la forma de cada API.

### 3. Comparador común en `src/lib/ordenTabla.ts`
Función pura `comparar(a, b, dir)`, sin React, para que la use también el servidor:
- números y `Date` se comparan como tales, y los textos ISO de fecha como texto;
- los textos con `Intl.Collator("es", { sensitivity: "base", numeric: true })`;
- `null`, `undefined` y `""` van siempre al final;
- el orden es estable (`Array.prototype.sort` es estable): los empates conservan el orden de llegada.

Más `ordenarPor(filas, valor, dir)`, que reemplaza a `ordenar` de Contactos. Se verifica con `scripts/tablas-check.mts` (asserts, sin framework).

### 4. Facturador: orden en el servidor
- `filtrosDe` lee `orden` y `dir` con una lista blanca: `fecha`, `metodo`, `caja`, `orden`, `cliente`, `monto`, `estado`. Si no hay valor o no es válido, usa `fecha` descendente.
- `listarPagos` ordena `filtradas` con `ordenarPor` antes del `slice`. Los totales y los períodos se calculan igual que hoy, así que no dependen del orden.
- `estado` se compara por rango: Pendiente, Supera el tope, En proceso, Error, Emitida. Primero lo que falta facturar y al final lo emitido.
- La vista por mes y año usa el modo interno sobre `periodos`. Orden inicial: período ascendente, como hoy.
- `useFacturadorPagos` suma `orden` y `dir` a los filtros y a la clave de React Query. Al cambiar el orden se vuelve a la página 1.

### 5. Contactos
- **Listado:** modo controlado. Se mantiene el orden en el servidor y la lista blanca de `GET /api/contactos`, que ya cubre todas las columnas visibles.
- **Créditos:** modo interno.
- **Selección de contactos:** pagina en el servidor, así que va en modo controlado. Su API (`GET /api/contactos/seleccion`) y la del listado pasan a `ordenarPor`, para que comparen igual que el resto.
- **Resumen de cuenta:** modo controlado. Conserva su regla de orden contable y usa `detalle` (las filas desplegables) y `antes` (la fila de "Saldo anterior"). Sus columnas marcadas `sinOrden` pasan a ser ordenables.
- Se borran `ThOrden` y `ordenar` de `comunes.tsx`. `TH`, `TD`, `NUM` y `SECTION` se quedan, porque las usan pantallas que no se migran en este cambio (Intereses, Recategorización, ficha de contacto).

### 6. Estilos
`TablaDatos.module.css` toma las reglas que ya comparten Contactos e Historial Odoo:
- encabezado en mayúscula chica, en el color atenuado;
- padding de `10px 12px`, borde inferior por fila y `fila-hover`;
- números en la fuente de números;
- estado vacío con borde punteado.

El encabezado activo usa `--cs-acento`. Todo con tokens; el ancho mínimo, que es un valor de runtime, va como variable CSS. El rojo de "Supera el tope" queda en el CSS del Facturador, aplicado por `atributosFila`.

### 7. Sin AG Grid
Se borra `OrdersTable.tsx` y se desinstalan `ag-grid-community` y `ag-grid-react`. Además de no usarse, no sigue el tema (usa su propio tema oscuro) y pesa cientos de KB.

**Alternativa descartada:** montar `TablaDatos` sobre AG Grid o sobre TanStack Table. Para ordenar, hacer click y desplegar una fila, una dependencia más no se justifica. TanStack Table suma un modelo de estado sin cubrir el aspecto, que es justamente lo que hay que unificar.

## Risks / Trade-offs

- [El resumen de cuenta tiene reglas propias (orden contable, saldo acumulado, filas desplegables)] → modo controlado más `detalle` y `antes`. Si al migrarlo aparece otro caso que el componente no cubre, el resumen se queda como está y se registra en `tasks.md`, en lugar de agregarle opciones al componente para un solo uso.
- [Ordenar por otra columna que no sea la fecha deja sin sentido el saldo acumulado del resumen de cuenta] → ya pasa hoy y no cambia. Se muestra igual.
- [Cambia el aspecto de Contactos] → las clases actuales y las de `TablaDatos` salen de las mismas reglas, así que el cambio visual tiene que ser mínimo. Se verifica a ojo en cada pantalla migrada.
- [Volver a ordenar en cada render en listas grandes] → el orden interno se memoriza por `filas`, columna y sentido. Las listas en el navegador son de cientos de filas.

## Migration Plan

1. Crear `ordenTabla.ts`, `TablaDatos` y su script de verificación.
2. Migrar el Facturador (con el orden en el servidor), después Contactos, y retirar `ThOrden` y `ordenar`.
3. Borrar AG Grid (`pnpm remove`) y verificar `pnpm build`.
4. Documentar en `docs/diseno.md`.

**Rollback:** revertir el commit. No hay migraciones de base ni cambios en Odoo.
