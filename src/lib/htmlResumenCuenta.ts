// Resumen de cuenta corriente imprimible. Mismo diseño que htmlChequesPropios.ts (bloque "CS", línea y tabla ámbar).
import type { Movimiento } from "@/lib/contactosResumen";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fechaAR = (f: string | null) => (f ? f.slice(0, 10).split("-").reverse().join("/") : "");
const n = (v: number) => (v ? v.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");

export const TIPO_LABEL: Record<Movimiento["tipo"], string> = {
  FACTURA: "Factura",
  NC: "Nota de crédito",
  INTERES: "Interés",
  PAGO: "Pago",
  SALDO_INICIAL: "Saldo inicial",
  OTRO: "Movimiento",
};

export function htmlResumenCuenta({ contacto, documento, periodo, filtros, saldoAnterior, movimientos, totales }: {
  contacto: string;
  documento: string;
  periodo: string;
  filtros: string[];
  saldoAnterior: number;
  movimientos: Movimiento[];
  totales: { saldo: number; vencido: number; porVencer: number };
}): string {
  const fila = (m: Movimiento) => `<tr${m.oculto ? ' class="anulado"' : ""}>
    <td>${fechaAR(m.fecha)}</td><td>${esc(m.comprobante)}<div class="muted">${esc(TIPO_LABEL[m.tipo])}${m.cuotas.length ? ` · ${m.cuotas.length} cuotas` : ""}${m.oculto ? " · anulado" : ""}</div></td>
    <td>${esc(m.sucursal)}</td><td>${esc(m.metodoPago)}</td><td>${esc(m.diario)}</td>
    <td>${fechaAR(m.fechaFactura)}</td><td>${fechaAR(m.fechaLimite)}</td><td>${esc(m.conciliacion.join(", "))}</td>
    <td class="n">${n(m.debe)}</td><td class="n">${n(m.haber)}</td><td class="n">${n(m.saldo)}</td></tr>`;
  const total = (label: string, v: number, cls = "") => `<tr class="total ${cls}"><td colspan="10">${label}</td><td class="n">$ ${n(v) || "0,00"}</td></tr>`;
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Resumen de cuenta — ${esc(contacto)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;700&display=swap">
<style>
  @page { size: A4 landscape; margin: 24pt; }
  * { box-sizing: border-box; }
  body { font: 8pt/1.3 "Noto Sans", Arial, sans-serif; color: #000; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header { display: flex; align-items: flex-start; gap: 10pt; padding-bottom: 7pt; border-bottom: 1pt solid #d97706; margin-bottom: 12pt; }
  .logo { width: 34pt; height: 28pt; background: #000; color: #fff; font-weight: 700; font-size: 16pt; display: flex; align-items: center; justify-content: center; flex: none; }
  h1 { font-size: 16pt; margin: 0; line-height: 1.1; }
  .muted { color: #666; font-size: 7pt; }
  header .muted { font-size: 10pt; }
  .info { margin-left: auto; width: 280pt; }
  .info b { font-size: 10pt; }
  table { border-collapse: collapse; width: 100%; }
  th { background: #d97706; color: #fff; font-size: 6.5pt; text-transform: uppercase; text-align: left; padding: 4pt; border: 0.5pt solid #d1cfcc; }
  td { padding: 2.5pt 4pt; border: 0.5pt solid #d1cfcc; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #f7f6f5; }
  tr.anulado td { color: #999; }
  .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .total td { background: #e8e4e0; font-weight: 700; }
  .total.sub td { background: #fff; font-weight: 400; color: #666; }
  thead { display: table-header-group; }
  footer { margin-top: 10pt; font-size: 7pt; color: #999; }
</style></head>
<body>
<header>
  <div class="logo">CS</div>
  <div><h1>RESUMEN DE CUENTA CORRIENTE</h1><div class="muted">${esc(contacto)}${documento ? ` · ${esc(documento)}` : ""}</div></div>
  <div class="info"><b>Período: ${esc(periodo)}</b>${filtros.length ? `<div class="muted">${filtros.map(esc).join(" · ")}</div>` : ""}</div>
</header>
<table>
  <thead><tr><th>Fecha</th><th>Comprobante</th><th>Sucursal</th><th>Método de pago</th><th>Diario</th><th>F. factura</th><th>F. límite</th><th>Conciliación</th><th class="n">Debe</th><th class="n">Haber</th><th class="n">Saldo</th></tr></thead>
  <tbody>
    <tr><td colspan="10"><b>Saldo anterior</b></td><td class="n"><b>${n(saldoAnterior) || "0,00"}</b></td></tr>
    ${movimientos.map(fila).join("")}
  </tbody>
  <tfoot>
    ${total("SALDO", totales.saldo)}
    ${total("Vencido", totales.vencido, "sub")}
    ${total("Por vencer", totales.porVencer, "sub")}
  </tfoot>
</table>
<footer>Generado el ${new Date().toLocaleString("es-AR")} — Casa Sonia</footer>
<script>document.fonts.ready.then(() => print());</script>
</body></html>`;
}
