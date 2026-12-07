# Spec Delta

## Purpose

Dar de alta clientes consultando Veraz y Odoo con el documento, avisando temprano si no califican para cuenta corriente y creando el contacto en Odoo con los datos de crédito asignados.

## ADDED Requirements

### Requirement: Búsqueda por documento
El alta SHALL empezar pidiendo un documento y el tipo de alta: **Ocasional** o **Cuenta corriente** (por defecto Cuenta corriente). Si es un CUIT de empresa (prefijo 30, 33 o 34) SHALL consultarse sin sexo; si es CUIL, CUIT de persona o DNI SHALL pedirse el sexo (Masculino o Femenino) en ambos tipos de alta. Un CUIT/CUIL con dígito verificador inválido SHALL rechazarse antes de consultar.

#### Scenario: Empresa
- **WHEN** se ingresa "30-71234567-1"
- **THEN** no se pide sexo y el alta continúa como empresa

### Requirement: Alta ocasional
El alta de tipo Ocasional NO SHALL consultar Veraz ni registrar una consulta. SHALL buscar el documento en Odoo igual que la cuenta corriente (duplicados, "ya tiene cuenta" y "lista negra" se informan igual) y crear o actualizar el contacto con límite 1 y la etiqueta sin cuenta configurada, sin score. Los datos cargados NO SHALL compararse contra Veraz.

#### Scenario: Ocasional con documento nuevo
- **WHEN** se elige Ocasional, se busca un documento que no existe en Odoo y se crea el contacto
- **THEN** se crea con límite 1 y la etiqueta sin cuenta, sin score, y no queda registrada ninguna consulta a Veraz

#### Scenario: Cambio de tipo después de buscar
- **WHEN** se buscó como Ocasional y luego se elige Cuenta corriente
- **THEN** se consulta Veraz y la ficha en vivo pasa a mostrar score, reglas y límite

### Requirement: Pantalla única
El alta SHALL ser una sola pantalla a todo el ancho, sin pasos: dos tarjetas de tipo bajo el título (Cuenta corriente / Ocasional), formulario con búsqueda y secciones "Contacto" y "Domicilio", y barra al pie con "Cancelar" y "Crear contacto", con la ficha de Odoo y Veraz a la derecha. En móvil SHALL apilarse.

#### Scenario: Dígito verificador inválido
- **WHEN** se ingresa un CUIT con dígito verificador incorrecto
- **THEN** se muestra "El CUIT no es válido" y no se consulta Veraz

### Requirement: Ficha de Odoo y Veraz
La ficha SHALL mostrar arriba un veredicto de una línea sobre qué pasa con el alta y debajo dos bloques separados: "Odoo" (contacto, duplicados, lista negra, deuda) y "Veraz" (identidad, score con tramo, condiciones, fecha e informe). El límite SHALL aparecer solo en el veredicto. Antes de buscar el bloque Veraz muestra solo sus títulos con "—"; en ocasional muestra "No se consulta en el alta ocasional."

#### Scenario: Ficha en vivo
- **WHEN** Veraz devuelve score 712 sin condiciones fallidas
- **THEN** el veredicto dice "Se crea con cuenta corriente" con límite $600.000 y el bloque Veraz muestra el nombre, el documento, "712" y cada regla cumplida, mientras el formulario sigue editable a su lado

#### Scenario: Ya tiene cuenta
- **WHEN** el contacto existe en Odoo con límite $6.000.000 y Veraz no responde
- **THEN** el veredicto dice "Ya tiene cuenta corriente" con "Límite actual $6.000.000", el bloque Odoo muestra el contacto y el bloque Veraz indica que no respondió sin ofrecer crear sin cuenta

#### Scenario: Antes de buscar
- **WHEN** todavía no se buscó
- **THEN** la ficha muestra los títulos de los bloques Odoo y Veraz con "—" y no muestra veredicto

#### Scenario: Ocasional
- **WHEN** se busca con la tarjeta Ocasional elegida
- **THEN** el veredicto dice "Se crea como ocasional" con límite 1, el bloque Odoo muestra el estado del contacto y el bloque Veraz dice "No se consulta en el alta ocasional."

### Requirement: Contacto existente en Odoo
La búsqueda SHALL buscar el documento en Odoo como CUIT y como DNI. Si hay más de un contacto, SHALL listarlos para elegir uno y advertir que hay duplicados.

#### Scenario: Duplicados
- **WHEN** el documento coincide con dos contactos de Odoo
- **THEN** se listan ambos con un aviso de duplicado y el usuario elige con cuál seguir

### Requirement: Resultado según el caso
El resultado SHALL mostrar Veraz y Odoo y distinguir los casos: contacto nuevo, existe sin cuenta corriente (límite 0 o 1), ya tiene cuenta corriente (límite mayor a 1 o etiqueta "Afectados"), lista negra y Veraz sin datos. "Ya tiene cuenta" y "lista negra" no SHALL permitir abrir cuenta desde el alta; solo un admin cambia límite o etiqueta desde la ficha.

#### Scenario: Ya tiene cuenta
- **WHEN** el contacto existe con límite 600.000
- **THEN** el resultado informa que ya tiene cuenta y ofrece ir a la ficha, sin continuar el alta

#### Scenario: Lista negra
- **WHEN** el contacto tiene la etiqueta de lista negra
- **THEN** el resultado indica que no se le puede abrir cuenta, sin importar el score

### Requirement: Resumen claro de Veraz
El resultado SHALL mostrar el score destacado con su tramo y el límite que le correspondería, y el estado de cada condición (BCRA, cheques rechazados, juicios, edad, lista negra) como cumple / no cumple.

#### Scenario: Score en tramo medio
- **WHEN** Veraz devuelve score 712 sin condiciones fallidas
- **THEN** se muestra "712", el tramo 650–799 y el límite $600.000

### Requirement: Aviso temprano de no calificación
Si el score cae en el tramo de límite 0, falla una condición bloqueante, el contacto tiene deuda con límite 1, o está en lista negra, la ficha en vivo SHALL avisar, apenas termina la búsqueda, que no se le abrirá cuenta corriente, con el motivo escrito como frase ("Motivo: …"). No hay casilla para confirmar: "Crear contacto" sigue habilitado y el modal de confirmación explica que se crea sin cuenta corriente.

#### Scenario: Score bajo y contacto nuevo
- **WHEN** Veraz devuelve score 430 y el documento no existe en Odoo
- **THEN** el veredicto dice "No califica para cuenta corriente" y "Motivo: Score 430 (mínimo 500)."

#### Scenario: Sin cuenta pero con deuda
- **WHEN** el contacto existe con límite 1 y saldo pendiente mayor a 0
- **THEN** el aviso indica que debe saldar la deuda antes de abrir la cuenta

### Requirement: Veraz no disponible
Si Veraz no responde o devuelve error, el alta SHALL permitir crear el contacto sin cuenta corriente y sin score, indicando que se puede volver a consultar más tarde.

#### Scenario: Timeout
- **WHEN** la consulta a Veraz no responde a tiempo
- **THEN** el veredicto dice "Veraz no está disponible" y el alta se puede crear sin cuenta corriente

### Requirement: Registro y reutilización de consultas
Cada consulta a Veraz SHALL registrarse con documento, sexo, usuario, fecha, resultado e informe, aunque el alta se abandone. Si existe una consulta exitosa del mismo documento más nueva que la validez configurada, SHALL reutilizarse sin consultar de nuevo, indicando la fecha.

#### Scenario: Consulta reciente
- **WHEN** se busca un documento consultado hace 10 días con validez de 30
- **THEN** se usa el informe guardado y se muestra "Informe del dd/mm/aaaa"

### Requirement: Carga de datos
La carga SHALL prellenar desde Veraz (solo en cuenta corriente) nombre, documento, fecha de nacimiento y condición frente al IVA, y pedir un teléfono, un email opcional y un domicilio. Si el nombre de Odoo difiere del de Veraz SHALL mostrar ambos para elegir.

#### Scenario: Nombre distinto
- **WHEN** el contacto existe en Odoo como "PEREZ MARIA" y Veraz informa "PEREZ MARIA LAURA"
- **THEN** se muestran ambos nombres para elegir

### Requirement: Teléfono argentino
El teléfono SHALL normalizarse quitando lo que no sea dígito, el prefijo 54, el 9 de celulares, el 0 inicial y el 15 tras la característica (solo si así quedan 10 dígitos), y SHALL tener 10 dígitos. Si no, el campo muestra un error y no se permite crear el contacto, en ambos tipos de alta.

#### Scenario: Teléfono con 15
- **WHEN** se ingresa "03482 15 412345"
- **THEN** se normaliza a "3482412345" y es válido

#### Scenario: Teléfono corto
- **WHEN** se ingresa "412345" y se sale del campo
- **THEN** el campo muestra "Debe tener 10 dígitos: característica y número" y "Crear contacto" no avanza

### Requirement: Coincidencia con Veraz
Solo en cuenta corriente, al salir del campo, el teléfono (si es válido) y el domicilio SHALL compararse con Veraz: si coincide, el label y el borde se marcan en verde con ✓; si no, debajo del campo se muestra en ámbar "No coincide con Veraz", sin bloquear. La pantalla NO SHALL mostrar teléfonos ni domicilios de Veraz.

#### Scenario: Teléfono coincide
- **WHEN** en cuenta corriente se carga un teléfono que Veraz informa y se sale del campo
- **THEN** el label y el borde del campo se marcan en verde con ✓

#### Scenario: Domicilio distinto
- **WHEN** en cuenta corriente el domicilio cargado no coincide con ninguno de Veraz
- **THEN** debajo del campo se muestra "No coincide con Veraz", sin mostrar el domicilio de Veraz, y se permite crear

#### Scenario: Ocasional sin comparación
- **WHEN** en un alta ocasional se carga cualquier domicilio y un teléfono válido
- **THEN** no se muestra ninguna marca de coincidencia

### Requirement: Creación en Odoo
Al confirmar, el sistema SHALL volver a buscar el documento en Odoo y, si no existe, crear el contacto (o actualizar el existente elegido) con sus datos, límite y etiqueta según las reglas de crédito, tolerancia, plazo de pago, score y fecha de Veraz, y adjuntar el PDF del informe. El alta SHALL ser reintentable sin duplicar el contacto ni el adjunto.

#### Scenario: Otro usuario lo creó antes
- **WHEN** al confirmar el documento ya existe en Odoo creado por otro usuario
- **THEN** no se crea un duplicado y se informa con un enlace a la ficha

#### Scenario: Falla al adjuntar el PDF
- **WHEN** el contacto se creó pero falló el adjunto
- **THEN** el alta queda pendiente y al reintentar solo adjunta el PDF, sin crear otro contacto

#### Scenario: Alta completa
- **WHEN** el alta termina
- **THEN** se muestra una notificación verde y se navega a la ficha del contacto

### Requirement: Firma del empleado
Al apretar "Crear contacto" SHALL abrirse un modal "Confirmar alta" que resume qué se va a crear (con cuenta y su límite, ocasional, o sin cuenta con el motivo, el límite 1 y la etiqueta) y pide la contraseña del usuario logueado antes de escribir en Odoo. El firmante SHALL ser el usuario de la sesión y SHALL registrarse en el alta y como autor del evento "Alta" del historial del contacto.

#### Scenario: Firma correcta
- **WHEN** el usuario logueado ingresa su contraseña y confirma
- **THEN** se crea o actualiza el contacto en Odoo y el historial muestra a ese usuario como quien lo dio de alta

#### Scenario: Firma incorrecta
- **WHEN** la contraseña no coincide con la del usuario logueado
- **THEN** no se registra el alta ni se escribe en Odoo y el modal informa "Contraseña incorrecta"

#### Scenario: Reintento tras falla
- **WHEN** un alta firmada falló a mitad de camino y se reintenta
- **THEN** no se vuelve a pedir la firma y el firmante sigue siendo el original
