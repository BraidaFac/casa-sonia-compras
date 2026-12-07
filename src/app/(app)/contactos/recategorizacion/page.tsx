"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Badge, Button, Group, Modal, MultiSelect, Stack, Switch, Tabs, Text, Textarea } from "@mantine/core";
import { useSessionStorage } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { ChevronDown, ChevronRight } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { PageHeader } from "@/components/ui/Base";
import { PestanasContactos } from "@/components/contactos/PestanasContactos";
import { colorEtiqueta, fecha, NUM, SECTION, TD, TH } from "@/components/contactos/comunes";
import { SeleccionContactos } from "@/components/contactos/SeleccionContactos";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { api, useRecategorizacionEjecuciones, useRecategorizacionPrevia, type EjecucionRecategorizacion } from "@/hooks/useContactos";
import type { Opcion } from "@/lib/odooContactos";
import css from "./page.module.css";

const plural = (n: number, s: string, p = `${s}s`) => `${n} ${n === 1 ? s : p}`;

export default function RecategorizacionPage() {
  const [tab, setTab] = useSessionStorage<string | null>({ key: "contactos-recategorizacion-tab", defaultValue: "clientes" });
  return (
    <div className={css.pagina}>
      <PageHeader titulo="Contactos" />
      <PestanasContactos />
      <Text size="sm" c="dimmed">Cambio de etiquetas (categorías) de clientes, en lote y automático por inactividad</Text>
      <Tabs value={tab} onChange={setTab} mt="md" keepMounted={false}>
        <Tabs.List mb="lg">
          <Tabs.Tab value="clientes">Clientes</Tabs.Tab>
          <Tabs.Tab value="automatica">Automática</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="clientes"><Clientes /></Tabs.Panel>
        <Tabs.Panel value="automatica"><Automatica /></Tabs.Panel>
      </Tabs>
    </div>
  );
}

// ─── Clientes (manual) ──────────────────────────────────────────────────────

function Clientes() {
  const qc = useQueryClient();
  const [lote, setLote] = useState<{ ids: number[]; limpiar: () => void } | null>(null);
  const previa = useRecategorizacionPrevia(); // catálogo de etiquetas para el modal

  async function terminado(r: { cambiados: number; omitidos: number }) {
    lote?.limpiar();
    setLote(null);
    notifications.show({ color: "green", message: `${plural(r.cambiados, "cliente recategorizado", "clientes recategorizados")}${r.omitidos ? `, ${r.omitidos} ya estaba${r.omitidos === 1 ? "" : "n"} así` : ""}.` });
    await qc.invalidateQueries({ queryKey: ["contactos"] });
  }

  return (
    <>
      <SeleccionContactos
        storageKey="contactos-recategorizacion-clientes"
        filtros={["saldo"]}
        columnas={["deuda", "ultimaFactura"]}
        acciones={(sel, limpiar) => <Button onClick={() => setLote({ ids: [...sel.keys()], limpiar })}>Recategorizar ({sel.size})</Button>}
      />
      {lote && <ModalRecategorizar ids={lote.ids} etiquetas={previa.data?.etiquetas ?? []} onClose={() => setLote(null)} onListo={terminado} />}
    </>
  );
}

function ModalRecategorizar({ ids, etiquetas, onClose, onListo }: { ids: number[]; etiquetas: Opcion[]; onClose: () => void; onListo: (r: { cambiados: number; omitidos: number }) => void }) {
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [reemplazar, setReemplazar] = useState(true);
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
        const r = await api<{ cambiados: number; omitidos: number }>("/api/contactos/recategorizar", {
          method: "PUT",
          body: JSON.stringify({ ids: ids.slice(i, i + 100), etiquetas: elegidas.map(Number), reemplazar, motivo }),
        });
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
    <Modal opened onClose={onClose} title={`Recategorizar ${plural(n, "cliente")}`} centered>
      <Stack gap="md">
        <MultiSelect
          label="Nuevas etiquetas"
          placeholder={elegidas.length ? undefined : "Buscar etiqueta de Odoo"}
          data={etiquetas.map((e) => ({ value: String(e.id), label: e.nombre }))}
          value={elegidas}
          onChange={setElegidas}
          searchable
          clearable
        />
        <Switch
          label="Remover etiquetas actuales"
          description={reemplazar ? "Los clientes quedan solo con las etiquetas elegidas; se pierden todas las que tienen hoy." : "Las etiquetas elegidas se suman a las que ya tienen."}
          checked={reemplazar}
          onChange={(e) => setReemplazar(e.currentTarget.checked)}
        />
        <Textarea label="Motivo (opcional, para todo el lote)" minRows={2} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
        {err && <Alert color="red">{err}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={aplicar} loading={guardando} disabled={!elegidas.length}>Recategorizar</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// ─── Automática ─────────────────────────────────────────────────────────────

function Automatica() {
  const qc = useQueryClient();
  const { data: me } = useCurrentEmployee();
  const previa = useRecategorizacionPrevia();
  const ejs = useRecategorizacionEjecuciones();
  const [confirmar, setConfirmar] = useState(false);
  const [ejecutando, setEjecutando] = useState(false);

  async function ejecutar() {
    setEjecutando(true);
    try {
      const r = await api<{ estado: string; cambiados: number; omitidos: number; errores: number; motivo: string | null }>("/api/contactos/recategorizacion/ejecutar", { method: "POST" });
      notifications.show(r.estado === "NO_REALIZADA"
        ? { color: "red", title: "No se realizó", message: r.motivo ?? "" }
        : { color: r.errores === 0 ? "green" : "red", message: `Recategorizados: ${r.cambiados}. Omitidos: ${r.omitidos}. Errores: ${r.errores}.` });
    } catch (e) {
      notifications.show({ color: "red", message: (e as Error).message });
    } finally {
      setEjecutando(false);
      setConfirmar(false);
      await qc.invalidateQueries({ queryKey: ["contactos"] });
    }
  }

  const p = previa.data;
  const nombre = new Map((p?.etiquetas ?? []).map((e) => [e.id, e.nombre]));
  const nombres = (xs: number[]) => xs.map((x) => nombre.get(x) ?? `#${x}`).join(", ") || "—";
  const destino = p?.etiquetaId != null ? (nombre.get(p.etiquetaId) ?? `#${p.etiquetaId}`) : null;
  return (
    <Stack gap="lg">
      <section className={SECTION} aria-labelledby="h-previa">
        <Group justify="space-between" mb="sm">
          <Text id="h-previa" fw={600}>Pendientes de recategorizar</Text>
          {destino && <Button onClick={() => setConfirmar(true)} disabled={!p?.clientes.length}>Recategorizar ahora</Button>}
        </Group>
        <Text size="sm" c="dimmed" mb="md">
          Corre todas las noches a las 4:00. Toma a los clientes cuya última factura confirmada es del {fecha(p?.corte)} o anterior y les deja solo la etiqueta configurada. Los que nunca facturaron no entran.
        </Text>
        {previa.error ? (
          <Alert color="red">{(previa.error as Error).message}</Alert>
        ) : !p ? (
          <LoadingSpinner size={20} label="Buscando clientes en Odoo…" />
        ) : (
          <>
            {destino ? (
              <Text component="div" size="sm" mb="sm">
                Etiqueta de destino: <Badge variant="light" size="sm" color={colorEtiqueta(p.etiquetaId!)}>{destino}</Badge> · {plural(p.clientes.length, "cliente")}
                {p.omitidos ? ` · ${p.omitidos} ya recategorizado${p.omitidos === 1 ? "" : "s"}` : ""}
              </Text>
            ) : (
              <Alert color="yellow" mb="sm">
                No hay etiqueta configurada: la tarea no recategoriza.{" "}
                {me?.role === "ADMIN" ? <Link href="/configuracion?tab=contactos">Configurarla</Link> : "Pedile a un administrador que la configure en Configuración › Contactos."}
              </Alert>
            )}
            {p.clientes.length > 0 && (
              <div className={css.tabla}>
                <table className={css.table}>
                  <thead><tr className={css.fila}>{["Cliente", "Última factura", "Etiquetas actuales"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                  <tbody>
                    {p.clientes.map((c) => (
                      <tr key={c.partnerId} className={css.fila}>
                        <td className={[TD, css.nombre].join(" ")}><Link href={`/contactos/${c.partnerId}`}>{c.contacto}</Link></td>
                        <td className={TD}>{fecha(c.ultimaFactura)}</td>
                        <td className={TD}>{nombres(c.etiquetas)}</td>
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
          <Ejecuciones ejecuciones={ejs.data.ejecuciones} nombres={nombres} />
        )}
      </section>

      <Modal opened={confirmar} onClose={() => setConfirmar(false)} title="Recategorizar ahora" centered>
        <Text size="sm" mb="md">
          A {plural(p?.clientes.length ?? 0, "cliente")} se le{(p?.clientes.length ?? 0) === 1 ? "" : "s"} van a sacar todas las etiquetas en Odoo y quedar solo con «{destino}». No se deshace desde la app.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setConfirmar(false)}>Cancelar</Button>
          <Button onClick={ejecutar} loading={ejecutando}>Recategorizar</Button>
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

function Ejecuciones({ ejecuciones, nombres }: { ejecuciones: EjecucionRecategorizacion[]; nombres: (xs: number[]) => string }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  return (
    <div className={css.tabla}>
      <table className={css.table}>
        <thead><tr className={css.fila}>{["", "Inicio", "Origen", "Estado", "Etiqueta", "Recategorizados", "Omitidos", "Errores"].map((h, i) => <th key={i} className={TH}>{h}</th>)}</tr></thead>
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
                  <td className={TD}>{e.etiquetaId != null ? nombres([e.etiquetaId]) : "—"}</td>
                  <td className={NUM}>{e.cambiados}</td>
                  <td className={NUM}>{e.omitidos}</td>
                  <td className={NUM}>{e.errores}</td>
                </tr>
                {abierta === e.id && (
                  <tr className={css.fila}>
                    <td colSpan={8} className={css.detalle}>
                      {e.motivo && <Text size="sm" mb="xs">{e.motivo}</Text>}
                      {e.detalle.map((d) => (
                        <Text key={d.partnerId} size="xs" c={d.estado === "ERROR" ? "red" : "dimmed"}>
                          {d.contacto} · antes: {nombres(d.anterior)} · {d.estado === "ERROR" ? `ERROR — ${d.motivo ?? ""}` : "recategorizado"}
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
