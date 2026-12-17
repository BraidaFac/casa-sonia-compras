# Arquitectura — estado actual

Foto de cómo está construida la app hoy. El comportamiento funcional de cada módulo está en `openspec/specs/<módulo>/spec.md`; acá va el *cómo* transversal. Relevado el 2026-10-26.

## Stack

- Next.js 16 (App Router) + React 19, TypeScript.
- Mantine 9 (tema oscuro, primario ámbar) + CSS Modules. Tema configurable por el admin (tokens `--cs-*`). Design system en [`diseno.md`](diseno.md). Sin Tailwind.
- TanStack React Query 5 para estado de servidor.
- Prisma 7 + MariaDB (`@prisma/adapter-mariadb`). Cliente generado en `prisma/generated/client` (importar desde ahí, no desde `@prisma/client`).
- Odoo 19 vía API JSON-2.
- Sin framework de tests.
- Deploy: push a `main` → GitHub Actions (`.github/workflows/deploy.yml`) construye imagen Docker, la sube y la levanta por SSH en el VPS (`docker-compose.vps.yml`).

## Estructura

```
src/
  proxy.ts                 middleware (auth + guards por rol). NO crear middleware.ts
  app/(auth)/login/        login (público)
  app/(app)/               secciones con sidebar
    existencias/           consulta de stock (inicio post-login)
    promociones-vigentes/
    orders/  orders/new  orders/[id]/edit
    inventario/  inventario/[id]
    odoo-orders/           historial de purchase.order (solo lectura)
    empleados/  configuracion/
  app/api/                 route handlers, todos envueltos en withAuth
  components/<módulo>/     UI por módulo; layout/Sidebar.tsx = menú
  hooks/use*.ts            un hook React Query por entidad; claves en lib/queryKeys.ts
  lib/                     lógica de servidor y helpers (ver abajo)
  types/index.ts           interfaces compartidas (Article, Row, etc.)
prisma/schema.prisma       modelos locales
openspec/                  specs vivas y cambios propuestos
docs/                      esta documentación
```

## Autenticación y permisos

- Login contra `employees` (bcrypt) → JWT HS256 de 365 días en cookie httpOnly `auth_token` con `employeeId`, `username`, `name`, `role`.
- `src/proxy.ts`: redirige a `/contactos` a quien no sea `ADMIN`/`MANAGER` en `/contactos/intereses`, `/contactos/creditos` y `/contactos/recategorizacion`; exige token en todo salvo `/login`, `/api/auth/*` y estáticos; aplica bloqueos por prefijo para `EMPLEADO_BASICO` y `TESORERO` (allowlist; ambos incluyen Contactos), `MANAGER` (bloquea Tesorería) y `EMPLEADO` (bloquea `/empleados` y Tesorería); `/facturador`, `/api/facturador/**` y `/api/config/facturacion/**` solo para `ADMIN`.
- API: `withAuth(handler, { roles })` (`src/lib/withAuth.ts`) → 401 sin sesión, 403 si el rol no está. `requireRole` en `lib/auth.ts` existe pero no se usa.
- Menú: filtros en `src/components/layout/Sidebar.tsx`.
- **Agregar una sección nueva implica tocar las tres capas**: proxy (si algún rol no debe entrar), `withAuth` en cada ruta y el Sidebar.

### Matriz de permisos

A = ADMIN, M = MANAGER, E = EMPLEADO ("Encargado"), B = EMPLEADO_BASICO ("Empleado"), T = TESORERO ("Tesorero"). "Todos" = cualquier autenticado salvo T: el proxy deja a T solo en `/tesoreria/**`, `/api/tesoreria/**`, `/contactos/**`, `/api/contactos/**` y `/api/auth/*`.

**Páginas**

| Página | A | M | E | B | T |
|---|---|---|---|---|---|
| /existencias, /promociones-vigentes | ✓ | ✓ | ✓ | ✓ | — |
| /orders/**, /inventario/**, /odoo-orders | ✓ | ✓ | ✓ | — | — |
| /empleados, /configuracion | ✓ | ✓ | — | — | — |
| /tesoreria | ✓ | — | — | — | ✓ |
| /tesoreria/extracto | ✓ | — | — | — | ✓ |
| /tesoreria/resumen | ✓ | — | — | — | ✓ |
| /configuracion → pestaña Tesorería | ✓ | — | — | — | — |
| /contactos, /contactos/nuevo, /contactos/[id] | ✓ | ✓ | ✓ | ✓ | ✓ |
| /contactos/intereses (exentos y reversión de intereses) | ✓ | ✓ | — | — | — |
| /contactos/creditos (aplicación de créditos a facturas) | ✓ | ✓ | — | — | — |
| /contactos/recategorizacion (etiquetas en lote y automática por inactividad) | ✓ | ✓ | — | — | — |
| /configuracion → pestaña Contactos | ✓ | — | — | — | — |
| /configuracion → pestaña Estilos | ✓ | — | — | — | — |
| /facturador | ✓ | — | — | — | — |
| /configuracion → pestaña Facturación | ✓ | — | — | — | — |

**API**

| Ruta | Métodos | Roles |
|---|---|---|
| /api/auth/login, /logout | POST | Público |
| /api/auth/me | GET | Todos |
| /api/existencias/* (search, barcode, product, stock, filter) | GET | Todos |
| /api/search-history | GET, POST | Todos |
| /api/config/vigentes, /api/config/categorias | GET | Todos |
| /api/pdf-promociones/preview | POST | Todos menos B (proxy) |
| /api/brands, categories, suppliers, warehouses, compradora, attributes/**, size-attributes, color-base-options, product-types | GET | Todos menos B (proxy) |
| /api/local-orders | GET, POST | Todos menos B (proxy) |
| /api/local-orders/[id] (+ articles, confirm, duplicate, images) | todos | A, M, E |
| /api/orders, /api/orders/[id], /api/orders/[id]/pdf, /api/pdf | GET/POST | A, M, E |
| /api/products/** | GET/POST | A, M, E |
| /api/inventario/** | todos | A, M, E |
| /api/inventario/[id]/confirm | POST | A, M |
| /api/description, /api/suggest-hex | POST | A, M |
| /api/employees/** | todos | A, M |
| /api/config/{medios-pago,bancos,descuentos,promociones}/** | todos | A, M |
| /api/cache/clear | POST | A |
| /api/tesoreria/** | todos | A, T |
| /api/tesoreria/config | PUT | A |
| /api/contactos, /api/contactos/[id] (+ resumen, articulos, adjunto, reconsultar) | GET/POST | Todos (incluido T) |
| /api/contactos/alta/** | POST | Todos (incluido T) |
| /api/contactos/[id]/credito | PATCH | A |
| /api/contactos/config | GET, PUT | A |
| /api/contactos/seleccion (grillas de selección de clientes) | GET | A, M |
| /api/contactos/exentos, /api/contactos/[id]/exencion-intereses | PUT | A, M |
| /api/contactos/recategorizar | PUT | A, M |
| /api/contactos/recategorizacion/** (previa, ejecutar, ejecuciones) | GET, POST | A, M |
| /api/contactos/intereses/** (previa, ejecutar, ejecuciones) | GET, POST | A, M |
| /api/contactos/creditos/** (previa, ejecutar, ejecuciones) | GET, POST | A, M |
| /api/config/estilos | GET, PUT, DELETE | A |
| /api/config/estilos/fuentes, /api/config/estilos/fuentes/[id] | GET, POST / DELETE | A |
| /api/config/facturacion/** | GET, POST, PUT | A |
| /api/facturador/pagos, /api/facturador/sincronizar, /api/facturador/pagos/[id]/facturar | GET, POST | A |
| /uploads/fuentes/* (archivos de fuentes subidas) | GET | Público (los usa `/login`) |

## Arranque de la app

Al montar el layout autenticado, `AppInitGate` usa `useArranque` (`src/hooks/useArranque.ts`) para precargar los datos de referencia de Odoo (Tier A, `staleTime: Infinity`) agrupados en 6 etapas (`src/lib/arranque.ts`). Mientras tanto muestra la pantalla de carga (`src/components/arranque/`): una etapa se ve completa solo cuando sus queries resolvieron, con un tiempo mínimo por etapa. Con el caché caliente no se muestra. La sección pedida se monta al cierre. Comportamiento: `openspec/specs/arranque`.

## Tareas programadas

`src/instrumentation.ts` registra con `croner` (solo runtime Node y si `CONTACTOS_INTERESES_CRON=1`) la reversión de intereses de contactos exentos todas las noches a las 3:00 (America/Argentina/Buenos_Aires); `CONTACTOS_INTERESES_CRON_EXPR` cambia la expresión (útil en dev, p. ej. `* * * * *`). La app corre en un solo contenedor; el lock en `InteresEjecucion` evita dos corridas a la vez igual. Comportamiento: `openspec/specs/contactos-intereses`.

También registra (si `CONTACTOS_CREDITOS_CRON=1`) la aplicación de créditos de clientes a las 3:30: concilia cada crédito abierto de la cuenta a cobrar (pagos, notas de crédito, saldos iniciales) contra las cuotas de `out_invoice` por vencimiento, salteando intereses de exentos y débitos `entry`, y actualiza `x_studio_creditos_por_aplicar` como el `ir.cron` «Créditos» de Odoo. `CONTACTOS_CREDITOS_CRON_EXPR` cambia la expresión; lock en `CreditoEjecucion`. Comportamiento: `openspec/specs/contactos-creditos`.

También registra (si `CONTACTOS_RECATEGORIZACION_CRON=1`) la recategorización automática a las 4:00: a los clientes (sin proveedores) cuya última factura de cliente confirmada tiene un año o más les deja como única etiqueta la configurada en Configuración › Contactos; sin etiqueta configurada la corrida queda "no realizada". La última factura excluye el diario de intereses (sus `INTER/…` son `out_invoice`) y las notas de crédito. `CONTACTOS_RECATEGORIZACION_CRON_EXPR` cambia la expresión; lock en `RecategorizacionEjecucion`. Comportamiento: `openspec/specs/contactos-recategorizacion`.

## Integración con Odoo

- Todo pasa por `src/lib/odoo.ts`: `search`, `read`, `searchRead`, `fetchAll` (paginado de a 100), `create`, `write`, `unlink`, `call`. Bearer `ODOO_API_KEY`, contexto `lang: es_AR`. `addErrorContext`/`articleLabel` agregan contexto de artículo a los errores.
- Librerías por dominio:
  - `odooProducts.ts`: buscar/crear templates, colores, supplierinfo, pricelist, variantes, imágenes.
  - `odooOrderCreation.ts`: confirmación completa de una orden, con rollback parcial.
  - `odooArticleUpdate.ts`: edición de artículos de órdenes confirmadas.
  - `odooExistencias.ts`: lookups de Existencias (ubicaciones internas cacheadas 12 h en memoria).
  - `odooContactos.ts`: Contactos (listado con saldos cacheado 5 min, ficha, búsqueda por documento, alta, exención y reversión de intereses, créditos abiertos y conciliación, última factura y etiquetas). Escribe solo con `CONTACTOS_ODOO_ESCRITURA=1`.
  - `productCache.ts`: metadatos de atributos (Color, Marca, Tipo, Talle) cacheados 4,5 h en memoria; `POST /api/cache/clear` los limpia.
- Campos custom de Odoo Studio en uso: `x_studio_exento_interes` (res.partner, obligatorio para Intereses), `x_studio_creditos_por_aplicar` (res.partner, lo mantienen el `ir.cron` «Créditos» de Odoo y la aplicación de créditos), `x_studio_score_veraz`, `x_studio_fecha_consulta_veraz` (res.partner; si no existen, el score queda solo en la app), `x_studio_sucursal`, `x_studio_compradores2_1` (purchase.order), `x_studio_color_base`, `x_studio_equivalencias` (product.attribute.value).
- Odoo es la fuente de verdad de productos, stock y órdenes confirmadas. La base local guarda borradores, empleados, historial de búsquedas, conteos y configuración comercial.

## Base de datos local

| Modelo | Uso |
|---|---|
| `Employee` | usuarios y roles |
| `Order` | órdenes de compra locales (DRAFT/CONFIRMED/ERROR), artículos en JSON |
| `Inventory` | conteos (BORRADOR/CONFIRMADO), artículos en JSON |
| `SearchHistory` | últimos 20 productos consultados por empleado |
| `MedioPago`, `Banco`, `DescuentoEspecial`, `PromocionBancaria` | configuración comercial |
| `EstilosConfig` | tema global (fila única, solo los tokens que difieren del default) |
| `FuenteSubida` | fuentes subidas por el admin; archivo en `public/uploads/fuentes/` |
| `InteresEjecucion`, `InteresReversion` | corridas de la reversión de intereses (también lock entre cron y manual) y resultado por interés de Odoo |
| `RecategorizacionEjecucion` | corridas de la recategorización automática (también lock), con las etiquetas anteriores de cada cliente en `detalle` |
| `CreditoEjecucion`, `CreditoAplicacion` | corridas de la aplicación de créditos (también lock) y cada conciliación crédito ↔ cuota |

Convención para modelos nuevos: nombres en español, `creadoPorId` / `creadoEn` / `actualizadoEn`, `@@map` a snake_case.

## Servicios externos (variables de entorno)

Ver `.env.example`. `DATABASE_URL`, `JWT_SECRET`, `ODOO_URL`/`ODOO_DB`/`ODOO_API_KEY`, `OPENROUTER_API_KEY`/`OPENROUTER_MODEL` (descripciones y HEX con IA), `DEFAULT_PRICE_COEFICIENTE` y `NEXT_PUBLIC_DEFAULT_PRICE_COEFICIENTE` (coeficiente costo→venta, 2.2), `CONTACTOS_ODOO_ESCRITURA` (escrituras de Contactos en Odoo), `CONTACTOS_INTERESES_CRON` / `CONTACTOS_INTERESES_CRON_EXPR` (reversión automática de intereses), `CONTACTOS_CREDITOS_CRON` / `CONTACTOS_CREDITOS_CRON_EXPR` (aplicación automática de créditos), `CONTACTOS_RECATEGORIZACION_CRON` / `CONTACTOS_RECATEGORIZACION_CRON_EXPR` (recategorización automática). Las variables `GOOGLE_*` están declaradas pero **la sincronización con Google Drive no está implementada** (`api/drive-image` y `api/upload-image` son carpetas vacías).
 Facturador (ARCA): `FACTURADOR_CLAVE_CIFRADO`, `FACTURADOR_CRON` / `FACTURADOR_CRON_EXPR` y `FACTURADOR_ODOO_ESCRITURA` (ver su sección).

## Facturador (ARCA)

- **Núcleo reutilizable** `src/lib/afip/`: `crearClienteAfip({ cuit, certPem, keyPem, entorno, almacenTokens })` devuelve `ultimoAutorizado`, `solicitarCae` y `consultarComprobante`. No importa Prisma, Next ni Odoo: para reusarlo en otro proyecto se copia la carpeta y se implementa `AlmacenTokens` (`leer`/`guardar` del ticket de WSAA por CUIT, servicio y entorno). El entorno (homologación o producción) es por emisor, nunca por `NODE_ENV`. Verificación: `pnpm afip:check`; prueba real: `scripts/afip-homo.mts`.
- **Dominio** `src/lib/facturador*.ts`: los pagos facturables se copian de Odoo a `facturador_pagos`. Un pago se factura una sola vez: reclamo atómico de la fila, un mutex en memoria por emisor para la numeración (una sola instancia de la app) y `FECompConsultar` para recuperar emisiones interrumpidas.
- **Proceso automático**: tarea programada en `src/instrumentation.ts` (como las de Contactos), activa con `FACTURADOR_CRON=1`. Corre según `FACTURADOR_CRON_EXPR` en hora argentina; por defecto `0 */12 * * *` (0:00 y 12:00). Cada corrida sincroniza, repara emisiones colgadas, reintenta notas en Odoo y, si el automático está activo en Configuración, recorre hasta 50 pagos pendientes vencidos (con el intervalo por defecto, hasta 100 por día) y a cada uno lo factura u omite según el patrón de Configuración (facturar N, omitir M; por defecto "Todas"). Los omitidos quedan en `OMITIDA`: el automático no los vuelve a tomar y se facturan a mano. Solo toma pagos dentro del rango de montos: base (por defecto activa en 500.000; debajo quedan como "Debajo de la base", facturables a mano) y tope (por defecto apagado; arriba quedan como "Supera el tope", no facturables). Ambos estados se calculan, no se guardan. Para probar en local: `FACTURADOR_CRON=1` y `FACTURADOR_CRON_EXPR="* * * * *"`.

- **Variables**: `FACTURADOR_CLAVE_CIFRADO` (32 bytes base64; cifra las claves privadas de los emisores; cambiarla obliga a recargarlas), `FACTURADOR_CRON` y `FACTURADOR_CRON_EXPR`, `FACTURADOR_ODOO_ESCRITURA` (`1` habilita escribir la constancia en `pos.order.internal_note`).
- **Respuesta incierta de ARCA**: si ARCA no responde durante la emisión (timeout o respuesta inválida), el pago queda "En proceso" con el número intentado y no se vuelve a numerar en esa corrida. La corrida siguiente, al reparar los "En proceso" de más de 10 minutos, consulta ARCA (`FECompConsultar`) y registra el comprobante existente o libera el pago. Con el intervalo por defecto, esa verificación puede tardar hasta 12 horas.
- **Homologación**: no escribe notas en Odoo. Antes de pasar un emisor a PRODUCCION hay que borrar sus filas de homologación de `facturador_pagos` (si no, parecerían ya facturadas); la próxima sincronización las vuelve a crear como pendientes. No se puede cambiar CUIT, punto de venta o entorno de un emisor con pagos "En proceso".

## Deuda conocida

Hallazgos del relevamiento del 2026-10-26. No son comportamiento deseado; están acá para decidir si se corrigen.

**Auth y permisos**
- Un empleado desactivado sigue operando con su token hasta que vence (365 días): el JWT no se revalida contra la DB.
- `EMPLEADO` entra a `/configuracion` (el proxy no lo bloquea; la página redirige en cliente y la API responde 403).
- El login ignora `?from=` y siempre va a `/existencias`.
- `PUT /api/employees/[id]` permite cambiarse el propio rol; no hay protección de "último ADMIN".
- Sin validación de largo de contraseña, formato de usuario ni valor de rol; login sin rate limit.

**Órdenes**
- La UI solo deja "Enviar a Odoo" a ADMIN/MANAGER, pero la API de confirmación acepta EMPLEADO.
- `PUT /api/local-orders/[id]` no bloquea órdenes `CONFIRMED`: puede sobrescribir cabecera y artículos en la DB local.
- Duplicar no copia marca ni compradoras.
- Confirmación sin lock: el doble envío solo se evita en el cliente.
- Si falla algo después de crear la purchase.order (p. ej. el update local), la PO queda en Odoo y la orden local en `ERROR`.
- Código sin uso: `watermarkPDF` (`lib/pdf.ts`), `GET /api/orders/[id]`, `lib/required-attrs.ts`. `console.log` de debug en `odooOrderCreation.ts`.

**Inventario**
- Confirmar desde el detalle con cambios sin guardar aplica lo que está en la DB, no lo que se ve en pantalla.
- `PATCH` y `DELETE /api/inventario/[id]` no validan estado (se puede modificar o borrar un conteo confirmado); el botón Eliminar aparece en todas las filas.
- `errorDetail` se guarda pero no se muestra.
- "Llevar a cero no contados" usa un criterio distinto al del resumen (sin filtrar activos ni con código de barra).
- El botón Confirmar del listado se muestra a todos los roles (el server responde 403).
- El guardado de precios desde inventario no chequea errores.
- Sin uso: `api/inventario/category-products` y `useCategoryProducts`.

**Promociones**
- Un banco inactivo sigue apareciendo en promociones; un medio de pago inactivo no oculta sus descuentos.
- Sin validación de rango de `valor` en descuentos; el PATCH no valida categoría al pasar a alcance por categoría.
- La UI no tiene etiqueta para `cuotas_con_descuento` ni `cuotas_con_reintegro`.
- Fechas de vigencia comparadas en UTC con "hoy" de Buenos Aires: posible desfase de un día.

**Estilos** (etapa 1 del sistema de estilos, 2026-11-12)
- Quedan ~160 `style={{}}` inline con valores de runtime (estado o datos), todos con tokens. Las clases generadas por el codemod de la etapa 2 se llaman por tag y número (`div3`, `text2`): renombrarlas a algo descriptivo al tocar cada componente.
- La vista previa de la pestaña Estilos no recalcula las variantes "light" de Mantine (fondos traslúcidos de `variant="light"`): se ven recién al guardar.
