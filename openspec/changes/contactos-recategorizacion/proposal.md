# Proposal

## Why

Las etiquetas de `res.partner` son la categoría comercial del cliente, y hoy se corrigen a mano en Odoo, de a uno. Los clientes que hace más de un año no compran quedan con una categoría que ya no les corresponde, y no hay forma de recategorizar en lote un grupo de clientes (por ejemplo, todos los que tienen saldo o todos los de una etiqueta). Parte de la epic Contactos (cambio `contactos`).

## What Changes

- **Pestaña "Recategorización"** en Contactos (`/contactos/recategorizacion`, solo `ADMIN` y `MANAGER`), junto a Intereses y Créditos, con dos pestañas internas:
  - **Clientes**: la misma grilla de selección que Exentos de intereses (buscador, filtro por etiquetas, orden, paginado, selección por fila, por página y de todo el filtro), más un filtro de saldo (Todos / Con saldo / Sin saldo) y las columnas Saldo y Última factura. Con clientes seleccionados, la acción "Recategorizar" abre un modal para elegir una o más etiquetas de Odoo (con búsqueda), un switch **"Remover etiquetas actuales"** (activo por defecto) y un motivo opcional.
    - Switch activo: el cliente queda solo con las etiquetas elegidas.
    - Switch inactivo: las etiquetas elegidas se suman a las que ya tiene.
  - **Automática**: vista previa de los clientes que la tarea recategorizaría, botón "Recategorizar ahora" e historial de ejecuciones.
- **Reutilización**: la grilla de selección de Exentos se extrae a un componente compartido que usan Intereses y Recategorización; el listado que la alimenta pasa a un endpoint de selección común.
- **Recategorización automática**: tarea programada diaria (04:00, hora Argentina) que busca los clientes cuya última factura de cliente confirmada tiene un año o más y les deja como única etiqueta la configurada. Los clientes sin facturas no entran; los que ya tienen solo esa etiqueta se saltean. Cada corrida queda registrada con origen, usuario, cambiados, omitidos y errores.
- **Configuración › Contactos**: nueva sección "Recategorización automática" con la etiqueta de destino (una etiqueta de Odoo). Sin etiqueta configurada, la tarea no recategoriza y la ejecución queda "no realizada".
- **Historial del contacto**: cada cambio manual deja un evento `ETIQUETAS` con usuario, etiquetas anteriores, nuevas y motivo.

**Roles**: `ADMIN` y `MANAGER` acceden a `/contactos/recategorizacion`, recategorizan a mano, ven la vista previa, ejecutan "Recategorizar ahora" y ven el historial. Solo `ADMIN` cambia la etiqueta de la tarea automática (Configuración › Contactos). Los demás roles no ven la pestaña.

**Odoo**:

- Lee: `res.partner` (`category_id`), `res.partner.category`, `account.move` (facturas de cliente `out_invoice` publicadas: `invoice_date` máxima por cliente), `account.move.line` (saldo a cobrar, ya leído por el listado).
- Escribe: `res.partner.category_id` (reemplazo o agregado). Detrás de `CONTACTOS_ODOO_ESCRITURA=1`.

**Fuera de alcance**:

- Crear, renombrar o borrar etiquetas en Odoo (se eligen las existentes).
- Configurar la antigüedad de la tarea automática: queda fija en un año.
- Deshacer una recategorización desde la app.
- Recategorizar proveedores: la grilla y la tarea los excluyen, igual que Exentos.
- Notas de crédito: no cuentan como compra.

## Capabilities

### New Capabilities

- `contactos-recategorizacion`: cambio manual en lote y automático por inactividad de las etiquetas (categorías) de clientes en Odoo, su configuración y su registro.

### Modified Capabilities

Ninguna. La grilla de Exentos de intereses conserva su comportamiento; solo cambia su implementación.

## Impact

- UI: `src/app/(app)/contactos/recategorizacion/`, `src/app/(app)/contactos/intereses/page.tsx` (usa el componente compartido), `src/components/contactos/` (componente de selección nuevo, `PestanasContactos`, `ConfigContactos`).
- API: `GET /api/contactos/seleccion` (sale del `GET` de `/api/contactos/exentos`), `PUT /api/contactos/recategorizar`, `GET /api/contactos/recategorizacion/previa`, `POST /api/contactos/recategorizacion/ejecutar`, `GET /api/contactos/recategorizacion/ejecuciones`.
- Lib: `src/lib/odooContactos.ts` (última factura en el listado, escritura de etiquetas), `src/lib/contactosRecategorizacion.ts` nuevo, `src/lib/contactosReglas.ts` (etiqueta de la tarea).
- Datos: modelo Prisma `RecategorizacionEjecucion` nuevo y su migración.
- Programación: `src/instrumentation.ts`, variables `CONTACTOS_RECATEGORIZACION_CRON` y `CONTACTOS_RECATEGORIZACION_CRON_EXPR` en `.env.example` y `docker-compose.vps.yml`.
- Permisos: `src/proxy.ts`, `withAuth` y la matriz de `docs/arquitectura.md`.
