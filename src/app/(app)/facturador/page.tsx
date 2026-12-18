"use client";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Group, MultiSelect, Pagination, SegmentedControl, Select, Stack, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { RefreshCw } from "lucide-react";
import { Card, PageHeader } from "@/components/ui/Base";
import { DateRangeInput } from "@/components/ui/DateRangeInput";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { TablaDatos, type Columna } from "@/components/ui/TablaDatos";
import { useFacturadorPagos, useFacturarPago, useSincronizarFacturador } from "@/hooks/useFacturador";
import type { FiltrosFacturador, PagoFila } from "@/lib/facturadorListado";
import type { EstadoVisible, OrdenPago, Periodo, Totales } from "@/lib/facturadorReglas";
import css from "./page.module.css";

const ETIQUETA: Record<EstadoVisible, string> = {
  PENDIENTE: "Pendiente", OMITIDA: "Facturación omitida", DEBAJO_BASE: "Debajo de la base", SUPERA_TOPE: "Supera el tope", EN_PROCESO: "En proceso", EMITIDA: "Emitida", ERROR: "Error",
};
const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fechaHora = (iso: string) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const etiqueta = (t: string) => <Text size="xs" c="dimmed" fw={500}>{t}</Text>;

function filtrosIniciales(): FiltrosFacturador {
  // en-CA formatea como YYYY-MM-DD; en la zona de Argentina da el día argentino.
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  return { emisores: [], metodos: [], cajas: [], desde: `${hoy.slice(0, 7)}-01`, hasta: hoy, estado: "", vista: "dia", pagina: 1, porPagina: 25, orden: "fecha", dir: "desc" };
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
    <div className={css.pagina}>
      <PageHeader
        titulo="Facturador"
        subtitulo="Factura C a consumidor final de los cobros con métodos de monotributistas"
        acciones={<Button variant="default" leftSection={<RefreshCw size={14} />} onClick={actualizar} loading={sync.isPending}>Actualizar</Button>}
      />

      {data && (
        // Estado del automático por monotributista, discreto: verde activo, gris pausado.
        <Group gap="xs" mb="lg">
          <Text size="sm" c="dimmed">Facturación automática:</Text>
          {data.automatico.emisores.map((e) => (
            <Tooltip key={e.nombre} label={e.activo ? "Factura sola" : "Pausada: solo a mano"}>
              <Text span size="sm" c={e.activo ? "green" : "dimmed"}>● {e.nombre}{e.activo ? "" : " (pausada)"}</Text>
            </Tooltip>
          ))}
          <Text size="sm" c="dimmed">· espera {data.automatico.horasEspera} h</Text>
          {data.sinFechaInicio && <Text size="sm" c="red">· falta la fecha de inicio en Configuración → Facturación</Text>}
        </Group>
      )}

      <Group mb="lg" gap="md" align="flex-end" wrap="wrap">
        <MultiSelect label={etiqueta("Monotributista")} placeholder="Todos" w={260} clearable
          data={(data?.opciones.emisores ?? []).map((e) => ({ value: String(e.id), label: e.nombre }))}
          value={f.emisores.map(String)} onChange={(v) => cambiar({ emisores: v.map(Number) })} />
        <MultiSelect label={etiqueta("Método de pago")} placeholder="Todos" w={260} clearable
          data={(data?.opciones.metodos ?? []).map((m) => ({ value: String(m.id), label: m.nombre }))}
          value={f.metodos.map(String)} onChange={(v) => cambiar({ metodos: v.map(Number) })} />
        <MultiSelect label={etiqueta("Caja")} placeholder="Todas" w={200} clearable
          data={data?.opciones.cajas ?? []} value={f.cajas} onChange={(v) => cambiar({ cajas: v })} />
        <DateRangeInput label={etiqueta("Fechas")} w={220} value={[f.desde, f.hasta]} onChange={(desde, hasta) => cambiar({ desde, hasta })} />
        <Select label={etiqueta("Estado")} placeholder="Todos" w={170} clearable value={f.estado || null}
          data={(Object.keys(ETIQUETA) as EstadoVisible[]).map((e) => ({ value: e, label: ETIQUETA[e] }))}
          onChange={(v) => cambiar({ estado: (v ?? "") as EstadoVisible | "" })} />
        <Stack gap={4}>
          {etiqueta("Vista")}
          <SegmentedControl value={f.vista} onChange={(v) => cambiar({ vista: v as FiltrosFacturador["vista"] })}
            data={[{ value: "dia", label: "Por día" }, { value: "mes", label: "Por mes" }, { value: "anio", label: "Por año" }]} />
        </Stack>
      </Group>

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
          {f.vista === "dia" ? (
            <TablaDatos
              filas={data.filas}
              columnas={COLUMNAS_PAGOS}
              claveFila={(p) => p.id}
              vacio="No hay pagos para estos filtros"
              orden={{ id: f.orden, dir: f.dir }}
              onOrden={(o) => cambiar({ orden: o.id as OrdenPago, dir: o.dir })}
              atributosFila={(p) => ({ "data-rojo": p.estado === "SUPERA_TOPE" || p.estado === "DEBAJO_BASE" || undefined })}
              anchoMinimo={960}
              className={css.tabla}
            />
          ) : (
            <TablaDatos key={f.vista} filas={data.periodos} columnas={COLUMNAS_PERIODOS} claveFila={(p) => p.periodo} vacio="No hay pagos para estos filtros" ordenInicial={{ id: "periodo", dir: "asc" }} anchoMinimo={600} />
          )}
          {f.vista === "dia" && (
            <Group justify="flex-end" mt="md" gap="md">
              <Select aria-label="Pagos por página" data={["25", "50", "100"]} value={String(f.porPagina)} onChange={(v) => cambiar({ porPagina: Number(v) || 25 })} allowDeselect={false} w={80} size="xs" />
              <Pagination size="sm" total={data.paginas} value={f.pagina} onChange={(p) => setF((x) => ({ ...x, pagina: p }))} />
            </Group>
          )}
          <PieTotales t={data.totales} />
        </>
      )}
    </div>
  );
}

function EstadoArca({ p }: { p: PagoFila }) {
  if (p.estado === "EMITIDA") {
    return (
      <div className={css.estado}>
        <Badge color="green">Emitida</Badge>
        <Text size="xs">C {p.numero} · CAE {p.cae}</Text>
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

const COLUMNAS_PAGOS: Columna<PagoFila>[] = [
  { id: "fecha", titulo: "Fecha", valor: (p) => p.fechaPago, primerDir: "desc", render: (p) => fechaHora(p.fechaPago), className: css.atenuado },
  { id: "metodo", titulo: "Método", valor: (p) => p.metodoNombre, render: (p) => p.metodoNombre },
  { id: "caja", titulo: "Caja", valor: (p) => p.cajaNombre, render: (p) => p.cajaNombre, className: css.atenuado },
  { id: "orden", titulo: "Orden", valor: (p) => p.ordenNombre, render: (p) => p.ordenNombre, className: css.mono },
  { id: "cliente", titulo: "Cliente", valor: (p) => p.cliente, render: (p) => p.cliente || "—" },
  { id: "monto", titulo: "Monto", valor: (p) => p.monto, numero: true, render: (p) => pesos.format(p.monto) },
  { id: "estado", titulo: "Estado ARCA", valor: (p) => p.estado, primerDir: "asc", render: (p) => <EstadoArca p={p} /> },
  { id: "accion", titulo: "", render: (p) => <BotonFacturar p={p} /> },
];

const COLUMNAS_PERIODOS: Columna<Periodo>[] = [
  { id: "periodo", titulo: "Período", valor: (p) => p.periodo, render: (p) => p.periodo },
  { id: "cantidad", titulo: "Pagos", valor: (p) => p.cantidad, numero: true, render: (p) => p.cantidad },
  { id: "emitido", titulo: "Emitido", valor: (p) => p.emitido, numero: true, render: (p) => pesos.format(p.emitido) },
  { id: "noEmitido", titulo: "No emitido", valor: (p) => p.noEmitido, numero: true, render: (p) => pesos.format(p.noEmitido) },
  { id: "superaTope", titulo: "Supera el tope", valor: (p) => p.superaTope, numero: true, render: (p) => pesos.format(p.superaTope) },
];

function PieTotales({ t }: { t: Totales }) {
  const item = (etiqueta: string, s: { cantidad: number; monto: number }) => (
    <div className={css.total}><span className={css.totalEtiqueta}>{etiqueta}</span><strong>{pesos.format(s.monto)}</strong><span>{s.cantidad} pagos</span></div>
  );
  return (
    <Card className={css.totales}>
      {item("Total filtrado", t)}
      {item("Emitido", t.emitido)}
      {item("No emitido (pendiente, error, omitido o debajo de la base)", t.pendiente)}
      {item("Supera el tope", t.superaTope)}
    </Card>
  );
}
