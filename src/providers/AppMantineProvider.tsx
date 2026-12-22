"use client";
import { useMemo } from "react";
import { Button, MantineProvider, SegmentedControl, createTheme, type MantineColorsTuple } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import type { EsquemaColor, PaletasMantine } from "@/lib/estilosTema";

// Las paletas se generan en el servidor desde el tema guardado (src/lib/estilosTema.ts → paletasMantine).
// Tipografía, radios y tamaños apuntan a los tokens --cs-*; los overrides por componente están en src/styles/mantine.css.
function temaMantine(paletas: PaletasMantine) {
  return createTheme({
    primaryColor: "amber",
    colors: Object.fromEntries(Object.entries(paletas).map(([k, v]) => [k, v as unknown as MantineColorsTuple])),
    fontFamily: "var(--cs-texto-fuente)",
    fontFamilyMonospace: "var(--cs-numeros-fuente)",
    headings: { fontFamily: "var(--cs-titulo-fuente)" },
    radius: {
      xs: "calc(var(--cs-radio-chico) / 2)",
      sm: "var(--cs-radio-chico)",
      md: "var(--cs-radio-medio)",
      lg: "var(--cs-radio-grande)",
      xl: "32px",
    },
    fontSizes: {
      xs: "var(--cs-tam-texto-chico)",
      sm: "var(--cs-tam-texto)",
      md: "calc(var(--cs-tam-texto) + 2px)",
      lg: "calc(var(--cs-tam-texto) + 4px)",
      xl: "calc(var(--cs-tam-texto) + 6px)",
    },
    // Únicos breakpoints de la app: 639 / 1023 px (ver src/lib/breakpoints.ts)
    breakpoints: { xs: "36em", sm: "40em", md: "64em", lg: "75em", xl: "88em" },
    components: {
      Button: Button.extend({ defaultProps: { color: "boton" } }),
      // En claro Mantine usa gray-1, que sale del texto secundario; se ata al fondo de campos.
      SegmentedControl: SegmentedControl.extend({ styles: { root: { backgroundColor: "var(--cs-superficie-2)" } } }),
    },
  });
}

export function AppMantineProvider({ children, paletas, esquema }: { children: React.ReactNode; paletas: PaletasMantine; esquema: EsquemaColor }) {
  const theme = useMemo(() => temaMantine(paletas), [paletas]);
  // Claro u oscuro según el fondo del tema (esquemaDeColor); no lo elige el usuario.
  // defaultColorScheme también: Mantine lo aplica al montar, antes que el forzado (evita un parpadeo).
  return (
    <MantineProvider theme={theme} defaultColorScheme={esquema} forceColorScheme={esquema}>
      <Notifications position="top-right" zIndex={200} />
      {children}
    </MantineProvider>
  );
}
