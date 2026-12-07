"use client";
import { use } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Group, Text } from "@mantine/core";
import { useTesoreriaResumen } from "@/hooks/useTesoreria";
import { fmt } from "@/lib/tesoreria";
import type { Saldos } from "@/lib/tesoreriaResumen";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { MONO } from "@/components/tesoreria/comunes";
import { NavPeriodo, PestanasTesoreria, useParamsTesoreria, type ParamsTesoreria } from "@/components/tesoreria/Navegacion";
import css from "./page.module.css";

const TH = css.kTh;
const TD = css.kTd;
// Nombre fijo al hacer scroll horizontal (celular)
const NOMBRE = css.kNombre;
const PIE: React.CSSProperties = { fontWeight: 700, background: "var(--cs-superficie)", borderTop: "1px solid var(--cs-borde-2)" };

/** Importe con signo: rojo negativo, verde positivo; el 0 se muestra como 0,00. */
const Importe = ({ v }: { v: number }) => (
  <span style={{ ...MONO, color: v < 0 ? "var(--cs-error)" : v > 0 ? "var(--cs-exito)" : "var(--cs-texto-secundario)" }}>{fmt(v || 0)}</span>
);
const Celdas = ({ s, estilo }: { s: Saldos; estilo?: React.CSSProperties }) => (
  <>
    <td className={TD} style={{ ...estilo }}><Importe v={s.inicio} /></td>
    <td className={TD} style={{ ...estilo }}><Importe v={s.movimientos} /></td>
    <td className={TD} style={{ ...estilo }}><Importe v={s.final} /></td>
  </>
);

export default function ResumenPage({ searchParams }: { searchParams: Promise<ParamsTesoreria> }) {
  const qc = useQueryClient();
  const { hoy, periodo, fecha, ir } = useParamsTesoreria(use(searchParams));
  const { data: res, isLoading, isPlaceholderData, error } = useTesoreriaResumen(periodo, fecha);
  const odooOk = res?.odooDisponible !== false;

  return (
    <div className={`page-pad ${css.div1}`} >
      <PestanasTesoreria periodo={periodo} fecha={fecha} />
      <div>
        <h2 className={css.h21}>Resumen PN</h2>
        <Text size="xs" c="dimmed">Posición neta: saldo de cada diario menos los cheques propios sin debitar.</Text>
      </div>

      {!odooOk && (
        <Alert color="red" p={8}>
          <Group justify="space-between" gap={8}>
            <Text size="sm">Odoo no está disponible. No se pueden ver los saldos.</Text>
            <Button size="xs" variant="default" onClick={() => qc.invalidateQueries({ queryKey: ["tesoreria"] })}>Reintentar</Button>
          </Group>
        </Alert>
      )}
      {error && <Alert color="red" p={8}>{(error as Error).message}</Alert>}

      <Group gap={8} wrap="wrap"><NavPeriodo periodo={periodo} fecha={fecha} hoy={hoy} ir={ir} /></Group>

      {isLoading || isPlaceholderData ? <LoadingSpinner size={20} label="Cargando saldos…" /> : res && odooOk && (
        <div className={css.div2}>
          <table className={css.table1}>
            <thead>
              <tr>
                <th className={[[TH, NOMBRE].join(" "), css.th1].filter(Boolean).join(" ")} >Diario</th>
                <th className={TH}>Saldo al inicio</th>
                <th className={TH}>Movimientos</th>
                <th className={TH}>Saldo al final</th>
              </tr>
            </thead>
            <tbody>
              {!res.filas.length && (
                <tr><td colSpan={4} className={[TD, css.td1].filter(Boolean).join(" ")} >Tesorería no tiene diarios habilitados.</td></tr>
              )}
              {res.filas.map((f) => (
                <tr key={f.diarioId}>
                  <td className={[TD, NOMBRE].join(" ")}>
                    <Link href={`/tesoreria/extracto?diario=${f.diarioId}&periodo=${periodo}&fecha=${fecha}`} title="Ver extracto" className={css.link1}>{f.nombre}</Link>
                  </td>
                  <Celdas s={f} />
                </tr>
              ))}
              <tr>
                <td className={[[TD, NOMBRE].join(" "), css.td2].filter(Boolean).join(" ")}  title="Cheques propios entregados y todavía no debitados">Cheques Propios</td>
                <Celdas s={res.cheques} />
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td className={[TD, NOMBRE, PIE].join(" ")}>Total</td>
                <Celdas s={res.total} estilo={PIE} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <Text size="xs" c="dimmed">Un clic en un diario abre su extracto del mismo período.</Text>
    </div>
  );
}
