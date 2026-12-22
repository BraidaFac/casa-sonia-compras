# Spec Delta

## Purpose

Pantalla del Facturador: muestra los cobros facturables del POS con su estado ante ARCA, permite filtrarlos, agruparlos por período, facturarlos uno por uno y ver los totales de lo filtrado.

## ADDED Requirements

### Requirement: Listado de pagos facturables
La sección Facturador SHALL listar los pagos facturables con: fecha del pago, método de pago, caja del POS, número de orden de Odoo, cliente, monto del pago, estado ARCA y acción Facturar. Las filas SHALL ordenarse de la más reciente a la más antigua.

#### Scenario: Abrir el Facturador
- **WHEN** un `ADMIN` abre el Facturador
- **THEN** ve los pagos facturables del período por defecto (mes actual) con sus columnas

#### Scenario: Pago combinado en el listado
- **WHEN** una orden de $100.000 tiene un pago de $60.000 con un método facturable
- **THEN** la fila muestra $60.000 como monto, no el total de la orden

### Requirement: Filtros
El Facturador SHALL permitir filtrar por monotributista (uno o varios; lo emitido por el emisor que lo emitió y lo no emitido por el emisor asociado a su método), método de pago (uno o varios), caja del POS (una o varias), rango de fechas desde y hasta, y estado (incluido "Facturación omitida"). Los filtros SHALL aplicarse juntos.

#### Scenario: Filtrar por monotributista
- **WHEN** el `ADMIN` elige un monotributista
- **THEN** ve las facturas que emitió y los pagos no emitidos de los métodos asociados a él

#### Scenario: Filtrar por caja y estado
- **WHEN** el `ADMIN` elige caja "Casa Sonia Ruta" y estado "Pendiente"
- **THEN** la tabla muestra solo los pagos pendientes de esa caja

### Requirement: Agrupación por período
El Facturador SHALL permitir ver la tabla por día (una fila por pago), por mes o por año (una fila por período con la cantidad de pagos y el monto sumado por estado).

#### Scenario: Ver por mes
- **WHEN** el `ADMIN` elige la vista por mes
- **THEN** cada fila es un mes con cantidad de pagos, monto emitido y monto no emitido

### Requirement: Indicador de estado
Cada pago SHALL mostrar su estado ARCA en verde cuando está Emitida (con número y fecha de la factura a la vista, y el detalle al pasar el mouse) y en rojo en cualquier otro estado. Los pagos en "Supera el tope" o "Debajo de la base" SHALL destacarse en rojo en toda la fila. Los pagos en Error SHALL mostrar el mensaje de ARCA. Los pagos omitidos por el patrón SHALL mostrar la leyenda "Facturación omitida".

#### Scenario: Pago emitido
- **WHEN** un pago está Emitida
- **THEN** el indicador es verde y muestra el número y la fecha de la factura

#### Scenario: Detalle de la factura emitida
- **WHEN** el `ADMIN` pasa el mouse sobre el número de una factura emitida
- **THEN** se ve una tarjeta con comprobante, fecha, CAE (con botón para copiarlo), vencimiento del CAE y monotributista

#### Scenario: Pago sobre el tope
- **WHEN** un pago supera el tope
- **THEN** la fila se ve en rojo con la leyenda "Supera el tope"

#### Scenario: Pago debajo de la base
- **WHEN** un pago está debajo de la base activa
- **THEN** la fila se ve en rojo con la leyenda "Debajo de la base"

#### Scenario: Pago omitido
- **WHEN** el patrón omitió un pago
- **THEN** el indicador es rojo con la leyenda "Facturación omitida"

### Requirement: Botón Facturar
Cada fila SHALL tener un botón "Facturar" habilitado solo cuando el pago está Pendiente, Debajo de la base, en Error o en Facturación omitida y su emisor está activo. SHALL estar deshabilitado cuando está Emitida, En proceso, Supera el tope o su emisor está inactivo, con un texto que explique el motivo.

#### Scenario: Botón en pago emitido
- **WHEN** el pago está Emitida
- **THEN** el botón está deshabilitado

#### Scenario: Botón en pago sobre el tope
- **WHEN** el pago supera el tope
- **THEN** el botón está deshabilitado con el motivo "Supera el tope"

#### Scenario: Facturar desde la fila
- **WHEN** el `ADMIN` pulsa Facturar en un pago Pendiente
- **THEN** se abre el diálogo de confirmación y no se emite nada hasta confirmar

### Requirement: Confirmación al facturar
Pulsar Facturar SHALL abrir un diálogo con los datos de la factura a emitir: tipo ("Factura C a consumidor final"), monotributista (razón social, CUIT y punto de venta), monto, orden, cliente, fecha del pago y la fecha de la factura, editable e iniciada en la que indica la configuración. SHALL tener los botones "Cancelar" y "Confirmar y facturar".

#### Scenario: Cancelar
- **WHEN** el `ADMIN` pulsa Cancelar en el diálogo
- **THEN** el diálogo se cierra y no se emite nada

#### Scenario: Confirmar con la fecha propuesta
- **GIVEN** la fecha del comprobante es "Fecha de la venta"
- **WHEN** el `ADMIN` abre el diálogo de un pago del 18/12 y confirma sin cambiar la fecha
- **THEN** la factura sale con fecha 18/12 y la fila pasa a Emitida con la notificación verde

#### Scenario: Confirmar con otra fecha
- **WHEN** el `ADMIN` cambia la fecha a 19/12 y confirma
- **THEN** la factura sale con fecha 19/12

#### Scenario: Rechazo de ARCA al confirmar
- **WHEN** ARCA rechaza la factura confirmada
- **THEN** el diálogo se cierra, se muestra la notificación roja con el mensaje de ARCA y el pago queda en Error

### Requirement: Totales de lo filtrado
Debajo de la tabla el Facturador SHALL mostrar, para el conjunto filtrado completo, la cantidad de pagos y el monto total, desglosados en emitido, no emitido (pendiente, error, omitido o debajo de la base) y supera el tope.

#### Scenario: Totales con filtro
- **WHEN** el `ADMIN` filtra por el método "MP Maxi - Centro" en noviembre
- **THEN** los totales suman solo los pagos de ese método en ese mes

### Requirement: Estado de la facturación automática visible
El Facturador SHALL mostrar, en una línea discreta debajo del título, si la facturación automática está activa o pausada para cada monotributista y con cuántas horas de espera.

#### Scenario: Automático pausado para uno
- **WHEN** la facturación automática está activa para un monotributista y pausada para otro
- **THEN** el Facturador muestra a cada uno con su estado

### Requirement: Odoo no disponible
Si Odoo no responde al cargar el Facturador, la pantalla SHALL mostrar un error de carga en lugar de la tabla, sin perder los filtros elegidos.

#### Scenario: Falla de Odoo
- **WHEN** la consulta de pagos a Odoo falla
- **THEN** se muestra el aviso de error de carga con opción de reintentar
