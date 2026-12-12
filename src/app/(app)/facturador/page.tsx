"use client";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Group, MultiSelect, Pagination, SegmentedControl, Select, Table, Text, TextInput, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/Base";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useFacturadorPagos, useFacturarPago, useSincronizarFacturador } from "@/hooks/useFacturador";
import type { FiltrosFacturador, PagoFila } from "@/lib/facturadorListado";
import type { EstadoVisible, Totales } from "@/lib/facturadorReglas";
import css from "./page.module.css";

const ETIQUETA: Record<EstadoVisible, string> = {
  PENDIENTE: "Pendiente", SUPERA_TOPE: "Supera el tope", EN_PROCESO: "En proceso", EMITIDA: "Emitida", ERROR: "Error",
};
const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fechaHora = (iso: string) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });

function filtrosIniciales(): FiltrosFacturador {
  // en-CA formatea como YYYY-MM-DD; en la zona de Argentina da el día argentino.
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  return { metodos: [], cajas: [], desde: `${hoy.slice(0, 7)}-01`, hasta: hoy, estado: "", vista: "dia", pagina: 1 };
}

export default function FacturadorPage() {
  const [f, setF] = useState<FiltrosFacturador>(filtrosIniciales);
  const sync = useSincronizarFacturador();
  const { data, isLoading, error } = useFacturadorPagos(f, sync.isSuccess || sync.isError);
  const cambiar = (c: Partial<FiltrosFacturador>) => setF((x) => ({ ...x, pagina: 1, ...c }));

  // Al abrir: traer de Odoo los pagos nuevos.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => sync.mutate(), []);

  const actualizar = () =>
    sync.mutate(undefined, {
      onSuccess: (r) => notifications.show({ color: "green", message: r.nuevos ? `${r.nuevos} pagos nuevos` : "No hay pagos nuevos" }),
    });

  return (
    <>
      <PageHeader
        titulo="Facturador"
        subtitulo="Factura C a consumidor final de los cobros con métodos de monotributistas"
        acciones={<Button leftSection={<RefreshCw size={16} />} onClick={actualizar} loading={sync.isPending}>Actualizar</Button>}
      />

      {data && (
        <Alert color={data.automatico.activo ? "green" : "yellow"} className={css.aviso}>
          {data.automatico.activo
            ? `Facturación automática activa: factura los pagos pendientes pasadas ${data.automatico.horasEspera} horas.`
            : "La facturación automática está pausada. Se puede facturar a mano desde cada fila."}
          {data.sinFechaInicio && " Falta fijar la fecha de inicio en Configuración → Facturación."}
        </Alert>
      )}

      <div className={css.filtros}>
        <MultiSelect label="Método de pago" placeholder="Todos" data={(data?.opciones.metodos ?? []).map((m) => ({ value: String(m.id), label: m.nombre }))}
          value={f.metodos.map(String)} onChange={(v) => cambiar({ metodos: v.map(Number) })} clearable />
        <MultiSelect label="Caja" placeholder="Todas" data={data?.opciones.cajas ?? []} value={f.cajas} onChange={(v) => cambiar({ cajas: v })} clearable />
        <TextInput type="date" label="Desde" value={f.desde} onChange={(e) => e.currentTarget.value && cambiar({ desde: e.currentTarget.value })} />
        <TextInput type="date" label="Hasta" value={f.hasta} onChange={(e) => e.currentTarget.value && cambiar({ hasta: e.currentTarget.value })} />
        <Select label="Estado" placeholder="Todos" clearable value={f.estado || null}
          data={(Object.keys(ETIQUETA) as EstadoVisible[]).map((e) => ({ value: e, label: ETIQUETA[e] }))}
          onChange={(v) => cambiar({ estado: (v ?? "") as EstadoVisible | "" })} />
        <SegmentedControl value={f.vista} onChange={(v) => cambiar({ vista: v as FiltrosFacturador["vista"] })}
          data={[{ value: "dia", label: "Por día" }, { value: "mes", label: "Por mes" }, { value: "anio", label: "Por año" }]} />
      </div>

      {sync.isError ? (
        <Alert color="red" title="No se pudo cargar desde Odoo">
          {sync.error.message}
          <Group mt="sm"><Button variant="default" onClick={actualizar}>Reintentar</Button></Group>
        </Alert>
      ) : error ? (
        <Alert color="red">{(error as Error).message}</Alert>
      ) : isLoading || !data ? (
        <LoadingSpinner size={20} label="Cargando pagos…" />
      ) : (
        <>
          {f.vista === "dia" ? <TablaPagos filas={data.filas} /> : <TablaPeriodos periodos={data.periodos} />}
          {f.vista === "dia" && data.paginas > 1 && (
            <Group justify="center" mt="md"><Pagination total={data.paginas} value={f.pagina} onChange={(p) => setF((x) => ({ ...x, pagina: p }))} /></Group>
          )}
          <PieTotales t={data.totales} />
        </>
      )}
    </>
  );
}

function EstadoArca({ p }: { p: PagoFila }) {
  if (p.estado === "EMITIDA") {
    return (
      <div className={css.estado}>
        <Badge color="green">Emitida</Badge>
        <Text size="xs">C {p.numero} · CAE {p.cae}{p.caeVence ? ` (vence ${fecha(p.caeVence)})` : ""}</Text>
      </div>
    );
  }
  return (
    <div className={css.estado}>
      <Badge color="red">{ETIQUETA[p.estado]}</Badge>
      {p.estado === "ERROR" && p.errorMensaje && <Text size="xs" className={css.error}>{p.errorMensaje}</Text>}
    </div>
  );
}

function BotonFacturar({ p }: { p: PagoFila }) {
  const facturar = useFacturarPago();
  const boton = (
    <Button size="xs" disabled={!!p.motivo} loading={facturar.isPending && facturar.variables === p.id}
      onClick={() => facturar.mutate(p.id, {
        onSuccess: (r) => notifications.show({ color: "green", message: `Factura C ${r.numero} emitida` }),
        onError: (e) => notifications.show({ color: "red", title: "No se pudo facturar", message: e.message }),
      })}>
      Facturar
    </Button>
  );
  return p.motivo ? <Tooltip label={p.motivo}><span>{boton}</span></Tooltip> : boton;
}

function TablaPagos({ filas }: { filas: PagoFila[] }) {
  if (!filas.length) return <Text c="dimmed">No hay pagos para estos filtros.</Text>;
  return (
    <Table.ScrollContainer minWidth={960}>
      <Table className={css.tabla}>
        <Table.Thead>
          <Table.Tr><Table.Th>Fecha</Table.Th><Table.Th>Método</Table.Th><Table.Th>Caja</Table.Th><Table.Th>Orden</Table.Th><Table.Th>Cliente</Table.Th><Table.Th className={css.num}>Monto</Table.Th><Table.Th>Estado ARCA</Table.Th><Table.Th /></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {filas.map((p) => (
            <Table.Tr key={p.id} data-rojo={p.estado === "SUPERA_TOPE" || undefined}>
              <Table.Td>{fechaHora(p.fechaPago)}</Table.Td>
              <Table.Td>{p.metodoNombre}</Table.Td>
              <Table.Td>{p.cajaNombre}</Table.Td>
              <Table.Td>{p.ordenNombre}</Table.Td>
              <Table.Td>{p.cliente || "—"}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.monto)}</Table.Td>
              <Table.Td><EstadoArca p={p} /></Table.Td>
              <Table.Td><BotonFacturar p={p} /></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function TablaPeriodos({ periodos }: { periodos: { periodo: string; cantidad: number; emitido: number; noEmitido: number; superaTope: number }[] }) {
  if (!periodos.length) return <Text c="dimmed">No hay pagos para estos filtros.</Text>;
  return (
    <Table.ScrollContainer minWidth={600}>
      <Table className={css.tabla}>
        <Table.Thead>
          <Table.Tr><Table.Th>Período</Table.Th><Table.Th className={css.num}>Pagos</Table.Th><Table.Th className={css.num}>Emitido</Table.Th><Table.Th className={css.num}>No emitido</Table.Th><Table.Th className={css.num}>Supera el tope</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {periodos.map((p) => (
            <Table.Tr key={p.periodo}>
              <Table.Td>{p.periodo}</Table.Td>
              <Table.Td className={css.num}>{p.cantidad}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.emitido)}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.noEmitido)}</Table.Td>
              <Table.Td className={css.num}>{pesos.format(p.superaTope)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function PieTotales({ t }: { t: Totales }) {
  const item = (etiqueta: string, s: { cantidad: number; monto: number }) => (
    <div className={css.total}><span className={css.totalEtiqueta}>{etiqueta}</span><strong>{pesos.format(s.monto)}</strong><span>{s.cantidad} pagos</span></div>
  );
  return (
    <div className={css.totales}>
      {item("Total filtrado", t)}
      {item("Emitido", t.emitido)}
      {item("Pendiente (incluye Error)", t.pendiente)}
      {item("Supera el tope", t.superaTope)}
    </div>
  );
}
