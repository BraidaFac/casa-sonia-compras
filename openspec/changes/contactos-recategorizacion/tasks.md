# Tasks

## 1. Selección compartida

- [x] 1.1 `odooContactos.ts`: `ultimaFactura` en `ContactoFila` con una lectura agrupada de `account.move` (`out_invoice`, `posted`, `invoice_date:max` por `commercial_partner_id`); verificar con un script de solo lectura en `scripts/` que un cliente conocido muestra la fecha de su última factura y uno sin facturas da `null`
- [x] 1.2 `GET /api/contactos/seleccion` (filtros `q`, `etiquetas`, `exento`, `saldo`, orden, paginado, `todos=1`; filas con `deuda` y `ultimaFactura`; sin proveedores; `ADMIN`/`MANAGER`), quitar el `GET` de `/api/contactos/exentos`, hook `useSeleccionContactos` y su clave en `queryKeys.ts`; verificar 403 con `EMPLEADO` y que `saldo=con` solo trae deuda mayor a cero
- [x] 1.3 Extraer `src/components/contactos/SeleccionContactos.tsx` de la pestaña Exentos (props `storageKey`, `filtros`, `columnas`, `acciones`) y usarlo en Intereses; verificar en `pnpm dev` que Exentos sigue igual: buscar, filtrar, ordenar, paginar, seleccionar todo el filtro, marcar y quitar exención; `pnpm estilos:check`

## 2. Recategorización manual

- [ ] 2.1 `setEtiquetas` en `odooContactos.ts` y `recategorizar()` en `src/lib/contactosRecategorizacion.ts` (conjunto final, omitidos, `ContactoEvento` `ETIQUETAS` con nombres y motivo); `PUT /api/contactos/recategorizar` (máx. 100, al menos una etiqueta, `ADMIN`/`MANAGER`); verificar en dev contra Odoo: reemplazar deja solo las elegidas, agregar las suma, un cliente que ya está así se omite, y sin `CONTACTOS_ODOO_ESCRITURA=1` responde error sin escribir
- [ ] 2.2 Página `/contactos/recategorizacion` con pestañas "Clientes" y "Automática"; "Clientes" con `SeleccionContactos` (filtro de saldo, columnas Saldo y Última factura) y `ModalRecategorizar` (`MultiSelect` buscable, switch "Remover etiquetas actuales" activo por defecto, motivo, lotes de 100, `notifications.show`); verificar en `pnpm dev` un lote mixto y el evento en el historial de la ficha; `pnpm estilos:check`
- [x] 2.3 Permisos: regla en `src/proxy.ts` (`ADMIN`/`MANAGER`), pestaña "Recategorización" en `PestanasContactos`, matriz en `docs/arquitectura.md`; verificar que `EMPLEADO_BASICO` es redirigido y no ve la pestaña

## 3. Recategorización automática

- [x] 3.1 `recategorizacion: { etiquetaId }` en `ReglasCredito` con valor por defecto `null`, y sección "Recategorización automática" en `ConfigContactos`; verificar en `pnpm dev` que un `ADMIN` la guarda y se conserva al recargar
- [x] 3.2 Prisma `RecategorizacionEjecucion`; `pnpm db:migrate` y `pnpm db:generate`; verificar que la migración aplica en dev
- [ ] 3.3 `previaRecategorizacion()` y `ejecutarRecategorizacion(origen, usuarioId?)` (corte a un año en hora Argentina, listado forzado, lock con abandono a 30 min, escritura por cliente, detalle con etiquetas anteriores, `NO_REALIZADA` sin etiqueta o sin escritura); rutas `previa`, `ejecutar` (409 en curso) y `ejecuciones`; verificar en dev: sin etiqueta queda no realizada, dos "Recategorizar ahora" seguidos → uno 409, segunda corrida omite a los ya recategorizados
- [x] 3.4 Pestaña "Automática": etiqueta configurada o aviso con enlace a Configuración, previa, "Recategorizar ahora" con confirmación, ejecuciones con detalle; verificar en `pnpm dev` y `pnpm estilos:check`
- [ ] 3.5 Job en `src/instrumentation.ts` (`CONTACTOS_RECATEGORIZACION_CRON`, `CONTACTOS_RECATEGORIZACION_CRON_EXPR` con `0 4 * * *` por defecto, hora Argentina, `protect`); variables en `.env.example` y `docker-compose.vps.yml`; tarea documentada en `docs/arquitectura.md`; verificar en dev con una expresión de cada minuto que se registra una ejecución automática

## 4. Cierre

- [ ] 4.1 `pnpm lint`, `pnpm build`, `pnpm estilos:check` y `npx @fission-ai/openspec validate contactos-recategorizacion --strict` sin errores

## Workflow follow-up

- Archivar el cambio con `/opsx:archive` después de probarlo contra Odoo.
