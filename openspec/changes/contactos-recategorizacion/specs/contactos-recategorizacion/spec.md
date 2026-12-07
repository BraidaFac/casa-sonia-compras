# Spec Delta

## Purpose

Mantener al día la categoría comercial de los clientes (sus etiquetas en Odoo): cambiarla en lote sobre una selección filtrada y pasar automáticamente a una etiqueta configurada a los clientes que hace un año o más no compran.

## ADDED Requirements

### Requirement: Acceso a la pantalla de recategorización
Las pestañas de Contactos SHALL incluir "Recategorización" para `ADMIN` y `MANAGER`, que lleva a una pantalla con las pestañas internas "Clientes" y "Automática". Los demás roles SHALL no ver la pestaña, SHALL ser redirigidos si entran por URL y SHALL recibir 403 de sus APIs.

#### Scenario: Acceso por pestaña
- **WHEN** un `MANAGER` abre `/contactos` y elige la pestaña "Recategorización"
- **THEN** ve la pantalla de recategorización con esa pestaña marcada como activa

#### Scenario: Otro rol por URL
- **WHEN** un `EMPLEADO` abre la URL de la pantalla de recategorización
- **THEN** es redirigido, y la API de recategorización le responde 403 si la llama

### Requirement: Grilla de selección de clientes
La pestaña "Clientes" SHALL listar clientes con Nombre, Documento, Etiquetas, Saldo y Última factura, con buscador por nombre, filtro por una o más etiquetas, filtro de saldo "Todos / Con saldo / Sin saldo", orden por columna sobre todo el filtro y paginado. Los proveedores SHALL estar ocultos.

#### Scenario: Clientes con saldo de una etiqueta
- **WHEN** el usuario elige el filtro "Con saldo" y la etiqueta "Mayorista"
- **THEN** la grilla muestra solo clientes con esa etiqueta cuyo saldo a cobrar es mayor a cero

#### Scenario: Cliente sin facturas
- **WHEN** un cliente nunca tuvo una factura confirmada
- **THEN** su columna Última factura se muestra vacía

### Requirement: Selección igual que en Exentos
La grilla SHALL permitir seleccionar por fila, toda la página y todos los clientes del filtro a través de las páginas, con el mismo comportamiento que la grilla de Exentos de intereses: cambiar filtros limpia la selección; cambiar de página u ordenar la conserva.

#### Scenario: Seleccionar todo el filtro
- **WHEN** el usuario marca la página y elige "Seleccionar los 230 contactos del filtro"
- **THEN** quedan seleccionados los 230 clientes aunque estén en otras páginas

### Requirement: Recategorización manual
Con clientes seleccionados, "Recategorizar" SHALL pedir una o más etiquetas de Odoo, el switch "Remover etiquetas actuales" (activo por defecto) y un motivo opcional. Activo: el cliente queda solo con las etiquetas elegidas. Inactivo: se suman a las que tiene. Sin etiquetas elegidas SHALL no poder confirmarse.

#### Scenario: Reemplazar etiquetas
- **WHEN** el usuario recategoriza a un cliente con etiquetas "A" y "B" eligiendo "C" con el switch activo
- **THEN** el cliente queda en Odoo solo con la etiqueta "C"

#### Scenario: Agregar etiquetas
- **WHEN** el usuario recategoriza a un cliente con etiqueta "A" eligiendo "C" con el switch inactivo
- **THEN** el cliente queda en Odoo con las etiquetas "A" y "C"

#### Scenario: Sin etiquetas
- **WHEN** el usuario abre el modal y no elige ninguna etiqueta
- **THEN** el botón de confirmar está deshabilitado

### Requirement: Resultado y registro de la recategorización manual
Los clientes que ya tienen exactamente las etiquetas resultantes SHALL omitirse sin escribir en Odoo. Cada cliente cambiado SHALL dejar en su historial un evento de etiquetas con usuario, fecha, etiquetas anteriores, nuevas y motivo. Al terminar SHALL mostrarse una notificación con cambiados y omitidos.

#### Scenario: Lote mixto
- **WHEN** se recategorizan 10 clientes y 3 ya tenían solo la etiqueta elegida
- **THEN** se escriben 7 en Odoo, cada uno con su evento en el historial, y la notificación informa 7 actualizados y 3 que ya estaban así

### Requirement: Etiqueta de la tarea automática
Configuración › Contactos SHALL tener la sección "Recategorización automática" donde `ADMIN` elige una etiqueta de Odoo como destino de la tarea. Sin etiqueta elegida, la tarea SHALL no recategorizar.

#### Scenario: Configurar la etiqueta
- **WHEN** un `ADMIN` elige "Recategorizar" y guarda
- **THEN** la vista previa de la pestaña "Automática" usa esa etiqueta como destino

### Requirement: Clientes de la tarea automática
La tarea SHALL tomar los clientes cuya última factura de cliente confirmada es de hace un año o más (fecha de factura igual o anterior a hoy menos un año, hora Argentina). Los clientes sin facturas confirmadas, los proveedores y los que ya tienen como única etiqueta la configurada SHALL quedar fuera.

#### Scenario: Cliente inactivo
- **WHEN** la última factura confirmada de un cliente es de hace 13 meses y tiene las etiquetas "A" y "B"
- **THEN** la tarea le deja como única etiqueta la configurada

#### Scenario: Cliente activo
- **WHEN** la última factura confirmada de un cliente es de hace 11 meses
- **THEN** la tarea no lo toca

#### Scenario: Ya recategorizado
- **WHEN** un cliente inactivo ya tiene como única etiqueta la configurada
- **THEN** la tarea lo saltea y no escribe en Odoo

### Requirement: Programación de la tarea automática
La tarea SHALL correr todos los días a las 04:00 hora Argentina cuando está habilitada por entorno, y SHALL poder lanzarse desde "Recategorizar ahora" con confirmación. Dos corridas a la vez SHALL no ejecutarse: la segunda queda "no realizada" y el botón informa que ya hay una en curso.

#### Scenario: Corrida en curso
- **WHEN** un usuario pulsa "Recategorizar ahora" mientras corre la tarea programada
- **THEN** recibe un aviso de que ya hay una ejecución en curso y no se escribe nada

### Requirement: Vista previa e historial de la tarea automática
La pestaña "Automática" SHALL mostrar la etiqueta configurada, los clientes que la próxima corrida recategorizaría con su última factura y etiquetas actuales, y el historial de ejecuciones con inicio, origen (automática o manual con usuario), estado, cambiados, omitidos, errores y el detalle por cliente con error.

#### Scenario: Sin etiqueta configurada
- **WHEN** no hay etiqueta configurada
- **THEN** la pestaña lo indica, no ofrece "Recategorizar ahora", y la corrida programada queda "no realizada" con ese motivo

#### Scenario: Error en un cliente
- **WHEN** Odoo rechaza la escritura de un cliente durante una corrida
- **THEN** el resto sigue, la ejecución queda "con errores" y su detalle muestra ese cliente con el mensaje

### Requirement: Escritura en Odoo habilitada
Toda escritura de etiquetas SHALL requerir `CONTACTOS_ODOO_ESCRITURA=1`. Sin ella, la recategorización manual SHALL responder un error claro sin escribir, y la automática SHALL quedar "no realizada" con el motivo.

#### Scenario: Escritura deshabilitada
- **WHEN** corre la tarea automática sin `CONTACTOS_ODOO_ESCRITURA=1`
- **THEN** la ejecución queda "no realizada" con motivo "La escritura de Contactos en Odoo está deshabilitada"
