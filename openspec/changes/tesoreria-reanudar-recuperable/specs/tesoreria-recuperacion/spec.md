# Spec Delta

## Purpose

Que una operación de Tesorería que quedó en "Requiere atención" siempre tenga una salida desde la app: evitar las fallas de configuración antes de escribir, que Reanudar se recupere de lo que dejó mal un intento anterior y, cuando no se puede, cerrarla a mano dejando constancia.

## ADDED Requirements

### Requirement: Cuenta pendiente del método de pago
Antes de escribir en Odoo, la revalidación SHALL verificar que el método de pago que usa cada pago de la operación tenga cuenta pendiente (outstanding) configurada en su diario. Si falta, SHALL no escribir nada, devolver la operación a borrador y avisar qué diario hay que configurar en Odoo.

#### Scenario: Diario sin cuentas pendientes
- **WHEN** se confirma un Pago a proveedor con un medio en un diario cuyo método "Pago manual" de salida no tiene cuenta pendiente en Odoo
- **THEN** no se crea ningún registro en Odoo, la operación sigue en borrador y el aviso nombra ese diario y pide configurarle las cuentas pendientes

#### Scenario: Diarios bien configurados
- **WHEN** todos los métodos de pago usados tienen cuenta pendiente
- **THEN** la confirmación sigue como hoy

### Requirement: Reanudar rehace la línea de extracto sin conciliar
Al reanudar un paso que crea una línea de extracto, si ya existe en Odoo una línea con la referencia de ese paso y está sin conciliar, la app SHALL borrarla y crearla de nuevo con la configuración vigente. Si la línea existente está conciliada, SHALL reusarla sin crear otra.

#### Scenario: Línea mal creada en el intento anterior
- **WHEN** el paso 8 creó la línea `TES-30-7` sin poder conciliarla, el usuario corrige el diario en Odoo y reanuda
- **THEN** la línea vieja se borra, se crea una nueva conciliada con el pago y la operación continúa

#### Scenario: Respuesta perdida con línea conciliada
- **WHEN** Odoo creó y concilió la línea pero la respuesta no llegó, y el usuario reanuda
- **THEN** la app reusa esa línea y no crea otra

### Requirement: Aviso de registro faltante
Si un paso falla porque un registro creado por un paso anterior de la misma operación ya no existe en Odoo, el mensaje SHALL decir qué registro falta y sugerir "Resolver a mano" o "Marcar como anulada", en lugar de pedir que se reanude.

#### Scenario: Pago borrado en Odoo
- **WHEN** el usuario borró en Odoo el pago del paso 7 y reanuda la operación
- **THEN** el paso 8 queda con error, y el mensaje dice que el pago del paso 7 ya no está en Odoo y ofrece resolverla a mano o marcarla como anulada

### Requirement: Resolver a mano
`TESORERO` y `ADMIN` SHALL poder resolver a mano una operación en Requiere atención de la fase de ejecución, indicando un motivo obligatorio. El paso fallido y los pendientes SHALL quedar "Resuelto a mano" y la operación Completada (o Pendiente de débito si incluye cheques propios). La app no SHALL escribir nada en Odoo.

#### Scenario: Vale cargado directamente en Odoo
- **WHEN** el usuario carga en Odoo la línea del Vale que faltaba y elige "Resolver a mano" con el motivo "Cargué la línea del Vale en Odoo"
- **THEN** el paso 8 figura "Resuelto a mano", la operación queda Completada y el historial muestra quién la resolvió y el motivo

#### Scenario: Sin motivo
- **WHEN** el usuario intenta resolver a mano sin escribir un motivo
- **THEN** la app no lo permite y pide el motivo

#### Scenario: Durante una anulación
- **WHEN** la operación quedó en Requiere atención mientras se anulaba
- **THEN** "Resolver a mano" no está disponible; solo Reanudar

### Requirement: Anular una operación resuelta a mano
Anular una operación resuelta a mano SHALL revertir solo los registros que creó la app. Los pasos resueltos a mano no SHALL revertirse y la confirmación de la anulación SHALL avisar que lo cargado a mano en Odoo hay que revertirlo en Odoo.

#### Scenario: Anular después de resolver a mano
- **WHEN** se anula una operación con el paso 8 resuelto a mano
- **THEN** se revierten los pasos 1 a 7 y el aviso de confirmación recuerda revertir en Odoo lo cargado a mano

### Requirement: Marcar como anulada desde Requiere atención
En Requiere atención SHALL ofrecerse "Marcar como anulada". El servidor SHALL aceptarla solo si no queda en Odoo ningún registro vivo de la operación: ni los de pasos OK ni los que haya dejado un paso fallido con la referencia de la operación. Si queda alguno, SHALL rechazarla diciendo que hay registros en Odoo.

#### Scenario: Todo borrado en Odoo
- **WHEN** el usuario borró en Odoo todos los registros de TES-30 y elige "Marcar como anulada"
- **THEN** la operación queda Anulada, no suma en el TOTAL y el historial lo registra

#### Scenario: Queda un registro
- **WHEN** queda en Odoo la línea de extracto que dejó el paso fallido
- **THEN** la app no la marca como anulada y avisa que todavía hay registros de la operación en Odoo
