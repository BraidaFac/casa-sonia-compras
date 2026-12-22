# Design

## Context

- Los cobros viven en Odoo (`pos.payment`). En noviembre de 2026 hubo unos 390 pagos de métodos de monotributistas en 5 semanas, y solo 2 superaban 500.000. Los métodos están repetidos por caja ("Ruta436 - MP Vale - Ruta / Centro / Quiver / Estribo") y apuntan al mismo diario.
- `pos.payment.payment_date` está en UTC. `pos.order.internal_note` es de tipo `text`. Los campos `is_invoiced` y `refunded_order_id` de `pos.order` no están almacenados, así que no se pueden filtrar en Odoo.
- No hay ningún proceso periódico en el proyecto. La app corre en **un solo contenedor** en el VPS (`docker-compose.vps.yml`).
- Referencia de ARCA: `OpticaCriado/optica_criado_gestion_be/src/comprobante` (NestJS). Sirve la firma CMS con `node-forge`, el sobre SOAP y la normalización de `Errors`/`Observaciones` (a veces objeto, a veces lista). No sirven el diseño acoplado al framework, `CAEFechaVencimiento = new Date()`, la numeración sin bloqueo, el token en una fila fija con id 1 ni el entorno decidido por `NODE_ENV`.
- Requisitos en `specs/facturador-*`. Motivo y alcance en `proposal.md`.
- **Un certificado por monotributista** (decisión del 2026-12-14). Cada emisor tiene su propio certificado, a su nombre, y su propio punto de venta Web Services. No se usa delegación de `wsfe` a un certificado compartido: el ticket de WSAA es por certificado y `AfipToken` lo guarda por CUIT del emisor, así que dos emisores con el mismo certificado se bloquearían entre sí hasta 12 h (`coe.alreadyAuthenticated`).
- Verificado en homologación (2026-12-14): WSAA, `FECAESolicitar` y `FECompConsultar` funcionan con el certificado `casasoniahomo`. Homologación acepta cualquier punto de venta sin darlo de alta (se probaron 1, 57 y 9999). En producción, cada emisor necesita un punto de venta "Factura Electrónica – Monotributo – Web Services" creado en ARCA (Administración de puntos de venta y domicilios).

## Goals / Non-Goals

**Goals:**
- Que el núcleo de ARCA (`src/lib/afip/`) se pueda copiar a otro proyecto sin tocarlo: recibe credenciales y un almacén de tokens; no importa Prisma, Next ni Odoo.
- Que la pantalla filtre, agrupe y totalice sin consultar a Odoo en cada cambio de filtro.
- Que sea imposible emitir dos comprobantes para el mismo pago.

**Non-Goals:**
- Operar con varias instancias de la app en paralelo (ver Riesgos).
- Otros web services de ARCA (padrón, wsmtxca) o comprobantes que no sean C.

## Decisions

### 1. Copia local de los pagos facturables
Una tabla local `FacturadorPago` guarda una fila por pago facturable de Odoo, con datos copiados (fecha, monto, método, caja, orden, cliente) y el estado de facturación. La fila incluye los datos del comprobante (relación 1:1, así no hace falta una tabla aparte).

- **Sincronización:** busca en Odoo los ids de `pos.payment` con `payment_method_id` en los métodos asociados, `amount > 0`, `is_change = false` y `payment_date >= fecha de inicio`. Compara con los ids locales y lee solo los nuevos. Corre al principio de cada corrida automática y con el botón "Actualizar" de la pantalla (también al abrirla).
- **Alternativa descartada:** consultar Odoo en cada carga y cruzar con los comprobantes locales. Filtrar por estado y totalizar obliga a traer todo de Odoo cada vez.
- **Alternativa descartada:** cursor por id máximo. Al asociar un método nuevo, sus pagos viejos quedarían afuera.

### 2. Estado derivado vs. guardado
Se guardan `PENDIENTE | EN_PROCESO | EMITIDA | ERROR | OMITIDA`. "Supera el tope" (`monto > tope`, solo con el tope activo) y "Debajo de la base" (`monto < base`, solo con la base activa) **se calculan** sobre `PENDIENTE`, `ERROR` y `OMITIDA`, al consultar y al procesar. Así, cambiar los montos o los switches se refleja al instante sin reescribir filas. Con ambos activos se exige base < tope, por lo que los dos estados no se pisan. "Debajo de la base" no bloquea la factura manual (son justo los que el negocio factura a mano); "Supera el tope" sí. Del mismo modo, los pagos de un método que deja de estar asociado no se borran: simplemente no se listan ni se facturan (salvo los emitidos, que se listan siempre). El emisor de una factura se resuelve desde la asociación vigente al emitir y queda guardado en la fila.

### 3. Exclusión: reclamo atómico + un candado por emisor
- **Reclamo del pago:** `updateMany({ where: { id, estado: { in: [PENDIENTE, ERROR, OMITIDA] } }, data: { estado: EN_PROCESO } })`. Si actualiza 0 filas, otro proceso ya lo tomó y se devuelve "ya está en proceso o emitido". Junto con el `@unique` sobre `odooPagoId`, esto garantiza un comprobante por pago.
- **Numeración:** un mutex en memoria por emisor (una cadena de promesas en un `Map`) serializa la secuencia "último autorizado → solicitar CAE" de un mismo CUIT entre el botón manual y el cron.
- **Alternativa descartada:** `GET_LOCK` de MariaDB. Está atado a la conexión y el pool de Prisma no garantiza que el lock y su liberación usen la misma.

### 4. Recuperación con `FECompConsultar`
Antes de llamar a `FECAESolicitar`, la fila guarda `emisorId`, `ptoVta` y `cbteNroIntento` en estado `EN_PROCESO`. Si algo falla después de ese punto (o al encontrar filas `EN_PROCESO` de más de 10 minutos), el siguiente intento consulta `FECompConsultar(tipo, ptoVta, cbteNroIntento)`:
- Existe, con el mismo importe y documento 99 → se registra como `EMITIDA` con el CAE consultado.
- No existe → se libera a `ERROR` (manual) o `PENDIENTE` (para la corrida automática) y se vuelve a numerar.

El mutex del emisor impide que otro pago use ese número mientras tanto.

### 5. Núcleo `src/lib/afip/`
```
afip/
  tipos.ts      Entorno, credenciales del emisor, códigos (CbteTipo, DocTipo, CondicionIVA)
  soap.ts       arma el sobre, POST, parsea con fast-xml-parser, normaliza Errors/Obs/Events a listas
  wsaa.ts       loginTicketRequest + firma CMS (node-forge, SHA-256) + LoginCms; usa AlmacenTokens
  wsfe.ts       ultimoAutorizado, solicitarCae, consultarComprobante; facturaC(...) arma FeCAEReq
  errores.ts    AfipError { tipo: AUTH | RED | RECHAZO | XML, codigos[] } — sin HTTP
  index.ts      crearClienteAfip({ cuit, certPem, keyPem, entorno, almacenTokens })
```
- **Hora del pedido de login:** `generationTime = ahora − 10 min` y `expirationTime = ahora + 10 min`, con la hora del servidor. Así se evita depender de NTP (`ntp-time-sync`) como en OpticaCriado. ARCA tolera ese desfase y el ticket que devuelve dura 12 horas.
- **Almacén de tokens:** `AlmacenTokens { leer(cuit, servicio, entorno); guardar(...) }`, inyectado. La implementación Prisma vive afuera, en `src/lib/facturadorTokens.ts`. Si ARCA responde "ya posee un TA válido" (`coe.alreadyAuthenticated`) porque se perdió el token local, el error se informa claramente: no hay forma de recuperar ese ticket, así que se espera a que venza.
- **Entorno por emisor:** URLs de homologación y producción elegidas por `credenciales.entorno`, nunca por `NODE_ENV`.
- **Factura C:** `Concepto 1`, `DocTipo 99`, `DocNro 0`, `CondicionIVAReceptorId 5`, `ImpTotal = ImpNeto = monto` (redondeado a 2 decimales), `ImpIVA = ImpTrib = ImpOpEx = ImpTotConc = 0`, sin bloque `Iva`, `MonId PES`, `MonCotiz 1`, `CbteFch` = fecha de hoy en Argentina.

### 6. Dominio en `src/lib/facturador*.ts`
- `facturadorSync.ts`: sincronización desde Odoo (decisión 1). La lectura va en `src/lib/odooFacturador.ts`, por la regla de pasar por `src/lib/odoo*.ts`.
- `facturadorEmitir.ts`: `emitirPago(pagoId, { empleadoId | null })` → reclamo, mutex, ARCA, guardado, nota en Odoo.
- `facturadorProceso.ts`: corrida automática: sincronizar → reparar `EN_PROCESO` viejos → reintentar notas de Odoo pendientes → si está activo, recorrer los `PENDIENTE` vencidos y dentro del rango base/tope activo, **de a uno**, con un límite de 50 por corrida, aplicando el patrón (decisión 11): emitir u omitir.
- `facturadorCifrado.ts`: AES-256-GCM con `node:crypto` y la clave `FACTURADOR_CLAVE_CIFRADO` (32 bytes en base64). Guarda `iv:tag:cifrado`.

### 7. Constancia en Odoo
Se lee `internal_note` de la orden, se agrega una línea y se escribe con `write`. Si falla, la fila queda con `notaOdooPendiente = true` y la corrida siguiente lo reintenta. Varias facturas de una misma orden (pago combinado con dos métodos facturables) se agregan en líneas distintas.

### 8. Proceso automático: tarea programada en la app
Una tarea de `croner` en `src/instrumentation.ts`, igual que Intereses, Créditos y Recategorización de Contactos: se habilita con `FACTURADOR_CRON=1` y corre según `FACTURADOR_CRON_EXPR` (hora argentina, por defecto `0 */12 * * *`). La guardia en `globalThis` evita el doble registro por hot reload y `protect: true` (más la guardia propia de `correrProceso`) evita corridas solapadas. No hay endpoint ni token, así que no hay excepción en `src/proxy.ts`. Pausar es el interruptor "automático activo" de Configuración; el disparo manual es el botón Facturar o Actualizar de la pantalla.
- **Antes (descartado el 2026-12-14):** endpoint `POST /api/facturador/procesar` con `FACTURADOR_CRON_TOKEN` y un `crontab` del host cada 5 minutos. Agregaba una ruta sin sesión, un secreto y configuración fuera de la app, sin ventaja sobre el mecanismo que ya usaba Contactos.
- **Intervalo:** 12 horas por defecto. Con 50 emisiones por corrida son hasta 100 por día (hoy hay unos 11 pagos facturables por día). Las emisiones colgadas y las notas pendientes se reintentan en la corrida siguiente.
- **Alternativa descartada:** `setInterval` en `instrumentation.ts`. Se duplica con el hot reload en desarrollo, no se ve desde afuera y no se puede pausar ni disparar a mano.

### 9. Listado, agrupación y totales en la base
Filtros, totales y agrupación mes/año se resuelven con consultas Prisma (`groupBy`, `aggregate`) o `$queryRaw` con `DATE_FORMAT(CONVERT_TZ(fechaPago, '+00:00', '-03:00'))` sobre `FacturadorPago`. La vista por día está paginada; la de mes y año, no.

### 11. Patrón de facturación automática
Pedido del negocio: el automático factura N pagos y omite M, porque algunos cobros se facturan a mano.
- **Ciclo:** largo N + M, uno por monotributista (pedido del negocio, 2026-12-19: con un ciclo único, "una sí, una no" podía dejarle a uno casi todo omitido). `FacturadorEmisor.posicionPatron` (0..N+M−1) guarda el lugar del próximo candidato de ese emisor; el candidato se asigna al emisor asociado hoy a su método. Si `posicion < N` se emite y, si no, el pago pasa a `OMITIDA`. Después de cada candidato la posición avanza (módulo N + M) y se guarda, aunque la emisión termine en Error, para que el patrón no se corra. Con "Todas" (1/0) el ciclo tiene largo 1 y todo se emite.
- **Estado `OMITIDA`:** el automático solo toma `PENDIENTE`, así que un omitido no se reintenta ni ocupa lugar en el ciclo. El `ADMIN` lo puede facturar a mano: el reclamo lo acepta (decisión 3).
- **Cambio de patrón:** guardar un N o M distinto pone `posicionPatron` en 0 en todos los emisores y el ciclo nuevo empieza por facturar. Seguir desde la posición vieja haría que el primer pago dependa del patrón anterior.
- **Alternativa descartada:** porcentaje o elección al azar. El cliente no podría prever cuáles quedan para facturar a mano.
- **Alternativa descartada:** saltear sin cambiar el estado. El pago seguiría `PENDIENTE` y la corrida siguiente lo volvería a tomar.

### 12. Automático por monotributista
Pedido del negocio (2026-12-19): prender o pausar el automático de cada monotributista, con una opción para todos.
- **Dónde:** `FacturadorEmisor.automatico`, distinto de `activo`. `activo` habilita al emisor para facturar, también a mano; `automatico` solo decide si el proceso toma sus pagos. El switch general de `FacturadorConfig` desaparece.
- **Resto de parámetros:** horas, fecha de inicio, base, tope y patrón siguen siendo generales; el ciclo del patrón ya es por emisor (decisión 11).
- **Guardado:** cada switch guarda al instante (`PUT /api/config/facturacion/automatico` con ids y valor), sin revalidar el certificado como la edición del emisor. Activar exige fecha de inicio guardada.
- **Aviso en el Facturador:** una línea discreta con un indicador por monotributista, en lugar del cartel de color.

### 13. Reinicio de pagos de homologación
Pedido del negocio (2026-12-22): probar en producción con certificados de homologación y después pasar a real sin que los pagos de prueba parezcan facturados.
- **Qué borra:** los `FacturadorPago` con `emisorId` del emisor (emitidos, con error o intentados por él) y los que no tienen emisor y son de sus métodos (pendientes y omitidos). No toca pagos emitidos por otro emisor, aunque el método haya cambiado de dueño. Pone `posicionPatron` en 0.
- **Por qué borrar y no marcar:** la sincronización recorre todos los pagos desde la fecha de inicio y crea los que faltan, así que borrar alcanza para que vuelvan como pendientes. Sin columnas nuevas ni migración.
- **Guardas:** solo emisores en `HOMOLOGACION` (borrar facturas reales llevaría a facturar dos veces), con el automático pausado (si no, la corrida siguiente vuelve a facturar) y sin `EN_PROCESO`. Además, cambiar el entorno de un emisor en cualquier sentido se rechaza mientras tenga pagos con su `emisorId`: de homologación a producción los de prueba parecerían reales, y de producción a homologación el reinicio podría borrar facturas reales.
- **Dónde:** `POST /api/config/facturacion/emisores/[id]/reiniciar` (ADMIN) y un botón "Reiniciar pagos" en la fila del emisor, con confirmación.

### 14. Fecha del comprobante
Pedido del negocio (2026-12-22): elegir si la factura sale con la fecha de emisión o la de la venta, y poder cambiarla a mano en un pago.
- **Modelo:** `FacturadorConfig.fechaComprobante` (`EMISION | VENTA`, por defecto `EMISION`). La fecha de la venta es `fechaPago` llevada a fecha argentina.
- **Endpoint:** el de facturar acepta `fecha` opcional (`YYYY-MM-DD`), que gana sobre la configuración. La app solo valida el formato; la ventana de 5 días y el orden de fechas por punto de venta los controla ARCA y su error se muestra tal cual (pedido del negocio: que aparezca el error y se corrija a mano).
- **Automático:** procesa del más viejo al más nuevo, así que con "Fecha de la venta" las fechas salen en orden. Una manual con fecha posterior puede hacer rechazar a las siguientes del mismo punto de venta: quedan en Error y se corrigen a mano.
- **Recuperación:** `FECompConsultar` no cambia; toma la fecha que devuelve ARCA.
- **Alternativa descartada:** recortar la fecha a la ventana de ARCA sin avisar.
- **UI:** Facturar abre un `Modal` de confirmación con los datos del comprobante y un `DateInput` con la fecha propuesta. Reemplaza al ícono de calendario con popover (pedido del negocio, 2026-12-22): el ícono no decía qué hacía y Facturar emitía sin confirmar.
- **Datos del emisor en la fila:** `PagoFila.emisor` (razón social, CUIT, punto de venta): el que emitió si está Emitida; si no, el asociado hoy a su método.

### 10. Modelo de datos (Prisma)
- `FacturadorEmisor`: cuit @unique, razonSocial, puntoVenta, entorno (`HOMOLOGACION | PRODUCCION`), certPem, claveCifrada, certVence, activo, automatico (por defecto false, decisión 12), posicionPatron (por defecto 0, decisión 11), más los campos de auditoría.
- `FacturadorMetodo`: odooMetodoId @unique, nombre, cajaNombre, emisorId. Solo existen filas para los métodos asociados; desasociar borra la fila.
- `FacturadorConfig` (id = 1): horasEspera, tope (Decimal, por defecto 500.000), topeActivo (por defecto false), base (Decimal, por defecto 500.000), baseActiva (por defecto true), fechaInicio, patronFacturar (por defecto 1), patronOmitir (por defecto 0), fechaComprobante (`EMISION | VENTA`, por defecto `EMISION`, decisión 14), más los campos de auditoría.
- `FacturadorPago`: odooPagoId @unique, odooOrdenId, ordenNombre, odooMetodoId, metodoNombre, cajaNombre, cliente, monto (Decimal), fechaPago, estado, errorMensaje, emisorId?, ptoVta?, cbteNroIntento?, cbteNro?, cae?, caeVence?, fechaCbte?, emitidoPorId? (null = automático), emitidoEn?, notaOdooPendiente. Índices por (estado, fechaPago) y por odooMetodoId.
- `AfipToken`: (cuit, servicio, entorno) @unique, token, sign, vence.

Se siguen las convenciones: nombres en español, `@@map` en snake_case y `creadoPorId`/`creadoEn`/`actualizadoEn` donde aplica.

## Risks / Trade-offs

- [El mutex en memoria solo sirve con una instancia] → Hoy hay un solo contenedor. Va marcado con `ponytail:` en el código. Si se escala, se reemplaza por un lock en la base por emisor.
- [Odoo puede no aceptar `write` sobre `internal_note` de una orden cerrada] → Verificarlo en la tarea 1.3, contra una orden de prueba y con autorización. Si no se puede, la constancia queda solo en la app hasta definir otro campo.
- [Se pierde el token local con el ticket todavía vigente] → ARCA rechaza el login hasta que vence (como máximo 12 horas). El token se guarda en la base antes de usarlo y el error se muestra con un mensaje claro.
- [Factura C a consumidor final sin identificar tiene un monto máximo según la normativa de ARCA] → Con el tope apagado (valor inicial) no hay techo, así que el rechazo de ARCA se muestra como Error.
- [Alguien modifica o borra un pago en Odoo después de sincronizado] → Los pagos de sesiones cerradas no se editan. Un pago sincronizado y no emitido que desaparece de Odoo queda en la tabla. Se acepta por ahora; si pasa, se marca como "anulado en Odoo".
- [Se cargan certificados de producción en un emisor marcado como homologación, o al revés] → ARCA rechaza la autenticación y el error lo explica. El entorno se muestra en la lista de emisores.

## Migration Plan

1. Migración Prisma con los modelos nuevos (sin cambios en los existentes, salvo las relaciones inversas en `Employee`).
2. Variables nuevas `FACTURADOR_CLAVE_CIFRADO`, `FACTURADOR_CRON` (y opcional `FACTURADOR_CRON_EXPR`) en `.env`, `.env.example` y `docker-compose.vps.yml`.
3. Deploy con la facturación automática **pausada** en todos los emisores (es el valor por defecto).
4. Cargar un emisor en homologación, asociar un método, facturar un pago a mano y comprobar el CAE.
5. Pausar el automático, reiniciar los pagos de homologación del emisor (decisión 13), pasarlo a producción con su certificado, fijar la fecha de inicio y activar.
6. **Rollback:** pausar todos en Configuración o poner `FACTURADOR_CRON=0`. Las facturas emitidas son válidas ante ARCA y no se revierten.

## Open Questions

- Texto exacto de la línea en la nota interna de Odoo: lo puede ajustar el usuario sin que cambie el diseño.
