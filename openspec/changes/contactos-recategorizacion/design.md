# Design

## Context

Ver proposal.md (Why). Hoy existe:

- `listado()` (`src/lib/contactosDb.ts` → `listadoContactos` en `odooContactos.ts`): todos los `res.partner` sin padre con etiquetas, saldo (`deuda`) y exento, cacheado 5 minutos.
- `GET /api/contactos/exentos`: filtra el listado (búsqueda, etiquetas, exento, sin proveedores), ordena y pagina; con `todos=1` devuelve la selección de todo el filtro. `PUT` cambia la exención en lotes de hasta 100.
- La pestaña Exentos de `contactos/intereses/page.tsx` arma la grilla, la selección en `sessionStorage` y la barra de acciones dentro de la página.
- Intereses y Créditos ya resuelven tarea programada (croner en `instrumentation.ts` con env de activación), lock por fila `EN_CURSO` y registro de ejecuciones.

## Goals / Non-Goals

**Goals:**

- Una sola grilla de selección para Exentos y Recategorización, sin duplicar filtros, orden, paginado ni selección.
- La tarea automática reutiliza la escritura de la manual.

**Non-Goals:**

- Tabla de resultados por cliente como `InteresReversion`: el detalle de una corrida entra en un JSON en la ejecución.
- Eventos de historial para la tarea automática: `ContactoEvento.creadoPorId` es obligatorio y no hay usuario; la traza queda en la ejecución.

## Decisions

### 1. Componente de selección compartido

`src/components/contactos/SeleccionContactos.tsx` sale de la pestaña Exentos con todo su estado (búsqueda, filtros, orden, página y selección en `sessionStorage` bajo una `storageKey` propia), la tabla y la barra de selección. Lo que cambia entre pantallas entra por props:

- `storageKey`.
- `filtros`: qué filtros extra mostrar (`"exento"`, `"saldo"`).
- `columnas`: qué columnas extra mostrar (`"exento"`, `"saldo"`, `"ultimaFactura"`).
- `acciones(seleccion, limpiar)`: los botones de la barra (Exentos: marcar/quitar; Recategorización: "Recategorizar").

La selección sigue guardando `id → exento`, que es lo único que necesita Exentos para habilitar solo la acción que aplica; Recategorización usa solo los ids. Las etiquetas se muestran como chips de color fijo por id (`colorEtiqueta` en `comunes.tsx`) para distinguir categorías de un vistazo.

Alternativa descartada: copiar la pestaña Exentos en la página nueva. Duplica unas 200 líneas que ya tuvieron varias rondas de ajustes.

### 2. Endpoint de selección común

`GET /api/contactos/seleccion` reemplaza al `GET` de `/api/contactos/exentos` (que se queda solo con el `PUT`). Acepta `q`, `etiquetas`, `exento` (`si|no`), `saldo` (`con|sin`), `orden`, `dir`, `pagina`, `porPagina` y `todos=1`. Cada fila devuelve `id, nombre, vat, etiquetas, exento, deuda, ultimaFactura`. Roles `ADMIN` y `MANAGER`. El hook `useExentos` pasa a `useSeleccionContactos`, con su clave en `queryKeys.contactos`.

"Con saldo" = `deuda > 0.005`; "Sin saldo" = el resto.

### 3. Última factura en el listado

`cargarListado` suma una lectura agrupada: `account.move` con `move_type = out_invoice`, `state = posted` y diario distinto del de intereses, agrupado por `commercial_partner_id`, `invoice_date:max`. Los intereses (`INTER/…`) son `out_invoice` y Odoo los genera todos los meses a quien tiene vencido: sin excluirlos, ningún cliente con deuda quedaría inactivo. Las facturas del diario «Saldos iniciales Ventas» sí cuentan (son la fecha real de la deuda migrada). El valor queda en `ContactoFila.ultimaFactura` (`YYYY-MM-DD` o `null`). Es una sola llamada por recarga del caché. Sirve a la grilla y a la tarea, que así no consulta Odoo por cliente.

Alternativa descartada: calcularla solo en la tarea. La grilla también la muestra, y la tarea tendría que repetir el listado para nombres y etiquetas.

### 4. Escritura de etiquetas

`setEtiquetas(cambios: { id, etiquetas }[])` en `odooContactos.ts` agrupa los clientes por conjunto final de etiquetas y hace un `write` con `category_id: [[6, 0, ids]]` por grupo; después invalida el caché del listado. El conjunto final se calcula antes de escribir: con "Remover etiquetas actuales", las elegidas; si no, la unión con las actuales. Un cliente cuyo conjunto final ya es igual al actual (sin importar el orden) se omite. La escritura pasa por `oc()`, que ya corta si falta `CONTACTOS_ODOO_ESCRITURA=1`.

`src/lib/contactosRecategorizacion.ts`:

- `recategorizar(ids, etiquetas, reemplazar, empleadoId, motivo?)`: lee las etiquetas actuales de Odoo (no del caché), escribe, deja un `ContactoEvento` `ETIQUETAS` por cliente cambiado (anterior y nuevo con nombres) y devuelve `{ cambiados, omitidos }`.
- `previaRecategorizacion()` y `ejecutarRecategorizacion(origen, usuarioId?)`: la tarea.

### 5. API manual

`PUT /api/contactos/recategorizar` `{ ids, etiquetas, reemplazar, motivo? }`, máximo 100 ids, al menos una etiqueta; `ADMIN` y `MANAGER`. El modal parte la selección en lotes de 100, igual que Exentos.

### 6. Tarea automática

- Fecha de corte: `hoyAR()` menos un año (el 29/2 pasa al 28/2). Entra quien tiene `ultimaFactura <= corte`, no es proveedor y no tiene como única etiqueta la configurada.
- Lee el listado con `forzar = true` para no trabajar con un caché de hasta 5 minutos.
- Escribe por cliente y no en un solo `write`, para que un error no corte el resto y quede en el detalle.
- Lock y estados iguales a Intereses (`EN_CURSO` única, abandonada a los 30 minutos, `NO_REALIZADA` con motivo).
- Sin etiqueta configurada o sin escritura habilitada: `NO_REALIZADA` con motivo.
- Modelo nuevo:

```prisma
// Corrida de la recategorización automática por inactividad (programada o "Recategorizar ahora"). Hace de lock: una sola EN_CURSO.
model RecategorizacionEjecucion {
  id            Int       @id @default(autoincrement())
  origen        String // AUTOMATICA | MANUAL
  estado        String    @default("EN_CURSO") // EN_CURSO | OK | CON_ERRORES | NO_REALIZADA | ABANDONADA
  etiquetaId    Int?      @map("etiqueta_id")
  cambiados     Int       @default(0)
  omitidos      Int       @default(0)
  errores       Int       @default(0)
  detalle       Json? // [{ partnerId, contacto, anterior, estado: "CAMBIADO" | "ERROR", motivo? }]
  motivo        String?   @db.Text
  fin           DateTime?
  creadoPorId   Int?      @map("creado_por_id") // null = automática
  creadoPor     Employee? @relation("RecategorizacionEjecucionCreador", fields: [creadoPorId], references: [id])
  creadoEn      DateTime  @default(now()) @map("creado_en")
  actualizadoEn DateTime  @updatedAt @map("actualizado_en")

  @@index([estado])
  @@map("recategorizacion_ejecuciones")
}
```

`anterior` en el detalle guarda las etiquetas que tenía cada cliente: es la única forma de saber qué tenía antes, si alguien necesita corregirlo a mano en Odoo.

- Rutas: `GET /api/contactos/recategorizacion/previa`, `POST /api/contactos/recategorizacion/ejecutar` (409 si hay una en curso) y `GET /api/contactos/recategorizacion/ejecuciones`; `ADMIN` y `MANAGER`.
- `instrumentation.ts`: job `CONTACTOS_RECATEGORIZACION_CRON=1`, expresión `CONTACTOS_RECATEGORIZACION_CRON_EXPR` (por defecto `0 4 * * *`), hora Argentina, `protect`, guardia en `globalThis`. A las 04:00 ya terminaron Intereses (03:00) y Créditos (03:30).

### 7. Configuración

`ReglasCredito` suma `recategorizacion: { etiquetaId: number | null }` (por defecto `null`), con el merge de valores por defecto que ya hace `cargarReglas`. `ConfigContactos` agrega la sección "Recategorización automática" con un `Select` buscable de etiquetas de Odoo. `PUT /api/contactos/config` ya es solo `ADMIN`.

### 8. Pantalla

`/contactos/recategorizacion/page.tsx` con `Tabs` "Clientes" y "Automática" (pestaña recordada en `sessionStorage`, como Intereses).

- **Clientes**: `SeleccionContactos` con filtro de saldo y columnas Saldo y Última factura. Su acción abre `ModalRecategorizar`: `MultiSelect` buscable de etiquetas, `Switch` "Remover etiquetas actuales" activo por defecto con una línea que explica el efecto, y `Textarea` de motivo. Resultado con `notifications.show`.
- **Automática**: etiqueta configurada (o aviso con enlace a Configuración), tabla de previa, "Recategorizar ahora" con modal de confirmación y tabla de ejecuciones con detalle desplegable. Mismo formato que Reversión.

`PestanasContactos` suma "Recategorización". Permisos en `src/proxy.ts`, `withAuth` y la matriz de `docs/arquitectura.md`.

## Risks / Trade-offs

- [Reemplazar etiquetas borra marcas operativas (cuenta abierta, lista negra, afectados)] → El switch lo muestra activo y explica el efecto; la confirmación nombra la cantidad. La tarea automática lo hace por pedido explícito; el `anterior` del detalle permite reconstruir a mano.
- [La lectura agrupada de facturas suma tiempo a cada recarga del listado] → Es una sola llamada agrupada en Odoo; si se nota, se cachea aparte.
- [La primera corrida puede recategorizar cientos de clientes] → La pestaña "Automática" muestra la previa antes de habilitar `CONTACTOS_RECATEGORIZACION_CRON`.
- [Refactor de Exentos puede romper su comportamiento] → La tarea incluye verificar en `pnpm dev` todos los casos de Exentos (filtros, orden, selección de todo el filtro, marcar y quitar).

- [Odoo tiene facturas desde ~julio de 2026 (antes solo saldos iniciales)] → Hasta mediados de 2027 la tarea casi no encuentra clientes (verificado el 2026-11-19: solo 1). Es esperable, no un error.

## Migration Plan

1. `pnpm db:migrate` crea `recategorizacion_ejecuciones`.
2. Deploy con `CONTACTOS_RECATEGORIZACION_CRON` sin definir.
3. Un `ADMIN` configura la etiqueta y revisa la previa.
4. Activar `CONTACTOS_RECATEGORIZACION_CRON=1` y reiniciar.

Rollback: quitar la variable desactiva la tarea; la tabla nueva no afecta a nada más.
