# Tasks

> No hay framework de tests: la verificación es `pnpm lint`, `pnpm build`, `pnpm estilos:check` y prueba manual contra la base de dev y el **Odoo de staging** (nunca escribir en el Odoo de producción).

## 1. Modelo de datos

- [x] 1.1 Agregar `MANUAL` a `TesoreriaPasoEstado` en `prisma/schema.prisma`, crear la migración con `pnpm db:migrate` y correr `pnpm db:generate`. Verificar que la migración solo hace el `ALTER` del enum.
- [x] 1.2 Actualizar el tipo de estado de paso en `src/hooks/useTesoreria.ts` y, en `tesoreriaMotor.correr`, saltear también los pasos `MANUAL`. Verificar con `pnpm build`.

## 2. Prevención en la revalidación

- [x] 2.1 En `revalidar` (`src/lib/tesoreriaPasos.ts`), exigir `cuentaId` del método de pago de cada paso `pago`, con un mensaje que nombre el diario. Verificar en staging: con un diario sin cuenta pendiente en su método, confirmar un Pago deja la operación en borrador con ese aviso y sin registros `TES-{id}-*` en Odoo.

## 3. Reanudar recuperable

- [x] 3.1 En `crearLinea`, si la línea encontrada por referencia está sin conciliar, hacer `unlink` y crearla de nuevo; si está conciliada, reusarla. Verificar en staging reproduciendo TES-30: un diario sin cuenta pendiente (saltando 2.1 en esa prueba) hace fallar el paso de conciliación; se configura el diario, se reanuda y la operación queda Completada con una sola línea `TES-{id}-n` conciliada.
- [x] 3.2 Mensajes de registro faltante: pasar el orden del paso de origen a `resultado()` y `moveDePago`, para que el error diga "El pago del paso N ya no está en Odoo…" y sugiera Resolver a mano o Marcar como anulada. Verificar en staging borrando el pago de un paso OK y reanudando: el mensaje del diálogo nombra el paso y las dos salidas.

## 4. Resolver a mano

- [x] 4.1 Extraer en `tesoreriaMotor.ts` la regla del estado final (`PENDIENTE_DEBITO` si hay un pago `own_checks`, si no `COMPLETADA`) y usarla en `correr`. Verificar con `pnpm build` que una operación normal sigue terminando igual.
- [x] 4.2 Implementar `resolverAMano(opId, empleado, motivo)` según design §5: motivo obligatorio, solo fase de ejecución, toma atómica, pasos no OK a `MANUAL`, estado final y evento `resuelta_a_mano` con el motivo. Verificar en dev que con motivo vacío, fuera de Requiere atención o en fase de anulación responde 400/409 sin cambiar nada.
- [x] 4.3 Crear `src/app/api/tesoreria/operaciones/[id]/resolver-a-mano/route.ts` (`withAuth` + `ROLES_TESORERIA`, body `{ motivo }`, errores `{ error }`). Verificar que un `EMPLEADO` recibe 403.

## 5. Marcar como anulada desde Requiere atención

- [x] 5.1 En `marcar-anulada/route.ts`, aceptar `REQUIERE_ATENCION` y sumar la búsqueda de registros vivos por prefijo `=like TES-{id}-%` en líneas de extracto, pagos y asientos (design §6). Verificar en staging: con la línea del paso fallido viva la rechaza; después de borrarla en Odoo la marca Anulada y la grilla la muestra Anulada sin sumar en el TOTAL.

## 6. Interfaz

- [x] 6.1 En `DialogoOperacion.tsx`, en Requiere atención: agregar el botón "Resolver a mano" (solo en fase de ejecución, confirmación en línea con `Textarea` de motivo obligatorio) y el botón "Marcar como anulada". Agregar el estado de paso "Resuelto a mano" en `TablaPasos` y la etiqueta del evento `resuelta_a_mano`. Verificar a mano en dev cada botón y el historial, y correr `pnpm estilos:check` sin pendientes nuevos.
- [x] 6.2 En la confirmación de Anular, cuando haya pasos `MANUAL`, avisar que lo cargado a mano se revierte en Odoo. Verificar en staging anulando una operación resuelta a mano: se revierten solo los pasos OK y el aviso aparece.

## 7. Integración

- [x] 7.1 Correr `pnpm lint` y `pnpm build` sin errores y `npx @fission-ai/openspec validate tesoreria-reanudar-recuperable --strict` en verde.
- [x] 7.2 Recorrer en staging el caso TES-30 de punta a punta: falla el paso del Vale, se reanuda después de configurar el diario y queda Completada. Repetir el caso con Resolver a mano y con Marcar como anulada.

## Workflow follow-up

- Después de desplegar, cerrar TES-30 en producción con "Marcar como anulada" (en Odoo no queda ningún registro suyo).
- Avisar al cliente que faltan registrar en Odoo los $ 1.400.000 del diario 28 de TES-30, y que hay dos diarios con el mismo nombre "Vale - Mercado Pago" (ids 28 y 37).
- Archivar con `/opsx:archive` cuando se archive también el cambio `tesoreria`, del que depende.
