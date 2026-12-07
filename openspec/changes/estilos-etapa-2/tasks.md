# Tasks

## 1. Migración automática

- [x] 1.1 Codemod de `style` estáticos y mixtos a CSS Modules (D1–D3) sobre todos los módulos. Verificado: `npx tsc --noEmit` limpio y `pnpm estilos:check` sin literales.
- [x] 1.2 Conversión de constantes de estilo (`TH`, `TD`, `SECTION`, `NUM`, …) a clases. Verificado: 33 de 37 convertidas; las 4 restantes (`MONO`, `tdBase`, `tdZero`, `PIE`) solo tienen tokens.
- [x] 1.3 Renombrar las variables históricas a `--cs-*` en todo `src`. Verificado: `grep -rn "var(--\(bg\|text2\|accent\))" src` vacío.
- [x] 1.4 Corregir los efectos colaterales: clases duplicadas de la segunda pasada, imports dobles, import antes de `"use client"`. Verificado: sin selectores duplicados en los `.module.css` y las páginas responden 200.

## 2. Verificación visual

- [x] 2.1 Comparar los estilos computados contra el último commit en Órdenes, Nueva orden, Existencias, Promociones, Inventario, Historial Odoo y Empleados. Sin regresiones no buscadas.
- [ ] 2.2 Comparar Tesorería (vista general, extracto, resumen), Configuración y los detalles de inventario y orden. Requiere una sesión iniciada en la versión base.
- [ ] 2.3 Recorrer Contactos con un tema cambiado (no existe en el último commit, así que no hay base para comparar).

## 3. Cierre de la etapa

- [x] 3.1 Pasar a `error` la regla `no-restricted-syntax` de ESLint y quitar los alias de `src/styles/theme.css`. Verificado con `pnpm lint` y `grep -rn "var(--\(bg\|surface\|text\|accent\|border\|font-\)" src`.
- [x] 3.2 Actualizar `docs/diseno.md` (criterio de inline dinámico permitido, mapeo D3) y la deuda en `docs/arquitectura.md`. `pnpm build` sin errores.
