// Catálogo precargado (auto-hospedado por next/font; el navegador solo descarga las que el tema usa).
// Los ids y nombres visibles están en FUENTES_PRECARGADAS (src/lib/estilosTema.ts); mantener ambos alineados.
import {
  DM_Mono, DM_Sans, Instrument_Serif, Inter, JetBrains_Mono, Lato, Montserrat, Playfair_Display, Poppins, Roboto, Source_Sans_3, Syne,
} from "next/font/google";


const syne = Syne({ variable: "--cs-ff-syne", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700", "800"] });
const dmSans = DM_Sans({ variable: "--cs-ff-dm-sans", subsets: ["latin", "latin-ext"], weight: ["300", "400", "500", "600"] });
const dmMono = DM_Mono({ variable: "--cs-ff-dm-mono", subsets: ["latin", "latin-ext"], weight: ["300", "400", "500"] });
const inter = Inter({ variable: "--cs-ff-inter", subsets: ["latin", "latin-ext"], preload: false });
const roboto = Roboto({ variable: "--cs-ff-roboto", subsets: ["latin", "latin-ext"], preload: false });
const montserrat = Montserrat({ variable: "--cs-ff-montserrat", subsets: ["latin", "latin-ext"], preload: false });
const poppins = Poppins({ variable: "--cs-ff-poppins", subsets: ["latin", "latin-ext"], weight: ["300", "400", "500", "600", "700"], preload: false });
const lato = Lato({ variable: "--cs-ff-lato", subsets: ["latin", "latin-ext"], weight: ["300", "400", "700"], preload: false });
const sourceSans = Source_Sans_3({ variable: "--cs-ff-source-sans-3", subsets: ["latin", "latin-ext"], preload: false });
const playfair = Playfair_Display({ variable: "--cs-ff-playfair-display", subsets: ["latin", "latin-ext"], preload: false });
const jetbrains = JetBrains_Mono({ variable: "--cs-ff-jetbrains-mono", subsets: ["latin", "latin-ext"], preload: false });
const instrumentSerif = Instrument_Serif({ variable: "--cs-ff-instrument-serif", subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"], preload: false });

/** Clases que definen las variables `--cs-ff-<id>` en <html>. */
export const clasesFuentes = [syne, dmSans, dmMono, inter, roboto, montserrat, poppins, lato, sourceSans, playfair, jetbrains, instrumentSerif]
  .map((f) => f.variable)
  .join(" ");
