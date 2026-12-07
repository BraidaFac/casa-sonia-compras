# Contactos: decisiones y correcciones del mockup

Insumo para `/opsx:propose` del módulo Contactos. Mockup de referencia: https://claude.ai/artifact/5dbT1cL4818BqovgMdGkV9 (privado). Las correcciones de abajo **no** se aplicaron al mockup; se implementan directo en la app.

## Decisiones tomadas

- Acceso: todos los roles (abrir `/contactos` en proxy para EMPLEADO_BASICO y TESORERO).
- Alta: búsqueda por CUIT/DNI + sexo → consulta Veraz (simulado hasta tener credenciales) y Odoo. Casos: nuevo, existe sin crédito, ya tiene cuenta (solo ADMIN modifica límite), lista negra, Veraz sin datos.
- Límite por score: 1–499 → $0; 500–649 → $300.000; 650–799 → $600.000; 800–899 → $1.200.000; 900–999 → $2.000.000. Menor de 22 años → tope $300.000. Lista negra (etiqueta 9) → $0, pisa al score.
- Condiciones bloqueantes configurables (multiselect en Configuración): cheques rechazados, situación irregular BCRA, juicios → límite 1. Ventanas supuestas (sin confirmar): BCRA > 1 en 24 m, cheque en 12 m, juicio en 60 m.
- Tolerancia 20 días, configurable en Configuración.
- Límite autoasignado e inmodificable; solo ADMIN cambia límite y etiqueta de cualquier contacto (con motivo, queda en historial), incluso con deuda.
- Si no califica: "No se puede abrir la cuenta corriente por: …; ¿crear el contacto igual?" → se crea con límite 1 y score guardado. Para el usuario equivale a "sin cuenta corriente".
- Score en `res.partner` (Studio): `x_studio_score_veraz` (entero) + `x_studio_fecha_consulta_veraz` (fecha).
- Teléfono validado por OTP de WhatsApp (bloqueante), vía Odoo si se puede. Domicilio/teléfono distintos de Veraz → aviso no bloqueante.
- Informe Veraz en PDF adjunto al contacto.

## Correcciones del mockup (pedidas 2026-11-12)

1. **Paginado de la grilla:** quitar el texto "12 contactos de N". Paginador en la esquina inferior derecha: números de página + selector de ítems por página.
2. **Resultado de Veraz (Alta 2) más claro:**
   - Score destacado y legible (número grande + tramo + límite que le correspondería).
   - Mostrar el estado de cada condición de la tabla (BCRA, cheques rechazados, juicios, edad, lista negra) ya en este paso, no recién en "Cuenta corriente".
   - **Aviso temprano:** si el score es < 500 o falla alguna condición bloqueante, avisar acá mismo que no se le va a abrir cuenta corriente, con el motivo. Así el cliente decide antes de cargar datos (puede comprar de contado o no seguir).
   - Falta el caso **"encontrado en Veraz, score bajo, sin cuenta en Odoo"**: mostrar el aviso de "no califica para cuenta corriente" con la opción de seguir creando solo el contacto (internamente límite 1).
   - El paso 4 (Cuenta corriente) se mantiene igual con el detalle completo de condiciones; al usuario le gustó como está.
3. **Carga de datos (Alta 3):** ~~varios teléfonos y domicilios~~ **descartado**. Verificado en `fields_get` de `res.partner` (prod, 2026-11-12): un solo teléfono (`phone`; no existe `mobile` en Odoo 19) y un solo domicilio (`street`, `street2`, `city`, `state_id`, `zip`, `country_id`). Se queda un teléfono (el validado por WhatsApp) y un domicilio.

## Casos borde (2026-11-12)

Aceptados según recomendación:

- Buscar en Odoo por DNI y por CUIT (DNI = dígitos 3–10 del CUIT). Duplicados existentes → listar, elegir y avisar.
- Sexo: solo Masculino/Femenino.
- Veraz caído/timeout → crear contacto con límite 1 sin score; reconsultar después.
- Consulta Veraz guardada en la app (usuario, fecha, informe) aunque se abandone el alta; se reutiliza si tiene menos de N días (default 30, configurable) para no pagar de nuevo.
- Veraz sin fecha de nacimiento → edad desconocida → tope $300.000 + aviso.
- Nombre Odoo ≠ Veraz → mostrar ambos, elige el usuario.
- Reconsulta de cliente con cuenta: no cambia el límite solo; guarda score nuevo y avisa al admin.
- Alta idempotente por pasos (como el motor de Tesorería): reintentar no duplica.
- Revalidar documento en Odoo justo antes de crear.
- WhatsApp (OTP, sin WhatsApp, vencimiento, teléfono repetido): **se deja para el final**.

- Regla 9: contacto con límite 1 y deuda (se le bajó el límite quedando con saldo) → no se le sube el límite hasta saldar la deuda. Default: saldo total = 0; el admin puede igual.
- Regla 10: "7: Afectados" = ya tiene cuenta corriente → cae en el caso "ya tiene cuenta": solo el admin cambia el estado (etiqueta) y el límite, desde la app.

- Empresas: Veraz consulta por CUIT, sin sexo. Personas: CUIL/DNI + sexo (solo Masculino/Femenino; "No binario" eliminado). Prefijo 30/33/34 → empresa: se oculta el selector de sexo, `company_type = company`. Reglas: mismos tramos de score y condiciones (BCRA, cheques, juicios, lista negra); la de edad no aplica. Confirmar formato del informe de empresas con la API real.

## Resumen de cuenta corriente (detalle del contacto)

Pedido: vista tipo "Libro mayor de empresas" de Odoo, más clara. Columnas de Odoo se mantienen: Diario, Cuenta, Fecha factura, Fecha límite, Conciliación, Debe, Haber, Saldo. Más: sucursal, método de pago, artículos por venta (producto, cantidad, precio). Orden por fecha por defecto; ordenable y filtrable.

Estructura real verificada (prod, cliente de muestra, solo lectura): líneas `account.move.line` con cuenta `asset_receivable` (1.2.1), `parent_state = posted`.

- **Cuotas:** una factura con plazos genera N líneas (una por `date_maturity`, "plazo #1..3"). → Una fila por comprobante (`move_id`) con el total; desplegable muestra las cuotas con vencimiento y saldo de cada una.
- **Pagos en POS:** cada cobro genera 3 líneas: débito por método de pago (ej. "Centro962") + crédito del extracto (`PMAXI`, mismo `matching_number`) que se anulan entre sí, y crédito "Cuenta Corriente" que es el pago real. → Mostrar una sola fila "Pago $X — MP Maxi — Centro", aplicado a la factura que concilia.
- **Notas de crédito** (`R00700…`, `out_refund`) que revierten una factura completa (mismo número de conciliación) → fila de factura marcada "anulada por NC", ocultable.
- **Intereses** (`INTER/…`, diario "Intereses Cuentas Corrientes") y sus reversiones mensuales automáticas (`RINTER/…`) → pares que se cancelan; ocultables con "mostrar anulados".
- **Sucursal:** sale del diario ("123 - Centro", "123 - Ruta", "123 - Quiver", "B - Estribo Ventas") o del POS de origen.
- **Artículos:** `invoice_line_ids` de la factura (producto, cantidad, precio, descuento).
- **Saldo inicial:** factura "FLEXXUS - …" (diario "Saldos iniciales Ventas").

Decidido:

- **Filtro de período como Odoo:** botón con el período actual que despliega Mes / Trimestre / Año (cada uno con su selector) y "Fechas personalizadas" (desde/hasta con `DateInput`). Default: año actual. Fila "Saldo anterior" con lo acumulado antes del período.
- **Imprimir** el resumen con el estilo de la app (como `htmlChequesPropios.ts` / PDFs de órdenes), respetando filtros y agrupación de la vista.
- Pares interés/reversión: ocultos por defecto, toggle "mostrar anulados".
- **Fuera de alcance (próxima etapa):** cron que revierte intereses a cuentas que no deben generarlos.

## Resueltos (2026-11-12)

- No califica → etiqueta "1: Ocasional - Sin Cuenta".
- Ventanas de condiciones configurables en Configuración. Default: BCRA situación ≥ 2 en 24 m, cheque rechazado en 12 m, juicio en 60 m.
- Deuda/vencido para ordenar y filtrar la grilla: 2 llamadas `formatted_read_group` sobre `account.move.line` (cuenta `asset_receivable`, posted, no conciliadas) agrupadas por `partner_id` con `amount_residual:sum`; la segunda con `date_maturity < hoy` = vencido. Probado en prod (solo lectura): 901 clientes con saldo en ~2 s. Cache en memoria 5 min, se invalida al crear/modificar desde la app.
- Proveedores (etiquetas 99 y 100) ocultos por defecto; filtro "Mostrar proveedores" para verlos.
- WhatsApp OTP: al final.
