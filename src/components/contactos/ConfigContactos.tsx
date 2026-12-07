"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ActionIcon, Alert, Badge, Button, Checkbox, Group, MultiSelect, NumberInput, Select, Table, Tabs, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Plus, Trash2 } from "lucide-react";
import { useContactosConfig, type ContactosConfigResponse } from "@/hooks/useContactos";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { validarReglas, type ReglasCredito, type Tramo } from "@/lib/contactosReglas";
import css from "./ConfigContactos.module.css";

const SECTION = css.kSection;
const H2 = css.kH2;
const pesos = { thousandSeparator: ".", decimalSeparator: ",", prefix: "$ ", allowNegative: false, decimalScale: 0 } as const;

/** Configuración de Contactos (solo ADMIN): reglas de crédito, cuenta corriente y etiquetas, en pestañas. */
export function ConfigContactos() {
  const { data, isLoading, error } = useContactosConfig();
  if (isLoading) return <LoadingSpinner size={20} label="Cargando configuración…" />;
  if (error || !data) return <Alert color="red">{(error as Error)?.message ?? "No se pudo cargar la configuración"}</Alert>;
  return <Form data={data} />;
}

function Form({ data }: { data: ContactosConfigResponse }) {
  const qc = useQueryClient();
  const [r, setR] = useState<ReglasCredito>(data.reglas);
  const [guardando, setGuardando] = useState(false);

  const etiquetas = (data.odoo?.etiquetas ?? []).map((e) => ({ value: String(e.id), label: e.nombre }));
  const plazos = (data.odoo?.plazos ?? []).map((e) => ({ value: String(e.id), label: e.nombre }));
  const num = (v: string | number) => (typeof v === "number" ? v : Number(v) || 0);
  const errorLocal = validarReglas(r);

  const setTramo = (i: number, k: "desde" | "hasta" | "limite", v: number) =>
    setR((x) => ({ ...x, tramos: x.tramos.map((t, j) => (j === i ? { ...t, [k]: v } : t)) }));
  const setEtiqueta = (k: "cuentaAbierta" | "sinCuenta" | "listaNegra" | "afectados", v: string | null) =>
    setR((x) => ({ ...x, etiquetas: { ...x.etiquetas, [k]: v ? Number(v) : null } }));
  const agregarTramo = () =>
    setR((x) => {
      const desde = Math.min(Math.max(0, ...x.tramos.map((t) => t.hasta)) + 1, 999);
      return { ...x, tramos: [...x.tramos, { desde, hasta: 999, limite: 0 }] };
    });

  async function guardar() {
    setGuardando(true);
    const res = await fetch("/api/contactos/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) });
    const body = await res.json().catch(() => ({}));
    setGuardando(false);
    if (!res.ok) return notifications.show({ color: "red", message: body.error ?? "No se pudo guardar" });
    notifications.show({ color: "green", message: "Configuración guardada" });
    qc.invalidateQueries({ queryKey: ["contactos"] });
  }

  const condicion = (k: "bcra" | "cheques" | "juicios", label: string) => (
    <Group key={k} gap="md" align="end">
      <Checkbox
        label={label}
        checked={r.condiciones[k].habilitada}
        onChange={(e) => setR((x) => ({ ...x, condiciones: { ...x.condiciones, [k]: { ...x.condiciones[k], habilitada: e.currentTarget.checked } } }))}
        className={css.checkbox1}
      />
      <NumberInput
        label="Últimos meses"
        w={140}
        min={1}
        allowDecimal={false}
        disabled={!r.condiciones[k].habilitada}
        value={r.condiciones[k].meses}
        onChange={(v) => setR((x) => ({ ...x, condiciones: { ...x.condiciones, [k]: { ...x.condiciones[k], meses: num(v) } } }))}
      />
    </Group>
  );

  return (
    <div className={css.div1}>
      <Group justify="space-between">
        <Text size="sm" c="dimmed">Reglas de crédito, cuenta corriente y etiquetas de Odoo que usa Contactos.</Text>
        <Button onClick={guardar} loading={guardando} disabled={!!errorLocal}>Guardar</Button>
      </Group>
      {errorLocal && <Alert color="red">{errorLocal}</Alert>}
      {data.error && <Alert color="yellow">{data.error}: no se pueden elegir etiquetas ni plazo de pago.</Alert>}

      <Tabs defaultValue="score" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="score">Score Veraz</Tabs.Tab>
          <Tabs.Tab value="requisitos">Requisitos</Tabs.Tab>
          <Tabs.Tab value="cuenta">Cuenta corriente</Tabs.Tab>
          <Tabs.Tab value="etiquetas">Etiquetas</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="score">
          <section className={SECTION}>
            <h2 className={H2}>Límite por score de Veraz</h2>
            <Text size="sm" c="dimmed" mb="md">Los tramos tienen que cubrir del 1 al 999 sin huecos. Límite 0 = no califica.</Text>
            <BarraTramos tramos={r.tramos} />
            <Table className={css.tabla} verticalSpacing={6}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Score</Table.Th>
                  <Table.Th>Límite de crédito</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {r.tramos.map((t, i) => (
                  <Table.Tr key={i}>
                    <Table.Td>
                      <Group gap={6} wrap="nowrap">
                        <NumberInput aria-label="Desde" w={80} min={1} max={999} allowDecimal={false} hideControls value={t.desde} onChange={(v) => setTramo(i, "desde", num(v))} />
                        <Text c="dimmed">a</Text>
                        <NumberInput aria-label="Hasta" w={80} min={1} max={999} allowDecimal={false} hideControls value={t.hasta} onChange={(v) => setTramo(i, "hasta", num(v))} />
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      <Group gap="sm" wrap="nowrap">
                        <NumberInput aria-label="Límite" w={170} hideControls {...pesos} value={t.limite} onChange={(v) => setTramo(i, "limite", num(v))} />
                        {t.limite === 0 && <Badge color="red" variant="light">No califica</Badge>}
                      </Group>
                    </Table.Td>
                    <Table.Td className={css.celdaAccion}>
                      <ActionIcon variant="subtle" color="red" aria-label="Quitar tramo" onClick={() => setR((x) => ({ ...x, tramos: x.tramos.filter((_, j) => j !== i) }))}>
                        <Trash2 size={16} />
                      </ActionIcon>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <Button variant="light" size="xs" mt="sm" leftSection={<Plus size={14} />} onClick={agregarTramo}>
              Agregar tramo
            </Button>
          </section>
        </Tabs.Panel>

        <Tabs.Panel value="requisitos">
          <div className={css.div1}>
            <section className={SECTION}>
              <h2 className={H2}>Edad</h2>
              <Group gap="md">
                <NumberInput label="Edad mínima" w={140} min={0} allowDecimal={false} value={r.edad.minima} onChange={(v) => setR((x) => ({ ...x, edad: { ...x.edad, minima: num(v) } }))} />
                <NumberInput label="Tope para menores o edad desconocida" w={280} {...pesos} value={r.edad.tope} onChange={(v) => setR((x) => ({ ...x, edad: { ...x.edad, tope: num(v) } }))} />
              </Group>
            </section>
            <section className={SECTION}>
              <h2 className={H2}>Condiciones que impiden abrir cuenta</h2>
              <div className={css.div2}>
                {condicion("bcra", "Situación BCRA 2 o peor")}
                {condicion("cheques", "Cheques rechazados")}
                {condicion("juicios", "Juicios")}
              </div>
            </section>
          </div>
        </Tabs.Panel>

        <Tabs.Panel value="cuenta">
          <section className={SECTION}>
            <h2 className={H2}>Cuenta corriente</h2>
            <Group gap="md" mb="sm">
              <NumberInput label="Días de tolerancia" w={160} min={0} allowDecimal={false} value={r.toleranciaDias} onChange={(v) => setR((x) => ({ ...x, toleranciaDias: num(v) }))} />
              <NumberInput label="Validez de una consulta a Veraz (días)" w={260} min={0} allowDecimal={false} value={r.validezConsultaDias} onChange={(v) => setR((x) => ({ ...x, validezConsultaDias: num(v) }))} />
            </Group>
            <Select label="Plazo de pago" w={320} data={plazos} searchable clearable value={r.plazoPagoId ? String(r.plazoPagoId) : null} onChange={(v) => setR((x) => ({ ...x, plazoPagoId: v ? Number(v) : null }))} />
          </section>
        </Tabs.Panel>

        <Tabs.Panel value="etiquetas">
          <div className={css.div1}>
            <section className={SECTION}>
              <h2 className={H2}>Etiquetas</h2>
              <div className={css.div3}>
                <Select label="Al abrir cuenta" data={etiquetas} searchable clearable value={r.etiquetas.cuentaAbierta ? String(r.etiquetas.cuentaAbierta) : null} onChange={(v) => setEtiqueta("cuentaAbierta", v)} />
                <Select label="Sin cuenta (no califica)" data={etiquetas} searchable clearable value={r.etiquetas.sinCuenta ? String(r.etiquetas.sinCuenta) : null} onChange={(v) => setEtiqueta("sinCuenta", v)} />
                <Select label="Lista negra" data={etiquetas} searchable clearable value={r.etiquetas.listaNegra ? String(r.etiquetas.listaNegra) : null} onChange={(v) => setEtiqueta("listaNegra", v)} />
                <Select label="Afectados (ya tiene cuenta)" data={etiquetas} searchable clearable value={r.etiquetas.afectados ? String(r.etiquetas.afectados) : null} onChange={(v) => setEtiqueta("afectados", v)} />
                <MultiSelect label="Proveedores (ocultos en la grilla)" data={etiquetas} searchable value={r.etiquetas.proveedores.map(String)} onChange={(v) => setR((x) => ({ ...x, etiquetas: { ...x.etiquetas, proveedores: v.map(Number) } }))} />
              </div>
            </section>
            <section className={SECTION}>
              <h2 className={H2}>Recategorización automática</h2>
              <Text size="sm" c="dimmed" mb="sm">
                Todas las noches, a los clientes cuya última factura confirmada tiene un año o más se les sacan todas las etiquetas y queda solo esta. Sin etiqueta, la tarea no corre.
              </Text>
              <Select
                label="Etiqueta de destino"
                data={etiquetas}
                searchable
                clearable
                w={320}
                value={r.recategorizacion.etiquetaId ? String(r.recategorizacion.etiquetaId) : null}
                onChange={(v) => setR((x) => ({ ...x, recategorizacion: { etiquetaId: v ? Number(v) : null } }))}
              />
            </section>
          </div>
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}

/** Barra 1–999 con un segmento por tramo: ancho proporcional al rango, más intenso cuanto mayor el límite; rojo = no califica. */
function BarraTramos({ tramos }: { tramos: Tramo[] }) {
  const ts = tramos.filter((t) => t.hasta >= t.desde).sort((a, b) => a.desde - b.desde);
  const max = Math.max(1, ...ts.map((t) => t.limite));
  return (
    <div className={css.barra}>
      <div className={css.barraPista}>
        {ts.map((t, i) => (
          <div
            key={i}
            className={t.limite > 0 ? css.segSi : css.segNo}
            style={{ flexGrow: t.hasta - t.desde + 1, opacity: t.limite > 0 ? 0.35 + 0.65 * (t.limite / max) : undefined }}
            title={`${t.desde}–${t.hasta}: ${t.limite > 0 ? `$ ${t.limite.toLocaleString("es-AR")}` : "no califica"}`}
          />
        ))}
      </div>
      <div className={css.barraEscala}>
        <span>1</span>
        <span>999</span>
      </div>
    </div>
  );
}
