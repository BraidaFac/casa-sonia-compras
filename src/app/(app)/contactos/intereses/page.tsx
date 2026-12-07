"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Badge, Button, Group, Modal, Stack, Tabs, Text, Textarea } from "@mantine/core";
import { useSessionStorage } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { ChevronDown, ChevronRight } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { PageHeader } from "@/components/ui/Base";
import { PestanasContactos } from "@/components/contactos/PestanasContactos";
import { fecha, NUM, pesos, SECTION, TD, TH } from "@/components/contactos/comunes";
import { SeleccionContactos } from "@/components/contactos/SeleccionContactos";
import { api, useInteresesEjecuciones, useInteresesPrevia, type EjecucionIntereses } from "@/hooks/useContactos";
import css from "./page.module.css";

export default function InteresesPage() {
  const [tab, setTab] = useSessionStorage<string | null>({ key: "contactos-intereses-tab", defaultValue: "exentos" });
  return (
    <div className={css.pagina}>
      <PageHeader titulo="Contactos" />
      <PestanasContactos />
      <Text size="sm" c="dimmed">Contactos exentos y reversión de intereses de cuenta corriente</Text>
      <Tabs value={tab} onChange={setTab} mt="md" keepMounted={false}>
        <Tabs.List mb="lg">
          <Tabs.Tab value="exentos">Exentos</Tabs.Tab>
          <Tabs.Tab value="reversion">Reversión</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="exentos"><Exentos /></Tabs.Panel>
        <Tabs.Panel value="reversion"><Reversion /></Tabs.Panel>
      </Tabs>
    </div>
  );
}

// ─── Exentos ────────────────────────────────────────────────────────────────

function Exentos() {
  const qc = useQueryClient();
  const [lote, setLote] = useState<{ exento: boolean; ids: number[]; limpiar: () => void } | null>(null);

  async function terminado(r: { cambiados: number; omitidos: number }) {
    lote?.limpiar();
    setLote(null);
    notifications.show({ color: "green", message: `${r.cambiados} contacto${r.cambiados === 1 ? "" : "s"} actualizado${r.cambiados === 1 ? "" : "s"}${r.omitidos ? `, ${r.omitidos} ya estaba${r.omitidos === 1 ? "" : "n"} así` : ""}.` });
    await qc.invalidateQueries({ queryKey: ["contactos"] });
  }

  return (
    <>
      <SeleccionContactos
        storageKey="contactos-intereses-exentos"
        filtros={["exento"]}
        columnas={["exento"]}
        acciones={(sel, limpiar) => {
          const exentos = [...sel].filter(([, e]) => e).map(([id]) => id);
          const noExentos = [...sel].filter(([, e]) => !e).map(([id]) => id);
          return (
            <>
              {exentos.length > 0 && <Button variant="default" color="red" onClick={() => setLote({ exento: false, ids: exentos, limpiar })}>Quitar exención ({exentos.length})</Button>}
              {noExentos.length > 0 && <Button onClick={() => setLote({ exento: true, ids: noExentos, limpiar })}>Marcar exentos ({noExentos.length})</Button>}
            </>
          );
        }}
      />
      {lote && <ModalLote exento={lote.exento} ids={lote.ids} onClose={() => setLote(null)} onListo={terminado} />}
    </>
  );
}

function ModalLote({ exento, ids, onClose, onListo }: { exento: boolean; ids: number[]; onClose: () => void; onListo: (r: { cambiados: number; omitidos: number }) => void }) {
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const n = ids.length;

  async function aplicar() {
    setGuardando(true);
    setErr(null);
    try {
      const total = { cambiados: 0, omitidos: 0 };
      for (let i = 0; i < ids.length; i += 100) { // la API acepta hasta 100 por llamada
        const r = await api<{ cambiados: number; omitidos: number }>("/api/contactos/exentos", { method: "PUT", body: JSON.stringify({ ids: ids.slice(i, i + 100), exento, motivo }) });
        total.cambiados += r.cambiados;
        total.omitidos += r.omitidos;
      }
      onListo(total);
    } catch (e) {
      setErr((e as Error).message);
      setGuardando(false);
    }
  }

  return (
    <Modal opened onClose={onClose} title={exento ? "Marcar exentos de intereses" : "Quitar exención de intereses"} centered>
      <Stack gap="md">
        <Text size="sm">
          {exento
            ? `Se marcan ${n} contacto${n === 1 ? "" : "s"} como exento${n === 1 ? "" : "s"}. Sus intereses pendientes se revierten en la próxima ejecución.`
            : `Se quita la exención a ${n} contacto${n === 1 ? "" : "s"}. Los intereses ya revertidos no se restauran.`}
        </Text>
        <Textarea label="Motivo (opcional, para todo el lote)" minRows={2} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
        {err && <Alert color="red">{err}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={aplicar} loading={guardando} color={exento ? undefined : "red"}>{exento ? "Marcar exentos" : "Quitar exención"}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// ─── Reversión ──────────────────────────────────────────────────────────────

function Reversion() {
  const qc = useQueryClient();
  const previa = useInteresesPrevia(true);
  const ejs = useInteresesEjecuciones(true);
  const [confirmar, setConfirmar] = useState(false);
  const [ejecutando, setEjecutando] = useState(false);

  async function ejecutar() {
    setEjecutando(true);
    try {
      const r = await api<{ estado: string; revertidos: number; omitidos: number; errores: number; motivo: string | null }>("/api/contactos/intereses/ejecutar", { method: "POST" });
      notifications.show(r.estado === "NO_REALIZADA"
        ? { color: "red", title: "No se realizó", message: r.motivo ?? "" }
        : { color: r.errores === 0 ? "green" : "red", message: `Revertidos: ${r.revertidos}. Omitidos: ${r.omitidos}. Errores: ${r.errores}.` });
    } catch (e) {
      notifications.show({ color: "red", message: (e as Error).message });
    } finally {
      setEjecutando(false);
      setConfirmar(false);
      await qc.invalidateQueries({ queryKey: ["contactos"] });
    }
  }

  const p = previa.data;
  return (
    <Stack gap="lg">
      <section className={SECTION} aria-labelledby="h-previa">
        <Group justify="space-between" mb="sm">
          <Text id="h-previa" fw={600}>Pendientes de revertir</Text>
          <Button onClick={() => setConfirmar(true)} disabled={!p?.aRevertir.length}>Revertir ahora</Button>
        </Group>
        <Text size="sm" c="dimmed" mb="md">Se revierte automáticamente todas las noches a las 3:00. Los intereses con pagos aplicados no se revierten.</Text>
        {previa.error ? (
          <Alert color="red">{(previa.error as Error).message}</Alert>
        ) : !p ? (
          <LoadingSpinner size={20} label="Buscando intereses en Odoo…" />
        ) : (
          <>
            <Text size="sm" mb="sm">{p.aRevertir.length} {p.aRevertir.length === 1 ? "interés" : "intereses"} por {pesos(p.total)}{p.omitidos.length ? ` · ${p.omitidos.length} omitido${p.omitidos.length === 1 ? "" : "s"}` : ""}</Text>
            {(p.aRevertir.length > 0 || p.omitidos.length > 0) && (
              <div className={css.tabla}>
                <table className={css.table}>
                  <thead><tr className={css.fila}>{["Contacto", "Comprobante", "Fecha", "Importe", "Estado"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                  <tbody>
                    {[...p.aRevertir.map((i) => ({ ...i, motivo: null as string | null })), ...p.omitidos].map((i) => (
                      <tr key={i.moveId} className={css.fila}>
                        <td className={[TD, css.nombre].join(" ")}><Link href={`/contactos/${i.partnerId}`}>{i.contacto}</Link></td>
                        <td className={[TD, css.doc].join(" ")}>{i.comprobante}</td>
                        <td className={TD}>{fecha(i.fecha)}</td>
                        <td className={NUM}>{pesos(i.total)}</td>
                        <td className={TD}>{i.motivo ? <Text size="xs" c="dimmed">Omitido: {i.motivo}</Text> : <Badge size="sm" variant="light">A revertir</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      <section className={SECTION} aria-labelledby="h-ejecuciones">
        <Text id="h-ejecuciones" fw={600} mb="sm">Ejecuciones</Text>
        {ejs.error ? (
          <Alert color="red">{(ejs.error as Error).message}</Alert>
        ) : !ejs.data ? (
          <LoadingSpinner size={20} label="Cargando…" />
        ) : !ejs.data.ejecuciones.length ? (
          <Text size="sm" c="dimmed">Todavía no hubo ejecuciones.</Text>
        ) : (
          <Ejecuciones ejecuciones={ejs.data.ejecuciones} />
        )}
      </section>

      <Modal opened={confirmar} onClose={() => setConfirmar(false)} title="Revertir intereses" centered>
        <Text size="sm" mb="md">
          Se van a crear en Odoo {p?.aRevertir.length ?? 0} reversiones por {pesos(p?.total ?? 0)} en el diario de intereses, conciliadas con cada interés. No se deshacen desde la app.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setConfirmar(false)}>Cancelar</Button>
          <Button onClick={ejecutar} loading={ejecutando}>Revertir</Button>
        </Group>
      </Modal>
    </Stack>
  );
}

const ESTADOS: Record<string, { label: string; color: string }> = {
  OK: { label: "OK", color: "green" },
  CON_ERRORES: { label: "Con errores", color: "red" },
  NO_REALIZADA: { label: "No realizada", color: "gray" },
  EN_CURSO: { label: "En curso", color: "blue" },
  ABANDONADA: { label: "Abandonada", color: "orange" },
};

function Ejecuciones({ ejecuciones }: { ejecuciones: EjecucionIntereses[] }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  return (
    <div className={css.tabla}>
      <table className={css.table}>
        <thead><tr className={css.fila}>{["", "Inicio", "Origen", "Estado", "Revertidos", "Importe", "Omitidos", "Errores"].map((h, i) => <th key={i} className={TH}>{h}</th>)}</tr></thead>
        <tbody>
          {ejecuciones.map((e) => {
            const est = ESTADOS[e.estado] ?? { label: e.estado, color: "gray" };
            const abre = e.detalle.length > 0 || !!e.motivo;
            return (
              <Fragment key={e.id}>
                <tr className={css.fila}>
                  <td className={[TD, css.check].join(" ")}>
                    {abre && (
                      <Button variant="subtle" size="compact-xs" aria-label="Ver detalle" onClick={() => setAbierta(abierta === e.id ? null : e.id)}>
                        {abierta === e.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </Button>
                    )}
                  </td>
                  <td className={TD}>{new Date(e.inicio).toLocaleString("es-AR")}</td>
                  <td className={TD}>{e.origen === "AUTOMATICA" ? "Automática" : `Manual · ${e.usuario ?? "—"}`}</td>
                  <td className={TD}><Badge size="sm" variant="light" color={est.color}>{est.label}</Badge></td>
                  <td className={NUM}>{e.revertidos}</td>
                  <td className={NUM}>{pesos(e.importeTotal)}</td>
                  <td className={NUM}>{e.omitidos}</td>
                  <td className={NUM}>{e.errores}</td>
                </tr>
                {abierta === e.id && (
                  <tr className={css.fila}>
                    <td colSpan={8} className={css.detalle}>
                      {e.motivo && <Text size="sm" mb="xs">{e.motivo}</Text>}
                      {e.detalle.map((d) => (
                        <Text key={d.moveId} size="xs" c={d.estado === "ERROR" ? "red" : "dimmed"}>
                          {d.comprobante} · {d.contacto} · {pesos(d.importe)} · {d.estado}{d.motivo ? ` — ${d.motivo}` : ""}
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
