"use client";
import { Badge } from "@mantine/core";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { EstadoCuenta } from "@/lib/contactosReglas";
import css from "./comunes.module.css";

export const pesos = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 });
export const pesosCortos = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
export const fecha = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");

/** Color fijo por etiqueta (mismo id → mismo color en todas las grillas) para distinguir categorías de un vistazo. */
const COLORES_ETIQUETA = ["blue", "teal", "grape", "orange", "cyan", "pink", "lime", "indigo", "yellow", "violet", "green", "red"] as const;
export const colorEtiqueta = (id: number) => COLORES_ETIQUETA[id % COLORES_ETIQUETA.length];

export const TH = css.kTh;
export const TD = css.kTd;
export const NUM = `${TD} ${css.kNum}`;
/** Encabezado de columna numérica (alineado a la derecha como sus valores). */
export const TH_NUM = `${TH} ${css.kThNum}`;
export const SECTION = css.kSection;
export const H2 = css.kH2;

const ESTADOS: Record<EstadoCuenta, { label: string; color: string; variant: "light" | "filled" }> = {
  CON: { label: "Habilitada", color: "green", variant: "light" },
  SIN: { label: "Cerrada", color: "red", variant: "light" },
  NUNCA: { label: "Sin cuenta", color: "gray", variant: "light" },
  NEGRA: { label: "Lista negra", color: "red", variant: "filled" },
};

export function EstadoBadge({ estado }: { estado: EstadoCuenta }) {
  const e = ESTADOS[estado];
  return <Badge color={e.color} variant={e.variant} size="sm">{e.label}</Badge>;
}

/** Encabezado ordenable: clic alterna asc/desc; `aria-sort` para lectores de pantalla. */
export function ThOrden({ label, col, orden, dir, onOrden, num }: {
  label: string;
  col: string;
  orden: string;
  dir: "asc" | "desc";
  onOrden: (col: string) => void;
  num?: boolean;
}) {
  const activo = orden === col;
  return (
    <th className={TH} style={{ textAlign: num ? "right" : "left" }} aria-sort={activo ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => onOrden(col)}
        className={css.button1} style={{ color: activo ? "var(--cs-acento)" : "inherit" }}
      >
        {label}
        {activo && (dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
      </button>
    </th>
  );
}

/** Orden genérico por clave para tablas del lado del cliente. */
export function ordenar<T>(xs: T[], key: keyof T, dir: "asc" | "desc"): T[] {
  const s = dir === "asc" ? 1 : -1;
  return [...xs].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === "number" ? x - (y as number) : String(x).localeCompare(String(y), "es")) * s;
  });
}
