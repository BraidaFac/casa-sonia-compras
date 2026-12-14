# Design

## Context

Ver proposal.md (Why) y specs/tesoreria-recuperacion/spec.md (requisitos).

Estado actual relevante:
- `tesoreriaMotor.correr` ejecuta los pasos de una fase; un paso fallido deja la operación en `REQUIERE_ATENCION`. `reanudar` es la única transición de salida.
- Cada ejecutor de `tesoreriaPasos.ts` es "buscar por referencia o crear". `crearLinea` reusa cualquier línea con `move_id.ref = TES-{op}-{orden}`, sin mirar si quedó conciliada.
- `revalidar` ya llama a `metodosPago`, que devuelve `cuentaId` (`payment_account_id`), pero solo verifica que el método exista.
- `marcar-anulada/route.ts` existe para `COMPLETADA`/`PENDIENTE_DEBITO` y verifica por id los registros de los pasos OK.
- `TesoreriaPasoEstado`: `PENDIENTE | EN_CURSO | OK | ERROR`.

## Goals / Non-Goals

**Goals:**
- Ninguna operación queda sin salida en Requiere atención.
- Reanudar se recupera solo del caso que sí puede rehacer con seguridad: una línea de extracto propia sin conciliar.

**Non-Goals:**
- Reconstruir pagos o asientos de pasos OK borrados en Odoo.
- Tocar en Odoo registros que no tengan la referencia de la operación.

## Decisions

### 1. Validar la cuenta pendiente en `revalidar`, usando la consulta que ya existe
Por cada paso `pago`, además de que exista el método (`code` + `payment_type` en el diario), se exige `cuentaId` no nulo. El mensaje nombra el diario: "El diario X no tiene cuentas pendientes en su método de pago: configuralas en Odoo".
- *Alternativa*: validarlo al guardar la configuración de diarios de Tesorería. Se descarta porque la configuración de Odoo puede cambiar después; la revalidación corre en cada confirmación y ya consulta esos métodos.

### 2. `crearLinea` borra y recrea solo la línea propia sin conciliar
Al encontrar una línea existente por referencia, se lee `is_reconciled`. Si es `true` se reusa como hoy. Si es `false` se hace `unlink` y se crea de nuevo. Aplica a los pasos `linea` y `conciliar_pago`, incluida la rama de cheque propio, que comparten `crearLinea`.
- La búsqueda es por la referencia exacta del paso, así que nunca toca líneas ajenas.
- `unlink` es una escritura y queda registrada por `registrarEscrituras` (`reg.hubo`), así que no altera la regla de "volver a borrador".
- *Alternativa*: reconciliar de nuevo la línea existente cambiando su contrapartida. Se descarta: editar una línea de extracto ya creada es más frágil en Odoo 19 que recrearla, y la línea sin conciliar no tiene nada que conservar.

### 3. Errores de registro faltante con número de paso y salida sugerida
Hoy `resultado()` lanza "Falta un paso anterior" y `moveDePago` lanza "El pago no existe en Odoo", sin contexto. Se pasa el orden del paso de origen a esas consultas y el mensaje queda: "El pago del paso N ya no está en Odoo. Si lo borraste a propósito, usá Resolver a mano o Marcar como anulada". `mensajeUsuario` no agrega "Reanudá" para estos errores (`ambiguo: false`, ya es así).

### 4. Nuevo estado de paso `MANUAL` en lugar de reusar `OK` con `odooId` nulo
- La tabla de pasos muestra "Resuelto a mano" sin inferirlo.
- `anular`, `bloqueoAnulacion`, `pasosAnulacion` y el chequeo "No está en Odoo" filtran por `estado: "OK"`, así que excluyen los pasos manuales sin cambios: Anular revierte solo lo que creó la app.
- `correr` saltea `OK`; también debe saltear `MANUAL`, aunque en la práctica una operación resuelta a mano no vuelve a correr.
- Costo: una migración que agrega un valor al enum. Es aditiva.
- *Alternativa*: `OK` con `odooId` nulo y solo el evento. Se descarta porque mezcla "lo hizo la app" con "lo hizo el usuario" en la tabla de pasos y en futuras consultas.

### 5. `resolverAMano` en el motor, con toma atómica
`resolverAMano(opId, empleado, motivo)`:
1. Exige motivo no vacío, estado `REQUIERE_ATENCION` y que no haya pasos de fase `ANULACION`.
2. Hace `updateMany` condicionado a `estado: "REQUIERE_ATENCION"`, para que dos clics o Reanudar y Resolver al mismo tiempo no pisen el estado.
3. Pasa a `MANUAL` los pasos de ejecución que no están `OK`.
4. Deja el estado final con la misma regla que `correr`: `PENDIENTE_DEBITO` si hay un pago `own_checks`, si no `COMPLETADA`. Esa regla se extrae a una función compartida.
5. Registra el evento `resuelta_a_mano` con el motivo en `detalle`.

La ruta `POST /api/tesoreria/operaciones/[id]/resolver-a-mano` recibe `{ motivo }`, con `withAuth` y `ROLES_TESORERIA`, y responde con `respuestaMotor`, igual que `reanudar`.

### 6. `marcar-anulada` acepta Requiere atención y busca también por prefijo de referencia
- Estados aceptados: `COMPLETADA`, `PENDIENTE_DEBITO` y `REQUIERE_ATENCION`.
- Además del chequeo por id de los pasos OK, busca registros vivos con referencia `=like TES-{id}-%` en `account.bank.statement.line` (`move_id.ref`), `account.payment` (`payment_reference`, sin cancelados) y `account.move` (`ref` o `payment_reference`, sin cancelados). Así detecta también lo que dejó un paso fallido.
- `=like` con el prefijo `TES-30-` no matchea `TES-300-…`.

### 7. UI en `DialogoOperacion`
En Requiere atención, junto a Reanudar:
- "Resolver a mano", solo en fase de ejecución. Abre una confirmación en línea, como la de Anular, con un `Textarea` de motivo obligatorio.
- "Marcar como anulada", que reusa `correr("marcar-anulada")`.

Se agregan las etiquetas de evento `resuelta_a_mano` y el estado de paso `MANUAL` ("Resuelto a mano"). El aviso de confirmación de Anular menciona los pasos resueltos a mano cuando los hay. El feedback de estas acciones sigue el mecanismo actual del diálogo.

## Risks / Trade-offs

- [Resolver a mano puede tapar un pago que en realidad no se cargó] → Motivo obligatorio, evento con usuario y motivo, solo `TESORERO`/`ADMIN`, y la tabla de pasos muestra qué pasos se resolvieron a mano.
- [`unlink` de una línea que el contador estaba usando] → Solo se borra una línea con la referencia exacta del paso y sin conciliar. Una línea sin conciliar no tiene asientos dependientes que romper.
- [Un pago creado y confirmado sin cuenta pendiente antes de este cambio] → La prevención evita casos nuevos. Para los existentes queda Resolver a mano o Anular.

## Migration Plan

1. Migración Prisma: `ALTER` del enum `TesoreriaPasoEstado` agregando `MANUAL`. Es aditiva y no toca filas.
2. Desplegar.
3. TES-30: como en Odoo no queda ningún registro suyo, "Marcar como anulada" la cierra.
4. Rollback: revertir el código. El valor `MANUAL` del enum puede quedar; si se quiere quitar, antes hay que pasar a `OK` los pasos que lo usen.
