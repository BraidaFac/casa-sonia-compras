# Tasks

## 1. Comparador y componente

- [x] 1.1 `src/lib/ordenTabla.ts`: `comparar` y `ordenarPor` (números, fechas, textos con `Intl.Collator("es")`, vacíos al final en los dos sentidos, orden estable; design D3). Verificar con `scripts/tablas-check.mts`, que cubre los escenarios de "Comparación de valores al ordenar" (500 / 9.000 / 80.000; alvarez / Ávila / Benítez; vacíos al final) y corre con `node scripts/tablas-check.mts`.
- [x] 1.2 `src/components/ui/TablaDatos.tsx` y `TablaDatos.module.css`:
  - columnas con `render`, `valor`, `numero` y `ordenable`;
  - modo interno con `ordenInicial` y modo controlado con `orden` y `onOrden`;
  - encabezado activo con flecha y `aria-sort`;
  - `vacio`, `onFilaClick`, `atributosFila`, `detalle`, `antes` y `anchoMinimo` (design D1, D2, D6).

  Verificar con `pnpm lint`, `pnpm estilos:check` (sin literales nuevos) y `npx tsc --noEmit`.
- [x] 1.3 Documentar `TablaDatos` en `docs/diseno.md`, en Componentes base (props principales, los dos modos y un ejemplo), y agregar a Reglas: "todo listado nuevo usa `TablaDatos`". Verificar que el ejemplo compila, copiándolo en la primera pantalla migrada.

## 2. Facturador

- [x] 2.1 `src/lib/facturadorListado.ts`:
  - `filtrosDe` lee `orden` y `dir` con lista blanca;
  - `listarPagos` ordena con `ordenarPor` antes de paginar, con el rango de estados de design D4.

  Agregar a `scripts/facturador-check.mts` que un orden inválido cae en fecha descendente y que el rango de estados respeta Pendiente → Emitida. Verificar con `node scripts/facturador-check.mts`.
- [x] 2.2 `useFacturadorPagos`: sumar `orden` y `dir` a la consulta y a la clave. `page.tsx`:
  - la vista por día pasa a `TablaDatos` en modo controlado, y cambiar el orden vuelve a la página 1;
  - la vista por mes y año pasa a `TablaDatos` en modo interno;
  - "Supera el tope" en rojo vía `atributosFila`;
  - se borran del CSS del Facturador las clases de tabla que reemplaza el componente.

  Verificar a mano los escenarios de "Orden del Facturador", "Orden de listados paginados" y "Estado vacío" con datos de staging, y en un viewport de 390 px que la tabla se desplaza sin ensanchar la página. — verificado en el navegador (14/12/2026); la tabla por mes/año lleva `key={f.vista}` para que tome su `ordenInicial` al cambiar de vista. Grilla Cuentas de Créditos sin datos para probar.

## 3. Contactos

- [x] 3.1 Listado de Contactos (`contactos/page.tsx`): `TablaDatos` en modo controlado contra el orden del servidor. Verificar que el orden inicial es el mismo que antes y que ordenar por "Deuda" en la página 2 vuelve a la página 1 con las deudas mayores primero. Su API (`GET /api/contactos`) pasa a `ordenarPor`. — verificado en el navegador (14/12/2026)
- [x] 3.2 Créditos (`contactos/creditos/page.tsx`, modo interno) y `SeleccionContactos.tsx` (paginada en el servidor: modo controlado, y su API pasa a `ordenarPor` con desempate por nombre), con la casilla de selección como columna no ordenable. Verificar que la selección y las acciones de cada pantalla siguen funcionando y que todas las demás columnas ordenan. — verificado en el navegador (14/12/2026)
- [x] 3.3 `ResumenCuenta.tsx`: `TablaDatos` en modo controlado, con `antes` para "Saldo anterior" y `detalle` para las filas desplegables. Las columnas `sinOrden` pasan a ser ordenables. Verificar con un contacto de staging que tenga facturas con cuotas: "fecha ascendente" muestra el orden contable, desplegar una fila muestra el detalle y las columnas que antes no ordenaban ahora ordenan. Si aparece un caso que el componente no cubre, dejar el resumen como está y anotarlo acá (design, Riesgos). — Entró completo (modo controlado, `antes`, `detalle`, `data-oculto`). Verificado en el navegador con un contacto de staging; se agregó `anchoMinimo={960}` porque en pantallas angostas cortaba las etiquetas de Tipo.
- [x] 3.4 Borrar `ThOrden` y `ordenar` de `src/components/contactos/comunes.tsx` (y el CSS que solo usaban ellos). Verificar con `rg "ThOrden|ordenar\(" src` sin resultados, y con `pnpm lint`.

## 4. AG Grid

- [x] 4.1 Borrar `src/components/orders/OrdersTable.tsx` y correr `pnpm remove ag-grid-community ag-grid-react`. Verificar con `rg "ag-grid" src package.json` sin resultados.

## 5. Integración

- [x] 5.1 `pnpm lint`, `pnpm build`, `pnpm estilos:check` y `npx @fission-ai/openspec validate tabla-estandar --strict` sin errores. — Build, estilos y OpenSpec OK. `pnpm lint`: 6 errores y 10 avisos **preexistentes**, todos en archivos que este cambio no toca (modales de Configuración, Existencias, `useFilterHistory`, `Sidebar`, `LoginForm`, `CategoryCombobox`).
- [x] 5.2 Cambiar en Configuración → Estilos el color del texto atenuado y comprobar que cambian los encabezados del Facturador y de Contactos (escenario "Cambio de tema"). Restaurar el valor después.

## Workflow follow-up

- Migrar el resto de los listados (Empleados, Historial Odoo, Inventario, Tesorería, Intereses, Recategorización, ficha de contacto, tablas de modales y configuración) en cambios posteriores, de a una pantalla.
- Archivar con `/opsx:archive` cuando esté implementado y revisado.
