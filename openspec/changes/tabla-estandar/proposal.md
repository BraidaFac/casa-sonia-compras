# Proposal

## Why

Cada pantalla arma su propia tabla: hay 29 archivos con tablas, cada uno con sus clases de encabezado, celdas y estado vacío. El orden por columna existe solo en algunas tablas de Contactos (`ThOrden` y `ordenar` en `src/components/contactos/comunes.tsx`) y no en el resto. El Facturador necesita poder ordenar todas sus columnas, y es el momento de hacerlo con una pieza común en lugar de otra solución propia.

## What Changes

- Nuevo componente `TablaDatos` en `src/components/ui/`. Se define con columnas y filas, y ofrece:
  - orden por cualquier columna, activo por defecto; solo se desactiva a propósito (por ejemplo, en una columna de botones);
  - dos modos de orden: en el navegador (lista completa) y en el servidor (listados paginados);
  - aspecto único con tokens `--cs-*`: encabezado, celdas, números alineados a la derecha con la fuente de números, `fila-hover`, estado vacío y scroll horizontal;
  - click en la fila y atributos `data-*` por fila (por ejemplo, para resaltar en rojo).
- **Facturador**: sus dos tablas pasan a `TablaDatos`. La vista por día se ordena en el servidor: `GET /api/facturador/pagos` acepta `orden` y `dir`. Las vistas por mes y año se ordenan en el navegador.
- **Contactos**: el listado, Créditos, el resumen de cuenta y la selección de contactos pasan a `TablaDatos`. Se retiran `ThOrden` y `ordenar` de `comunes.tsx`. Las columnas que hoy no se pueden ordenar pasan a ser ordenables, salvo las de casillas y acciones.
- Se elimina `src/components/orders/OrdersTable.tsx`, que nadie usa, y las dependencias `ag-grid-community` y `ag-grid-react`.
- `docs/diseno.md`: `TablaDatos` se suma a los componentes base, con la regla "todo listado nuevo usa `TablaDatos`".

Roles: no cambia quién accede a cada pantalla. Facturador sigue siendo solo `ADMIN`, y Contactos mantiene sus permisos actuales. Odoo: no se leen ni escriben modelos nuevos. El orden del Facturador se aplica sobre la tabla local `facturador_pagos`, y el de Contactos sobre los datos que ya se traen.

**Fuera de alcance**
- Las grillas editables de la carga de órdenes (`ArticleRow`, `ArticleAttributes`), el conteo de Inventario, `CategoryTree`, `StockGrid` y el resumen de Tesorería, que tiene filas agrupadas y subtotales.
- El resto de los listados: Empleados, Historial Odoo, Inventario, Tesorería, Intereses, Recategorización, la ficha de contacto y las tablas de modales y configuración. Se migran en cambios posteriores, de a una pantalla.
- Filtros por columna, columnas movibles o redimensionables, y edición en la tabla.

## Capabilities

### New Capabilities
- `tablas`: comportamiento común de las tablas de listado (orden por columna, indicador de orden, estado vacío, alineación de números) y qué pantallas lo adoptan.

### Modified Capabilities
<!-- facturador-listado y las capacidades de Contactos todavía no están archivadas en openspec/specs/ (viven en los cambios `facturador` y `contactos`). El orden del Facturador y de Contactos se especifica dentro de `tablas`. -->

## Impact

- **Código nuevo**: `src/components/ui/TablaDatos.tsx` y su `TablaDatos.module.css`.
- **Código modificado**:
  - `src/app/(app)/facturador/page.tsx` y su CSS;
  - `src/lib/facturadorListado.ts`, que suma el orden;
  - `src/app/(app)/contactos/page.tsx`;
  - `src/app/(app)/contactos/creditos/page.tsx`;
  - `src/components/contactos/ResumenCuenta.tsx`;
  - `src/components/contactos/SeleccionContactos.tsx`;
  - `src/components/contactos/comunes.tsx`, de donde salen `ThOrden` y `ordenar`.
- **API**: `GET /api/facturador/pagos` acepta los parámetros opcionales `orden` y `dir`. Sin ellos, ordena por fecha descendente, como hoy.
- **Dependencias**: salen `ag-grid-community` y `ag-grid-react`.
- **Documentación**: `docs/diseno.md`.
- **Dependencia con otros cambios**: se implementa sobre la rama `feature/facturador`, que ya incluye Contactos.
