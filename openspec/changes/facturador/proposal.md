# Proposal

## Why

Los cobros del POS que entran a cuentas de monotributistas (por ejemplo "Ruta436 - MP Vale" o "Centro962 - MP Maxi") hoy no se facturan electrónicamente: Odoo solo genera facturas internas de Casa Sonia Sociedad Simple ("B - <caja> Ventas", sin CAE), que no se informan a ARCA. Hace falta emitir la Factura C a consumidor final de cada uno de esos cobros con el CUIT del monotributista correspondiente, de forma automática pasado un plazo desde el cobro y con control manual desde una pantalla.

## What Changes

- **Sección nueva "Facturador"** (`/facturador`, solo `ADMIN`): una fila por pago del POS de Odoo hecho con un método asociado a un emisor. Filtros por método de pago, caja del POS, rango de fechas y estado; agrupación por día, mes o año; columnas fecha, método, caja, número de orden de Odoo, cliente, monto del pago (no el total de la orden: en un pago combinado cada método se factura por su parte), estado ARCA (verde emitida / rojo no emitida) y botón **Facturar**; totales de lo filtrado al pie.
- **Emisión de Factura C** (tipo 11, consumidor final, sin IVA discriminado) contra el web service WSFE de ARCA, con el CUIT y punto de venta del emisor asociado al método de pago. Un pago se factura **una sola vez** (idempotencia por id de `pos.payment`).
- **Facturación automática**: un proceso periódico factura los pagos pendientes cuya fecha de pago tenga más de N horas (por defecto 72). Se puede **pausar** sin perder la configuración.
- **Patrón de facturación automática**: el automático factura N pagos y omite M, en ciclo y por orden de fecha de pago ("Todas" = 1/0, por defecto; "Una sí, una no" = 1/1; o cualquier N/M). El negocio factura algunos cobros a mano y decide la proporción. Los omitidos quedan en el estado **"Facturación omitida"**: el automático no los vuelve a tomar y el `ADMIN` puede facturarlos después con el botón.
- **Fecha del comprobante**: configuración general con dos opciones, "Fecha de emisión" (por defecto) o "Fecha de la venta"; la usa el automático. Al pulsar Facturar se abre un diálogo de confirmación con los datos de la factura y la fecha editable, iniciada en la de la configuración. Si ARCA rechaza la fecha, el pago queda en Error y se reintenta con otra.
- **Rango de montos** (base y tope, cada uno con su switch):
  - **Base**: con la base activa, el automático solo factura pagos de monto igual o mayor a la base. Los menores se muestran en rojo como "Debajo de la base" y se pueden facturar a mano. Por defecto activa en 500.000.
  - **Tope**: con el tope activo, los pagos de monto mayor al tope no se facturan ni automática ni manualmente; se muestran en rojo como "Supera el tope" con el botón deshabilitado. Por defecto inactivo (sin techo).
  - Un switch apagado conserva el monto guardado.
- **Escritura en Odoo**: al emitir se agrega una línea con tipo, número y CAE en la nota interna (`internal_note`) de la orden del POS.
- **Pestaña "Facturación" en Configuración** (solo `ADMIN`):
  - **Emisores**: alta, edición y baja de monotributistas (CUIT, razón social, punto de venta de ARCA, entorno homologación/producción, certificado y clave privada). La clave se guarda cifrada y no se vuelve a mostrar.
  - **Métodos de pago**: lista de métodos del POS de Odoo, cada uno asociado a un emisor o a ninguno. El vínculo es **por método** (no por diario) para poder facturar, por ejemplo, "MP Vale - Ruta" y no "MP Vale - Estribo".
  - **Automático**: activado/pausado por monotributista (con opción para todos), horas de espera, base y tope (con sus switches), patrón (facturar N, omitir M) y fecha del comprobante.
- **Núcleo de ARCA reutilizable** (`src/lib/afip/`): autenticación WSAA y cliente WSFE, sin dependencias de Next, Prisma ni Odoo. Toma como referencia la implementación de OpticaCriado (firma CMS, sobre SOAP, normalización de errores) corrigiendo sus defectos conocidos. El QR fiscal queda para cuando exista el PDF.

### Roles

| Rol | Facturador | Configuración → Facturación |
|---|---|---|
| `ADMIN` | ✓ | ✓ |
| `MANAGER`, `EMPLEADO`, `EMPLEADO_BASICO`, `TESORERO` | — | — |

### Modelos de Odoo

- **Lee**: `pos.payment` (fecha, monto, método, orden, `is_change`), `pos.payment.method`, `pos.config`, `pos.order` (nombre, cliente, caja), `res.partner` (nombre del cliente).
- **Escribe**: `pos.order.internal_note` (agrega una línea por factura emitida; no borra lo existente).

### Fuera de alcance

- Notas de crédito y débito, y por lo tanto la facturación de devoluciones: los pagos negativos y los de cambio (`is_change`) no son facturables.
- PDF de la factura, impresión y envío al cliente.
- Facturas A/B, IVA discriminado, receptor identificado (DNI/CUIT): toda factura es C a consumidor final.
- Facturación de los pagos que superan el tope desde la app.
- Campos propios en Odoo (`x_cae`, etc.) para la escritura de vuelta: por ahora solo nota interna.
- Vincular emisores por diario de Odoo.

## Capabilities

### New Capabilities
- `facturador-configuracion`: emisores (CUIT, certificado, clave, punto de venta, entorno), asociación método de pago → emisor y parámetros de la facturación automática (activo, horas, base, tope, patrón).
- `facturador-emision`: qué pagos son facturables, estados, emisión de Factura C contra ARCA (manual y automática), idempotencia, recuperación ante fallas y escritura del resultado en Odoo.
- `facturador-listado`: pantalla del Facturador: filtros, agrupación por período, columnas, indicador de estado, botón Facturar y totales.

### Modified Capabilities
- `roles-permisos`: se agrega el acceso al Facturador y a su configuración, exclusivo de `ADMIN`.

## Impact

- **Prisma**: modelos nuevos de emisor, método de pago facturable, configuración del facturador, comprobante emitido y token WSAA por CUIT (migración).
- **Permisos**: `src/proxy.ts` (bloquear `/facturador` y `/api/facturador` a todo rol que no sea `ADMIN`), `withAuth` en `/api/facturador/**` y `/api/config/facturacion/**`, `src/components/layout/Sidebar.tsx`, matriz de `docs/arquitectura.md`.
- **Código nuevo**: `src/lib/afip/` (núcleo reutilizable), `src/lib/facturador*.ts`, `src/lib/odooFacturador.ts`, `src/app/(app)/facturador/`, `src/app/api/facturador/`, `src/app/api/config/facturacion/`, `src/components/facturador/`, pestaña en `src/app/(app)/configuracion/page.tsx`, hook `useFacturador`.
- **Dependencias**: `node-forge` (firma CMS) y `fast-xml-parser` (respuestas SOAP).
- **Variables de entorno**: clave para cifrar las claves privadas de los emisores y token del endpoint del proceso automático.
- **Infraestructura**: una tarea programada dentro de la app (`src/instrumentation.ts`), configurable y por defecto cada 12 horas.
- **ARCA**: cada emisor necesita certificado para el servicio `wsfe` y un punto de venta "Web Services" dado de alta. Para desarrollar hace falta al menos un certificado de homologación.
