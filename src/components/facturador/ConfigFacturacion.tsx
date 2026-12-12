"use client";
import { useState } from "react";
import { Alert, Badge, Button, Group, NumberInput, Select, Switch, Table, Text, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Pencil, Plus } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useAsociarMetodo, useFacturacionConfig, useGuardarConfigFacturador, useGuardarEmisor, type FacturacionConfig } from "@/hooks/useFacturacionConfig";
import type { ConfigFacturador, EmisorDto } from "@/lib/facturadorConfig";
import { EmisorModal } from "./EmisorModal";
import css from "./ConfigFacturacion.module.css";

const DIAS_AVISO = 30;
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-AR");

/** Configuración del Facturador (solo ADMIN): emisores, métodos de pago y facturación automática. */
export function ConfigFacturacion() {
  const { data, isLoading, error } = useFacturacionConfig();
  if (isLoading) return <LoadingSpinner size={20} label="Cargando configuración…" />;
  if (error || !data) return <Alert color="red">{(error as Error)?.message ?? "No se pudo cargar la configuración"}</Alert>;
  return (
    <div className={css.columna}>
      <Emisores emisores={data.emisores} />
      <Metodos data={data} />
      <Automatico inicial={data.config} />
    </div>
  );
}

function Emisores({ emisores }: { emisores: EmisorDto[] }) {
  const [modal, setModal] = useState<{ emisor?: EmisorDto } | null>(null);
  const guardar = useGuardarEmisor();
  const alternar = (e: EmisorDto) =>
    guardar.mutate(
      { id: e.id, cuit: e.cuit, razonSocial: e.razonSocial, puntoVenta: e.puntoVenta, entorno: e.entorno, activo: !e.activo },
      {
        onSuccess: () => notifications.show({ color: "green", message: e.activo ? "Emisor desactivado" : "Emisor reactivado" }),
        onError: (err) => notifications.show({ color: "red", message: err.message }),
      },
    );
  const [ahora] = useState(() => Date.now());
  const porVencer = (iso: string) => new Date(iso).getTime() - ahora <= DIAS_AVISO * 86_400_000;

  return (
    <section className={css.seccion}>
      <Group justify="space-between">
        <h2 className={css.titulo}>Emisores</h2>
        <Button leftSection={<Plus size={16} />} onClick={() => setModal({})}>Nuevo emisor</Button>
      </Group>
      {emisores.length === 0 ? (
        <Text c="dimmed">Todavía no hay emisores. Cargá el CUIT, el punto de venta y el certificado de cada monotributista.</Text>
      ) : (
        <Table.ScrollContainer minWidth={700}>
          <Table>
            <Table.Thead>
              <Table.Tr><Table.Th>Razón social</Table.Th><Table.Th>CUIT</Table.Th><Table.Th>PV</Table.Th><Table.Th>Entorno</Table.Th><Table.Th>Certificado vence</Table.Th><Table.Th>Activo</Table.Th><Table.Th /></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {emisores.map((e) => (
                <Table.Tr key={e.id}>
                  <Table.Td>{e.razonSocial}</Table.Td>
                  <Table.Td>{e.cuit}</Table.Td>
                  <Table.Td>{e.puntoVenta}</Table.Td>
                  <Table.Td><Badge color={e.entorno === "PRODUCCION" ? "green" : "yellow"}>{e.entorno === "PRODUCCION" ? "Producción" : "Homologación"}</Badge></Table.Td>
                  <Table.Td>
                    {porVencer(e.certVence) ? <Badge color="red">{new Date(e.certVence) < new Date() ? "Venció" : "Vence"} {fecha(e.certVence)}</Badge> : fecha(e.certVence)}
                  </Table.Td>
                  <Table.Td><Switch checked={e.activo} onChange={() => alternar(e)} aria-label="Activo" /></Table.Td>
                  <Table.Td><Button variant="subtle" leftSection={<Pencil size={14} />} onClick={() => setModal({ emisor: e })}>Editar</Button></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {modal && <EmisorModal emisor={modal.emisor} onClose={() => setModal(null)} />}
    </section>
  );
}

function Metodos({ data }: { data: FacturacionConfig }) {
  const asociar = useAsociarMetodo();
  const opciones = [{ value: "", label: "Sin emisor" }, ...data.emisores.map((e) => ({ value: String(e.id), label: e.razonSocial }))];
  return (
    <section className={css.seccion}>
      <h2 className={css.titulo}>Métodos de pago</h2>
      <Text c="dimmed" size="sm">Solo se facturan los pagos de los métodos asociados a un emisor. Cada método es de una caja: podés facturar &quot;MP Vale - Ruta&quot; y no &quot;MP Vale - Estribo&quot;.</Text>
      {data.errorOdoo && <Alert color="yellow">{data.errorOdoo}</Alert>}
      <Table.ScrollContainer minWidth={600}>
        <Table>
          <Table.Thead><Table.Tr><Table.Th>Método</Table.Th><Table.Th>Caja</Table.Th><Table.Th>Emisor</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {data.metodos.map((m) => (
              <Table.Tr key={m.odooMetodoId}>
                <Table.Td>{m.nombre}</Table.Td>
                <Table.Td>{m.cajas}</Table.Td>
                <Table.Td>
                  <Select
                    data={opciones}
                    value={m.emisorId ? String(m.emisorId) : ""}
                    allowDeselect={false}
                    onChange={(v) =>
                      asociar.mutate(
                        { ...m, emisorId: v ? Number(v) : null },
                        {
                          onSuccess: () => notifications.show({ color: "green", message: v ? "Método asociado" : "Método sin emisor" }),
                          onError: (e) => notifications.show({ color: "red", message: e.message }),
                        },
                      )
                    }
                  />
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </section>
  );
}

function Automatico({ inicial }: { inicial: ConfigFacturador }) {
  const [c, setC] = useState(inicial);
  const guardar = useGuardarConfigFacturador();
  const sinFecha = c.activo && !c.fechaInicio;
  const enviar = () =>
    guardar.mutate(c, {
      onSuccess: () => notifications.show({ color: "green", message: "Configuración guardada" }),
      onError: (e) => notifications.show({ color: "red", message: e.message }),
    });
  return (
    <section className={css.seccion}>
      <h2 className={css.titulo}>Facturación automática</h2>
      <Switch label={c.activo ? "Activa" : "Pausada"} checked={c.activo} onChange={(e) => setC({ ...c, activo: e.currentTarget.checked })} />
      <Group grow align="flex-start">
        <NumberInput label="Horas de espera desde el pago" min={0} max={720} allowDecimal={false} value={c.horasEspera} onChange={(v) => setC({ ...c, horasEspera: Number(v) })} />
        <NumberInput label="Tope por pago ($)" description="Los pagos mayores no se facturan" min={1} thousandSeparator="." decimalSeparator="," value={c.tope} onChange={(v) => setC({ ...c, tope: Number(v) })} />
        <TextInput
          type="date"
          label="Fecha de inicio"
          description="Los pagos anteriores no se facturan"
          value={c.fechaInicio ?? ""}
          onChange={(e) => setC({ ...c, fechaInicio: e.currentTarget.value || null })}
          error={sinFecha ? "Fijá la fecha de inicio para activar" : undefined}
        />
      </Group>
      <Group justify="flex-end"><Button onClick={enviar} loading={guardar.isPending} disabled={sinFecha}>Guardar</Button></Group>
    </section>
  );
}
