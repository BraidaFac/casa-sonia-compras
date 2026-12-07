# Tasks

## 1. Odoo: lectura y reversión

- [x] 1.1 Script de solo lectura en `scripts/` que muestra un par INTER/RINTER real (diario, `move_type`, fecha, `ref`, `reversed_entry_id`, conciliación de la línea a cobrar) y confirma que existe `x_studio_exento_interes` en `res.partner`; anotar en design.md la fecha y referencia que usa el RINTER manual
- [x] 1.2 En `src/lib/odooContactos.ts`: campo `x_studio_exento_interes` en el listado cacheado y la ficha, y `setExentoInteres(ids, valor)` que devuelve cambiados/omitidos e invalida la caché (la escritura pasa por `oc()`, que falla con error claro sin `CONTACTOS_ODOO_ESCRITURA=1`); verificado: la grilla de exentos lista y filtra contra Odoo en `pnpm dev`
- [x] 1.3 `interesesPendientes(partnerIds)` (diario de intereses resuelto por nombre y cacheado, publicados, sin reversión, estado de la línea a cobrar); verificar con script contra el cliente de muestra
- [ ] 1.4 `revertirInteres(moveId)` con el asistente `account.move.reversal` (`refund_moves`, fallback `reverse_moves`), adopción de reversión existente y conciliación si falta; verificar en dev revirtiendo un interés real: queda conciliado y la ficha lo muestra como anulado

## 2. Exención: alta, ficha y masivo

- [x] 2.1 Prisma: tipo `EXENCION_INTERES` documentado en `ContactoEvento` y modelos `InteresEjecucion`, `InteresReversion` (`moveId` único); `pnpm db:migrate` y `pnpm db:generate`; verificar que la migración aplica en dev
- [ ] 2.2 Alta: el `create` del partner envía `x_studio_exento_interes: false`; verificar con un alta en dev que el contacto queda en falso en Odoo
- [ ] 2.3 `GET/PUT /api/contactos/exentos` y `PUT /api/contactos/[id]/exencion-intereses` (`ADMIN`/`MANAGER`, motivo opcional, un `ContactoEvento` por contacto cambiado, máx. 100 ids); `exentoInteres` en la ficha; hooks y claves en `queryKeys.ts`; verificar 403 con `EMPLEADO` y que un lote mixto informa cambiados/omitidos
- [ ] 2.4 Ficha: indicador "Exento de intereses" para todos y switch con modal de motivo opcional para `ADMIN`/`MANAGER`; evento visible en el historial; verificar en `pnpm dev` y `pnpm estilos:check`
- [ ] 2.5 Permisos de `/contactos/intereses`: regla en `src/proxy.ts` (`ADMIN`/`MANAGER`), pestaña "Intereses" en `PestanasContactos` (Contactos / Intereses / Créditos, formato de Tesorería) solo para esos roles, matriz en `docs/arquitectura.md`; verificar en `pnpm dev` que `EMPLEADO_BASICO` es redirigido y no ve las pestañas
- [ ] 2.6 Página `/contactos/intereses`, pestaña "Exentos": grilla Nombre/Documento/Etiquetas/Exento, buscador por nombre, filtro multi-etiqueta, filtro Exentos/No exentos/Todos, paginado con selector de ítems abajo a la derecha, checkbox por fila y de página, acciones "Marcar exentos"/"Quitar exención" con confirmación y motivo opcional; verificar en `pnpm dev` marcar y quitar en lote y `pnpm estilos:check`

## 3. Reversión

- [ ] 3.1 `src/lib/contactosIntereses.ts`: `previaIntereses()` y `ejecutarReversion(origen, usuarioId?)` con exentos desde Odoo, omitidos con motivo, lock por `InteresEjecucion` `EN_CURSO` (abandonada a los 30 min), un error por interés no corta el resto, registro en `InteresReversion`; verificar en `pnpm dev`: sin escritura queda "no realizada", dos "Revertir ahora" simultáneos → uno responde 409, segunda corrida no revierte nada
- [ ] 3.2 Rutas `GET /api/contactos/intereses/previa`, `POST /api/contactos/intereses/ejecutar` (409 si en curso) y `GET /api/contactos/intereses/ejecuciones`, todas `ADMIN`/`MANAGER`; hooks y claves; verificar 403 con otro rol
- [ ] 3.3 Pestaña "Reversión": vista previa con total y omitidos, "Revertir ahora" con confirmación, historial de ejecuciones con detalle; verificar en `pnpm dev` y `pnpm estilos:check`

## 4. Programación

- [ ] 4.1 `pnpm add croner`; `src/instrumentation.ts` registra el job diario 03:00 `America/Argentina/Buenos_Aires` con `protect`, solo si `NEXT_RUNTIME === "nodejs"` y `CONTACTOS_INTERESES_CRON=1`, con guardia en `globalThis`; verificar en dev con una expresión temporal cada minuto que se registra una ejecución automática, y que con escritura deshabilitada queda "no realizada" con motivo
- [ ] 4.2 Agregar `CONTACTOS_INTERESES_CRON` a `.env.example` y `docker-compose.vps.yml`; documentar la tarea programada y las variables en `docs/arquitectura.md`; verificar `pnpm build` y `pnpm lint`

## 5. Ajustes de UX (feedback 2026-11-15 a 17)

- [x] 5.1 Grilla de exentos ordenable por todas las columnas (orden en servidor); verificado en `pnpm dev`
- [x] 5.2 Acciones según la selección ("Marcar exentos (N)" / "Quitar exención (N)" solo si aplican); verificado
- [x] 5.3 Clic en fila selecciona, ojo abre la ficha; estado en `sessionStorage` al volver; verificado
- [x] 5.4 "Seleccionar los N contactos del filtro" (`GET /api/contactos/exentos?todos=1`); verificado con 4.932
- [x] 5.5 Resultados con `notifications.show` (convención en `CLAUDE.md` y `docs/diseno.md`), también en Créditos
- [x] 5.6 Pestañas Contactos / Intereses / Créditos (`PestanasContactos`, formato de Tesorería) en lugar de botones; verificado

## Workflow follow-up

- Marcar exentos en producción, revisar la vista previa y hacer la primera ejecución manual antes de habilitar `CONTACTOS_INTERESES_CRON=1`.
- Archivar con `/opsx:archive` después del cambio `contactos`.
