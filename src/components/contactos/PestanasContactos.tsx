"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import css from "./PestanasContactos.module.css";

const TABS = [
  { href: "/contactos", label: "Contactos" },
  { href: "/contactos/intereses", label: "Intereses" },
  { href: "/contactos/creditos", label: "Créditos" },
  { href: "/contactos/recategorizacion", label: "Recategorización" },
];

/** Pestañas de la sección Contactos (mismo formato que Tesorería). Intereses, Créditos y Recategorización son solo para Admin y Manager: sin ellos no se muestra nada. */
export function PestanasContactos() {
  const pathname = usePathname();
  const { data: me } = useCurrentEmployee();
  if (me?.role !== "ADMIN" && me?.role !== "MANAGER") return null;
  return (
    <nav className={css.pestanas} aria-label="Secciones de Contactos">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={css.pestana} data-activa={pathname === t.href || undefined} aria-current={pathname === t.href ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
