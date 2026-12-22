import type { Metadata } from "next";
import { QueryProvider } from "@/providers/QueryProvider";
import { AppMantineProvider } from "@/providers/AppMantineProvider";
import { clasesFuentes } from "@/lib/estilosFuentes";
import { temaParaRender } from "@/lib/estilosDb";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/notifications/styles.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Casa Sonia — Compras",
  description: "Sistema de órdenes de compra Casa Sonia",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tema = await temaParaRender();
  return (
    // El esquema va en el HTML del servidor para que Mantine pinte con los tonos correctos desde el primer frame.
    <html lang="es" className={clasesFuentes} data-mantine-color-scheme={tema.esquema}>
      <head>
        {/* Tokens del tema: van en el HTML del servidor para que la primera pintura ya los use */}
        <style id="cs-tema" dangerouslySetInnerHTML={{ __html: tema.css }} />
      </head>
      <body suppressHydrationWarning>
        <AppMantineProvider paletas={tema.paletas} esquema={tema.esquema}>
          <QueryProvider>{children}</QueryProvider>
        </AppMantineProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
