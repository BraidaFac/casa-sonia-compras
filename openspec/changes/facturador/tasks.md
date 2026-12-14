# Tasks

## 1. Verificaciones previas

- [x] 1.1 Conseguir un certificado de homologación de ARCA (servicio `wsfe`) para un CUIT de prueba y su punto de venta Web Services; verificar que el par certificado/clave firma un CMS válido (`openssl smime -sign` o el núcleo de la tarea 2.4) — hecho: certificado de homologación DN `casasoniahomo`, vence 2028-12-13
- [ ] 1.2 Confirmar con el usuario el mapeo inicial de métodos → emisores (Vale, Maxi, Andre/Clover A, Mili/Clover M) y que cada monotributista tiene un punto de venta Web Services en ARCA; registrarlo en `design.md` (Contexto)
- [ ] 1.3 Con autorización del usuario, probar por API `write` de `internal_note` en una orden `done` de prueba (agregar una línea y restaurar el texto original); registrar el resultado en `design.md` (Riesgos) y, si falla, acordar otro destino antes de la tarea 5.3

## 2. Núcleo ARCA (`src/lib/afip/`)

- [x] 2.1 Agregar `node-forge`, `@types/node-forge` y `fast-xml-parser` (`pnpm add`); verificar que `pnpm build` sigue pasando
- [x] 2.2 `tipos.ts` y `errores.ts` (entorno, credenciales, códigos de comprobante/documento/condición IVA, `AfipError` con tipo y códigos, sin HTTP); verificar con `pnpm lint`
- [x] 2.3 `soap.ts`: sobre SOAP, POST con timeout, parseo y normalización de `Errors`/`Observaciones`/`Events` a listas; verificar con el script de la tarea 2.6 (objeto suelto y lista)
- [x] 2.4 `wsaa.ts`: `loginTicketRequest` con hora del servidor ±10 min, firma CMS SHA-256 con `node-forge`, `LoginCms` y reutilización vía `AlmacenTokens` inyectado; verificar obteniendo un ticket de homologación con el certificado de 1.1 — hecho: ticket obtenido
- [x] 2.5 `wsfe.ts` + `index.ts`: `ultimoAutorizado`, `solicitarCae`, `consultarComprobante` y armado de Factura C (design D5); verificar emitiendo una Factura C de $1 en homologación y consultándola con `consultarComprobante` — hecho: Factura C 1-1 con CAE en homologación
- [x] 2.6 Script de verificación `scripts/afip-check.ts` (asserts, sin framework) que cubra normalización de errores, armado de Factura C (importes, sin bloque `Iva`, documento 99) y la ausencia de imports de Prisma/Next/Odoo en `src/lib/afip/`; verificar que corre con `node --experimental-strip-types scripts/afip-check.ts`
- [x] 2.7 Documentar el núcleo (uso, entorno, almacén de tokens y cómo reutilizarlo) en `docs/arquitectura.md`, sección Integraciones; verificar que el ejemplo de uso coincide con la firma de `crearClienteAfip`

## 3. Datos y configuración

- [ ] 3.1 Modelos Prisma `FacturadorEmisor`, `FacturadorMetodo`, `FacturadorConfig`, `FacturadorPago`, `AfipToken` (design D10) y relaciones inversas en `Employee`; correr `pnpm db:migrate` y `pnpm db:generate` y verificar las tablas en `pnpm db:studio`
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

## Workflow follow-up

- Pasar los emisores a producción y activar el automático según el Migration Plan de `design.md`.
- Archivar el cambio con `/opsx:archive` cuando esté implementado y revisado.
