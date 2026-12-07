# Proposal

## Why

En Odoo, un cliente puede tener crédito a favor (pagos sin aplicar, notas de crédito, saldos iniciales) y, al mismo tiempo, facturas pendientes, porque nada los cruza. El único proceso automático, «Créditos» (`ir.cron` 51, diario), solo prende o apaga el campo `x_studio_creditos_por_aplicar` del contacto. No concilia nada. Por eso la cuenta corriente muestra deuda y vencido que en realidad están pagados, y el cliente sigue generando intereses sobre esa deuda. Al 2026-11-15 hay 47 contactos con crédito abierto y 14 de ellos tienen además deuda. Este cambio es parte de la epic Contactos (cambio `contactos`).

## What Changes

- **Aplicación de créditos**: para cada cliente (agrupado por contacto comercial) que tenga crédito abierto y deuda abierta en la cuenta a cobrar, el sistema concilia el crédito contra las cuotas de factura pendientes, de la que vence antes a la que vence después, hasta que se agote el crédito o la deuda. Las aplicaciones parciales quedan como pago parcial de la cuota.
- **Créditos que se aplican**: todos los créditos abiertos de la cuenta a cobrar, es decir, pagos (cheques de terceros, efectivo, banco, punto de venta), notas de crédito y saldos iniciales. Se usan del más viejo al más nuevo.
- **Deudas que se cancelan**: cuotas pendientes de facturas de cliente, incluidas las de intereses (`INTER/…`). Los intereses de contactos exentos (`x_studio_exento_interes`) no se tocan, porque la reversión automática de intereses los tiene que revertir sin pagos.
- **Campo de Odoo**: después de aplicar, el sistema actualiza `x_studio_creditos_por_aplicar` de los contactos procesados con el mismo criterio que usa el proceso «Créditos» de Odoo. Así el campo queda al día sin esperar a esa corrida.
- **Aplicación automática**: tarea programada diaria a las 03:30, hora Argentina, después de la reversión de intereses de las 03:00. Usa el scheduler que agrega `contactos-intereses`.
- **Pantalla de Créditos** (`/contactos/creditos`, a la que se entra con un botón «Créditos» desde `/contactos`): vista previa de lo que se aplicaría, agrupada por contacto; botón «Aplicar ahora» con confirmación; historial de ejecuciones.
- **Registro de ejecuciones**: cada corrida, automática o manual, queda registrada con su origen, el usuario, los contactos procesados, cada aplicación (crédito, cuota, importe) y los errores.
- **Idempotente**: correr de más, en paralelo o después de un reinicio no aplica dos veces el mismo saldo, porque cada corrida parte de los saldos abiertos actuales en Odoo.

**Roles**: `ADMIN` y `MANAGER` acceden a `/contactos/creditos`, ven la vista previa, ejecutan la aplicación manual y ven el historial. `EMPLEADO`, `EMPLEADO_BASICO` y `TESORERO` no tienen acceso.

**Odoo**:

- Lee: `account.move.line` (líneas de la cuenta a cobrar publicadas y sin conciliar: `amount_residual`, `date_maturity`, `move_id`, `journal_id`, `partner_id.commercial_partner_id`), `account.move` (`move_type`), `account.journal` (diario de intereses) y `res.partner` (`x_studio_exento_interes`, `x_studio_creditos_por_aplicar`).
- Escribe: `account.move.line.reconcile` sobre pares crédito/cuota (genera `account.partial.reconcile`) y `res.partner.write` de `x_studio_creditos_por_aplicar`. Todo queda detrás de `CONTACTOS_ODOO_ESCRITURA=1`.

**Fuera de alcance**:

- Cambiar o desactivar el proceso «Créditos» de Odoo. Sigue corriendo y coincide con lo que deja la app.
- Débitos que no son facturas: asientos manuales y débitos de tipo `entry`, como cheques rechazados o ajustes. Se informan como deuda no cancelada, pero no se concilian.
- Cruzar créditos entre contactos distintos o entre cuentas que no sean la de cuentas a cobrar.
- Proveedores (cuentas a pagar).
- Botón «Aplicar créditos» en la ficha del contacto o aplicación para un solo contacto.
- Elegir a mano qué crédito va contra qué factura. Para eso queda Odoo.
- Deshacer una aplicación desde la app. Se desconcilia en Odoo.
- Notificaciones (WhatsApp, mail) de las ejecuciones.

## Capabilities

### New Capabilities

- `contactos-creditos`: aplicación automática (programada) y manual de los créditos abiertos de cada cliente contra sus cuotas pendientes por orden de vencimiento, más la actualización del campo «créditos por aplicar», la vista previa y el registro de ejecuciones.

### Modified Capabilities

Ninguna. Las capacidades de Contactos todavía no están archivadas. Las facturas conciliadas ya aparecen como pagadas según `contactos-resumen-cuenta`.

## Impact

- Código nuevo: `src/lib/contactosCreditos.ts` (planificador puro y ejecución), `src/app/(app)/contactos/creditos/page.tsx`, `src/app/api/contactos/creditos/**`, componentes en `src/components/contactos/` y un script `assert` en `scripts/`.
- Modificado: `src/lib/odooContactos.ts` (lectura de créditos y deudas abiertos, conciliación por pares, actualización del campo), `src/instrumentation.ts` (registra el segundo job), `/contactos` (botón «Créditos» para `ADMIN`/`MANAGER`), `src/hooks` y `src/lib/queryKeys.ts`.
- Prisma: modelos nuevos `CreditoEjecucion` y `CreditoAplicacion`, con su migración.
- Variables de entorno: `CONTACTOS_CREDITOS_CRON=1` habilita la tarea programada (solo en producción). Reutiliza `CONTACTOS_ODOO_ESCRITURA`.
- Permisos: `/contactos/creditos` restringida a `ADMIN`/`MANAGER` en `src/proxy.ts`; `withAuth(..., { roles: ["ADMIN", "MANAGER"] })` en las rutas nuevas; sin ítem nuevo en `Sidebar.tsx`, porque se entra desde `/contactos`; matriz de `docs/arquitectura.md` actualizada.
- Odoo: campos `x_studio_creditos_por_aplicar` (ya existe, lo usa el `ir.cron` «Créditos») y `x_studio_exento_interes` (de `contactos-intereses`).
- Depende de `contactos` (grilla, `odooContactos.ts`) y de `contactos-intereses` (`croner` + `src/instrumentation.ts`, campo de exención, diario de intereses).
