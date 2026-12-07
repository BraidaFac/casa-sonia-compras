# Spec Delta

## Purpose

Mostrar la ficha de un contacto y su cuenta corriente de forma clara: una fila por comprobante, cobros unificados, de qué sucursal es cada venta, qué artículos llevó y los saldos, con filtros e impresión.

## ADDED Requirements

### Requirement: Ficha del contacto
Al abrir un contacto desde la grilla, el sistema SHALL mostrar sus datos (nombre, documento, condición frente al IVA, teléfono, email, domicilio, etiquetas), los indicadores de cuenta corriente (límite, deuda, vencido, disponible = límite − deuda, tolerancia en días), el último score de Veraz con su fecha y el PDF del informe si existe.

#### Scenario: Contacto con informe Veraz
- **WHEN** se abre un contacto que tiene score y PDF de Veraz
- **THEN** la ficha muestra el score, la fecha de consulta y un enlace para abrir el PDF

#### Scenario: Contacto sin crédito
- **WHEN** se abre un contacto con límite 1
- **THEN** los indicadores muestran "Sin cuenta corriente" en lugar de un disponible

### Requirement: Resumen agrupado por comprobante
El resumen SHALL mostrar los movimientos de cuentas a cobrar publicados del contacto con una fila por comprobante, con las columnas Fecha, Comprobante, Sucursal, Método de pago, Diario, Cuenta, Fecha factura, Fecha límite, Conciliación, Debe, Haber y Saldo acumulado. Por defecto SHALL ordenarse por fecha ascendente.

#### Scenario: Factura en cuotas
- **WHEN** una factura tiene 3 vencimientos
- **THEN** aparece una sola fila con el total, y al desplegarla se ven las 3 cuotas con su fecha límite, importe y saldo pendiente

#### Scenario: Saldo coincide con Odoo
- **WHEN** se muestra el resumen sin filtros de tipo
- **THEN** el saldo final es igual a la suma de debe menos haber de todas las líneas de cuentas a cobrar publicadas del contacto en el período

### Requirement: Cobros unificados
Un cobro registrado en el punto de venta SHALL mostrarse como una sola fila "Pago" con su importe, método de pago y sucursal, indicando a qué comprobantes se aplicó. Los asientos internos de compensación del cobro (método de pago contra extracto) SHALL no mostrarse como filas separadas.

#### Scenario: Cobro con Mercado Pago en Centro
- **WHEN** el cliente pagó $46.183,64 con "Centro962 - MP Maxi" en la sucursal Centro
- **THEN** el resumen muestra una única fila de pago por $46.183,64 con ese método y sucursal, y el saldo baja en ese importe

### Requirement: Artículos de cada venta
Al desplegar una factura, el resumen SHALL mostrar sus artículos con producto, cantidad, precio unitario, descuento y subtotal.

#### Scenario: Ver artículos
- **WHEN** se despliega una factura de venta
- **THEN** se listan sus líneas de producto con cantidad y precio

### Requirement: Anulados ocultables
Las facturas revertidas completamente por una nota de crédito y los intereses revertidos SHALL ocultarse por defecto, junto con su reversión, y SHALL verse con la opción "Mostrar anulados". Ocultarlos no SHALL cambiar el saldo.

#### Scenario: Interés revertido
- **WHEN** un interés de enero fue revertido por la cancelación automática
- **THEN** ni el interés ni su reversión aparecen hasta activar "Mostrar anulados"

### Requirement: Filtro de período
El resumen SHALL tener un selector de período con Mes, Trimestre, Año y Fechas personalizadas, con el año actual por defecto, y SHALL mostrar al inicio una fila "Saldo anterior" con lo acumulado antes del período.

#### Scenario: Elegir un trimestre
- **WHEN** se elige el trimestre oct–dic 2026
- **THEN** se muestran solo los comprobantes de ese trimestre y la primera fila es el saldo anterior al 1/10/2026

### Requirement: Orden y filtros del resumen
El resumen SHALL permitir ordenar por cualquier columna y filtrar por sucursal, tipo (factura, pago, nota de crédito, interés) y "solo pendientes".

#### Scenario: Solo pendientes de una sucursal
- **WHEN** se filtra sucursal "Quiver" y "solo pendientes"
- **THEN** se ven solo comprobantes de Quiver con saldo pendiente mayor a 0

### Requirement: Imprimir resumen
El resumen SHALL poder imprimirse con el estilo de los reportes de la app, respetando el período, filtros, orden y agrupación visibles, con los datos del contacto y los totales de saldo, vencido y por vencer.

#### Scenario: Imprimir con filtros
- **WHEN** se filtra un período y se presiona Imprimir
- **THEN** se abre un documento imprimible con solo los comprobantes visibles, el saldo anterior y los totales
