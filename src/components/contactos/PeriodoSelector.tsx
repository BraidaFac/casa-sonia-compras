"use client";
import { useState } from "react";
import { ActionIcon, Button, Divider, Group, Popover, Text, UnstyledButton } from "@mantine/core";
import { Calendar, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { DateRangeInput } from "@/components/ui/DateRangeInput";
import css from "./PeriodoSelector.module.css";

export type TipoPeriodo = "mes" | "trimestre" | "anio" | "custom";
export type Periodo = { tipo: TipoPeriodo; ancla: string; desde: string; hasta: string };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** Rango [desde, hasta] del mes, trimestre o año que contiene `ancla`. */
export function rangoDe(tipo: Exclude<TipoPeriodo, "custom">, ancla: string): [string, string] {
  const [y, m] = ancla.split("-").map(Number);
  if (tipo === "mes") return [iso(y, m - 1, 1), iso(y, m, 0)];
  if (tipo === "trimestre") {
    const q = Math.floor((m - 1) / 3) * 3;
    return [iso(y, q, 1), iso(y, q + 3, 0)];
  }
  return [`${y}-01-01`, `${y}-12-31`];
}

const mover = (tipo: Exclude<TipoPeriodo, "custom">, ancla: string, n: number) => {
  const [y, m] = ancla.split("-").map(Number);
  const meses = tipo === "mes" ? 1 : tipo === "trimestre" ? 3 : 12;
  return iso(y, m - 1 + n * meses, 1);
};

function etiqueta(tipo: Exclude<TipoPeriodo, "custom">, ancla: string) {
  const [y, m] = ancla.split("-").map(Number);
  if (tipo === "mes") return `${MESES[m - 1]} ${y}`;
  if (tipo === "trimestre") {
    const q = Math.floor((m - 1) / 3) * 3;
    return `${MES_CORTO[q]} - ${MES_CORTO[q + 2]} ${y}`;
  }
  return String(y);
}

export const periodoInicial = (hoy: string): Periodo => {
  const [desde, hasta] = rangoDe("anio", hoy);
  return { tipo: "anio", ancla: hoy, desde, hasta };
};

export function textoPeriodo(p: Periodo) {
  return p.tipo === "custom" ? `${p.desde.split("-").reverse().join("/")} – ${p.hasta.split("-").reverse().join("/")}` : etiqueta(p.tipo, p.ancla);
}

/** Selector de período estilo Odoo: Mes / Trimestre / Año con flechas, o fechas personalizadas. */
export function PeriodoSelector({ value, onChange }: { value: Periodo; onChange: (p: Periodo) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [custom, setCustom] = useState(value.tipo === "custom");

  const elegir = (tipo: Exclude<TipoPeriodo, "custom">, ancla = value.ancla) => {
    const [desde, hasta] = rangoDe(tipo, ancla);
    setCustom(false);
    onChange({ tipo, ancla, desde, hasta });
  };

  const fila = (tipo: Exclude<TipoPeriodo, "custom">, label: string) => {
    const activo = value.tipo === tipo;
    const ancla = value.ancla;
    return (
      <Group key={tipo} gap={4} wrap="nowrap" justify="space-between">
        <UnstyledButton onClick={() => elegir(tipo)} className={css.unstyledButton1} aria-pressed={activo}>
          <span className={css.span1}>{activo && <Check size={14} />}</span>
          <Text size="sm" fw={activo ? 700 : 400}>{label}</Text>
        </UnstyledButton>
        <Group gap={2} wrap="nowrap">
          <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`${label} anterior`} onClick={() => elegir(tipo, mover(tipo, ancla, -1))}>
            <ChevronLeft size={14} />
          </ActionIcon>
          <Text size="sm" w={120} ta="center">{etiqueta(tipo, ancla)}</Text>
          <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`${label} siguiente`} onClick={() => elegir(tipo, mover(tipo, ancla, 1))}>
            <ChevronRight size={14} />
          </ActionIcon>
        </Group>
      </Group>
    );
  };

  return (
    <Popover opened={abierto} onChange={setAbierto} position="bottom-start" shadow="md" withinPortal>
      <Popover.Target>
        <Button variant="default" leftSection={<Calendar size={14} />} onClick={() => setAbierto((x) => !x)}>
          {textoPeriodo(value)}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <div className={css.div1}>
          {fila("mes", "Mes")}
          {fila("trimestre", "Trimestre")}
          {fila("anio", "Año")}
          <Divider my={6} />
          <UnstyledButton onClick={() => setCustom(true)} className={css.unstyledButton2} aria-pressed={value.tipo === "custom"}>
            <span className={css.span1}>{value.tipo === "custom" && <Check size={14} />}</span>
            <Text size="sm" fw={value.tipo === "custom" ? 700 : 400}>Fechas personalizadas</Text>
          </UnstyledButton>
          {custom && (
            <DateRangeInput
              size="sm"
              aria-label="Desde y hasta"
              value={[value.desde, value.hasta]}
              onChange={(desde, hasta) => onChange({ tipo: "custom", ancla: desde, desde, hasta })}
              popoverProps={{ withinPortal: false }}
            />
          )}
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}
