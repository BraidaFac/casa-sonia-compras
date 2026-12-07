"use client";
import { Fragment, useMemo, useState } from "react";
import { Alert, Badge, Button, Checkbox, Group, Select, Text } from "@mantine/core";
import { ChevronDown, ChevronRight, Link2, Printer } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useArticulos, useContactoResumen } from "@/hooks/useContactos";
import type { Cuota, Movimiento, TipoMov } from "@/lib/contactosResumen";
import { htmlResumenCuenta, TIPO_LABEL } from "@/lib/htmlResumenCuenta";
import { hoyAR } from "@/lib/tesoreria";
import { fecha, H2, NUM, ordenar, pesos, SECTION, TD, TH, ThOrden } from "@/components/contactos/comunes";
import { PeriodoSelector, periodoInicial, textoPeriodo, type Periodo } from "@/components/contactos/PeriodoSelector";
import css from "./ResumenCuenta.module.css";

// Método de pago, diario, cuenta, F. factura y conciliación van al detalle desplegable.
const COLS: { col: keyof Movimiento; label: string; num?: boolean; sinOrden?: boolean }[] = [
  { col: "fecha", label: "Fecha" },
  { col: "tipo", label: "Tipo" },
  { col: "comprobante", label: "Comprobante" },
  { col: "cuotas", label: "Cuotas", sinOrden: true },
  { col: "sucursal", label: "Sucursal" },
  { col: "fechaLimite", label: "Vence" },
  { col: "debe", label: "Debe", num: true },
  { col: "haber", label: "Haber", num: true },
  { col: "saldo", label: "Saldo", num: true },
];

const TIPO_COLOR: Record<TipoMov, string> = { FACTURA: "blue", NC: "grape", INTERES: "orange", PAGO: "green", SALDO_INICIAL: "gray", OTRO: "gray" };
const hayPendiente = (n: number) => Math.abs(n) > 0.005;

export function ResumenCuenta({ partnerId, contacto, documento }: { partnerId: number; contacto: string; documento: string }) {
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoInicial(hoyAR()));
  const { data, isLoading, isFetching, error } = useContactoResumen(partnerId, periodo.desde, periodo.hasta);
  const [sucursal, setSucursal] = useState<string | null>(null);
  const [tipo, setTipo] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState(false);
  const [anulados, setAnulados] = useState(false);
  const [orden, setOrden] = useState<{ col: keyof Movimiento; dir: "asc" | "desc" }>({ col: "fecha", dir: "asc" });
  const [abiertos, setAbiertos] = useState<Set<number>>(new Set());
  const [bloqueado, setBloqueado] = useState(false);

  const sucursales = useMemo(() => [...new Set((data?.movimientos ?? []).map((m) => m.sucursal).filter(Boolean))].sort(), [data]);
  const visibles = useMemo(() => {
    const xs = (data?.movimientos ?? []).filter(
      (m) =>
        (anulados || !m.oculto) &&
        (!sucursal || m.sucursal === sucursal) &&
        (!tipo || m.tipo === tipo) &&
        (!pendientes || Math.abs(m.pendiente) > 0.005),
    );
    // "fecha" asc = orden contable (el del saldo acumulado)
    return orden.col === "fecha" && orden.dir === "asc" ? xs : ordenar(xs, orden.col, orden.dir);
  }, [data, anulados, sucursal, tipo, pendientes, orden]);

  const onOrden = (col: string) => setOrden((o) => ({ col: col as keyof Movimiento, dir: o.col === col && o.dir === "asc" ? "desc" : "asc" }));
  const alternar = (id: number) => setAbiertos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function imprimir() {
    if (!data) return;
    const filtros = [
      sucursal && `Sucursal: ${sucursal}`,
      tipo && `Tipo: ${TIPO_LABEL[tipo as TipoMov]}`,
      pendientes && "Solo pendientes",
      anulados && "Incluye anulados",
    ].filter((x): x is string => !!x);
    const html = htmlResumenCuenta({ contacto, documento, periodo: textoPeriodo(periodo), filtros, saldoAnterior: data.saldoAnterior, movimientos: visibles, totales: data.totales });
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    setBloqueado(!window.open(url, "_blank"));
  }

  return (
    <section className={SECTION} aria-labelledby="h-resumen">
      <Group justify="space-between" mb="md" wrap="wrap" gap="sm">
        <h2 id="h-resumen" className={H2}>Resumen de cuenta corriente</h2>
        <Group gap="xs">
          <PeriodoSelector value={periodo} onChange={setPeriodo} />
          <Button variant="default" leftSection={<Printer size={14} />} onClick={imprimir} disabled={!data}>Imprimir</Button>
        </Group>
      </Group>

      <Group gap="md" mb="md" align="flex-end" wrap="wrap">
        <Select label={<Text size="xs" c="dimmed" fw={500}>Sucursal</Text>} placeholder="Todas" data={sucursales} value={sucursal} onChange={setSucursal} clearable w={200} size="sm" />
        <Select
          label={<Text size="xs" c="dimmed" fw={500}>Tipo</Text>}
          placeholder="Todos"
          data={(["FACTURA", "PAGO", "NC", "INTERES", "SALDO_INICIAL", "OTRO"] as TipoMov[]).map((t) => ({ value: t, label: TIPO_LABEL[t] }))}
          value={tipo}
          onChange={setTipo}
          clearable
          w={180}
          size="sm"
        />
        <Checkbox label="Solo pendientes" checked={pendientes} onChange={(e) => setPendientes(e.currentTarget.checked)} mb={8} />
        <Checkbox label="Mostrar anulados" checked={anulados} onChange={(e) => setAnulados(e.currentTarget.checked)} mb={8} />
      </Group>

      {bloqueado && <Alert color="yellow" mb="sm">El navegador bloqueó la ventana de impresión: permití las ventanas emergentes para esta página.</Alert>}

      {error ? (
        <Alert color="red">{(error as Error).message}</Alert>
      ) : isLoading || !data ? (
        <LoadingSpinner size={20} label="Cargando movimientos…" />
      ) : (
        <>
          <div className={css.kpis}>
            <div className={css.kpi}><span className={css.kpiLabel}>Saldo al cierre</span><span className={css.kpiValor}>{pesos(data.totales.saldo)}</span></div>
            <div className={css.kpi}><span className={css.kpiLabel}>Vencido</span><span className={css.kpiValor} data-alerta={data.totales.vencido > 0 || undefined}>{pesos(data.totales.vencido)}</span></div>
            <div className={css.kpi}><span className={css.kpiLabel}>Por vencer</span><span className={css.kpiValor}>{pesos(data.totales.porVencer)}</span></div>
          </div>
          <div className={css.div1} style={{ opacity: isFetching ? 0.6 : 1 }}>
            <table className={css.table1}>
              <thead className={css.thead}>
                <tr>
                  <th className={css.th1} aria-label="Desplegar" />
                  {COLS.map((c) =>
                    c.sinOrden ? (
                      <th key={c.col} className={TH}>{c.label}</th>
                    ) : (
                      <ThOrden key={c.col} col={c.col} label={c.label} num={c.num} orden={orden.col} dir={orden.dir} onOrden={onOrden} />
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                <tr className={css.tr2}>
                  <td />
                  <td colSpan={COLS.length - 1} className={[TD, css.td1].filter(Boolean).join(" ")} >Saldo anterior al {fecha(data.desde)}</td>
                  <td className={[NUM, css.td1].filter(Boolean).join(" ")} >{pesos(data.saldoAnterior)}</td>
                </tr>
                {visibles.length === 0 && (
                  <tr><td colSpan={COLS.length + 1} className={[TD, css.td2].filter(Boolean).join(" ")} >Sin movimientos en el período</td></tr>
                )}
                {visibles.map((m) => {
                  const desplegable = m.cuotas.length > 0 || m.tipo === "FACTURA" || m.tipo === "NC" || m.aplicadoA.length > 0;
                  const abierto = abiertos.has(m.moveId);
                  return (
                    <Fragment key={m.moveId}>
                      <tr className={css.tr1} style={{ opacity: m.oculto ? 0.55 : 1 }}>
                        <td className={[TD, css.td3].filter(Boolean).join(" ")} >
                          {desplegable && (
                            <button type="button" onClick={() => alternar(m.moveId)} aria-expanded={abierto} aria-label={`Detalle de ${m.comprobante}`} className={css.button1}>
                              {abierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>
                          )}
                        </td>
                        <td className={[TD, css.td5].join(" ")}>{fecha(m.fecha)}</td>
                        <td className={TD}>
                          <Group gap={4} wrap="nowrap">
                            <Badge size="sm" variant="light" color={TIPO_COLOR[m.tipo]}>{TIPO_LABEL[m.tipo]}</Badge>
                            {m.oculto && <Badge size="sm" variant="outline" color="gray">{m.oculto === "ANULADO" ? "Anulado" : "Compensación"}</Badge>}
                          </Group>
                        </td>
                        <td className={[TD, css.comprobante].join(" ")}>{m.comprobante}</td>
                        <td className={[TD, css.tenue].join(" ")}>{m.cuotas.length > 0 ? `${m.cuotas.length} cuotas` : "—"}</td>
                        <td className={TD}>{m.sucursal || "—"}</td>
                        <td className={[TD, css.td5].join(" ")} data-vencido={(!!m.fechaLimite && m.fechaLimite < hoyAR() && hayPendiente(m.pendiente)) || undefined}>{fecha(m.fechaLimite)}</td>
                        <td className={NUM}>{m.debe ? pesos(m.debe) : ""}</td>
                        <td className={[NUM, css.haber].join(" ")}>{m.haber ? pesos(m.haber) : ""}</td>
                        <td className={[NUM, css.td1].filter(Boolean).join(" ")} >{pesos(m.saldo)}</td>
                      </tr>
                      {abierto && (
                        <tr className={css.tr1}>
                          <td />
                          <td colSpan={COLS.length} className={[TD, css.td6].filter(Boolean).join(" ")} >
                            <Detalle partnerId={partnerId} m={m} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

const SUB_TH = css.kSubTh;
const SUB_TD = css.kSubTd;
const SUB_NUM = `${SUB_TD} ${css.kSubNum}`;

/** "Camiseta X - Xy (Blanco, XL)" → nombre + variante en una segunda línea. */
function partirProducto(p: string) {
  const r = /^(.*?)\s*\(([^()]*)\)$/.exec(p);
  return r ? { nombre: r[1], variante: r[2] } : { nombre: p, variante: "" };
}

function estadoCuota(c: Cuota, esNC: boolean): { label: string; color: string } {
  if (!hayPendiente(c.pendiente)) return esNC ? { label: "Aplicada", color: "grape" } : { label: "Pagada", color: "green" };
  if (c.fechaLimite && c.fechaLimite < hoyAR()) return { label: "Vencida", color: "red" };
  if (c.pendiente < Math.abs(c.importe) - 0.005) return { label: "Parcial", color: "yellow" };
  return { label: "Pendiente", color: "gray" };
}

function Detalle({ partnerId, m }: { partnerId: number; m: Movimiento }) {
  const esNC = m.tipo === "NC";
  const conArticulos = m.tipo === "FACTURA" || esNC;
  const { data, isLoading, error } = useArticulos(partnerId, m.moveId, conArticulos);
  const signo = esNC ? -1 : 1;
  const total = (data?.articulos ?? []).reduce((s, a) => s + a.subtotal, 0) * signo;
  const meta = [
    { k: "Monto", v: pesos(m.debe || m.haber) },
    { k: "Método de pago", v: m.metodoPago },
    { k: "Diario", v: m.diario },
    { k: "Cuenta", v: m.cuenta },
    { k: "F. comprobante", v: m.fechaFactura && fecha(m.fechaFactura) },
    { k: "Conciliación", v: m.conciliacion.join(", ") },
  ].filter((x) => x.v);

  return (
    <div className={css.detalle}>
      {m.aplicadoA.length > 0 && (
        <div className={css.relacion}>
          <Link2 size={15} className={css.relacionIcono} aria-hidden />
          <span>{m.debe > m.haber ? (hayPendiente(m.pendiente) ? "Parcialmente pagada por" : "Pagada por") : "Aplicado a"}</span>
          {m.aplicadoA.map((c) => <span key={c} className={css.relacionChip}>{c}</span>)}
        </div>
      )}

      {meta.length > 0 && (
        <dl className={css.meta}>
          {meta.map((x) => (
            <div key={x.k}>
              <dt>{x.k}</dt>
              <dd>{x.v}</dd>
            </div>
          ))}
        </dl>
      )}

      {conArticulos && (
        <div className={css.bloque}>
          <h3 className={css.bloqueTitulo}>{esNC ? "Artículos acreditados" : "Artículos"}</h3>
          {error ? (
            <Text size="xs" c="red">{(error as Error).message}</Text>
          ) : isLoading ? (
            <LoadingSpinner size={14} label="Cargando artículos…" />
          ) : !data?.articulos.length ? (
            <Text size="xs" c="dimmed">Sin artículos</Text>
          ) : (
            <table className={css.table3}>
              <thead>
                <tr>
                  <th className={SUB_TH}>Producto</th>
                  <th className={[SUB_TH, css.th1b].join(" ")}>Cant.</th>
                  <th className={[SUB_TH, css.th1b].join(" ")}>P. unitario</th>
                  <th className={[SUB_TH, css.th1b].join(" ")}>Desc.</th>
                  <th className={[SUB_TH, css.th1b].join(" ")}>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {data.articulos.map((a, i) => {
                  const p = partirProducto(a.producto);
                  const sub = a.subtotal * signo;
                  return (
                    <tr key={i}>
                      <td className={SUB_TD}>
                        <div>{p.nombre}</div>
                        {p.variante && <div className={css.variante}>{p.variante}</div>}
                      </td>
                      <td className={SUB_NUM}>{a.cantidad}</td>
                      <td className={SUB_NUM}>{pesos(a.precio)}</td>
                      <td className={[SUB_NUM, css.tenue].join(" ")}>{a.descuento ? `${a.descuento}%` : "—"}</td>
                      <td className={SUB_NUM} data-negativo={sub < 0 || undefined}>{pesos(sub)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className={[SUB_TD, css.totalLabel].join(" ")}>Total</td>
                  <td className={[SUB_NUM, css.total].join(" ")}>{pesos(total)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}

      {m.cuotas.length > 0 && (
        <div className={[css.bloque, css.cuotasBloque].join(" ")}>
          <h3 className={css.bloqueTitulo}>Plan de cuotas</h3>
          <div className={css.cuotas}>
            {m.cuotas.map((c, i) => {
              const e = estadoCuota(c, esNC);
              return (
                <div key={i} className={css.cuota}>
                  <div className={css.cuotaCabecera}>
                    <span>Cuota {i + 1} de {m.cuotas.length}</span>
                    <Badge size="sm" variant="light" color={e.color}>{e.label}</Badge>
                  </div>
                  <span className={css.cuotaImporte}>{pesos(Math.abs(c.importe))}</span>
                  <div className={css.cuotaPie}>
                    <span>Vence <b>{fecha(c.fechaLimite)}</b></span>
                    <span className={css.cuotaPendiente} data-alerta={e.label === "Vencida" || undefined}>Pend. {pesos(c.pendiente)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
