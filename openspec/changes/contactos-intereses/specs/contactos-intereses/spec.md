# Spec Delta

## Purpose

Evitar que las cuentas corrientes exentas paguen los intereses que Odoo genera automáticamente: gestionar qué contactos son exentos y revertir sus intereses de forma programada, segura y registrada en lugar de hacerlo a mano.

## ADDED Requirements

### Requirement: Exención guardada en Odoo
Un contacto SHALL considerarse exento de intereses si y solo si su campo `x_studio_exento_interes` en Odoo está en verdadero, incluso si se cambió directamente en Odoo. Si el campo no existe en Odoo, las funciones de intereses SHALL fallar con un error claro sin escribir nada.

#### Scenario: Marcado directamente en Odoo
- **WHEN** alguien pone `x_studio_exento_interes` en verdadero desde Odoo
- **THEN** la app muestra el contacto como exento y la siguiente ejecución revierte sus intereses

### Requirement: Alta no exenta
Todo contacto creado desde la app SHALL crearse con la exención en falso, y el alta SHALL no ofrecer cambiarla.

#### Scenario: Alta de contacto
- **WHEN** se completa un alta
- **THEN** el contacto queda en Odoo con `x_studio_exento_interes` en falso

### Requirement: Exención desde la ficha
La ficha SHALL mostrar a todos los roles si el contacto es exento. `ADMIN` y `MANAGER` SHALL poder marcarlo o desmarcarlo con un motivo opcional; cada cambio SHALL registrarse en el historial del contacto con usuario, fecha, valor anterior, valor nuevo y motivo.

#### Scenario: Marcar desde la ficha
- **WHEN** un `MANAGER` marca un contacto como exento
- **THEN** Odoo queda con la exención en verdadero y el historial muestra el evento con su usuario

#### Scenario: Otro rol
- **WHEN** un `EMPLEADO` abre la ficha de un contacto exento
- **THEN** ve el indicador "Exento de intereses" pero no la opción de cambiarlo, y la API le responde 403 si lo intenta

### Requirement: Acceso a la pantalla de intereses
La sección Contactos SHALL mostrar a `ADMIN` y `MANAGER`, bajo el título, las pestañas "Contactos · Intereses · Créditos"; "Intereses" lleva a una pantalla con la gestión de exentos y la reversión. Los demás roles SHALL no ver las pestañas y SHALL ser redirigidos si entran por URL.

#### Scenario: Acceso por pestaña
- **WHEN** un `MANAGER` abre `/contactos` y elige la pestaña "Intereses"
- **THEN** ve la pantalla de intereses con la pestaña "Intereses" marcada como activa

#### Scenario: Acceso de un empleado por URL
- **WHEN** un `EMPLEADO_BASICO` abre la URL de la pantalla de intereses
- **THEN** es redirigido y no ve la pantalla

### Requirement: Grilla de exentos
La pestaña de exentos SHALL listar contactos con Nombre, Documento, Etiquetas y si es exento, con buscador por nombre, filtro por una o más etiquetas, filtro "Exentos / No exentos / Todos" y paginado. Los proveedores SHALL estar ocultos.

#### Scenario: Ver quiénes son exentos
- **WHEN** el usuario elige el filtro "Exentos"
- **THEN** la grilla muestra solo contactos con la exención en verdadero

#### Scenario: Filtrar por etiqueta y nombre
- **WHEN** el usuario elige la etiqueta "Empleados" y escribe "gomez"
- **THEN** la grilla muestra solo contactos con esa etiqueta cuyo nombre contiene "gomez"

### Requirement: Orden de la grilla de exentos
La grilla de exentos SHALL poder ordenarse por cualquiera de sus columnas, ascendente o descendente, sobre todo el resultado filtrado y no solo la página.

#### Scenario: Ordenar por documento
- **WHEN** el usuario hace clic en el encabezado "Documento"
- **THEN** todos los contactos del filtro quedan ordenados por documento y la página vuelve a la primera; un segundo clic invierte el orden

### Requirement: Navegación desde la grilla de exentos
Hacer clic en una fila de la grilla de exentos SHALL seleccionarla, no abrir la ficha; la ficha SHALL abrirse desde un ícono de ojo en la última columna. Al volver de la ficha, la pantalla SHALL recuperar búsqueda, filtros, orden, página y selección.

#### Scenario: Clic en la fila
- **WHEN** el usuario hace clic sobre el nombre de un contacto
- **THEN** el contacto queda seleccionado y la pantalla no cambia

#### Scenario: Volver de la ficha
- **WHEN** el usuario filtra, selecciona dos contactos, abre la ficha de uno con el ojo y vuelve atrás
- **THEN** ve la grilla con los mismos filtros, orden, página y los dos contactos seleccionados

### Requirement: Selección de contactos
El usuario SHALL poder seleccionar contactos con un checkbox por fila y uno que selecciona toda la página. Con la página entera seleccionada SHALL ofrecerse seleccionar todos los contactos del filtro, de todas las páginas.

#### Scenario: Seleccionar todo el filtro
- **WHEN** con la etiqueta "Empleados" filtrada (120 contactos) el usuario selecciona la página y elige "Seleccionar los 120 contactos del filtro"
- **THEN** quedan seleccionados los 120 y las acciones muestran las cantidades sobre ese total

### Requirement: Cambio masivo de exención
Sobre los contactos seleccionados, cada acción SHALL mostrarse solo si aplica a alguno, con su cantidad: "Marcar exentos (N)" para los no exentos y "Quitar exención (N)" para los exentos. Cada una SHALL actuar solo sobre esos contactos, con un motivo opcional para el lote. Cada contacto cambiado SHALL registrar su evento en el historial y el resultado SHALL informarse con una notificación.

#### Scenario: Acción que no aplica
- **WHEN** la selección tiene solo contactos no exentos
- **THEN** se ofrece "Marcar exentos" y no "Quitar exención"

#### Scenario: Marcar varios
- **WHEN** el usuario selecciona cinco contactos no exentos y confirma "Marcar exentos" con motivo "Personal"
- **THEN** los cinco quedan exentos en Odoo, cada uno con su evento "Personal" en el historial, y la grilla se actualiza

#### Scenario: Quitar exención
- **WHEN** con el filtro "Exentos" el usuario selecciona dos contactos y confirma "Quitar exención"
- **THEN** ambos quedan no exentos y dejan de figurar con ese filtro

#### Scenario: Selección mixta
- **WHEN** la selección tiene tres contactos exentos y dos no exentos
- **THEN** se ofrecen "Quitar exención (3)" y "Marcar exentos (2)", y cada una cambia solo a sus contactos

### Requirement: Intereses a revertir
En cada ejecución el sistema SHALL revertir todos los intereses de contactos exentos que estén publicados, sin revertir y sin pagos aplicados, sin importar su fecha. Los intereses con pago total o parcial SHALL omitirse e informarse como omitidos.

#### Scenario: Intereses viejos pendientes
- **WHEN** un contacto pasa a exento y tiene intereses sin revertir de hace seis meses y del mes actual
- **THEN** la ejecución revierte todos ellos

#### Scenario: Interés pagado parcialmente
- **WHEN** un interés de un contacto exento tiene un pago aplicado
- **THEN** no se revierte y aparece como omitido con el motivo "tiene pagos aplicados"

#### Scenario: Contacto no exento
- **WHEN** un contacto no exento tiene intereses pendientes
- **THEN** la ejecución no los toca

### Requirement: Forma de la reversión
Cada reversión SHALL ser un asiento publicado en el mismo diario del interés, por el mismo importe, vinculado al interés original y conciliado con él, de modo que el interés quede sin saldo pendiente y el saldo de la cuenta baje por ese importe.

#### Scenario: Reversión aplicada
- **WHEN** se revierte un interés de $1.500
- **THEN** existe una reversión de $1.500 en el diario de intereses vinculada al interés, ambos quedan conciliados y el resumen de cuenta los muestra como par anulado

### Requirement: Idempotencia
Repetir una ejecución, correr dos a la vez o reintentar tras un corte SHALL no generar más de una reversión por interés. Si una reversión ya existe en Odoo, el sistema SHALL reconocerla y no crear otra.

#### Scenario: Dos ejecuciones simultáneas
- **WHEN** la tarea programada y una ejecución manual arrancan al mismo tiempo
- **THEN** solo una procesa los intereses y la otra informa que ya hay una ejecución en curso

#### Scenario: Respuesta perdida
- **WHEN** Odoo creó la reversión pero la app no recibió la respuesta
- **THEN** la siguiente ejecución encuentra la reversión existente, completa la conciliación si falta y no crea otra

### Requirement: Ejecución programada
El sistema SHALL ejecutar la reversión automáticamente todos los días a las 03:00 hora de Argentina cuando la ejecución programada esté habilitada en el entorno. Si la escritura en Odoo de Contactos está deshabilitada, la ejecución SHALL registrarse como no realizada con ese motivo.

#### Scenario: Corrida diaria
- **WHEN** son las 03:00 en Argentina y la ejecución programada está habilitada
- **THEN** se ejecuta la reversión y queda registrada con origen "automática"

#### Scenario: Escritura deshabilitada
- **WHEN** la tarea corre con la escritura en Odoo deshabilitada
- **THEN** no escribe en Odoo y registra la ejecución como no realizada indicando el motivo

### Requirement: Vista previa y ejecución manual
En la pestaña de reversión, `ADMIN` y `MANAGER` SHALL ver los intereses que se revertirían (contacto, comprobante, fecha, importe) con su total y los que se omitirían con su motivo, y SHALL poder ejecutar la reversión en el momento con confirmación. "Revertir ahora" SHALL estar deshabilitado si no hay intereses para revertir. El resultado SHALL informarse con una notificación.

#### Scenario: Ejecutar desde la vista previa
- **WHEN** el usuario abre la vista previa y confirma "Revertir ahora"
- **THEN** se revierten los intereses listados y se registra la ejecución con origen "manual" y su usuario

#### Scenario: Otro rol llama a la API
- **WHEN** un usuario que no es `ADMIN` ni `MANAGER` llama a la vista previa o a la ejecución
- **THEN** el sistema responde 403

### Requirement: Registro de ejecuciones
Cada ejecución SHALL registrarse con origen (automática o manual), usuario si es manual, inicio, fin, estado, cantidad revertida e importe total, intereses omitidos con motivo y errores por interés. Un error en un interés SHALL no detener el resto. La pestaña de reversión SHALL mostrar las últimas ejecuciones y su detalle.

#### Scenario: Error en un interés
- **WHEN** Odoo rechaza la reversión de un interés dentro de una ejecución con diez
- **THEN** los otros nueve se revierten y la ejecución queda registrada con un error en ese interés
