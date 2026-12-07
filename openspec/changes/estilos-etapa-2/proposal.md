# Proposal

## Why

La etapa 1 (`sistema-estilos`) hizo que todos los colores y fuentes salgan del tema. Pero quedaban ~986 `style={{}}` con tamaños, radios y espaciados escritos a mano. Esos valores no respondían a los tokens de tamaño y radio, y eran la principal fuente de inconsistencia entre pantallas.

## What Changes

- Todo `style` estático de los módulos pasa a una clase de CSS Module al lado del componente (`<Componente>.module.css`).
  - Son 916 objetos migrados en 75 archivos.
- Los tamaños de fuente y los radios se expresan relativos a los tokens. Así un cambio en Configuración → Estilos escala toda la app de forma proporcional. Ejemplos:
  - 13 px → `calc(var(--cs-tam-texto) - 1px)`
  - 6 px → promedio de radio chico y radio medio
  - El detalle está en design.md.
- Las constantes de estilo compartidas (`TH`, `TD`, `SECTION`, `NUM`…) pasan a ser clases; la constante conserva el nombre de la clase.
- Las variables históricas (`--bg`, `--text2`, `--accent`…) se reemplazan por `--cs-*` en todo `src`.
- Solo quedan inline los valores que dependen del estado en runtime: activo/inactivo, anchos calculados, colores de datos.
  - Esos valores siempre usan `var(--cs-…)` y nunca literales.
  - El chequeo `pnpm estilos:check` y la regla de ESLint lo controlan.
- Corrección de la etapa 1: botones y campos heredan del radio mediano, porque el radio por defecto de Mantine 9 es `md` (8 px) y no `sm`.

## Capabilities

### New Capabilities

Ninguna. Es un refactor: el comportamiento especificado en `estilos` no cambia.

### Modified Capabilities

Ninguna.

## Fuera de alcance

- Los `style` dinámicos que dependen del estado o de datos (ver criterio arriba).
- Los HTML de impresión.

## Impact

- 75 archivos `.module.css` nuevos y los `.tsx` correspondientes de todos los módulos.
- Sin cambios de API, base de datos ni permisos.
- **Roles**: todos, sin cambios.
- **Odoo**: no se lee ni escribe.
