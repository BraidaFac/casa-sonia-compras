import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Sistema de estilos: nada de valores visuales literales en `style` (usar tokens --cs-* o CSS Modules).
  // Etapa 2 cerrada: error. Valores dinámicos (estado/datos) se permiten si usan var(--cs-…).
  {
    files: ["src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXAttribute[name.name='style'] Property[key.name=/^(color|background|backgroundColor|borderColor|fontFamily|boxShadow|fontSize|borderRadius)$/] > Literal[raw=/^[\"'](?!var\\(|calc\\(var\\(|color-mix\\(in srgb, var\\()/]",
          message: "Valor visual literal en style: usar un token var(--cs-…) o una clase de CSS Module.",
        },
        {
          selector:
            "JSXAttribute[name.name='style'] Property[key.name=/^(fontSize|borderRadius)$/] > Literal[raw=/^\\d/]",
          message: "Tamaño o radio literal en style: usar un token var(--cs-…) o una clase de CSS Module.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Cliente de Prisma generado
    "prisma/generated/**",
  ]),
]);

export default eslintConfig;
