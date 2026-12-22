# Tasks

## 1. Verificaciones previas

- [x] 1.1 Conseguir un certificado de homologación de ARCA (servicio `wsfe`) para un CUIT de prueba y su punto de venta Web Services; verificar que el par certificado/clave firma un CMS válido (`openssl smime -sign` o el núcleo de la tarea 2.4) — hecho: certificado de homologación DN `casasoniahomo`, vence 2028-12-13
- [ ] 1.2 Confirmar con el usuario el mapeo inicial de métodos → emisores (Vale, Maxi, Andre/Clover A, Mili/Clover M) y que cada monotributista tiene un punto de venta Web Services en ARCA; registrarlo en `design.md` (Contexto)
- [x] 1.3 Con autorización del usuario, probar por API `write` de `internal_note` en una orden `done` de prueba (agregar una línea y restaurar el texto original); registrar el resultado en `design.md` (Riesgos) y, si falla, acordar otro destino antes de la tarea 5.3 — Hecho el 14/12/2026 en Odoo staging: la orden `done` 8588 recibió la línea `Factura C 0001-00000002 · CAE … · $82.620,00` vía `reintentarNotas()` (emisor de homologación, con `FACTURADOR_NOTA_HOMOLOGACION=1`). La nota estaba vacía, no había texto que restaurar.

## 2. Núcleo ARCA (`src/lib/afip/`)

- [x] 2.1 Agregar `node-forge`, `@types/node-forge` y `fast-xml-parser` (`pnpm add`); verificar que `pnpm build` sigue pasando
- [x] 2.2 `tipos.ts` y `errores.ts` (entorno, credenciales, códigos de comprobante/documento/condición IVA, `AfipError` con tipo y códigos, sin HTTP); verificar con `pnpm lint`
- [x] 2.3 `soap.ts`: sobre SOAP, POST con timeout, parseo y normalización de `Errors`/`Observaciones`/`Events` a listas; verificar con el script de la tarea 2.6 (objeto suelto y lista)
- [x] 2.4 `wsaa.ts`: `loginTicketRequest` con hora del servidor ±10 min, firma CMS SHA-256 con `node-forge`, `LoginCms` y reutilización vía `AlmacenTokens` inyectado; verificar obteniendo un ticket de homologación con el certificado de 1.1 — hecho: ticket obtenido
- [x] 2.5 `wsfe.ts` + `index.ts`: `ultimoAutorizado`, `solicitarCae`, `consultarComprobante` y armado de Factura C (design D5); verificar emitiendo una Factura C de $1 en homologación y consultándola con `consultarComprobante` — hecho: Factura C 1-1 con CAE en homologación
- [x] 2.6 Script de verificación `scripts/afip-check.ts` (asserts, sin framework) que cubra normalización de errores, armado de Factura C (importes, sin bloque `Iva`, documento 99) y la ausencia de imports de Prisma/Next/Odoo en `src/lib/afip/`; verificar que corre con `node --experimental-strip-types scripts/afip-check.ts`
- [x] 2.7 Documentar el núcleo (uso, entorno, almacén de tokens y cómo reutilizarlo) en `docs/arquitectura.md`, sección Integraciones; verificar que el ejemplo de uso coincide con la firma de `crearClienteAfip`

## 3. Datos y configuración

- [x] 3.1 Modelos Prisma `FacturadorEmisor`, `FacturadorMetodo`, `FacturadorConfig`, `FacturadorPago`, `AfipToken` (design D10) y relaciones inversas en `Employee`; correr `pnpm db:migrate` y `pnpm db:generate` y verificar las tablas en `pnpm db:studio` — hecho: migración `20261212062748_facturador` aplicada en dev, sin diferencias con el schema
- [x] 3.2 `src/lib/facturadorCifrado.ts` (AES-256-GCM con `FACTURADOR_CLAVE_CIFRADO`) y `src/lib/facturadorTokens.ts` (`AlmacenTokens` sobre Prisma); agregar las variables a `.env.example` y `docker-compose.vps.yml`; verificar el ciclo cifrar/descifrar en `scripts/afip-check.ts`
- [x] 3.3 Validación de CUIT (dígito verificador) y de PEM (certificado parseable, clave que corresponde al certificado, fecha de vencimiento); verificar con casos válidos e inválidos en `scripts/afip-check.ts`
- [x] 3.4 `src/lib/odooFacturador.ts`: métodos de pago activos del POS con su caja, ids de pagos facturables, lectura de pagos con orden/cliente/caja y escritura de la nota interna; verificar con `pnpm build` y una lectura real de los métodos — **pendiente: lectura real de métodos contra Odoo**
- [x] 3.5 API `/api/config/facturacion/` (solo ADMIN): emisores (listar sin clave, crear, editar con clave opcional, activar/desactivar), métodos (listar desde Odoo con su emisor, asociar/desasociar) y parámetros (activo, horas 0–720, tope, fecha de inicio obligatoria para activar); verificar 403 con un `MANAGER` y que el GET de emisores no devuelve la clave — **pendiente: probar 403 con un MANAGER**
- [x] 3.6 Hook `useFacturacionConfig` y claves en `src/lib/queryKeys.ts`; pestaña "Facturación" en `configuracion/page.tsx` (solo ADMIN) con los tres bloques, modal de emisor, vencimiento del certificado destacado y `notifications.show`; verificar los escenarios de `specs/facturador-configuracion` y `pnpm estilos:check`

## 4. Permisos

- [x] 4.1 `src/proxy.ts`: bloquear `/facturador` y `/api/facturador` a todo rol que no sea `ADMIN`, sin excepciones sin sesión; verificar cada escenario de `specs/roles-permisos` a mano con un `MANAGER` y un `TESORERO` — **pendiente: prueba manual con MANAGER y TESORERO**
- [x] 4.2 Ítem "Facturador" en `Sidebar.tsx` solo para ADMIN y fila nueva en la matriz de `docs/arquitectura.md` (Facturador, Config → Facturación, endpoint del proceso); verificar que la matriz coincide con proxy y `withAuth`

## 5. Emisión

- [x] 5.1 `src/lib/facturadorSync.ts`: sincronización de pagos facturables desde la fecha de inicio (design D1), excluyendo negativos y `is_change`, idempotente por `odooPagoId`; verificar que dos sincronizaciones seguidas no duplican filas y que un pago combinado trae solo el monto del método facturable — **pendiente: verificar idempotencia contra la DB**
- [x] 5.2 `src/lib/facturadorEmitir.ts`: reclamo atómico, mutex por emisor con comentario `ponytail:`, número intentado guardado antes de pedir el CAE, guardado del CAE y su vencimiento real, mensaje de ARCA en Error (design D3/D4); verificar en homologación emitiendo un pago y repitiendo el pedido (el segundo no emite) — **pendiente: emisión en homologación**
- [x] 5.3 Recuperación de `EN_PROCESO` con `FECompConsultar` y nota en Odoo con `notaOdooPendiente` y reintento; verificar cortando el proceso después del CAE (por ejemplo, forzando un error al guardar) y comprobando que el reintento registra la misma factura sin emitir otra — **pendiente: prueba de corte en homologación**
- [x] 5.4 `POST /api/facturador/pagos/[id]/facturar` (ADMIN): facturación manual sin plazo ni pausa, rechazando Emitida, En proceso, Supera el tope y emisor inactivo; verificar cada caso de `specs/facturador-emision` (Facturación manual, Un comprobante por pago) — **pendiente: escenarios en homologación**
- [x] 5.5 `src/lib/facturadorProceso.ts` + tarea programada en `src/instrumentation.ts` (`FACTURADOR_CRON`, `FACTURADOR_CRON_EXPR`, por defecto cada 12 h; design D8): sincronizar, reparar `EN_PROCESO` viejos, reintentar notas y, si está activo, emitir de a uno los pendientes vencidos bajo el tope (máximo 50); verificar que pausado no emite y que un pago de 73 h se emite y uno de 70 h no — **pendiente: prueba con pagos de 73 h y 70 h**
- [x] 5.6 Documentar en `docs/arquitectura.md` el proceso automático y las variables nuevas — **pendiente: ver la corrida en el log con `FACTURADOR_CRON_EXPR="* * * * *"` en local**

## 6. Pantalla del Facturador

- [x] 6.1 `GET /api/facturador/pagos` (ADMIN): filtros (métodos, cajas, desde/hasta, estado), vista día paginada y mes/año agrupada en hora argentina, totales del filtrado (emitido, pendiente+error, supera el tope) y estado del automático; verificar contra la base que los totales de un filtro coinciden con la suma de sus filas — **pendiente: totales contra la DB**
- [x] 6.2 `POST /api/facturador/sincronizar` (ADMIN) para el botón Actualizar; verificar que trae un pago nuevo hecho en el POS — **pendiente: pago nuevo del POS**
- [x] 6.3 Hook `useFacturador` y página `src/app/(app)/facturador/page.tsx` con `PageHeader`, filtros, selector día/mes/año, tabla, indicador verde/rojo, fila roja "Supera el tope", botón Facturar con motivo cuando está deshabilitado, totales al pie, aviso de automático pausado y `Alert` de error de carga de Odoo; verificar los escenarios de `specs/facturador-listado` y `pnpm estilos:check` — **pendiente: verificación visual**
- [x] 6.4 Vista en celular (`MQ_MOVIL`): tabla con scroll horizontal o tarjetas; verificar en un viewport de 390 px — **pendiente: viewport 390 px**

## 7. Integración

- [ ] 7.1 Recorrido completo en homologación: cargar emisor, asociar un método, sincronizar, facturar a mano, activar el automático con 0 horas, esperar una corrida (en local con `FACTURADOR_CRON_EXPR="* * * * *"`) y verificar CAE en la pantalla y línea en la nota interna de la orden de prueba
- [ ] 7.2 `pnpm lint`, `pnpm build`, `pnpm estilos:check` y `npx @fission-ai/openspec validate facturador --strict` sin errores

## 8. Patrón de facturación automática (pedido del negocio, 2026-12-14)

- [x] 8.1 Migración solo en localhost: estado `OMITIDA` en `FacturadorPago` y `patronFacturar` (1), `patronOmitir` (0) y `posicionPatron` (0) en `FacturadorConfig`; verificar `prisma migrate status` y que la configuración existente queda en "Todas" — hecho: migración `20261214120000_facturador_patron` creada a mano y aplicada en localhost con `db execute` + `migrate resolve` (`migrate dev` pedía reset por una migración de Tesorería de otra rama aplicada en la base); la config existente quedó 1/0
- [x] 8.2 Reglas del patrón en `src/lib/facturadorReglas.ts` (decisión según posición, avance módulo N + M, `OMITIDA` facturable a mano, "Supera el tope" calculado también sobre `OMITIDA`) con asserts en `scripts/facturador-check.mts`: 1/0, 1/1 con 4 candidatos, 2/1 continuando entre corridas — `facturador-check OK`
- [x] 8.3 `src/lib/facturadorProceso.ts`: aplicar el patrón a cada candidato, pasar los omitidos a `OMITIDA` y guardar la posición después de cada uno; `src/lib/facturadorEmitir.ts`: el reclamo acepta `OMITIDA`
- [x] 8.4 Configuración (API y `ConfigFacturacion.tsx`): opciones "Todas", "Una sí, una no" y "Personalizado" con N (1–99) y M (0–99), con descripción; un cambio de N o M reinicia la posición; verificar la validación — **pendiente: verificación en el navegador**
- [x] 8.5 Facturador: estado "Facturación omitida" en el indicador, el filtro de estado y el orden de la columna; botón Facturar habilitado; totales con los omitidos dentro de lo no emitido; verificar en el navegador — el pie de totales pasa a "No emitido (pendiente, error u omitido)" — **pendiente: verificación en el navegador**
- [x] 8.6 Prueba con el cron en homologación: patrón 1/1 con candidatos conocidos, comprobar cuáles se emiten y cuáles quedan omitidos, que la corrida siguiente no los toma y que uno omitido se factura con el botón

## 9. Rango de montos: base y tope con switch (pedido del negocio, 2026-12-15)

- [x] 9.1 Migración solo en localhost: `topeActivo` (false), `base` (500.000) y `baseActiva` (true) en `FacturadorConfig`; verificar `prisma migrate status` — hecho: `20261215120000_facturador_rango` aplicada en localhost (`db execute` + `migrate resolve`); la config existente quedó base activa 500.000 y tope apagado
- [x] 9.2 Reglas en `src/lib/facturadorReglas.ts`: estado calculado `DEBAJO_BASE`, límites según switches, `DEBAJO_BASE` facturable a mano; asserts en `scripts/facturador-check.mts` (sin tope, sin base, bordes, ambos)
- [x] 9.3 Proceso automático: candidatos dentro del rango activo; emisión manual y listado con los límites; filtro, orden e indicador rojo de "Debajo de la base"
- [x] 9.4 Configuración (API y `ConfigFacturacion.tsx`): switch + monto para base y tope, validación base < tope con ambos activos
- [ ] 9.5 Verificar en el navegador la configuración y el listado

## 10. Filtro por monotributista (pedido del cliente, 2026-12-15)

- [x] 10.1 Filtro múltiple "Monotributista" en el Facturador, junto al de método de pago: lo emitido se filtra por el emisor que lo emitió y lo no emitido por el emisor asociado hoy a su método
- [ ] 10.2 Verificar en el navegador con los dos emisores de homologación

## 11. Patrón por monotributista (pedido del negocio, 2026-12-19)

- [x] 11.1 Migración solo en localhost: `posicionPatron` pasa de `FacturadorConfig` a `FacturadorEmisor` (por defecto 0)
- [x] 11.2 `facturadorProceso.ts`: posición por emisor del método de cada candidato; `facturadorConfig.ts`: cambiar el patrón pone en 0 la posición de todos los emisores; texto del patrón en `ConfigFacturacion.tsx`
- [x] 11.3 Prueba con el cron en homologación: "Una sí, una no" con pagos de los dos emisores intercalados

## 12. Automático por monotributista (pedido del negocio, 2026-12-19)

- [x] 12.1 Migración solo en localhost: `automatico` en `FacturadorEmisor` (por defecto false) y baja de `activo` en `FacturadorConfig`
- [x] 12.2 Proceso: solo emisores activos con `automatico`; configuración: `PUT /api/config/facturacion/automatico` (ids, valor; exige fecha de inicio), y no se puede borrar la fecha con algún automático prendido
- [x] 12.3 `ConfigFacturacion.tsx`: switch por emisor y "Activar todos" / "Pausar todos" en el bloque Facturación automática
- [x] 12.4 Facturador: reemplazar el cartel por una línea discreta con el estado por monotributista y las horas de espera
- [x] 12.5 Verificar en el navegador y con el cron: un emisor activo y otro pausado

## 13. Reinicio de pagos de homologación (pedido del negocio, 2026-12-22)

- [x] 13.1 `POST /api/config/facturacion/emisores/[id]/reiniciar` (ADMIN): solo homologación, automático pausado y sin `EN_PROCESO`; borra los pagos del emisor y pone la posición del patrón en 0
- [x] 13.2 `PUT /api/config/facturacion/emisores/[id]`: rechazar el paso de homologación a producción si el emisor tiene pagos con su `emisorId`
- [x] 13.3 `ConfigFacturacion.tsx`: botón "Reiniciar pagos" en la fila de cada emisor en homologación, con confirmación
- [x] 13.4 Verificar en el navegador: reiniciar un emisor y comprobar que sus pagos vuelven como pendientes

## 14. Fecha del comprobante (pedido del negocio, 2026-12-22)

- [x] 14.1 Migración solo en localhost: `fechaComprobante` en `FacturadorConfig` (por defecto `EMISION`)
- [x] 14.2 Emisión: `facturadorEmitir.ts` calcula la fecha (elegida a mano, de la venta o de hoy); el endpoint de facturar acepta `fecha` opcional
- [x] 14.3 `ConfigFacturacion.tsx`: selector de fecha del comprobante y aviso si las horas de espera superan 120 con "Fecha de la venta"
- [x] 14.4 Facturador: ícono de calendario junto a Facturar con popover (`DateInput` de `src/components/ui`) y "Facturar con esta fecha"
- [x] 14.5 Verificar en el navegador en homologación: ambas opciones, una fecha manual y una fecha rechazada
- [x] 14.6 Facturador: diálogo de confirmación al pulsar Facturar (datos del comprobante, fecha editable, Cancelar / Confirmar y facturar) y quitar el ícono de calendario; `PagoFila.emisor` en el listado
- [x] 14.7 Verificar en el navegador: cancelar, confirmar con la fecha propuesta y con otra
- [x] 14.8 Columna Estado ARCA: número y fecha de la factura en la celda; tarjeta al pasar el mouse con CAE copiable, vencimiento y monotributista

## Workflow follow-up

- Pasar los emisores a producción y activar el automático según el Migration Plan de `design.md`.
- Archivar el cambio con `/opsx:archive` cuando esté implementado y revisado.
