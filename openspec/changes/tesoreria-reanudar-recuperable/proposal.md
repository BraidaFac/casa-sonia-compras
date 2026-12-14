# Proposal

## Why

Una operación que queda en "Requiere atención" hoy solo tiene una salida: **Reanudar**. Si el fallo vino de un registro que quedó mal creado en Odoo, o de algo que el usuario cambió en Odoo después, Reanudar falla siempre igual y la operación queda trabada para siempre, sin forma de cerrarla desde la app.

Caso real (TES-30, producción, 10/12/2026): Pago a proveedor con 4 medios. El diario "Vale - Mercado Pago" no tenía cuentas pendientes (outstanding) en su método de pago. El paso 8 (línea de extracto y conciliación del pago del Vale) creó la línea `TES-30-7` pero no la pudo conciliar. El usuario corrigió el diario, pero cada Reanudar reusaba esa misma línea mal creada (búsqueda por referencia) y volvía a fallar. Después de 6 intentos borró en Odoo todos los registros de la operación y la rehízo como TES-31 y TES-32. Los 5 intentos siguientes fallaron con "El pago no existe en Odoo", y la operación sigue en Requiere atención sin salida.

## What Changes

- **Prevención en la revalidación**: antes de escribir en Odoo, el servidor verifica que el método de pago de cada diario usado por un pago tenga cuenta pendiente configurada. Si no la tiene, la operación vuelve a borrador avisando qué diario hay que configurar en Odoo, sin escribir nada.
- **Reanudar recuperable**: al reintentar un paso que crea una línea de extracto, si ya existe una línea con la referencia del paso pero quedó **sin conciliar**, se borra y se crea de nuevo con la configuración actual, en vez de reusarla. Una línea conciliada se sigue reusando como hoy.
- **Mensaje claro cuando falta un registro ya hecho**: si un paso falla porque el registro de un paso anterior ya no está en Odoo, el mensaje lo dice y sugiere las salidas manuales en lugar de "Reanudá".
- **Resolver a mano** (nueva acción en Requiere atención): el usuario indica un motivo obligatorio. El paso fallido y los pendientes quedan "Resueltos a mano", la operación pasa a Completada (o Pendiente de débito) y el historial registra quién lo hizo y por qué. La app no escribe nada en Odoo.
- **Marcar como anulada desde Requiere atención**: la acción que hoy existe solo para operaciones confirmadas cuyos registros se borraron en Odoo se habilita también en Requiere atención, con la misma regla: solo si el servidor verifica que no queda ningún registro vivo de la operación en Odoo, incluidos los que haya dejado el paso fallido.

### Roles

Los mismos que Tesorería: `TESORERO` y `ADMIN`. No hay rutas de página ni ítems de menú nuevos. Se agrega una ruta API (`POST /api/tesoreria/operaciones/[id]/resolver-a-mano`) protegida con `withAuth` y `ROLES_TESORERIA`, dentro de `/api/tesoreria/*`, que `proxy.ts` ya cubre.

### Modelos de Odoo

- **Lee**: `account.payment.method.line` (`payment_account_id`, en la revalidación), `account.bank.statement.line`, `account.payment`, `account.move` (por id y por referencia, para Marcar como anulada).
- **Escribe**: `account.bank.statement.line` (`unlink` de la línea propia sin conciliar, al reanudar). Resolver a mano y Marcar como anulada no escriben en Odoo.

### Fuera de alcance

- Recrear automáticamente pagos o asientos de pasos ya OK que se borraron en Odoo. Para eso están Resolver a mano y Marcar como anulada.
- Descartar o "saltear" un paso puntual y seguir ejecutando los siguientes.
- Volver a borrador una operación que ya escribió en Odoo.
- Revertir en Odoo lo que el usuario haya cargado a mano: Anular una operación resuelta a mano revierte solo los registros que creó la app.
- Ordenar los datos de TES-30 en producción: se resuelve con las acciones nuevas una vez desplegadas.

## Capabilities

### New Capabilities
- `tesoreria-recuperacion`: cómo sale una operación de "Requiere atención": prevención de la configuración de diarios en la revalidación, Reanudar que rehace la línea de extracto sin conciliar, mensajes de registros faltantes, Resolver a mano y Marcar como anulada desde Requiere atención.

### Modified Capabilities
<!-- Ninguna: tesoreria-operaciones y tesoreria-vista-general todavía viven en el cambio `tesoreria` (sin archivar); el agregado se especifica acá. -->

## Impact

- `src/lib/tesoreriaPasos.ts`: `revalidar` (cuenta pendiente de los métodos de pago), `crearLinea` (borrar y recrear la línea sin conciliar), mensajes de registro faltante.
- `src/lib/tesoreriaMotor.ts`: nueva función `resolverAMano`; mensaje de usuario para registros faltantes.
- `src/app/api/tesoreria/operaciones/[id]/resolver-a-mano/route.ts` (nueva) y `marcar-anulada/route.ts` (acepta Requiere atención y verifica también por referencia).
- `prisma/schema.prisma`: valor `MANUAL` en `TesoreriaPasoEstado` (migración).
- `src/components/tesoreria/DialogoOperacion.tsx`: botones Resolver a mano y Marcar como anulada en Requiere atención, estado "Resuelto a mano" en la tabla de pasos, textos de eventos nuevos.
- `src/hooks/useTesoreria.ts`: tipo del estado de paso.
- `docs/arquitectura.md`: no cambia la matriz de permisos.
