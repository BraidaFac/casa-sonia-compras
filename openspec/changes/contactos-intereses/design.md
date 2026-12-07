# Design

## Context

Ver proposal.md - Why. La app corre como un único contenedor Docker siempre encendido en el VPS (`next start`), sin serverless. Contactos ya tiene `src/lib/odooContactos.ts` con `oc()` que bloquea escrituras sin `CONTACTOS_ODOO_ESCRITURA=1`, detección de campos de Studio (`hayCamposScore`), listado con caché de 5 min, `ContactoEvento` para el historial, la grilla `/contactos`, la ficha `/contactos/[id]` y el alta. El resumen de cuenta ya detecta intereses por diario "Intereses Cuentas Corrientes" y pares interés/reversión por `reversed_entry_id`.

## Goals / Non-Goals

**Goals:**
- Exención con una sola fuente de verdad: `res.partner.x_studio_exento_interes`.
- Una sola función de dominio (`revertirIntereses({ origen, usuarioId?, soloPrevia })`) que usan el cron, la vista previa y el botón manual.
- Odoo como fuente de verdad para "ya revertido"; la base local solo registra y evita doble escritura ante respuestas perdidas.

**Non-Goals:**
- Scheduler genérico para otras tareas.
- Cola de trabajos o reintentos con backoff: la corrida del día siguiente reintenta.

## Decisions

### 1. Exención en Odoo, no en la app

Se lee y escribe `x_studio_exento_interes`. Se agrega a la detección de campos de Studio (como `hayCamposScore`); si falta, las rutas de intereses responden error claro. Cambios desde la app (ficha o masivo) hacen `res.partner.write(ids, { x_studio_exento_interes })` en una sola llamada por lote, registran un `ContactoEvento` tipo `EXENCION_INTERES` por contacto que cambió (anterior/nuevo "sí"/"no", motivo opcional) e invalidan la caché del listado. Antes de escribir se leen los valores actuales para omitir los que ya tenían ese valor. El alta agrega `x_studio_exento_interes: false` al `create`.

- Alternativa descartada: tabla local de exentos + exención por etiqueta (versión anterior). El booleano en Odoo es más simple y visible para quien trabaja en Odoo.

### 2. Pantalla `/contactos/intereses`

Página con `Tabs` "Exentos" y "Reversión"; acceso por pestañas de sección bajo el título "Contactos" (`src/components/contactos/PestanasContactos.tsx`: Contactos / Intereses / Créditos, mismo formato que Tesorería), visibles solo para `ADMIN`/`MANAGER`; para otros roles no se muestran. Sin ítem en `Sidebar.tsx` (es una subpantalla de Contactos). `src/proxy.ts` restringe `/contactos/intereses` a esos roles aunque `/contactos` esté abierto a todos.

- **Exentos**: `GET /api/contactos/exentos?q&etiquetas&exento=si|no&pagina&porPagina` filtra y pagina en servidor sobre el listado de contactos ya cacheado (5 min) de la grilla principal, que ahora trae `x_studio_exento_interes`; mismo criterio de "no proveedor". Escribir la exención invalida ese caché. Grilla con `Checkbox` por fila y en encabezado (página), barra de acciones al haber selección, modal de confirmación con motivo opcional. La selección se conserva al cambiar de página y se limpia al cambiar filtros. Con la página entera seleccionada aparece "Seleccionar los N contactos del filtro", que pide `GET /api/contactos/exentos?…&todos=1` (id y estado de todo el filtro, sin paginar). Clic en la fila selecciona; el ojo de la última columna abre la ficha. Filtros, orden, página y selección se guardan en `sessionStorage` para recuperarlos al volver de la ficha. `PUT /api/contactos/exentos` body `{ ids, exento, motivo? }` → `{ cambiados, omitidos }`; límite 100 ids por llamada (la pantalla parte lotes mayores).
- **Reversión**: vista previa, "Revertir ahora" con confirmación e historial (ver 6).

### 3. Scheduler: `croner` desde `src/instrumentation.ts`

`register()` con `process.env.NEXT_RUNTIME === "nodejs"` e `import()` dinámico del job. `new Cron("0 3 * * *", { timezone: "America/Argentina/Buenos_Aires", protect: true }, job)`. Solo se registra si `CONTACTOS_INTERESES_CRON=1` (producción), para que `pnpm dev` no escriba en Odoo. Guardia contra registro doble por HMR con flag en `globalThis`.

- Alternativas: `setInterval` nativo (sin hora exacta ni zona), `node-cron` (sin `protect`), crontab del VPS + endpoint con token (infra fuera del repo).

### 4. Lock entre cron y manual: fila en `InteresEjecucion`

`protect` solo cubre el mismo proceso. Las `EN_CURSO` de más de 30 minutos se marcan `ABANDONADA`; luego se crea la ejecución `EN_CURSO` y, si no es la de menor id entre las `EN_CURSO`, se cierra como `NO_REALIZADA` ("ya había una en curso"). Así dos arranques simultáneos no procesan los dos, sin locks de base. La vista previa no toma lock.

### 5. Selección y reversión de intereses

1. Exentos: `res.partner` con `x_studio_exento_interes = True`.
2. `account.move` del diario de intereses (resuelto por nombre y cacheado), `state = posted`, `partner_id in exentos`, sin `reversal_move_ids` y sin `reversed_entry_id`.
3. Pagos: el interés es una factura (`out_invoice`, una línea a cobrar por cuota). Si `amount_residual` del comprobante es menor que `amount_total` → omitido "tiene pagos aplicados".
4. Reversión con el asistente público `account.move.reversal`: `create({ move_ids, journal_id, date, reason: "Exento de intereses" })` + `refund_moves`; los `_reverse_moves` privados no se llaman por la API. Para facturas el asistente deja la nota de crédito en borrador: se publica con `action_post` y se concilian las líneas a cobrar abiertas de ambos comprobantes con `account.move.line.reconcile`.

**RINTER manual observado (tarea 1.1, 2026-11-15):** diario `Intereses Cuentas Corrientes` (id 43, código `INTER`, tipo venta); el interés es `out_invoice` con 3 cuotas; la reversión es `out_refund` `RINTER/AAAA/NNNNN` en el mismo diario, fecha = día de la reversión, `ref` = "Reversión de: INTER/…, <motivo>" (lo arma Odoo con el `reason` del asistente), `reversed_entry_id` al interés y todas las líneas a cobrar conciliadas con un mismo `matching_number`. La app replica eso con `date` = hoy (AR) y `reason` = "Exento de intereses".

### 6. Registro e idempotencia

- `InteresEjecucion`: `origen` (`AUTOMATICA` | `MANUAL`), `usuarioId?`, `estado` (`EN_CURSO` | `OK` | `CON_ERRORES` | `NO_REALIZADA` | `ABANDONADA`), `inicio`, `fin`, `revertidos`, `importeTotal`, `motivo?`.
- `InteresReversion`: una fila por interés (`moveId` único), `estado` (`REVERTIDO` | `OMITIDO` | `ERROR`), `reversionId`, `importe`, `partnerId`, `motivo/error`, `ejecucionId`. Antes de crear, si el interés ya tiene `reversal_move_ids` en Odoo se adopta esa reversión (completando conciliación) y no se crea otra.
- Rutas (`ADMIN`/`MANAGER`): `GET /api/contactos/intereses/previa`, `POST /api/contactos/intereses/ejecutar` (409 si en curso), `GET /api/contactos/intereses/ejecuciones` (últimas 30 con detalle).

### 7. Ficha

`GET /api/contactos/[id]` suma `exentoInteres: boolean`. `PUT /api/contactos/[id]/exencion-intereses` (`ADMIN`/`MANAGER`) reutiliza la misma función del cambio masivo con un solo id.

## Risks / Trade-offs

- [Contenedor reiniciado justo a las 03:00 → se pierde la corrida] → la siguiente toma todos los pendientes (sin filtro de fecha); además el botón manual.
- [Marcar exento por error a muchos contactos en lote revierte sus intereses en la próxima corrida] → confirmación con cantidad antes de aplicar, vista previa en la pestaña Reversión e historial por contacto.
- [Cambios directos en Odoo no dejan evento en el historial de la app] → aceptado; Odoo guarda su propio seguimiento si se activa en el campo.
- [Escalado a varias réplicas] → el lock en base evita doble proceso.
- [El asistente de reversión cambia entre versiones de Odoo] → aislado en una función de `odooContactos.ts`; se prueba contra un interés real en dev.
- [Intereses con pagos quedan sin revertir] → se informan como omitidos en cada ejecución.

## Migration Plan

1. Migración Prisma (tablas nuevas, sin cambios a datos existentes).
2. Deploy con `CONTACTOS_INTERESES_CRON` sin definir; `ADMIN` marca los exentos, revisa la vista previa y ejecuta manualmente la primera vez.
3. Habilitar `CONTACTOS_INTERESES_CRON=1` en el `docker-compose` del VPS.
4. Rollback: quitar la variable; las reversiones hechas quedan en Odoo como cualquier RINTER.
