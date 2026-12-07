# Proposal

## Why

Hoy las cuentas corrientes de clientes se abren a mano en Odoo, sin un criterio uniforme de límite ni consulta de riesgo, y el resumen de cuenta de Odoo ("Libro mayor de empresas") es confuso: separa cada cuota en una línea, muestra los cobros del POS como tres asientos y mezcla intereses revertidos. Se necesita un módulo que dé de alta clientes con un límite calculado desde Veraz y muestre la cuenta corriente de forma clara.

## What Changes

- Nueva sección **Contactos** (`/contactos`) para todos los roles.
- **Grilla** de contactos de Odoo: búsqueda, filtros (estado de cuenta, etiqueta, tramo de score, deuda vencida, mostrar proveedores), orden por cualquier columna incluidas deuda y vencido, paginado abajo a la derecha con selector de ítems por página. Proveedores ocultos por defecto.
- **Detalle** del contacto: KPIs de cuenta corriente, datos, informe Veraz y **resumen de cuenta corriente** agrupado (una fila por comprobante con cuotas desplegables, cobros POS unificados, sucursal, método de pago, artículos), filtro de período estilo Odoo, saldo anterior e impresión con el estilo de la app.
- **Alta** en pasos: búsqueda por documento (persona: CUIL/DNI + sexo M/F; empresa: CUIT 30/33/34 sin sexo) → consulta a Veraz (adaptador simulado hasta tener credenciales) y a Odoo → aviso temprano si no califica → carga de datos → evaluación de reglas → creación en Odoo con límite, etiqueta, tolerancia, plazo de pago, score y PDF adjunto.
- **Reglas de crédito**: límite por tramo de score, tope por edad (< 22 o edad desconocida), condiciones bloqueantes configurables (BCRA, cheques rechazados, juicios) con ventanas configurables, lista negra; si no califica se crea el contacto con límite 1 y etiqueta "1: Ocasional - Sin Cuenta".
- **Cambio de límite y etiqueta** exclusivo de `ADMIN`, con motivo e historial.
- Consultas a Veraz registradas y reutilizadas dentro de una validez configurable.
- Pestaña **Contactos** en Configuración (solo `ADMIN`): tramos de score, tope por edad, condiciones y ventanas, tolerancia, validez de consultas, etiquetas y plazo de pago.

**Roles**: todos (`ADMIN`, `MANAGER`, `EMPLEADO`, `EMPLEADO_BASICO`, `TESORERO`) acceden a Contactos y pueden dar de alta. Solo `ADMIN` modifica límite y etiqueta y la configuración de Contactos.

**Odoo**:

- Lee: `res.partner`, `res.partner.category`, `account.move.line`, `account.move` (líneas de factura), `account.journal`, `pos.order`/`pos.payment` (método de pago y sucursal), `l10n_latam.identification.type`, `l10n_ar.afip.responsibility.type`, `account.payment.term`.
- Escribe: `res.partner` (crear y actualizar `credit_limit`, `use_partner_credit_limit`, `credit_tolerance_days`, `property_payment_term_id`, `category_id`, `x_studio_score_veraz`, `x_studio_fecha_consulta_veraz`) e `ir.attachment` (PDF de Veraz).

**Fuera de alcance**:

- Validación del teléfono por OTP de WhatsApp (cambio posterior). En este cambio el teléfono se carga sin validar.
- Integración con la API real de Veraz/Equifax (sin credenciales; se entrega adaptador simulado).
- Cron que revierte intereses a cuentas que no deben generarlos.
- Varios teléfonos o domicilios por contacto (Odoo tiene uno de cada uno).
- Edición de datos generales del contacto (nombre, domicilio) fuera del alta.
- Restricción del campo `credit_limit` por grupo dentro de Odoo (se configura en Odoo, no en la app).

## Capabilities

### New Capabilities

- `contactos-listado`: grilla de contactos con búsqueda, filtros, orden y paginado.
- `contactos-resumen-cuenta`: detalle del contacto y resumen de cuenta corriente agrupado, filtrable e imprimible.
- `contactos-alta`: alta de contactos con consulta a Veraz y Odoo, aviso temprano, carga de datos y creación en Odoo.
- `contactos-credito`: reglas de cálculo del límite, cambio de límite/etiqueta por admin y su configuración.

### Modified Capabilities

- `roles-permisos`: todos los roles acceden a Contactos; el empleado básico deja de estar limitado a Existencias y Promociones.

## Impact

- Código nuevo: `src/app/(app)/contactos/**`, `src/app/api/contactos/**`, `src/lib/odooContactos.ts`, `src/lib/veraz*.ts`, `src/lib/contactosReglas.ts`, `src/lib/htmlResumenCuenta.ts`, `src/components/contactos/**`, `src/hooks/useContactos.ts`.
- Prisma: modelos nuevos `VerazConsulta`, `ContactoEvento`, `ContactosConfig`, `ContactoAlta`; migración.
- Permisos: `src/proxy.ts`, `Sidebar.tsx`, `withAuth` de las rutas nuevas, matriz en `docs/arquitectura.md`.
- Configuración: nueva pestaña en `src/components/config`.
- Odoo: requiere crear en Studio `x_studio_score_veraz` (entero) y `x_studio_fecha_consulta_veraz` (fecha) en `res.partner`.
- Sin dependencias npm nuevas.
