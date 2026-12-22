"use client";
import { useState } from "react";
import { Alert, Badge, Button, Group, Modal, NumberInput, SegmentedControl, Select, Stack, Switch, Table, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Pencil, Plus, RotateCcw } from "lucide-react";
import { DateInput } from "@/components/ui/DateInput";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useAsociarMetodo, useCambiarAutomatico, useFacturacionConfig, useGuardarConfigFacturador, useGuardarEmisor, useReiniciarEmisor, type FacturacionConfig } from "@/hooks/useFacturacionConfig";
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
      <Automatico inicial={data.config} emisores={data.emisores} />
    </div>
  );
}

function Emisores({ emisores }: { emisores: EmisorDto[] }) {
  const [modal, setModal] = useState<{ emisor?: EmisorDto } | null>(null);
  const [aReiniciar, setAReiniciar] = useState<EmisorDto | null>(null);
  const guardar = useGuardarEmisor();
  const reiniciar = useReiniciarEmisor();
  const confirmarReinicio = (e: EmisorDto) =>
    reiniciar.mutate(e.id, {
      onSuccess: (r) => {
        setAReiniciar(null);
        notifications.show({ color: "green", message: `${e.razonSocial}: ${r.borrados} pagos de prueba borrados; vuelven como pendientes en la próxima actualización` });
      },
      onError: (err) => notifications.show({ color: "red", message: err.message }),
    });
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
        <Table.ScrollContainer minWidth={900}>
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
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      <Button variant="subtle" leftSection={<Pencil size={14} />} onClick={() => setModal({ emisor: e })}>Editar</Button>
                      {e.entorno === "HOMOLOGACION" && (
                        <Button variant="subtle" color="red" leftSection={<RotateCcw size={14} />} onClick={() => setAReiniciar(e)}>Reiniciar pagos</Button>
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {modal && <EmisorModal emisor={modal.emisor} onClose={() => setModal(null)} />}
      {aReiniciar && (
        <Modal opened onClose={() => setAReiniciar(null)} title={`Reiniciar pagos de ${aReiniciar.razonSocial}`}>
          <Stack>
            <Text size="sm">
              Se borran los pagos de prueba de este emisor (facturados en homologación, con error, pendientes y omitidos). En la próxima
              actualización vuelven desde Odoo como pendientes, como si nunca se hubieran facturado. Hacelo antes de pasarlo a producción.
            </Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setAReiniciar(null)}>Cancelar</Button>
              <Button color="red" loading={reiniciar.isPending} onClick={() => confirmarReinicio(aReiniciar)}>Reiniciar</Button>
            </Group>
          </Stack>
        </Modal>
      )}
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

type ModoPatron = "todas" | "alterna" | "personalizado";
const modoDe = (f: number, o: number): ModoPatron => (o === 0 ? "todas" : f === 1 && o === 1 ? "alterna" : "personalizado");

function Automatico({ inicial, emisores }: { inicial: ConfigFacturador; emisores: EmisorDto[] }) {
  const [c, setC] = useState(inicial);
  const [modo, setModo] = useState<ModoPatron>(modoDe(inicial.patronFacturar, inicial.patronOmitir));
  const elegirModo = (m: ModoPatron) => {
    setModo(m);
    if (m === "todas") setC({ ...c, patronFacturar: 1, patronOmitir: 0 });
    if (m === "alterna") setC({ ...c, patronFacturar: 1, patronOmitir: 1 });
  };
  const guardar = useGuardarConfigFacturador();
  const sinFecha = emisores.some((e) => e.automatico) && !c.fechaInicio;
  const enviar = () =>
    guardar.mutate(c, {
      onSuccess: () => notifications.show({ color: "green", message: "Configuración guardada" }),
      onError: (e) => notifications.show({ color: "red", message: e.message }),
    });
  return (
    <section className={css.seccion}>
      <h2 className={css.titulo}>Facturación automática</h2>
      <Text size="sm" c="dimmed">
        La app revisa periódicamente los pagos de los métodos asociados a cada monotributista y factura sola los pendientes de los que tienen el automático activo. Pausado, no factura nada solo; desde el Facturador se puede seguir facturando a mano. Los switches se guardan al instante; el resto, con Guardar.
      </Text>
      <AutomaticoEmisores emisores={emisores} />
      <Group grow align="flex-start">
        <NumberInput
          label="Horas de espera desde el pago"
          description="Un pago se factura recién cuando pasaron estas horas desde que se cobró. Con 0, en la próxima revisión"
          min={0}
          max={720}
          allowDecimal={false}
          value={c.horasEspera}
          onChange={(v) => setC({ ...c, horasEspera: Number(v) })}
        />
        <DateInput
          label="Fecha de inicio"
          description="Los pagos cobrados antes de esta fecha no se facturan. Evita facturar el historial del POS"
          value={c.fechaInicio}
          // "YYYY-MM-DD" se interpreta como medianoche UTC: se vuelve a texto en UTC para no correr el día.
          onChange={(d) => setC({ ...c, fechaInicio: d ? d.toISOString().slice(0, 10) : null })}
          error={sinFecha ? "Fijá la fecha de inicio para activar" : undefined}
        />
      </Group>
      <Group grow align="flex-start">
        <Stack gap={6}>
          <Switch
            label={c.baseActiva ? "Monto base: factura solo desde este monto" : "Sin monto base: factura cualquier monto"}
            checked={c.baseActiva}
            onChange={(e) => setC({ ...c, baseActiva: e.currentTarget.checked })}
          />
          <NumberInput
            aria-label="Monto base ($)"
            description="Los pagos de menos de este monto no se facturan solos y quedan como Debajo de la base; se pueden facturar a mano"
            min={1} thousandSeparator="." decimalSeparator="," disabled={!c.baseActiva}
            value={c.base} onChange={(v) => setC({ ...c, base: Number(v) })}
          />
        </Stack>
        <Stack gap={6}>
          <Switch
            label={c.topeActivo ? "Tope: no factura pagos de más de este monto" : "Sin tope: no hay monto máximo"}
            checked={c.topeActivo}
            onChange={(e) => setC({ ...c, topeActivo: e.currentTarget.checked })}
          />
          <NumberInput
            aria-label="Tope por pago ($)"
            description="Los pagos de más de este monto no se facturan (ni solos ni a mano) y quedan como Supera el tope"
            min={1} thousandSeparator="." decimalSeparator="," disabled={!c.topeActivo}
            value={c.tope} onChange={(v) => setC({ ...c, tope: Number(v) })}
          />
        </Stack>
      </Group>
      <Stack gap={6}>
        <Text size="sm" fw={500}>Patrón</Text>
        <Text size="xs" c="dimmed">
          Cuántos pagos factura sola y cuántos omite, en ciclo y del más viejo al más nuevo, por separado para cada monotributista. Los omitidos quedan como Facturación omitida: no se vuelven a tomar solos y se pueden facturar a mano desde el Facturador. Cambiar el patrón reinicia el ciclo.
        </Text>
        <SegmentedControl
          w="fit-content"
          value={modo}
          onChange={(v) => elegirModo(v as ModoPatron)}
          data={[{ value: "todas", label: "Todas" }, { value: "alterna", label: "Una sí, una no" }, { value: "personalizado", label: "Personalizado" }]}
        />
        {modo === "personalizado" && (
          <Group align="flex-start">
            <NumberInput label="Facturar" description="Pagos seguidos que factura" min={1} max={99} allowDecimal={false} w={180} value={c.patronFacturar} onChange={(v) => setC({ ...c, patronFacturar: Number(v) })} />
            <NumberInput label="Omitir" description="Pagos seguidos que omite" min={0} max={99} allowDecimal={false} w={180} value={c.patronOmitir} onChange={(v) => setC({ ...c, patronOmitir: Number(v) })} />
          </Group>
        )}
      </Stack>
      <Stack gap={6}>
        <Text size="sm" fw={500}>Fecha de la factura</Text>
        <Text size="xs" c="dimmed">
          Con qué fecha sale cada factura, sola o con el botón Facturar. Desde el Facturador se puede elegir otra fecha para un pago.
        </Text>
        <SegmentedControl
          w="fit-content"
          value={c.fechaComprobante}
          onChange={(v) => setC({ ...c, fechaComprobante: v as ConfigFacturador["fechaComprobante"] })}
          data={[{ value: "EMISION", label: "Fecha de emisión" }, { value: "VENTA", label: "Fecha de la venta" }]}
        />
        {c.fechaComprobante === "VENTA" && c.horasEspera > 120 && (
          <Text size="xs" c="red">
            ARCA rechaza facturas con fecha de más de 5 días antes de la emisión: con más de 120 horas de espera, las del automático van a quedar en Error.
          </Text>
        )}
      </Stack>
      <Group justify="flex-end"><Button onClick={enviar} loading={guardar.isPending} disabled={sinFecha}>Guardar</Button></Group>
    </section>
  );
}

function AutomaticoEmisores({ emisores }: { emisores: EmisorDto[] }) {
  const cambiar = useCambiarAutomatico();
  const activos = emisores.filter((e) => e.activo);
  const fijar = (ids: number[], automatico: boolean) =>
    cambiar.mutate(
      { ids, automatico },
      {
        onSuccess: () => notifications.show({ color: "green", message: automatico ? "Facturación automática activada" : "Facturación automática pausada" }),
        onError: (e) => notifications.show({ color: "red", message: e.message }),
      },
    );
  if (!activos.length) return <Text size="sm" c="dimmed">No hay emisores activos.</Text>;
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" fw={500}>Por monotributista</Text>
        <Group gap="xs">
          <Button size="xs" variant="default" disabled={cambiar.isPending || activos.every((e) => e.automatico)} onClick={() => fijar(activos.map((e) => e.id), true)}>
            Activar todos
          </Button>
          <Button size="xs" variant="default" disabled={cambiar.isPending || activos.every((e) => !e.automatico)} onClick={() => fijar(activos.map((e) => e.id), false)}>
            Pausar todos
          </Button>
        </Group>
      </Group>
      {activos.map((e) => (
        <Switch
          key={e.id}
          label={`${e.razonSocial}: ${e.automatico ? "factura sola" : "pausada, solo a mano"}`}
          checked={e.automatico}
          disabled={cambiar.isPending}
          onChange={(ev) => fijar([e.id], ev.currentTarget.checked)}
        />
      ))}
    </Stack>
  );
}
