"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Badge, Button, Group, Modal, MultiSelect, NumberInput, SegmentedControl, Text, Textarea } from "@mantine/core";
import { BadgePercent, FileText, Pencil, RefreshCw } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { api, useContactoFicha, type EventoContacto, type FichaResponse } from "@/hooks/useContactos";
import { EstadoBadge, fecha, H2, pesos, SECTION, TD, TH } from "@/components/contactos/comunes";
import { ResumenCuenta } from "@/components/contactos/ResumenCuenta";
import { estadoCuenta, parsearDocumento, tieneCuenta } from "@/lib/contactosReglas";
import { PageHeader } from "@/components/ui/Base";
import css from "./page.module.css";

export default function ContactoPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number(use(params).id);
  const { data, isLoading, error } = useContactoFicha(id);
  const { data: me } = useCurrentEmployee();
  const [modal, setModal] = useState<"credito" | "veraz" | "exencion" | null>(null);

  if (error) return <div className={css.div1}><Alert color="red">{(error as Error).message}</Alert></div>;
  if (isLoading || !data) return <div className={css.div1}><LoadingSpinner size={20} label="Cargando contacto…" /></div>;

  const f = data.ficha;
  const estado = estadoCuenta(f.limite, f.etiquetas, data);
  const nombreEtiqueta = new Map(data.etiquetas.map((e) => [e.id, e.nombre]));
  const sugerido = limiteSugerido(data.eventos);
  const admin = me?.role === "ADMIN";
  const gestionaIntereses = admin || me?.role === "MANAGER";

  return (
    <div className={css.div2}>
      <Link href="/contactos" className={css.link1}>← Contactos</Link>

      <PageHeader compacto titulo={f.nombre} junto={<>
        <EstadoBadge estado={estado} />
        {f.exentoInteres && <Badge color="green" variant="light" size="sm">Exento de intereses</Badge>}
      </>} acciones={<>
        <Button variant="default" leftSection={<RefreshCw size={14} />} onClick={() => setModal("veraz")}>Consultar Veraz</Button>
        {gestionaIntereses && <Button variant="default" leftSection={<BadgePercent size={14} />} onClick={() => setModal("exencion")}>{f.exentoInteres ? "Quitar exención" : "Marcar exento"}</Button>}
        {admin && <Button leftSection={<Pencil size={14} />} onClick={() => setModal("credito")}>Modificar límite</Button>}
      </>}>
        <Text size="sm" c="dimmed" mt={4} ff="var(--cs-numeros-fuente)">{f.tipoDocumento} {f.vat || "—"}</Text>
        <Group gap={6} mt={6}>
          {f.etiquetas.map((e) => <Badge key={e} variant="outline" color="gray" size="sm">{nombreEtiqueta.get(e) ?? `#${e}`}</Badge>)}
        </Group>
      </PageHeader>

      {admin && sugerido != null && tieneCuenta(f.limite) && sugerido !== f.limite && (
        <Alert color="yellow">
          Con el último informe de Veraz el límite calculado sería {pesos(sugerido)} (hoy tiene {pesos(f.limite)}). El límite no cambia solo: modificalo si corresponde.
        </Alert>
      )}

      <div className={css.div3}>
        <Kpi label="Límite" valor={tieneCuenta(f.limite) ? pesos(f.limite) : "Sin cuenta corriente"} />
        <Kpi label="Deuda" valor={pesos(data.deuda)} />
        <Kpi label="Vencido" valor={pesos(data.vencido)} alerta={data.vencido > 0.005} />
        <Kpi label="Disponible" valor={tieneCuenta(f.limite) ? pesos(Math.max(0, f.limite - data.deuda)) : "—"} />
        <Kpi label="Tolerancia" valor={`${f.toleranciaDias} días`} />
      </div>

      <div className={css.div4}>
        <section className={SECTION} aria-labelledby="h-datos">
          <h2 id="h-datos" className={[H2, css.h21].filter(Boolean).join(" ")} >Datos</h2>
          <Dato label="Condición IVA" valor={f.condicionIva} />
          <Dato label="Teléfono" valor={f.telefono} />
          <Dato label="Email" valor={f.email} />
          <Dato label="Domicilio" valor={[f.calle, f.ciudad, f.provincia, f.cp].filter(Boolean).join(", ")} />
          <Dato label="Plazo de pago" valor={f.plazoPago} />
        </section>
        <section className={SECTION} aria-labelledby="h-veraz">
          <h2 id="h-veraz" className={[H2, css.h21].filter(Boolean).join(" ")} >Veraz</h2>
          {f.score == null && !f.adjuntosVeraz.length ? (
            <Text size="sm" c="dimmed">Sin consultas registradas.</Text>
          ) : (
            <>
              <Group gap="lg" align="baseline">
                <Text className={css.text1}>{f.score ?? "—"}</Text>
                <Text size="sm" c="dimmed">{f.fechaVeraz ? `Consultado el ${fecha(f.fechaVeraz)}` : "Score"}</Text>
              </Group>
              {f.adjuntosVeraz.map((a) => (
                <a key={a.id} href={`/api/contactos/${id}/adjunto?adjunto=${a.id}`} target="_blank" rel="noreferrer" className={css.a1}>
                  <FileText size={14} /> {a.nombre}
                </a>
              ))}
            </>
          )}
        </section>
      </div>

      <ResumenCuenta partnerId={id} contacto={f.nombre} documento={f.vat} />

      <section className={SECTION} aria-labelledby="h-hist">
        <h2 id="h-hist" className={[H2, css.h21].filter(Boolean).join(" ")} >Historial en la app</h2>
        {!data.eventos.length ? (
          <Text size="sm" c="dimmed">Sin movimientos registrados en la app.</Text>
        ) : (
          <div className={css.div5}>
            <table className={css.table1}>
              <thead><tr className={css.tr1}>{["Fecha", "Usuario", "Cambio", "Motivo"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
              <tbody>
                {data.eventos.map((e) => (
                  <tr key={e.id} className={css.tr1}>
                    <td className={TD}>{new Date(e.fecha).toLocaleString("es-AR")}</td>
                    <td className={TD}>{e.usuario}</td>
                    <td className={[TD, css.td1].filter(Boolean).join(" ")} >{describir(e)}</td>
                    <td className={[TD, css.td1].filter(Boolean).join(" ")} >{e.motivo ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {admin && <ModalCredito opened={modal === "credito"} onClose={() => setModal(null)} id={id} data={data} />}
      {gestionaIntereses && modal === "exencion" && <ModalExencion onClose={() => setModal(null)} id={id} exento={f.exentoInteres} nombre={f.nombre} />}
      <ModalVeraz opened={modal === "veraz"} onClose={() => setModal(null)} id={id} vat={f.vat} />
    </div>
  );
}

function Kpi({ label, valor, alerta }: { label: string; valor: string; alerta?: boolean }) {
  return (
    <div className={[SECTION, css.div1b].filter(Boolean).join(" ")} >
      <Text size="xs" c="dimmed" tt="uppercase" fw={500}>{label}</Text>
      <Text mt={4} fw={700} className={css.text2} style={{ color: alerta ? "var(--mantine-color-red-5)" : "var(--cs-texto)" }}>{valor}</Text>
    </div>
  );
}

function Dato({ label, valor }: { label: string; valor: string }) {
  return (
    <Group gap="md" wrap="nowrap" align="flex-start" py={4}>
      <Text size="sm" c="dimmed" w={120} className={css.text3}>{label}</Text>
      <Text size="sm">{valor || "—"}</Text>
    </Group>
  );
}

function limiteSugerido(eventos: EventoContacto[]): number | null {
  const e = eventos.find((x) => x.tipo === "CONSULTA_VERAZ" || x.tipo === "LIMITE" || x.tipo === "ALTA");
  if (e?.tipo !== "CONSULTA_VERAZ" || !e.nuevo) return null; // un cambio de límite posterior ya resolvió el aviso
  try {
    return (JSON.parse(e.nuevo) as { limiteSugerido?: number }).limiteSugerido ?? null;
  } catch {
    return null;
  }
}

function describir(e: EventoContacto): string {
  const $ = (s: string | null) => (s != null && s !== "" && !Number.isNaN(Number(s)) ? pesos(Number(s)) : s ?? "—");
  if (e.tipo === "LIMITE") return `Límite: ${$(e.anterior)} → ${$(e.nuevo)}`;
  if (e.tipo === "ETIQUETAS") return `Etiquetas: ${e.anterior ?? "—"} → ${e.nuevo ?? "—"}`;
  if (e.tipo === "CONSULTA_VERAZ") {
    try {
      const n = JSON.parse(e.nuevo ?? "{}") as { score?: number | null; limiteSugerido?: number };
      return `Consulta a Veraz: score ${n.score ?? "—"}${e.anterior ? ` (antes ${e.anterior})` : ""}, límite calculado ${pesos(n.limiteSugerido ?? 0)}`;
    } catch {
      return "Consulta a Veraz";
    }
  }
  if (e.tipo === "EXENCION_INTERES") return `Exento de intereses: ${e.anterior ?? "—"} → ${e.nuevo ?? "—"}`;
  if (e.tipo === "ALTA") return `Alta desde la app${e.nuevo ? `: ${e.nuevo}` : ""}`;
  return e.tipo;
}

function ModalCredito({ opened, onClose, id, data }: { opened: boolean; onClose: () => void; id: number; data: FichaResponse }) {
  const qc = useQueryClient();
  const [limite, setLimite] = useState<number>(data.ficha.limite);
  const [etiquetas, setEtiquetas] = useState<string[]>(data.ficha.etiquetas.map(String));
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function guardar() {
    setGuardando(true);
    setErr(null);
    try {
      await api(`/api/contactos/${id}/credito`, { method: "PATCH", body: JSON.stringify({ limite, etiquetas: etiquetas.map(Number), motivo }) });
      await qc.invalidateQueries({ queryKey: ["contactos"] });
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Modificar límite y etiquetas" centered>
      <div className={css.div6}>
        <NumberInput label="Límite de crédito" description="1 = sin cuenta corriente" thousandSeparator="." decimalSeparator="," prefix="$ " min={0} decimalScale={2} value={limite} onChange={(v) => setLimite(Number(v) || 0)} />
        <MultiSelect label="Etiquetas" data={data.etiquetas.map((e) => ({ value: String(e.id), label: e.nombre }))} value={etiquetas} onChange={setEtiquetas} searchable />
        <Textarea label="Motivo" required minRows={2} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} placeholder="Ej.: cliente histórico, pagos al día" />
        {err && <Alert color="red">{err}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={guardar} loading={guardando} disabled={!motivo.trim()}>Guardar</Button>
        </Group>
      </div>
    </Modal>
  );
}

function ModalVeraz({ opened, onClose, id, vat }: { opened: boolean; onClose: () => void; id: number; vat: string }) {
  const qc = useQueryClient();
  const doc = parsearDocumento(vat);
  const pideSexo = doc?.tipo === "DNI";
  const [sexo, setSexo] = useState<"M" | "F">("F");
  const [consultando, setConsultando] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);

  async function consultar() {
    setConsultando(true);
    setRes(null);
    try {
      const r = await api<{ score: number | null; limiteSugerido: number }>(`/api/contactos/${id}/reconsultar`, { method: "POST", body: JSON.stringify({ sexo }) });
      setRes({ ok: true, text: `Score ${r.score ?? "—"}. Límite calculado: ${pesos(r.limiteSugerido)}. El límite actual no cambia.` });
      await qc.invalidateQueries({ queryKey: ["contactos"] });
    } catch (e) {
      setRes({ ok: false, text: (e as Error).message });
    } finally {
      setConsultando(false);
    }
  }

  return (
    <Modal opened={opened} onClose={() => { setRes(null); onClose(); }} title="Consultar Veraz" centered>
      <div className={css.div6}>
        {!doc ? (
          <Alert color="red">El contacto no tiene un CUIT o DNI válido en Odoo.</Alert>
        ) : (
          <>
            <Text size="sm">Se consulta el informe de {vat} y se guarda el score y el PDF en el contacto. Cada consulta queda registrada con tu usuario.</Text>
            {pideSexo && (
              <div>
                <Text size="sm" mb={4}>Sexo (como figura en el DNI)</Text>
                <SegmentedControl data={[{ value: "M", label: "Masculino" }, { value: "F", label: "Femenino" }]} value={sexo} onChange={(v) => setSexo(v as "M" | "F")} />
              </div>
            )}
          </>
        )}
        {res && <Alert color={res.ok ? "green" : "red"}>{res.text}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={() => { setRes(null); onClose(); }}>Cerrar</Button>
          {!res?.ok && <Button onClick={consultar} loading={consultando} disabled={!doc}>Consultar</Button>}
        </Group>
      </div>
    </Modal>
  );
}

function ModalExencion({ onClose, id, exento, nombre }: { onClose: () => void; id: number; exento: boolean; nombre: string }) {
  const qc = useQueryClient();
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function guardar() {
    setGuardando(true);
    setErr(null);
    try {
      await api(`/api/contactos/${id}/exencion-intereses`, { method: "PUT", body: JSON.stringify({ exento: !exento, motivo }) });
      await qc.invalidateQueries({ queryKey: ["contactos"] });
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal opened onClose={onClose} title={exento ? "Quitar exención de intereses" : "Marcar exento de intereses"} centered>
      <div className={css.div6}>
        <Text size="sm">
          {exento
            ? `${nombre} vuelve a pagar intereses. Los intereses ya revertidos no se restauran.`
            : `Los intereses pendientes de ${nombre} se van a revertir en la próxima ejecución (todas las noches a las 3:00, o manualmente desde Contactos → Intereses).`}
        </Text>
        <Textarea label="Motivo (opcional)" minRows={2} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} placeholder="Ej.: acuerdo comercial" />
        {err && <Alert color="red">{err}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={guardar} loading={guardando} color={exento ? "red" : undefined}>{exento ? "Quitar exención" : "Marcar exento"}</Button>
        </Group>
      </div>
    </Modal>
  );
}
