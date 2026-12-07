# Tasks

## 1. Odoo: lectura y planificación

- [x] 1.1 Script de solo lectura `scripts/explorar-creditos.mts`: contactos con crédito y deuda, sus líneas abiertas por vencimiento y el `ir.cron` «Créditos». Verificar que corre con `node --env-file=.env` y que lista los contactos con crédito y deuda de producción (14 al 2026-11-15)
- [x] 1.2 En `src/lib/odooContactos.ts`: `lineasAbiertasCreditos(partnerIds?)`, que devuelve por contacto comercial los créditos (cualquier tipo) y las deudas (`out_invoice`, sin intereses de exentos), y `setCreditosPorAplicar(partnerId, valor)`. Verificar con el script que, para un contacto de muestra, las líneas coinciden con las que muestra Odoo
- [x] 1.3 `src/lib/contactosCreditos.ts`: `planificarAplicaciones(creditos, deudas)` puro (greedy por vencimiento, importes en centavos) y `scripts/verificar-contactos-creditos.mts` con `assert`: dos facturas cruzadas por vencimiento, sobra crédito, sobra deuda, sin deuda, centavos. Verificar que el script pasa
- [ ] 1.4 `conciliarPar(creditoLineId, deudaLineId)` con `account.move.line.reconcile`. Verificar contra Odoo de staging con un contacto real: la cuota queda pagada o parcialmente pagada, el crédito baja por el mismo importe y la ficha lo refleja

## 2. Ejecución y registro

- [x] 2.1 Prisma: modelos `CreditoEjecucion` y `CreditoAplicacion`; `pnpm db:migrate` y `pnpm db:generate`. Verificar que la migración aplica en dev
- [x] 2.2 `aplicarCreditos({ origen, usuarioId?, soloPrevia })` en `contactosCreditos.ts`: lock `EN_CURSO` (abandonada a los 30 minutos, `EjecucionEnCurso`), `NO_REALIZADA` si la escritura está deshabilitada, relectura y replanificación por contacto, corte del contacto ante un error sin cortar el resto, actualización de `x_studio_creditos_por_aplicar` e `invalidarListado()`. Extender el script `assert` con Odoo simulado: una segunda corrida no concilia nada, una ejecución concurrente es rechazada y un error en un contacto no detiene a los demás
- [x] 2.3 Rutas `GET /api/contactos/creditos/previa`, `POST /api/contactos/creditos/ejecutar` (409 si hay otra en curso) y `GET /api/contactos/creditos/ejecuciones`, con `withAuth` `ADMIN`/`MANAGER`; hook `useCreditos` y claves en `queryKeys.ts`. Verificar 403 con `EMPLEADO` y 409 con dos POST simultáneos

## 3. Pantalla y permisos

- [x] 3.1 Permisos de `/contactos/creditos`: regla en `src/proxy.ts` (`ADMIN`/`MANAGER`), pestaña «Créditos» en `PestanasContactos` solo para esos roles, fila en la matriz de `docs/arquitectura.md`. Verificar en `pnpm dev` que `EMPLEADO_BASICO` es redirigido y no ve las pestañas
- [ ] 3.2 Página `/contactos/creditos`: resumen, tabla por contacto expandible con los pares (comprobante del crédito, comprobante y vencimiento de la cuota, importe), «Aplicar ahora» con confirmación (cantidad e importe) e historial de ejecuciones con detalle. Usar `PageHeader` y los componentes de `src/components/ui`. Verificar en `pnpm dev` contra staging (vista previa, ejecución manual, historial) y que `pnpm estilos:check` pasa

## 4. Programación

- [x] 4.1 `src/instrumentation.ts`: registrar cada job según su variable (sin cortar todo si falta `CONTACTOS_INTERESES_CRON`) y sumar el de créditos con `CONTACTOS_CREDITOS_CRON=1`, `CONTACTOS_CREDITOS_CRON_EXPR || "30 3 * * *"`, zona Argentina, `protect` y guardia `__cronCreditos`. Coordinar con la sesión de `contactos-intereses`, que es dueña del archivo. Verificar en dev, con la expresión cada minuto, que se registra una ejecución automática y que, con la escritura deshabilitada, queda `NO_REALIZADA` con su motivo
- [x] 4.2 Agregar `CONTACTOS_CREDITOS_CRON` (y `_EXPR`) a `.env.example` y `docker-compose.vps.yml`, y documentar la tarea y las variables en `docs/arquitectura.md`. Verificar que `pnpm build` y `pnpm lint` pasan

## Workflow follow-up

- En producción: revisar la vista previa, hacer la primera ejecución manual y controlar en Odoo dos o tres contactos antes de habilitar `CONTACTOS_CREDITOS_CRON=1`.
- Archivar con `/opsx:archive` después de `contactos` y `contactos-intereses`.
