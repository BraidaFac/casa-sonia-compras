# Spec Delta

## Purpose

Definir cómo se calcula el límite de cuenta corriente a partir de Veraz y de la situación en Odoo, quién puede cambiarlo y qué parámetros se configuran.

## ADDED Requirements

### Requirement: Límite por tramo de score
El límite inicial SHALL salir de la tabla de tramos configurada. Valores por defecto: 1–499 → $0; 500–649 → $300.000; 650–799 → $600.000; 800–899 → $1.200.000; 900–999 → $2.000.000.

#### Scenario: Score 850
- **WHEN** una persona sin condiciones fallidas tiene score 850
- **THEN** el límite asignado es $1.200.000

### Requirement: Tope por edad
Para personas menores de 22 años o sin fecha de nacimiento en Veraz, el límite SHALL limitarse al tope configurado (por defecto $300.000). La regla no SHALL aplicarse a empresas.

#### Scenario: Persona de 20 años con score alto
- **WHEN** una persona de 20 años tiene score 920
- **THEN** el límite asignado es $300.000 y se indica "Tope por edad"

#### Scenario: Edad desconocida
- **WHEN** Veraz no informa fecha de nacimiento
- **THEN** se aplica el tope por edad y se avisa que la edad es desconocida

### Requirement: Condiciones bloqueantes
Cada condición habilitada en la configuración (situación BCRA 2 o peor, cheques rechazados, juicios) SHALL evaluarse dentro de su ventana de meses configurada (por defecto 24, 12 y 60). Si alguna falla, el contacto no califica.

#### Scenario: Cheque rechazado reciente
- **WHEN** Veraz informa un cheque rechazado hace 5 meses y la ventana es 12
- **THEN** el contacto no califica y el motivo dice "Cheque rechazado en los últimos 12 meses"

#### Scenario: Condición deshabilitada
- **WHEN** la condición "juicios" está deshabilitada y Veraz informa un juicio
- **THEN** el juicio se muestra como dato pero no impide calificar

### Requirement: Lista negra y deuda previa
La etiqueta de lista negra SHALL impedir abrir cuenta corriente sin importar el score. Un contacto con límite 1 y saldo pendiente mayor a 0 no SHALL calificar hasta que su saldo sea 0.

#### Scenario: Lista negra con score 950
- **WHEN** un contacto en lista negra tiene score 950
- **THEN** no califica y el motivo es "Lista negra"

### Requirement: Resultado de la evaluación
La evaluación SHALL listar cada regla con su resultado. Si califica, SHALL asignar el límite calculado, la etiqueta de cuenta configurada, la tolerancia y el plazo de pago configurados. Si no califica y el usuario confirma crear el contacto, SHALL asignar límite 1 y la etiqueta "1: Ocasional - Sin Cuenta", guardando igual el score.

#### Scenario: No califica y se crea igual
- **WHEN** el contacto no califica y el usuario elige "Crear solo el contacto"
- **THEN** se crea con límite 1, etiqueta "1: Ocasional - Sin Cuenta" y el score de Veraz

### Requirement: Límite inmodificable salvo admin
Fuera del cálculo automático del alta, el límite y las etiquetas de un contacto SHALL modificarse solo por un `ADMIN`, desde la ficha, indicando un motivo obligatorio. Cada cambio SHALL registrarse con usuario, fecha, valores anterior y nuevo, y motivo, y SHALL verse en el historial de la ficha. El admin SHALL poder cambiarlos aunque el contacto tenga deuda.

#### Scenario: Encargado intenta cambiar el límite
- **WHEN** un `EMPLEADO` abre una ficha
- **THEN** no ve "Modificar límite" y la API responde 403 si lo intenta

#### Scenario: Admin cambia límite
- **WHEN** un `ADMIN` cambia el límite de 300.000 a 500.000 con motivo "Cliente histórico"
- **THEN** Odoo queda con 500.000 y el historial muestra el cambio con su motivo

### Requirement: Reconsulta de un cliente con cuenta
Volver a consultar Veraz para un contacto que ya tiene cuenta SHALL actualizar el score y la fecha pero no el límite, y SHALL avisar al admin si el nuevo cálculo da un límite distinto.

#### Scenario: Score bajó
- **WHEN** un cliente con límite 600.000 obtiene un score que daría 300.000
- **THEN** el límite sigue en 600.000 y la ficha muestra un aviso para el admin con el límite sugerido

### Requirement: Configuración de crédito
La configuración de Contactos SHALL ser editable solo por `ADMIN` e incluir: tramos de score y límites, tope por edad y edad mínima, condiciones habilitadas y sus ventanas en meses, días de tolerancia (por defecto 20), días de validez de una consulta a Veraz (por defecto 30), etiqueta de cuenta abierta, etiqueta sin cuenta, etiqueta de lista negra y plazo de pago.

#### Scenario: Cambiar tolerancia
- **WHEN** un admin cambia la tolerancia a 30 días
- **THEN** las altas siguientes asignan 30 días de tolerancia y las existentes no cambian

#### Scenario: Tramos inválidos
- **WHEN** un admin guarda tramos que se superponen o dejan huecos entre 1 y 999
- **THEN** la configuración no se guarda y se indica el error
