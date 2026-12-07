# Spec Delta

## Purpose

Concilia automáticamente, y a pedido, el crédito a favor de cada cliente con sus cuotas de factura pendientes, empezando por la que vence antes. Así la cuenta corriente refleja la deuda real y el campo «créditos por aplicar» de Odoo queda al día.

## ADDED Requirements

### Requirement: Créditos aplicables
En cada ejecución el sistema SHALL tomar como crédito de un cliente todo saldo abierto a su favor en la cuenta a cobrar, en comprobantes publicados de cualquier origen (pagos, notas de crédito y saldos iniciales). Agrupa por contacto comercial, de modo que el crédito de un contacto hijo se aplica a la deuda de su empresa.

#### Scenario: Pago sin aplicar
- **WHEN** un cliente tiene un pago con cheque de terceros por $200.000 sin conciliar y una factura pendiente
- **THEN** la ejecución usa ese pago como crédito

#### Scenario: Nota de crédito en cuotas
- **WHEN** un cliente tiene una nota de crédito con tres cuotas abiertas
- **THEN** cada cuota de la nota de crédito se usa como crédito

#### Scenario: Contacto hijo
- **WHEN** el pago está registrado a nombre de una persona de contacto de la empresa cliente
- **THEN** el pago se aplica a las facturas pendientes de la empresa

### Requirement: Deudas que se cancelan
El sistema SHALL cancelar solo cuotas pendientes de facturas de cliente publicadas, incluidas las facturas de intereses. SHALL excluir las cuotas de facturas de intereses de contactos exentos de intereses y todo débito que no sea factura de cliente.

#### Scenario: Interés de contacto no exento
- **WHEN** un cliente no exento tiene crédito y una factura de intereses pendiente con el vencimiento más viejo
- **THEN** el crédito cancela primero esa cuota de intereses

#### Scenario: Interés de contacto exento
- **WHEN** un cliente exento de intereses tiene crédito y una factura de intereses pendiente
- **THEN** la factura de intereses no recibe crédito y queda para la reversión de intereses

#### Scenario: Débito que no es factura
- **WHEN** un cliente tiene un débito por un asiento manual (por ejemplo, un cheque rechazado)
- **THEN** la ejecución no lo concilia

### Requirement: Orden de aplicación
El sistema SHALL aplicar el crédito a las cuotas en orden de vencimiento, de la más vieja a la más nueva, sin importar a qué factura pertenecen. SHALL usar los créditos del más viejo al más nuevo y seguir hasta agotar el crédito o la deuda del cliente.

#### Scenario: Cuotas de distintas facturas
- **WHEN** un cliente tiene $100.000 de crédito, una cuota de la factura A que vence el 10/11 por $60.000 y otra de la factura B que vence el 05/11 por $70.000
- **THEN** se cancela completa la cuota de B y se aplican $30.000 a la cuota de A, que queda con $30.000 pendientes

#### Scenario: Crédito mayor que la deuda
- **WHEN** un cliente tiene $500.000 de crédito y $300.000 de deuda
- **THEN** se cancela toda la deuda y quedan $200.000 de crédito abierto

#### Scenario: Cliente sin deuda
- **WHEN** un cliente tiene crédito y ninguna cuota que se pueda cancelar
- **THEN** la ejecución no hace nada con ese cliente

### Requirement: Forma de la aplicación
Cada aplicación SHALL ser una conciliación en Odoo entre la línea del crédito y la línea de la cuota, por el menor de sus dos saldos. El saldo pendiente de ambas SHALL bajar en ese importe, y la factura SHALL quedar pagada o parcialmente pagada, igual que cuando se agrega el crédito a mano desde la factura en Odoo.

#### Scenario: Aplicación parcial
- **WHEN** se aplica un crédito de $30.000 a una cuota de $50.000
- **THEN** la cuota queda con $20.000 pendientes, la factura figura como parcialmente pagada y el crédito queda sin saldo

### Requirement: Campo créditos por aplicar
Al terminar cada contacto procesado, el sistema SHALL dejar el campo «créditos por aplicar» de Odoo en verdadero si al contacto le queda crédito abierto en la cuenta a cobrar, y en falso si no. Es el mismo criterio que usa el proceso «Créditos» de Odoo.

#### Scenario: Crédito agotado
- **WHEN** la ejecución aplica todo el crédito de un cliente que tenía el campo en verdadero
- **THEN** el campo queda en falso

#### Scenario: Sobra crédito
- **WHEN** después de aplicar le queda crédito abierto al cliente
- **THEN** el campo queda en verdadero

### Requirement: Idempotencia
Repetir una ejecución, correr dos a la vez o reintentar después de un corte SHALL no aplicar más que los saldos abiertos actuales en Odoo. Dos ejecuciones SHALL no procesar al mismo tiempo.

#### Scenario: Segunda ejecución seguida
- **WHEN** una ejecución termina y se lanza otra enseguida
- **THEN** la segunda solo encuentra los clientes a los que les quedó crédito sin deuda y no concilia nada

#### Scenario: Dos ejecuciones simultáneas
- **WHEN** la tarea programada y una ejecución manual arrancan al mismo tiempo
- **THEN** solo una procesa y la otra informa que ya hay una ejecución en curso

### Requirement: Ejecución programada
Cuando la ejecución programada esté habilitada en el entorno, el sistema SHALL aplicar los créditos automáticamente todos los días a las 03:30 hora de Argentina. Si la escritura en Odoo de Contactos está deshabilitada, SHALL registrar la ejecución como no realizada con ese motivo.

#### Scenario: Corrida diaria
- **WHEN** son las 03:30 en Argentina y la ejecución programada está habilitada
- **THEN** se aplican los créditos y la ejecución queda registrada con origen «automática»

#### Scenario: Escritura deshabilitada
- **WHEN** la tarea corre con la escritura en Odoo deshabilitada
- **THEN** no escribe en Odoo y registra la ejecución como no realizada, con el motivo

### Requirement: Vista previa y ejecución manual
En `/contactos/creditos`, `ADMIN` y `MANAGER` SHALL ver por contacto el crédito disponible, la deuda cancelable y el importe que se aplicaría, con el detalle de cada aplicación (comprobante del crédito, comprobante y vencimiento de la cuota, importe) y el total general. SHALL poder ejecutar la aplicación en el momento, con confirmación. El resultado de la ejecución SHALL informarse con una notificación (verde si salió bien, roja si no se realizó o tuvo errores).

#### Scenario: Ejecutar desde la vista previa
- **WHEN** el usuario abre la vista previa y confirma «Aplicar ahora»
- **THEN** se aplican los créditos y la ejecución queda registrada con origen «manual» y su usuario

#### Scenario: Acceso de otro rol
- **WHEN** un usuario que no es `ADMIN` ni `MANAGER` entra a `/contactos/creditos` o llama a su API
- **THEN** la pantalla lo redirige y la API responde 403

#### Scenario: Pestaña de acceso
- **WHEN** un `ADMIN` o `MANAGER` abre `/contactos`
- **THEN** ve las pestañas «Contactos · Intereses · Créditos» bajo el título, y los demás roles no las ven

### Requirement: Registro de ejecuciones
Cada ejecución SHALL registrarse con su origen (automática o manual), el usuario si es manual, inicio, fin, estado, cantidad de contactos y de aplicaciones, importe total y cada aplicación con su resultado. Un error en un contacto SHALL no detener a los demás. La pantalla SHALL mostrar las últimas ejecuciones con su detalle.

#### Scenario: Error en un contacto
- **WHEN** Odoo rechaza una conciliación de un contacto en una ejecución con cinco contactos
- **THEN** los otros cuatro se procesan y la ejecución queda registrada con el error en ese contacto
