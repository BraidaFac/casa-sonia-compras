# Design

## Context

Ver proposal.md. Partíamos de 1.126 `style`: 744 estáticos, 108 mixtos, 154 dinámicos, 120 con spread y 135 referencias a constantes.

## Decisions

### D1. Migración automática con el AST de TypeScript

Un codemod recorre los `style={{…}}`:
- Las propiedades literales se mueven a una clase del CSS Module del archivo. Los objetos idénticos de un mismo archivo comparten clase.
- Las propiedades dinámicas quedan inline.

Solo actúa sobre elementos HTML, componentes de `@mantine/*`, `lucide-react` y `next/link`, que aceptan `className`.

**Alternativa descartada**: la migración manual. Con unos 1.000 objetos, el riesgo de error humano es mayor que el de una transformación determinista que después se verifica.

### D2. Precedencia

Un `style` inline le ganaba a todo. Para conservar esa precedencia, la clase usa un selector doble (`.x.x`) cuando el elemento es un componente de Mantine o ya tiene otra clase. Así le gana a los estilos propios de Mantine y a las clases de constantes importadas, sin depender del orden de carga del CSS.

### D3. Tamaños y radios relativos a tokens

| Literal | Token |
|---|---|
| 7–10 px | `calc(var(--cs-tam-etiqueta) - n)` |
| 11 px | `--cs-tam-etiqueta` |
| 12 px | `--cs-tam-texto-chico` |
| 13 px | `calc(var(--cs-tam-texto) - 1px)` |
| 14 px | `--cs-tam-texto` |
| 15–19 px | `--cs-tam-titulo-seccion` ± n |
| 20+ px | `--cs-tam-titulo-pagina` ± n o × factor |

Radios:
- 2–5 → `--cs-radio-chico`
- 6–12 → `--cs-radio-medio`
- 16+ → `--cs-radio-grande` (en todos los casos ± la diferencia)
- Las formas (`50%`, 999 px) quedan literales.

Con el tema por defecto, cada `calc` da exactamente el valor original.

### D4. Nombres de clase

Las clases generadas se nombran por tag y número (`div3`, `text2`). Son poco descriptivas, pero son locales al archivo. Se pueden renombrar a mano cuando se toque cada componente; en este cambio se priorizó un diff determinista.

## Risks / Trade-offs

- **[Riesgo] Una regresión visual por cascada o por una conversión de unidades.**
  → Mitigación: se compararon los estilos computados de cada elemento con texto contra la versión del último commit (worktree en otro puerto). Diferencias encontradas y resueltas:
  - el radio de inputs y botones (bug de la etapa 1, corregido);
  - el import antes de `"use client"` en 3 archivos (corregido);
  - el `line-height` del título (corregido).

  El resto son cambios buscados: márgenes del `PageHeader`, el blanco pasado al texto del tema, y la misma notación de color en `color-mix`.
- **[Trade-off] Nombres de clase genéricos.** → Ver D4.
