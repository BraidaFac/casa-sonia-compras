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

### Requirement: Reinicio de pagos de homologación
Un `ADMIN` SHALL poder reiniciar los pagos de un emisor en homologación: se borran los registros de sus pagos (los facturados o intentados por ese emisor y los pendientes u omitidos de sus métodos) y su posición del patrón vuelve a 0. La sincronización siguiente los vuelve a traer de Odoo como pendientes. El reinicio SHALL rechazarse si el emisor está en producción, tiene el automático activo o tiene comprobantes en proceso.

#### Scenario: Reiniciar antes de pasar a producción
- **WHEN** el `ADMIN` reinicia un emisor en homologación con el automático pausado
- **THEN** sus pagos desaparecen del Facturador y, tras la próxima sincronización, vuelven como pendientes sin comprobante

#### Scenario: Emisor en producción
- **WHEN** el `ADMIN` intenta reiniciar un emisor en producción
- **THEN** la app lo rechaza: las facturas reales no se borran

#### Scenario: Automático activo
- **WHEN** el `ADMIN` intenta reiniciar un emisor con el automático activo
- **THEN** la app pide pausarlo primero

### Requirement: Paso a producción sin pagos de prueba
Un emisor en homologación con pagos facturados o intentados no SHALL poder pasar a producción sin reiniciar antes sus pagos. Un emisor en producción con pagos facturados o intentados no SHALL poder volver a homologación.

#### Scenario: Pasar a producción con pagos de prueba
- **WHEN** el `ADMIN` cambia a producción un emisor que tiene pagos facturados en homologación
- **THEN** la app lo rechaza y pide reiniciar los pagos de homologación primero

#### Scenario: Volver a homologación con facturas reales
- **WHEN** el `ADMIN` cambia a homologación un emisor en producción que tiene facturas emitidas
- **THEN** la app lo rechaza, así "Reiniciar pagos" nunca borra facturas reales

### Requirement: Asociación de métodos de pago a emisores
El bloque Métodos de pago SHALL listar los métodos de pago activos del POS de Odoo, con su caja, y permitir asociar cada uno a un emisor o a ninguno. Solo los pagos de métodos asociados a un emisor SHALL ser facturables. La asociación es por método, no por diario.

#### Scenario: Asociar un método
- **WHEN** el `ADMIN` asocia "Ruta436 - MP Vale - Ruta" al emisor Vale y deja "Ruta436 - MP Vale - Estribo" sin emisor
- **THEN** los pagos de "MP Vale - Ruta" pasan a ser facturables con el CUIT de Vale y los de "MP Vale - Estribo" no

#### Scenario: Quitar la asociación
- **WHEN** el `ADMIN` pasa un método a "sin emisor"
- **THEN** sus pagos pendientes dejan de facturarse; los ya facturados conservan su comprobante

### Requirement: Parámetros de facturación automática
El bloque Facturación automática SHALL permitir activar o pausar la facturación automática de cada monotributista por separado, con una opción para activarla o pausarla en todos a la vez, y fijar para todos las horas de espera desde la fecha del pago (entero de 0 a 720, por defecto 72), el rango de montos y el patrón. Por defecto SHALL valer: pausada en cada emisor, 72 horas, base activa en 500.000, tope inactivo, patrón "Todas".

#### Scenario: Pausar un monotributista
- **WHEN** el `ADMIN` pausa la facturación automática de un monotributista
- **THEN** el proceso automático no emite facturas de los pagos de sus métodos; los de los demás monotributistas activos sí, y la facturación manual sigue disponible

#### Scenario: Activar todos
- **WHEN** el `ADMIN` elige activar todos
- **THEN** queda activa la facturación automática de todos los emisores activos

#### Scenario: Activar sin fecha de inicio guardada
- **WHEN** el `ADMIN` activa la facturación automática de un monotributista y no hay fecha de inicio guardada
- **THEN** no se activa y se informa que primero hay que fijar la fecha de inicio

#### Scenario: Cambiar horas de espera
- **WHEN** el `ADMIN` cambia las horas de espera a 48
- **THEN** el proceso automático factura los pagos pendientes con fecha de pago de hace más de 48 horas

### Requirement: Rango de montos
La configuración SHALL tener una base y un tope de monto, cada uno con un switch que lo activa o desactiva. Con la base activa, el proceso automático SHALL facturar solo pagos de monto igual o mayor a la base; inactiva, no hay mínimo. Con el tope activo, ningún pago de monto mayor al tope SHALL facturarse; inactivo, no hay máximo. Un switch apagado SHALL conservar el monto. Con ambos activos SHALL exigirse base menor que tope.

#### Scenario: Valores iniciales
- **GIVEN** no hay configuración guardada
- **THEN** la base está activa en 500.000 y el tope está inactivo

#### Scenario: Sin tope
- **GIVEN** el tope está inactivo
- **WHEN** corre el proceso con un pago candidato de $2.000.000
- **THEN** lo factura

#### Scenario: Sin base
- **GIVEN** la base está inactiva
- **WHEN** corre el proceso con un pago candidato de $100
- **THEN** lo factura

#### Scenario: Base mayor o igual al tope
- **WHEN** el `ADMIN` activa ambos con base 500.000 y tope 400.000 y guarda
- **THEN** no se guarda y se informa que la base debe ser menor que el tope

### Requirement: Patrón de facturación automática
La configuración SHALL permitir elegir cuántos pagos factura el proceso automático y cuántos omite, en ciclo: facturar N (entero de 1 a 99) y omitir M (entero de 0 a 99). SHALL ofrecer las opciones "Todas" (1 y 0, por defecto), "Una sí, una no" (1 y 1) y "Personalizado" (N y M a elección). El ciclo SHALL llevarse por separado para cada monotributista, SHALL continuar entre corridas y SHALL reiniciarse para todos, empezando por facturar, cuando se cambia el patrón.

#### Scenario: Todas
- **GIVEN** el patrón es "Todas"
- **WHEN** corre el proceso con 4 pagos candidatos (dentro del rango de montos)
- **THEN** factura los 4

#### Scenario: Una sí, una no
- **GIVEN** el patrón es "Una sí, una no"
- **WHEN** corre el proceso con 4 pagos candidatos, ordenados por fecha de pago
- **THEN** factura el 1.º y el 3.º, y el 2.º y el 4.º quedan en "Facturación omitida"

#### Scenario: El ciclo sigue entre corridas
- **GIVEN** el patrón es facturar 2 y omitir 1, y la corrida anterior terminó después de facturar el primero del ciclo
- **WHEN** corre el proceso
- **THEN** su primer candidato se factura (segundo del ciclo) y el siguiente se omite

#### Scenario: Ciclo por monotributista
- **GIVEN** el patrón es "Una sí, una no"
- **WHEN** corre el proceso con 2 pagos candidatos de un monotributista y 2 de otro, intercalados por fecha
- **THEN** de cada monotributista factura el 1.º y omite el 2.º

#### Scenario: Cambiar el patrón
- **WHEN** el `ADMIN` cambia el patrón y guarda
- **THEN** la próxima corrida empieza el ciclo nuevo por facturar

### Requirement: Fecha del comprobante
La configuración SHALL permitir elegir con qué fecha se emiten las facturas: "Fecha de emisión" (el día en que se emite, por defecto) o "Fecha de la venta" (el día del pago en hora argentina). El proceso automático y el botón Facturar SHALL usar esa fecha, salvo que la facturación manual elija otra.

#### Scenario: Valor por defecto
- **GIVEN** no hay configuración guardada
- **WHEN** se factura el 22/12 un pago del 18/12
- **THEN** la factura sale con fecha 22/12

#### Scenario: Fecha de la venta
- **GIVEN** la fecha del comprobante es "Fecha de la venta"
- **WHEN** se factura el 22/12 un pago del 18/12
- **THEN** la factura sale con fecha 18/12

#### Scenario: Horas de espera fuera de la ventana de ARCA
- **GIVEN** la fecha del comprobante es "Fecha de la venta"
- **WHEN** las horas de espera superan 120
- **THEN** la configuración avisa que ARCA rechazará las facturas con fecha de más de 5 días antes de la emisión

### Requirement: Fecha de inicio de facturación
La configuración SHALL incluir una fecha de inicio obligatoria para activar la facturación automática. Los pagos con fecha anterior a ella no SHALL ser facturables, para que activar el Facturador no emita facturas por el historial completo del POS.

#### Scenario: Activar sin fecha de inicio
- **WHEN** el `ADMIN` intenta activar la facturación automática sin fecha de inicio
- **THEN** el formulario lo impide y pide la fecha

#### Scenario: Pago anterior a la fecha de inicio
- **GIVEN** la fecha de inicio es 01/01/2027
- **WHEN** existe un pago facturable del 28/12/2026
- **THEN** ese pago no aparece en el Facturador ni se factura
