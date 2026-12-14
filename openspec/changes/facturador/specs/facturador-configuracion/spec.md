# Spec Delta

## Purpose

Configuración del Facturador por `ADMIN`: qué monotributistas emiten facturas (emisores con sus credenciales de ARCA), qué métodos de pago del POS factura cada uno y cómo se comporta la facturación automática.

## ADDED Requirements

### Requirement: Pestaña Facturación en Configuración
La pantalla de Configuración SHALL mostrar una pestaña "Facturación" solo a `ADMIN`, con tres bloques: Emisores, Métodos de pago y Facturación automática.

#### Scenario: Admin abre Configuración
- **WHEN** un `ADMIN` abre Configuración
- **THEN** ve la pestaña "Facturación" junto a las demás

#### Scenario: Manager abre Configuración
- **WHEN** un `MANAGER` abre Configuración
- **THEN** no ve la pestaña "Facturación"

### Requirement: Alta y edición de emisores
Un `ADMIN` SHALL poder dar de alta y editar emisores con CUIT (11 dígitos con dígito verificador válido), razón social, punto de venta de ARCA (entero positivo), entorno (homologación o producción), certificado X.509 en PEM y clave privada en PEM. El CUIT SHALL ser único entre emisores.

#### Scenario: Alta válida
- **WHEN** el `ADMIN` carga un emisor con todos los datos válidos y un certificado que corresponde a la clave privada
- **THEN** el emisor queda guardado y activo, y se muestra la notificación verde de éxito

#### Scenario: CUIT inválido o repetido
- **WHEN** el CUIT no tiene 11 dígitos, su dígito verificador es incorrecto o ya existe otro emisor con ese CUIT
- **THEN** el formulario muestra el error y no guarda

#### Scenario: Certificado y clave no corresponden
- **WHEN** la clave privada no corresponde al certificado, o alguno de los dos no es un PEM válido
- **THEN** el sistema rechaza el guardado con un mensaje que lo explica

#### Scenario: Certificado de otro CUIT
- **WHEN** el CUIT del titular que figura en el certificado (`serialNumber`) no coincide con el CUIT del emisor, o el certificado no indica titular
- **THEN** el sistema rechaza el guardado con un mensaje que nombra el CUIT del certificado

### Requirement: Protección de la clave privada
La clave privada de un emisor SHALL guardarse cifrada y nunca SHALL devolverse por la API ni mostrarse en la UI después de guardada. Al editar un emisor, dejar la clave vacía SHALL conservar la existente.

#### Scenario: Consultar un emisor
- **WHEN** la UI pide los datos de un emisor
- **THEN** la respuesta incluye si tiene clave cargada, pero no la clave

#### Scenario: Editar sin cambiar la clave
- **WHEN** el `ADMIN` edita la razón social y deja vacío el campo de clave
- **THEN** se conserva la clave anterior

### Requirement: Vencimiento del certificado visible
La lista de emisores SHALL mostrar la fecha de vencimiento del certificado de cada uno y destacarlo cuando vence en 30 días o menos o ya venció.

#### Scenario: Certificado por vencer
- **WHEN** el certificado de un emisor vence dentro de 30 días
- **THEN** la lista lo muestra destacado con la fecha de vencimiento

### Requirement: Baja lógica de emisores
Un `ADMIN` SHALL poder desactivar y reactivar un emisor. Un emisor inactivo no SHALL emitir facturas; sus comprobantes ya emitidos se conservan.

#### Scenario: Desactivar emisor
- **WHEN** el `ADMIN` desactiva un emisor con métodos asociados
- **THEN** los pagos de esos métodos quedan sin facturar (ni automática ni manualmente) hasta que se reactive

### Requirement: Asociación de métodos de pago a emisores
El bloque Métodos de pago SHALL listar los métodos de pago activos del POS de Odoo, con su caja, y permitir asociar cada uno a un emisor o a ninguno. Solo los pagos de métodos asociados a un emisor SHALL ser facturables. La asociación es por método, no por diario.

#### Scenario: Asociar un método
- **WHEN** el `ADMIN` asocia "Ruta436 - MP Vale - Ruta" al emisor Vale y deja "Ruta436 - MP Vale - Estribo" sin emisor
- **THEN** los pagos de "MP Vale - Ruta" pasan a ser facturables con el CUIT de Vale y los de "MP Vale - Estribo" no

#### Scenario: Quitar la asociación
- **WHEN** el `ADMIN` pasa un método a "sin emisor"
- **THEN** sus pagos pendientes dejan de facturarse; los ya facturados conservan su comprobante

### Requirement: Parámetros de facturación automática
El bloque Facturación automática SHALL permitir activar o pausar la facturación automática, fijar las horas de espera desde la fecha del pago (entero de 0 a 720, por defecto 72) y el tope de monto (por defecto 500.000). Sin configuración guardada SHALL valer: pausada, 72 horas, tope 500.000.

#### Scenario: Pausar
- **WHEN** el `ADMIN` pausa la facturación automática
- **THEN** el proceso automático no emite ninguna factura; la facturación manual sigue disponible

#### Scenario: Cambiar horas de espera
- **WHEN** el `ADMIN` cambia las horas de espera a 48
- **THEN** el proceso automático factura los pagos pendientes con fecha de pago de hace más de 48 horas

### Requirement: Fecha de inicio de facturación
La configuración SHALL incluir una fecha de inicio obligatoria para activar la facturación automática. Los pagos con fecha anterior a ella no SHALL ser facturables, para que activar el Facturador no emita facturas por el historial completo del POS.

#### Scenario: Activar sin fecha de inicio
- **WHEN** el `ADMIN` intenta activar la facturación automática sin fecha de inicio
- **THEN** el formulario lo impide y pide la fecha

#### Scenario: Pago anterior a la fecha de inicio
- **GIVEN** la fecha de inicio es 01/01/2027
- **WHEN** existe un pago facturable del 28/12/2026
- **THEN** ese pago no aparece en el Facturador ni se factura
