# Design

## Context

Ver proposal.md, sección Why. La app corre en un solo contenedor `next start` en el VPS. `contactos-intereses` ya agregó:

- `croner` y `src/instrumentation.ts`, que registra el job de intereses solo si `CONTACTOS_INTERESES_CRON=1`, con guardia en `globalThis` y la expresión sobreescribible con `CONTACTOS_INTERESES_CRON_EXPR`;
- un lock por fila `EN_CURSO` en `InteresEjecucion`, que se marca abandonada a los 30 minutos;
- en `odooContactos.ts`: `oc()`, que bloquea las escrituras si no está `CONTACTOS_ODOO_ESCRITURA=1`, `sr()`, `idDiarioIntereses()` y `CAMPO_EXENTO`.

Datos observados en Odoo de producción el 2026-11-15, con un script de solo lectura:

- Hay una sola cuenta a cobrar («1.2.1 Créditos por ventas»), una sola compañía y una sola moneda (ARS).
- Créditos abiertos: asientos `entry` de pagos (Cheques de Terceros, Efectivo, Banco, Punto de venta), `out_refund` con cuotas y `out_invoice` del diario «Saldos iniciales Ventas».
- Débitos abiertos: 6949 cuotas `out_invoice` y 17 `entry`.
- Hay 47 contactos con crédito; 14 tienen también deuda.
- El `ir.cron` «Créditos» (id 51) corre a las 06:00 UTC (03:00 AR) y calcula `x_studio_creditos_por_aplicar` así: `customer_rank > 0`, sin `parent_id`, con alguna línea de cuenta a cobrar publicada, sin conciliar y `amount_residual < 0` de `partner_id.commercial_partner_id`.

## Goals / Non-Goals

**Goals:**
- Una sola función de dominio, `aplicarCreditos({ origen, usuarioId?, soloPrevia })`, que usan el cron, la vista previa y el botón manual.
- Un planificador puro y testeable, separado de las llamadas a Odoo.
- Que Odoo sea la única fuente de verdad de los saldos. La base local solo registra lo que se hizo.

**Non-Goals:**
- Un scheduler genérico o una tabla de ejecuciones compartida con intereses: se replica el patrón (unas 15 líneas) en vez de tocar el código en curso de la otra sesión.
- Reintentos dentro de la misma corrida: la del día siguiente recalcula desde cero.

## Decisions

### 1. Lectura: una consulta de líneas abiertas

`account.move.line` con `account_id.account_type = asset_receivable`, `parent_state = posted`, `reconciled = false` y `amount_residual != 0`, campos `id`, `move_id`, `move_name`, `move_type`, `journal_id`, `date`, `date_maturity`, `amount_residual` y `partner_id`. Se agrupa en memoria por `commercial_partner_id`, que se resuelve leyendo `res.partner.commercial_partner_id` de los partners que aparecen. Se descartan los grupos que no tienen crédito y deuda a la vez.

Para bajar el volumen, primero un `formatted_read_group` por `partner_id.commercial_partner_id` con `amount_residual < 0` (los contactos con crédito) y después el `search_read` solo para esos contactos.

- **Crédito**: `amount_residual < 0`, de cualquier `move_type`.
- Para contactos exentos se ignoran todas las líneas del diario de intereses, también las de crédito (una reversión `RINTER` que quedó sin conciliar es de la reversión de intereses, no un crédito del cliente).
- **Deuda**: `amount_residual > 0` y `move_type = out_invoice`. Si el diario es el de intereses y el contacto comercial tiene `x_studio_exento_interes = true`, se excluye. Los débitos `entry` no entran (ver proposal, Fuera de alcance).

### 2. Planificador puro: `planificarAplicaciones(creditos, deudas)`

Recibe el crédito y la deuda de un contacto y devuelve los pares `{ creditoLineId, deudaLineId, importe }`:

- Créditos ordenados por `date_maturity ?? date` y luego `id`, ascendente. Deudas ordenadas por `date_maturity` y luego `id`, ascendente.
- Algoritmo greedy con dos punteros: el importe de cada par es el mínimo de los dos saldos (en valor absoluto), redondeado a centavos. Se avanza el puntero cuyo saldo llega a 0.

Lo usan la vista previa y la ejecución. Lleva un script `assert` con estos casos: las cuotas de dos facturas se cruzan por vencimiento, sobra crédito, sobra deuda, contacto sin deuda, centavos.

### 3. Escritura: `reconcile` por par

Por cada par, `account.move.line.reconcile({ ids: [credito, deuda] })`. Con dos líneas, Odoo 19 crea un `account.partial.reconcile` por el menor de los saldos. Es lo mismo que hace el botón «Agregar» de la factura (`js_assign_outstanding_line`), pero con el orden bajo control nuestro.

Antes de cada contacto se vuelven a leer sus líneas abiertas y se recalcula el plan, porque la vista previa puede estar desactualizada. Esto también hace que la operación sea idempotente sin guardar nada local por línea: después de un corte, lo ya conciliado deja de estar abierto.

Si falla un par, se corta ese contacto (los pares que siguen dependen de los saldos), se registra el error y se pasa al siguiente contacto.

- **Alternativa descartada**: `js_assign_outstanding_line(line_id)` sobre cada factura. Opera por factura y no por cuota, así que no garantiza el orden por vencimiento entre cuotas de distintas facturas, y además es un método de UI.
- **Alternativa descartada**: `reconcile` sobre todas las líneas del contacto juntas. Odoo decide el orden y no queda el detalle de qué pagó qué.

### 4. Campo `x_studio_creditos_por_aplicar`

Al terminar cada contacto procesado (aunque haya terminado con error), se cuenta si le queda crédito abierto. Si el valor cambia, se hace `res.partner.write` con el mismo criterio que el `ir.cron` 51. Así, si los dos procesos corren el mismo día, coinciden.

### 5. Lock y registro

- `CreditoEjecucion`: `origen` (`AUTOMATICA` | `MANUAL`), `estado` (`EN_CURSO` | `OK` | `CON_ERRORES` | `NO_REALIZADA` | `ABANDONADA`), `contactos`, `aplicaciones`, `errores`, `importeTotal`, `motivo?`, `fin?`, `creadoPorId?`, `creadoEn`, `actualizadoEn`.
- `CreditoAplicacion`: `ejecucionId`, `partnerId`, `contacto`, `creditoLineId`, `creditoComprobante`, `deudaLineId`, `deudaComprobante`, `vencimiento`, `importe`, `estado` (`APLICADO` | `ERROR`), `error?`.
- El lock es el mismo patrón que `InteresEjecucion`: la ejecución se crea en `EN_CURSO`, y una `EN_CURSO` que no avanzó en 30 minutos (por `actualizadoEn`, que se renueva al terminar cada contacto) pasa a `ABANDONADA`. Las filas de `CreditoAplicacion` y los contadores se guardan al terminar cada contacto, así lo ya conciliado en Odoo queda registrado aunque la corrida se corte. Si gana otra, se lanza `EjecucionEnCurso` y la ruta responde 409. La vista previa no toma lock.
- Si la escritura está deshabilitada (`CONTACTOS_ODOO_ESCRITURA` distinta de `1`), la ejecución queda `NO_REALIZADA` con su motivo, sin escribir en Odoo.

### 6. Programación

`src/instrumentation.ts` deja de cortar todo cuando `CONTACTOS_INTERESES_CRON !== "1"`: registra cada job según su propia variable. El de créditos usa `CONTACTOS_CREDITOS_CRON=1`, la expresión `CONTACTOS_CREDITOS_CRON_EXPR || "30 3 * * *"`, zona Argentina, `protect`, y guardia `__cronCreditos` en `globalThis`. Corre a las 03:30 para que la reversión de intereses de las 03:00 termine antes, y así los intereses de exentos ya revertidos no aparecen como deuda.

### 7. Pantalla y rutas

- `/contactos/creditos` tiene tres bloques: resumen (contactos, total a aplicar), tabla por contacto expandible al detalle de pares, botón «Aplicar ahora» con modal de confirmación que muestra la cantidad y el importe, e historial de las últimas 30 ejecuciones con su detalle. Se accede por la pestaña «Créditos» de `PestanasContactos` (Contactos / Intereses / Créditos), solo para `ADMIN`/`MANAGER`.
- Rutas, todas con `withAuth(..., { roles: ["ADMIN", "MANAGER"] })`:
  - `GET /api/contactos/creditos/previa`;
  - `POST /api/contactos/creditos/ejecutar` (409 si hay otra en curso);
  - `GET /api/contactos/creditos/ejecuciones`.
- Un hook `useCreditos` y claves en `queryKeys.ts`. Después de ejecutar se invalida la caché del listado de contactos (`invalidarListado`), porque cambian los saldos.

## Risks / Trade-offs

- [Se aplica un pago que era una seña o un anticipo para una compra futura] → Se aceptó aplicar todos los créditos. La vista previa permite revisar antes de habilitar el cron, y en Odoo se puede desconciliar.
- [Se aplica un cheque de terceros que después se rechaza] → Es lo mismo que pasa hoy al conciliarlo a mano: el rechazo genera un débito nuevo, que esta automatización no cancela.
- [El `ir.cron` «Créditos» y el nuestro corren el mismo día] → Los dos usan el mismo criterio. El de Odoo puede correr antes que el nuestro y dejar el campo desactualizado hasta las 03:30, pero nosotros lo corregimos para los contactos que procesamos.
- [Intereses de un contacto que se marca exento después de que se le aplicó crédito] → La reversión los omite por «tiene pagos aplicados» y quedan para resolver a mano, como ya prevé `contactos-intereses`.
- [Una corrida con muchos contactos tarda] → Hoy son 14 contactos y pocas decenas de pares. El lock de 30 minutos da margen.
- [Errores de redondeo en el importe parcial] → El importe lo calcula Odoo al conciliar. El nuestro es solo para la vista previa y el registro, redondeado a centavos.

## Migration Plan

1. Migración de Prisma (dos tablas nuevas).
2. Deploy sin `CONTACTOS_CREDITOS_CRON`. Un `ADMIN` revisa la vista previa en producción y hace la primera ejecución manual.
3. Habilitar `CONTACTOS_CREDITOS_CRON=1` en el `docker-compose` del VPS.
4. Rollback: quitar la variable. Las conciliaciones ya hechas quedan en Odoo y se desconcilian desde ahí si hace falta.

## Open Questions

- Si conviene desactivar más adelante el `ir.cron` «Créditos» de Odoo, porque el campo lo mantiene la app. No cambia esta implementación.
