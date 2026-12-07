# Tasks

## 1. Base de datos y configuración

- [x] 1.1 Agregar a `prisma/schema.prisma` los modelos `ContactosConfig`, `VerazConsulta`, `ContactoAlta` y `ContactoEvento` (nombres en español, `creadoPorId`/`creadoEn`/`actualizadoEn`), correr `pnpm db:migrate` y `pnpm db:generate`; verificar que la migración aplica en dev
- [x] 1.2 Crear `src/lib/contactosConfig.ts` con valores por defecto, lectura (crea la fila si no existe) y validación de tramos (sin huecos ni superposición en 1–999); verificar con un script `assert` que tramos inválidos se rechazan
- [x] 1.3 API `GET/PUT /api/contactos/config` con `withAuth` solo `ADMIN`; verificar 403 con otro rol
- [ ] 1.4 Pestaña "Contactos" en Configuración (solo `ADMIN`): tramos, tope y edad, condiciones con meses, tolerancia, validez de consultas, etiquetas y plazo de pago con `ComboBox`; verificar guardar y recargar en `pnpm dev`

## 2. Permisos

- [x] 2.1 `src/proxy.ts`: permitir `/contactos` y `/api/contactos` a `EMPLEADO_BASICO` y `TESORERO`; verificar en `pnpm dev` con usuarios de cada rol
- [x] 2.2 `Sidebar.tsx`: ítem "Contactos" para todos los roles; verificar menú por rol
- [x] 2.3 Actualizar la matriz de permisos de `docs/arquitectura.md` con las rutas nuevas

## 3. Odoo y grilla

- [x] 3.1 `src/lib/odooContactos.ts`: lista liviana de partners, saldos por `formatted_read_group` (deuda y vencido), búsqueda por documento como CUIT y DNI, caché de 5 min con invalidación; verificar con script de solo lectura que los totales de un cliente de muestra coinciden con Odoo
- [x] 3.2 Escrituras de contacto (crear/actualizar partner, adjunto) detrás de `CONTACTOS_ODOO_ESCRITURA=1`; verificar que sin la bandera fallan con error claro
- [x] 3.3 API `GET /api/contactos` con búsqueda, filtros (estado, etiqueta, tramo de score, vencido, proveedores), orden y paginado en servidor; hook `useContactos` y clave en `queryKeys.ts`
- [ ] 3.4 Página `/contactos` con grilla, filtros, orden por encabezado, paginado `Pagination` + selector de ítems abajo a la derecha, botón "Actualizar" y "Nuevo contacto"; verificar en `pnpm dev` orden por vencido sobre todos los contactos y proveedores ocultos por defecto

## 4. Ficha y resumen de cuenta

- [x] 4.1 `src/lib/contactosResumen.ts`: agrupación por comprobante, cuotas, cobros POS unificados, pares anulados, sucursal y método de pago, saldo anterior; script `assert` contra el cliente de muestra que verifica saldo final = debe − haber de Odoo
- [x] 4.2 API `GET /api/contactos/[id]` (ficha) y `GET /api/contactos/[id]/resumen?desde&hasta` y `GET /api/contactos/[id]/movimientos/[moveId]/articulos`
- [ ] 4.3 Componente `PeriodoSelector` (Mes / Trimestre / Año / Fechas personalizadas con `DateRangeInput`), default año actual
- [ ] 4.4 Página `/contactos/[id]`: datos, KPIs, Veraz con PDF, resumen con filas desplegables (cuotas y artículos), orden, filtros (sucursal, tipo, solo pendientes), "Mostrar anulados" e historial; verificar en `pnpm dev` con el cliente de muestra
- [ ] 4.5 `src/lib/htmlResumenCuenta.ts` e Imprimir con el estilo de `htmlChequesPropios.ts`, respetando filtros, orden y agrupación; verificar impresión en el navegador

## 5. Veraz y reglas de crédito

- [x] 5.1 `src/lib/veraz.ts`: tipo `InformeVeraz`, `consultarVeraz` y adaptador simulado determinístico por documento (escenarios: ok, score bajo, BCRA, cheque, juicio, joven, sin fecha de nacimiento, sin datos, timeout, empresa) con PDF generado
- [x] 5.2 Registro y reutilización de consultas en `VerazConsulta` según validez configurada
- [x] 5.3 `src/lib/contactosReglas.ts`: `evaluarCredito` puro (tramos, tope por edad, condiciones con ventanas, lista negra, deuda con límite 1); script `assert` con un caso por regla
- [x] 5.4 API `PATCH /api/contactos/[id]/credito` solo `ADMIN` (límite y etiquetas, motivo obligatorio, registra `ContactoEvento`, invalida caché) y modal "Modificar límite" en la ficha; verificar 403 para otros roles
- [ ] 5.5 Reconsulta de Veraz desde la ficha: actualiza score y fecha, no el límite, y muestra aviso de límite sugerido al admin

## 6. Alta

- [x] 6.1 Validación de CUIT/CUIL (dígito verificador) y detección de empresa (30/33/34); script `assert`
- [x] 6.2 API `POST /api/contactos/alta/buscar`: Veraz + Odoo (CUIT y DNI, duplicados), caso resultante y evaluación temprana
- [ ] 6.6 API `POST /api/contactos/alta/[id]/confirmar` idempotente con `ContactoAlta` (revalidar documento, crear/actualizar partner con `ref` `ALTA-{id}`, campos de crédito, score, adjunto PDF, evento); verificar reintento tras falla simulada del adjunto sin duplicar
- [x] 6.8 Paso "Firma" antes de crear: usuario y contraseña de la app, `ContactoAlta.firmadoPorId` y firmante como autor del evento "Alta"
- [x] 6.9 `POST /api/contactos/alta/buscar` con `modo` `OCASIONAL | CUENTA`: en ocasional sin Veraz ni `VerazConsulta`, solo Odoo, evaluación sin cuenta con límite 1; verificar que una búsqueda ocasional no crea consulta
- [x] 6.10 Pantalla única `/contactos/nuevo` (diseño B): selector de tipo en el encabezado, ficha en vivo (identidad, score, límite, reglas, casos y aviso de no calificación), formulario con búsqueda y secciones Contacto/Domicilio, barra al pie con Cancelar y Crear contacto, apilada en tablet/móvil; sin anchos máximos fijos; `pnpm estilos:check` sin pendientes nuevos
- [x] 6.11 `normalizarTelefonoAR` (10 dígitos, quita 54/9/0/15) con script `assert`, validado en cliente y servidor; comparación discreta con Veraz al salir del campo solo en cuenta corriente, sin renderizar datos de Veraz
- [x] 6.12 Firma con modal de contraseña del usuario logueado: el endpoint de alta recibe solo `clave` y la verifica contra la sesión; éxito con `notifications.show` y redirección a la ficha
- [ ] 6.13 Verificar en `pnpm dev` ambos tipos de alta para cada escenario del simulador (con escritura a Odoo solo con OK del usuario)

## 7. Integración

- [ ] 7.1 `pnpm lint` y `pnpm build` sin errores
- [x] 7.2 `npx @fission-ai/openspec validate contactos --strict`

## Workflow follow-up

- El usuario crea `x_studio_score_veraz` y `x_studio_fecha_consulta_veraz` en Odoo (staging y producción) antes de probar el alta.
- Archivar `tesoreria` antes que `contactos` (ver design.md, decisión 11).
- Cambio posterior: OTP de WhatsApp y adaptador real de Veraz.
