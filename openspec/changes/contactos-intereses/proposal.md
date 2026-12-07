# Proposal

## Why

Odoo genera automáticamente intereses (`INTER/…`, diario "Intereses Cuentas Corrientes") sobre todas las cuentas corrientes con vencido, incluidas las que por acuerdo comercial no deben pagarlos. Hoy alguien los revierte a mano cada mes (`RINTER/…`), lo que es lento, se olvida y no deja claro qué cuentas son exentas. Parte de la epic Contactos (cambio `contactos`).

## What Changes

- **Exención en Odoo**: un contacto es exento de intereses cuando su campo `x_studio_exento_interes` (booleano de Studio en `res.partner`) está en `true`. Es la única fuente de verdad.
- **Alta**: los contactos nuevos se crean con `x_studio_exento_interes = false`; el alta no ofrece cambiarlo.
- **Ficha**: todos ven si el contacto es exento; `ADMIN` y `MANAGER` lo marcan o desmarcan, con motivo opcional, y queda en el historial del contacto.
- **Pantalla de Intereses** (`/contactos/intereses`, acceso por la pestaña "Intereses" de Contactos, solo `ADMIN` y `MANAGER`), con dos pestañas:
  - **Exentos**: grilla de contactos (Nombre, Documento, Etiquetas, Exento) con buscador por nombre, filtro por etiquetas y por exentos/no exentos, checkbox individual y "seleccionar todos" de la página, y acciones masivas "Marcar exentos" / "Quitar exención" con motivo opcional para el lote.
  - **Reversión**: vista previa de los intereses que se revertirían y los omitidos con su motivo, botón "Revertir ahora" e historial de ejecuciones.
- **Reversión automática**: tarea programada diaria (03:00, hora Argentina) que, para cada contacto exento, revierte **todos** sus intereses pendientes sin revertir, sin importar la fecha, igual que el `RINTER` manual de hoy (asiento de reversión en el mismo diario, conciliado con el interés original).
- **Registro de ejecuciones**: cada corrida (automática o manual) queda registrada con origen, usuario, cantidad e importe revertidos, omitidos y errores.
- Idempotente: correr de más, en paralelo o tras un reinicio no duplica reversiones.

**Roles**: `ADMIN` y `MANAGER` cambian la exención (ficha y pantalla masiva), acceden a `/contactos/intereses`, ven la vista previa, ejecutan la reversión manual y ven el historial. `EMPLEADO`, `EMPLEADO_BASICO` y `TESORERO` solo ven en la ficha si el contacto es exento.

**Odoo**:

- Lee: `res.partner` (`x_studio_exento_interes`, `category_id`), `res.partner.category`, `account.journal`, `account.move` (intereses y sus reversiones: `reversed_entry_id`, `reversal_move_ids`), `account.move.line` (línea a cobrar, `amount_residual`, `reconciled`).
- Escribe: `res.partner` (`x_studio_exento_interes`, en alta en `false` y en ficha/masivo), `account.move.reversal` (asistente de reversión) → crea y publica `account.move` de reversión; `account.move.line` (conciliación de la línea a cobrar del interés con la de su reversión). Todo detrás de `CONTACTOS_ODOO_ESCRITURA=1`.

**Fuera de alcance**:

- Exención por etiqueta o desde la configuración (las etiquetas solo filtran la grilla de exentos).
- Marcar exento durante el alta.
- Evitar que Odoo genere los intereses en origen (se sigue revirtiendo después).
- Revertir intereses ya pagados total o parcialmente por el cliente: se omiten y se informan para resolverlos a mano.
- Revertir intereses de contactos no exentos o por rango de fechas.
- Notificaciones (WhatsApp, mail) de las ejecuciones.
- Deshacer una reversión desde la app; quitar la exención no restaura intereses ya revertidos.

## Capabilities

### New Capabilities

- `contactos-intereses`: exención de intereses por contacto (ficha y gestión masiva), reversión automática programada y manual de intereses pendientes de cuentas exentas, y registro de ejecuciones.

### Modified Capabilities

Ninguna. Las capacidades de Contactos (`contactos-alta`, `contactos-listado`, `contactos-resumen-cuenta`) todavía no están archivadas; el valor inicial `false` en el alta se define en este cambio. Los intereses revertidos ya se muestran como pares anulados según `contactos-resumen-cuenta`.

## Impact

- Código nuevo: `src/instrumentation.ts`, `src/lib/contactosIntereses.ts`, `src/app/(app)/contactos/intereses/page.tsx`, `src/app/api/contactos/intereses/**`, `src/app/api/contactos/exentos/route.ts`, `src/app/api/contactos/[id]/exencion-intereses/route.ts`, componentes en `src/components/contactos/`.
- Modificado: `src/lib/odooContactos.ts` (lectura/escritura del campo, intereses, reversión), alta (crea con `false`), ficha (indicador y toggle), `/contactos` (pestañas Contactos / Intereses / Créditos para `ADMIN`/`MANAGER`).
- Prisma: modelos nuevos `InteresEjecucion`, `InteresReversion`; tipo nuevo `EXENCION_INTERES` en `ContactoEvento`; migración.
- Dependencia npm nueva: `croner` (sin sub-dependencias).
- Variables de entorno: `CONTACTOS_INTERESES_CRON=1` habilita la tarea programada (solo producción); reutiliza `CONTACTOS_ODOO_ESCRITURA`.
- Permisos: `/contactos/intereses` restringida a `ADMIN`/`MANAGER` en `src/proxy.ts`; `withAuth(..., { roles: ["ADMIN", "MANAGER"] })` en las rutas nuevas; sin ítem nuevo en `Sidebar.tsx` (se entra desde `/contactos`); matriz de `docs/arquitectura.md`.
- Odoo: campo `x_studio_exento_interes` (booleano) en `res.partner`, ya creado en Studio.
- Depende del cambio `contactos` (grilla, ficha, alta, `ContactoEvento`, `odooContactos.ts`).
