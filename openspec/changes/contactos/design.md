# Design

## Context

Ver proposal.md (Why). Requisitos en `specs/`. Decisiones de producto y verificaciones contra Odoo en `docs/borradores/contactos-decisiones.md`; mockup de referencia en https://claude.ai/artifact/5dbT1cL4818BqovgMdGkV9 (las correcciones del borrador mandan sobre el mockup).

Estado actual relevante:

- Odoo 19 vía JSON-2 (`src/lib/odoo.ts`). `res.partner` tiene un solo `phone` y un domicilio; `credit_limit`, `use_partner_credit_limit` (no almacenado), `credit_tolerance_days` (módulo `customer_credit_block`), `category_id` (etiquetas 1–9, 99, 100), `property_payment_term_id`. `total_due`/`total_overdue` no se almacenan: no se pueden ordenar en Odoo.
- ~5.450 contactos; 901 con saldo.
- Resumen de cuenta: líneas `account.move.line` de cuenta `asset_receivable` (1.2.1). Cuotas = varias líneas por `move_id` con distinto `date_maturity`. Cobro POS = 3 líneas (débito por método de pago + crédito del extracto con el mismo `matching_number`, que se compensan, y crédito "Cuenta Corriente").
- Patrones existentes a reutilizar: motor idempotente por pasos de Tesorería (`tesoreriaMotor.ts`, registro de escrituras con `AsyncLocalStorage`), impresión HTML vía Blob (`htmlChequesPropios.ts`), configuración de fila única (`TesoreriaConfig`), pestañas de Configuración, `ComboBox`, `DateInput`/`DateRangeInput`.
- `openspec/changes/tesoreria` (sin archivar) agrega el rol `TESORERO` y "Tesorero limitado a Tesorería" en `roles-permisos`.

## Goals / Non-Goals

**Goals:**

- Grilla rápida sobre ~5.450 contactos con orden por deuda/vencido.
- Resumen de cuenta legible cuyo saldo cuadre siempre con Odoo.
- Veraz desacoplado: cambiar del simulado al real sin tocar reglas ni UI.
- Alta reintentable sin duplicar en Odoo.

**Non-Goals:**

- Sincronizar contactos a la base local (Odoo sigue siendo la fuente de verdad).
- Editar datos generales del contacto fuera del alta.
- OTP de WhatsApp (cambio posterior; el diseño deja el teléfono como campo simple que ese cambio volverá bloqueante).

## Decisions

### 1. Grilla: contactos + saldos en memoria con caché de 5 min

Se trae una vez la lista liviana de `res.partner` (id, nombre, documento, teléfono, ciudad, límite, etiquetas, score) con `fetchAll`, y los saldos con dos `formatted_read_group` sobre `account.move.line` agrupados por `partner_id` (`amount_residual:sum`; el segundo con `date_maturity < hoy`). Probado: 901 grupos en ~2 s. Se combina en el servidor y se cachea 5 min en memoria del proceso; búsqueda, filtros, orden y paginado se hacen en el servidor sobre esa lista y se devuelve solo la página. Crear o modificar desde la app invalida la caché.

- Alternativa descartada: ordenar en Odoo → imposible para deuda/vencido (no almacenados). Alternativa descartada: guardar saldos en MariaDB con un cron → más piezas y datos desfasados.
- `ponytail:` caché en memoria por instancia; si se despliega en varias instancias, mover a una tabla con marca de tiempo.

### 2. Paginado nuevo, no `PaginationControls`

`PaginationControls` muestra "N contactos" y Anterior/Siguiente, lo que el usuario descartó. Se usa `Pagination` de Mantine + `Select` de ítems por página (25/50/100), alineados abajo a la derecha, en el componente de la grilla. No se modifica el componente compartido.

### 3. Resumen de cuenta: agrupación en el servidor

La API devuelve filas ya agrupadas para que la impresión y la pantalla usen el mismo resultado:

- Agrupar líneas por `move_id` → fila; las líneas son las cuotas.
- Compensaciones de cobro: dos líneas del mismo `matching_number`, misma fecha, importes opuestos, una de diario POS (método de pago) y otra de diario de extracto/banco, se marcan como internas y no se muestran; la línea "Cuenta Corriente" del mismo asiento POS es la fila Pago. Método de pago y sucursal salen del `pos.payment`/`pos.config` del pedido o, si no hay, del diario.
- Anulados: factura cuyas líneas quedan conciliadas en su totalidad con un `out_refund` que la referencia (`reversed_entry_id`) → par anulado. Intereses (diario "Intereses Cuentas Corrientes") revertidos por `RINTER` → par anulado. Ocultar pares no cambia el saldo porque suman 0.
- Saldo anterior: `formatted_read_group` con `date < desde`.
- Artículos: `account.move.line` de tipo producto del `move_id`, pedidos al desplegar (lazy) para no cargar todo.
- Validación: el saldo final de la vista SHALL coincidir con la suma de debe − haber del período; se agrega un `assert` en un script de verificación contra el cliente de muestra.
- Alternativa descartada: agrupar en el cliente → la impresión tendría que repetir la lógica.

### 4. Filtro de período

Componente `PeriodoSelector` (Popover con Mes / Trimestre / Año y Fechas personalizadas con `DateRangeInput`), devuelve `{desde, hasta}`. Default: año actual.

### 5. Veraz: interfaz + adaptador simulado

`src/lib/veraz.ts` define el tipo interno `InformeVeraz` (identidad, fecha de nacimiento, domicilios, teléfonos, score, peor situación BCRA con fecha, cheques rechazados con fechas, juicios con fechas, PDF) y `consultarVeraz({documento, sexo?})`. Implementación elegida por `VERAZ_MODO=simulado|real`; en este cambio solo existe `simulado`, que genera respuestas determinísticas según el documento (último dígito decide escenario: score bajo, BCRA irregular, cheque, joven, sin datos, timeout) y un PDF generado. El real (OAuth2 de Equifax LATAM) llega en otro cambio sin tocar reglas ni UI.

### 6. Registro de consultas (`VerazConsulta`)

Tabla con documento, sexo, usuario, fecha, estado (ok/sin datos/error), informe JSON y PDF (archivo en el almacenamiento de uploads existente). Reutilización: última consulta `ok` del mismo documento con `creadoEn` dentro de la validez configurada.

### 7. Reglas puras (`contactosReglas.ts`)

Función pura `evaluarCredito(informe, contactoOdoo, config, hoy)` → `{califica, limite, motivos[], reglas[{nombre, ok, detalle}], avisos[]}`. Se usa en el aviso temprano (paso 2) y en la evaluación (paso 4), así ambos coinciden siempre. Lleva un script de verificación con `assert` por cada tramo y condición.

### 8. Alta idempotente (`ContactoAlta`)

Registro del alta con su estado y los ids que Odoo ya devolvió (`partnerId`, `adjuntoId`). Pasos: revalidar documento → crear/actualizar partner → adjuntar PDF → listo. Cada paso se salta si ya tiene id. Reusa la idea del registro de escrituras de Tesorería para no volver a borrador si Odoo ya escribió. Identificación de un partner creado por la app: referencia `ALTA-{id}` en `ref` para encontrarlo si la respuesta de creación se perdió. Antes de escribir, el usuario logueado confirma con su contraseña en un modal (no hay PIN propio; la sesión dura 365 días y la PC puede ser compartida, así que la contraseña prueba que quien está frente a la PC es el dueño de la sesión): el usuario de la sesión se guarda en `firmadoPorId` y es el autor del evento "Alta"; los reintentos conservan esa firma.

### 9. Historial (`ContactoEvento`)

Tabla con `partnerId`, tipo (alta, consulta Veraz, cambio de límite, cambio de etiqueta, reconsulta), usuario, fecha, valor anterior, valor nuevo y motivo. La ficha muestra estos eventos.

### 10. Configuración (`ContactosConfig`, fila única)

Tramos (JSON validado: sin huecos ni superposición en 1–999), tope y edad mínima, condiciones `{bcra, cheques, juicios}` con `{habilitada, meses}`, tolerancia, validez de consultas, ids de etiquetas (cuenta abierta, sin cuenta, lista negra, afectados) y plazo de pago. Pestaña "Contactos" en Configuración solo para `ADMIN`, igual que Tesorería.

### 11. Permisos

- `proxy.ts`: agregar `/contactos` y `/api/contactos` a los permitidos de `EMPLEADO_BASICO` y `TESORERO`; no se bloquea para el resto.
- `withAuth`: rutas de lectura y alta con todos los roles; `PATCH /api/contactos/[id]/credito` y `/api/contactos/config` solo `ADMIN`.
- `Sidebar.tsx`: ítem Contactos para todos.
- Al archivar: archivar primero `tesoreria`, porque este cambio agrega Contactos al rol `TESORERO` que esa propuesta define; si se archiva en otro orden, ajustar a mano "Tesorero limitado a Tesorería".

### 12. Campos Studio

`x_studio_score_veraz` (entero) y `x_studio_fecha_consulta_veraz` (fecha) en `res.partner`, creados por el usuario. La app verifica con `fields_get` al iniciar el alta y, si faltan, guarda el score solo en la app y lo avisa.

### 13. UI del alta: pantalla única

Una sola pantalla (`/contactos/nuevo`) a todo el ancho, sin asistente por pasos: `PageHeader` y debajo dos tarjetas de tipo (`role="radiogroup"`, Cuenta corriente por defecto); dos columnas en ambos tipos (formulario 2/3, ficha 1/3 a la derecha) que se apilan en `MQ_TABLET`; barra al pie con "Cancelar" y "Crear contacto". La ficha separa las fuentes para que no se lean mezcladas: arriba un veredicto de una línea (qué pasa con el alta, con "crear sin cuenta" cuando no califica y "Ver contacto" cuando bloquea), después el bloque "Odoo" (contacto, duplicados y las reglas `listaNegra` y `deuda`) y el bloque "Veraz" (identidad, score con tramo, resto de reglas, fecha e informe PDF). El límite aparece solo en el veredicto: el que se asignaría o, si ya tiene cuenta, el actual de Odoo. Antes de buscar el bloque Veraz muestra solo los títulos; en ocasional, solo "No se consulta en el alta ocasional." Los casos que bloquean ("ya tiene cuenta", "lista negra") deshabilitan el formulario.

- `POST /api/contactos/alta/buscar` recibe `modo: "OCASIONAL" | "CUENTA"`; en `OCASIONAL` no llama a `consultarVeraz` ni registra `VerazConsulta`, y la evaluación devuelve "sin cuenta" con límite 1. `crearSinCuenta` se fuerza a `true` en el alta ocasional.
- Teléfono: función pura `normalizarTelefonoAR` en `contactosReglas.ts` (quita no dígitos, 54, 9, 0 y el 15 tras la característica solo si deja 10 dígitos) → 10 dígitos o error; se valida también en el servidor.
- Comparación con Veraz en el cliente, al `onBlur`, solo en `CUENTA`; el estado se muestra con clase CSS (`data-veraz="ok|distinto"`) en label/borde y texto chico debajo. Para no exponer los datos de Veraz en pantalla, el componente no los renderiza (siguen viajando en la respuesta de búsqueda; ocultarlos también del payload queda fuera de alcance).
- Firma: el endpoint de alta deja de recibir `usuario`; recibe `clave` y la verifica contra el usuario de la sesión (`withAuth`).
- Éxito: `notifications.show` verde y `router.push` a `/contactos/[id]`. Errores reintentables siguen con "Reintentar".

### 14. Notas de implementación

- `ContactosConfig.datos` guarda las reglas como JSON (`ReglasCredito`), completado con valores por defecto al leer.
- Contactos nuevos siguen la convención de la base: personas con tipo DNI y `vat` = DNI; empresas con CUIT. La fecha de nacimiento de Veraz va a `x_studio_fecha_cumpleanos`.
- Etiqueta "al abrir cuenta" por defecto: "2: Nuevos/Standard" (id 6); se cambia en Configuración.
- Al abrir cuenta se reemplazan solo las etiquetas de estado (cuenta abierta / sin cuenta); el resto de las etiquetas del contacto se mantienen.
- Simulador: el último dígito del DNI elige el escenario (ver `src/lib/veraz.ts`).
- Verificaciones ejecutables: `node scripts/verificar-contactos-reglas.mts` y `node scripts/verificar-contactos-resumen.mts` (la carpeta `scripts` queda fuera del typecheck de Next).

## Risks / Trade-offs

- [Formato real de Veraz distinto al tipo interno] → el adaptador real traduce; las reglas solo leen `InformeVeraz`.
- [Heurística de compensaciones POS falla en casos raros] → si no se puede emparejar, se muestran las líneas tal cual; el saldo nunca se altera porque solo se ocultan pares que suman 0.
- [Caché de la grilla desfasada por cambios hechos en Odoo] → máximo 5 min; botón "Actualizar" fuerza la recarga.
- [Escritura en prod durante el desarrollo] → `.env` apunta a staging; las escrituras de Contactos usan una bandera `CONTACTOS_ODOO_ESCRITURA=1` (igual que Tesorería) y sin ella fallan con error claro.
- [Archivo de specs en conflicto con `tesoreria`] → ver decisión 11.

## Migration Plan

1. Migración Prisma de los cuatro modelos nuevos; `ContactosConfig` se crea con los valores por defecto al primer acceso.
2. El usuario crea los campos Studio en staging y luego en producción.
3. Deploy; Contactos queda visible para todos. Rollback: quitar el ítem del menú y las rutas; las tablas nuevas no afectan otros módulos.

## Open Questions

- Formato exacto del informe de empresas y aceptación de sexo en la API real de Veraz (se resuelve con credenciales; no cambia la interfaz interna).
