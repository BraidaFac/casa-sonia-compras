"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Badge, Button, Group, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { ChevronDown, ChevronRight } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { PageHeader } from "@/components/ui/Base";
import { PestanasContactos } from "@/components/contactos/PestanasContactos";
import {
  fecha,
  NUM,
  ordenar,
  pesos,
  SECTION,
  TD,
  TH,
  TH_NUM,
  ThOrden,
} from "@/components/contactos/comunes";
import {
  api,
  useCreditosEjecuciones,
  useCreditosPrevia,
  type EjecucionCreditos,
} from "@/hooks/useContactos";
import type { CuentaPrevia } from "@/lib/contactosCreditos";
import css from "./page.module.css";

const plural = (n: number, s: string, p = `${s}s`) => `${n} ${n === 1 ? s : p}`;

export default function CreditosPage() {
  const qc = useQueryClient();
  const previa = useCreditosPrevia();
  const ejs = useCreditosEjecuciones();
  const [confirmar, setConfirmar] = useState(false);
  const [ejecutando, setEjecutando] = useState(false);

  async function ejecutar() {
    setEjecutando(true);
    try {
      const r = await api<{
        estado: string;
        contactos: number;
        aplicaciones: number;
        errores: number;
        importeTotal: number;
        motivo: string | null;
      }>("/api/contactos/creditos/ejecutar", { method: "POST" });
      notifications.show(
        r.estado === "NO_REALIZADA"
          ? { color: "red", title: "No se realizó", message: r.motivo ?? "" }
          : {
              color: r.errores === 0 ? "green" : "red",
              message: `Aplicados ${pesos(r.importeTotal)} en ${plural(r.aplicaciones, "conciliación", "conciliaciones")} de ${plural(r.contactos, "contacto")}. Errores: ${r.errores}.`,
            },
      );
    } catch (e) {
      notifications.show({ color: "red", message: (e as Error).message });
    } finally {
      setEjecutando(false);
      setConfirmar(false);
      await qc.invalidateQueries({ queryKey: ["contactos"] });
    }
  }

  const p = previa.data;
  const n = p?.cuentas.reduce((s, c) => s + c.aplicaciones.length, 0) ?? 0;
  return (
    <div className={css.pagina}>
      <PageHeader titulo="Contactos" />
      <PestanasContactos />
      <Text size="sm" c="dimmed">Aplicación de créditos a favor contra las facturas pendientes de cada cliente</Text>
      <Stack gap="lg" mt="md">
        <section className={SECTION} aria-labelledby="h-previa">
          <Group justify="space-between" mb="sm">
            <Text id="h-previa" fw={600}>
              Pendientes de aplicar
            </Text>
            <Button
              onClick={() => setConfirmar(true)}
              disabled={!p?.cuentas.length}
            >
              Aplicar ahora
            </Button>
          </Group>
          <Text size="sm" c="dimmed" mb="md">
            Se aplica automáticamente todas las noches a las 3:30. Cada crédito
            (pagos, notas de crédito, saldos iniciales) cancela las cuotas de
            facturas por orden de vencimiento. Los intereses de contactos
            exentos y los débitos que no son facturas no se tocan.
          </Text>
          {previa.error ? (
            <Alert color="red">{(previa.error as Error).message}</Alert>
          ) : !p ? (
            <LoadingSpinner size={20} label="Buscando créditos en Odoo…" />
          ) : !p.cuentas.length ? (
            <Text size="sm" c="dimmed">
              No hay créditos para aplicar.
            </Text>
          ) : (
            <>
              <Text size="sm" mb="sm">
                {plural(p.cuentas.length, "contacto")} ·{" "}
                {plural(n, "conciliación", "conciliaciones")} por{" "}
                {pesos(p.total)}
              </Text>
              <Cuentas cuentas={p.cuentas} />
            </>
          )}
        </section>

        <section className={SECTION} aria-labelledby="h-ejecuciones">
          <Text id="h-ejecuciones" fw={600} mb="sm">
            Ejecuciones
          </Text>
          {ejs.error ? (
            <Alert color="red">{(ejs.error as Error).message}</Alert>
          ) : !ejs.data ? (
            <LoadingSpinner size={20} label="Cargando…" />
          ) : !ejs.data.ejecuciones.length ? (
            <Text size="sm" c="dimmed">
              Todavía no hubo ejecuciones.
            </Text>
          ) : (
            <Ejecuciones ejecuciones={ejs.data.ejecuciones} />
          )}
        </section>
      </Stack>

      <Modal
        opened={confirmar}
        onClose={() => setConfirmar(false)}
        title="Aplicar créditos"
        centered
      >
        <Text size="sm" mb="md">
          Se van a conciliar en Odoo {plural(n, "par", "pares")} crédito/cuota
          por {pesos(p?.total ?? 0)} en{" "}
          {plural(p?.cuentas.length ?? 0, "contacto")}. Se recalcula con los
          saldos del momento. No se deshace desde la app: se desconcilia en
          Odoo.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setConfirmar(false)}>
            Cancelar
          </Button>
          <Button onClick={ejecutar} loading={ejecutando}>
            Aplicar
          </Button>
        </Group>
      </Modal>
    </div>
  );
}

function Detalle({
  abierto,
  onClick,
}: {
  abierto: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="subtle"
      size="compact-xs"
      aria-label="Ver detalle"
      onClick={onClick}
    >
      {abierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
    </Button>
  );
}

const COLS_CUENTAS: {
  col: keyof CuentaPrevia;
  label: string;
  num?: boolean;
}[] = [
  { col: "contacto", label: "Contacto" },
  { col: "credito", label: "Crédito", num: true },
  { col: "deuda", label: "Deuda en facturas", num: true },
  { col: "aplicar", label: "A aplicar", num: true },
];

function Cuentas({ cuentas }: { cuentas: CuentaPrevia[] }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  const [orden, setOrden] = useState<{
    col: keyof CuentaPrevia;
    dir: "asc" | "desc";
  }>({ col: "contacto", dir: "asc" });
  const onOrden = (col: string) =>
    setOrden((o) => ({
      col: col as keyof CuentaPrevia,
      dir: o.col === col && o.dir === "asc" ? "desc" : "asc",
    }));
  return (
    <div className={css.tabla}>
      <table className={css.table}>
        <thead>
          <tr className={css.fila}>
            <th className={TH} />
            {COLS_CUENTAS.map((c) => (
              <ThOrden
                key={c.col}
                col={c.col}
                label={c.label}
                num={c.num}
                orden={orden.col}
                dir={orden.dir}
                onOrden={onOrden}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {ordenar(cuentas, orden.col, orden.dir).map((c) => (
            <Fragment key={c.partnerId}>
              <tr className={css.fila}>
                <td className={[TD, css.check].join(" ")}>
                  <Detalle
                    abierto={abierta === c.partnerId}
                    onClick={() =>
                      setAbierta(abierta === c.partnerId ? null : c.partnerId)
                    }
                  />
                </td>
                <td className={[TD, css.nombre].join(" ")}>
                  <Link href={`/contactos/${c.partnerId}`}>{c.contacto}</Link>
                </td>
                <td className={NUM}>{pesos(c.credito)}</td>
                <td className={NUM}>{pesos(c.deuda)}</td>
                <td className={NUM}>{pesos(c.aplicar)}</td>
              </tr>
              {abierta === c.partnerId && (
                <tr className={css.fila}>
                  <td colSpan={5} className={css.detalle}>
                    {c.aplicaciones.map((a) => (
                      <Text
                        key={`${a.creditoLineId}-${a.deudaLineId}`}
                        size="xs"
                        c="dimmed"
                      >
                        <span className={css.doc}>{a.creditoComprobante}</span>{" "}
                        → <span className={css.doc}>{a.deudaComprobante}</span>{" "}
                        (vence {fecha(a.vencimiento)}) · {pesos(a.importe)}
                      </Text>
                    ))}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ESTADOS: Record<string, { label: string; color: string }> = {
  OK: { label: "OK", color: "green" },
  CON_ERRORES: { label: "Con errores", color: "red" },
  NO_REALIZADA: { label: "No realizada", color: "gray" },
  EN_CURSO: { label: "En curso", color: "blue" },
  ABANDONADA: { label: "Abandonada", color: "orange" },
};

function Ejecuciones({ ejecuciones }: { ejecuciones: EjecucionCreditos[] }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  return (
    <div className={css.tabla}>
      <table className={css.table}>
        <thead>
          <tr className={css.fila}>
            {["", "Inicio", "Origen", "Estado"].map((h, i) => (
              <th key={i} className={TH}>
                {h}
              </th>
            ))}
            {["Contactos", "Conciliaciones", "Importe", "Errores"].map((h) => (
              <th key={h} className={TH_NUM}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ejecuciones.map((e) => {
            const est = ESTADOS[e.estado] ?? { label: e.estado, color: "gray" };
            return (
              <Fragment key={e.id}>
                <tr className={css.fila}>
                  <td className={[TD, css.check].join(" ")}>
                    {(e.detalle.length > 0 || !!e.motivo) && (
                      <Detalle
                        abierto={abierta === e.id}
                        onClick={() =>
                          setAbierta(abierta === e.id ? null : e.id)
                        }
                      />
                    )}
                  </td>
                  <td className={TD}>
                    {new Date(e.inicio).toLocaleString("es-AR")}
                  </td>
                  <td className={TD}>
                    {e.origen === "AUTOMATICA"
                      ? "Automática"
                      : `Manual · ${e.usuario ?? "—"}`}
                  </td>
                  <td className={TD}>
                    <Badge size="sm" variant="light" color={est.color}>
                      {est.label}
                    </Badge>
                  </td>
                  <td className={NUM}>{e.contactos}</td>
                  <td className={NUM}>{e.aplicaciones}</td>
                  <td className={NUM}>{pesos(e.importeTotal)}</td>
                  <td className={NUM}>{e.errores}</td>
                </tr>
                {abierta === e.id && (
                  <tr className={css.fila}>
                    <td colSpan={8} className={css.detalle}>
                      {e.motivo && (
                        <Text size="sm" mb="xs">
                          {e.motivo}
                        </Text>
                      )}
                      {e.detalle.map((d) => (
                        <Text
                          key={d.id}
                          size="xs"
                          c={d.estado === "ERROR" ? "red" : "dimmed"}
                        >
                          {d.contacto} · {d.creditoComprobante ?? "—"} →{" "}
                          {d.deudaComprobante ?? "—"}
                          {d.vencimiento
                            ? ` (vence ${fecha(d.vencimiento)})`
                            : ""}{" "}
                          · {pesos(d.importe)} · {d.estado}
                          {d.error ? ` — ${d.error}` : ""}
                        </Text>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
