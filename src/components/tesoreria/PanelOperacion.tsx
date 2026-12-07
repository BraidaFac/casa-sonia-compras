"use client";
import { Alert, Button, Group, Text } from "@mantine/core";
import { columnasPara, fmt, lineasFactura, repartoFactura, resumen, TIPO_LABEL } from "@/lib/tesoreria";
import { colorReparto } from "./DialogosCuentas";
import type { Catalogos } from "@/hooks/useTesoreria";
import { FechaInput } from "./comunes";
import { FilaEditor, type Borrador } from "./FilaEditor";
import { EstiloOcultas, MenuColumnas, useOcultas } from "./anchos";
import css from "./PanelOperacion.module.css";

const TH = css.kTh;
const ETIQUETA = css.kEtiqueta;
const ANCHO: Record<string, number> = { concepto: 260, contacto: 210, cuenta: 240 };
const ANCHO_DIARIO = 140;

/**
 * Operación en carga: cabecera (tipo, fecha contable, acciones), la fila con sus propias columnas
 * y el resumen al pie, todo en un mismo recuadro arriba de la grilla.
 */
export function PanelOperacion({ edit, setEdit, cat, hoy, errorEdit, guardando, confirmando, odooOk, duplicado, error, onCancel, onGuardar, onConfirmar, onVerDuplicado, onDescartarDuplicado }: {
  edit: Borrador;
  setEdit: (b: Borrador) => void;
  cat: Catalogos;
  hoy: string;
  errorEdit: string | null;
  guardando: boolean;
  confirmando: boolean;
  odooOk: boolean;
  duplicado: number | null;
  error: string | null;
  onCancel: () => void;
  onGuardar: () => void;
  onConfirmar: (aceptarDuplicado: boolean) => void;
  onVerDuplicado: (id: number) => void;
  onDescartarDuplicado: () => void;
}) {
  const columnas = columnasPara(edit.tipo, edit.datos, cat.diarios);
  const nombreDiario = (id?: number) => cat.diarios.find((x) => x.odooJournalId === id)?.nombre ?? "";
  const { ocultas, alternar } = useOcultas("tesoreria.ocultas.carga");
  // Concepto no se oculta; los importes cargados en una columna oculta se conservan
  const claves = ["concepto", "contacto", "cuenta", ...columnas.map((c) => `d-${c.odooJournalId}`)];
  const titulo = (k: string) => (k === "contacto" ? "Contacto" : k === "cuenta" ? "Cuenta / detalle" : columnas.find((c) => `d-${c.odooJournalId}` === k)?.nombre ?? k);
  const visibles = claves.filter((k) => !ocultas.includes(k));
  const ancho = visibles.reduce((a, k) => a + (ANCHO[k] ?? ANCHO_DIARIO), 0);
  const fc = edit.tipo === "GASTO" ? edit.datos.factura : null;
  const reparto = fc ? repartoFactura(fc, lineasFactura(edit.datos), edit.datos.diarios ?? []) : null;

  return (
    <section aria-label="Operación en carga" className={css.section1}>
      {/* Cabecera */}
      <div className={css.div1}>
        <Group justify="space-between" wrap="wrap" gap={12}>
          <Group gap={16} wrap="wrap" align="flex-end">
            <div className={css.div2}>
              <Text className={[ETIQUETA, css.text1b].filter(Boolean).join(" ")} >{edit.id ? `Borrador TES-${edit.id}` : "Nueva operación"}</Text>
              <Text className={css.text1}>{TIPO_LABEL[edit.tipo]}</Text>
            </div>
            <div>
              <Text className={[ETIQUETA, css.text2b].filter(Boolean).join(" ")} >Fecha contable</Text>
              <FechaInput ariaLabel="Fecha contable" value={edit.fechaContable} max={hoy} w={140}
                onChange={(v) => v && v <= hoy && setEdit({ ...edit, fechaContable: v })} />
            </div>
            {fc && reparto && (
              <div>
                <Text className={[ETIQUETA, css.text2b].filter(Boolean).join(" ")} >Factura fiscal</Text>
                <Text size="sm" className={css.text2}>
                  {fc.letra} {fc.numero || "sin número"} ·{" "}
                  <Text span c={colorReparto(reparto)} fw={700} className={css.text3}
                    title={reparto.saldo > 0 ? `Queda con saldo $ ${fmt(reparto.saldo)}` : reparto.excedentes.length ? "El gasto supera a la factura" : "Coincide con los gastos"}>
                    $ {fmt(reparto.total)}
                  </Text>
                </Text>
              </div>
            )}
          </Group>
          <Group gap={6}>
            <MenuColumnas columnas={claves.slice(1).map((k) => ({ clave: k, titulo: titulo(k) }))} ocultas={ocultas} onAlternar={alternar} />
            <Button size="sm" variant="default" disabled={guardando} onClick={onCancel}>Cancelar</Button>
            <Button size="sm" variant="light" loading={guardando && !confirmando} disabled={guardando} onClick={onGuardar}>Guardar borrador</Button>
            <Button size="sm" loading={confirmando} disabled={guardando || !!errorEdit || !odooOk} onClick={() => onConfirmar(false)}>Confirmar</Button>
          </Group>
        </Group>
      </div>

      {/* Fila de carga con sus columnas */}
      <div className={css.div3}>
        <EstiloOcultas grilla="carga" claves={claves} ocultas={ocultas} />
        <table data-grilla="carga" className={css.table1} style={{ minWidth: ancho }}>
          <colgroup>
            {visibles.map((k) => <col key={k} style={{ width: ANCHO[k] ?? ANCHO_DIARIO }} />)}
          </colgroup>
          <thead>
            <tr>
              <th className={TH}>Concepto</th>
              <th className={TH}>Contacto</th>
              <th className={TH}>Cuenta / detalle</th>
              {columnas.map((c) => <th key={c.odooJournalId} className={[TH, css.th1].filter(Boolean).join(" ")} >{c.nombre}</th>)}
            </tr>
          </thead>
          <tbody>
            <FilaEditor key={edit.id ?? "nueva"} b={edit} setB={setEdit} cat={cat} columnas={columnas} sugerido={edit.id ? null : cat.fijos.diarioEfectivoDefaultId} />
          </tbody>
        </table>
      </div>

      {/* Resumen y avisos */}
      <div className={css.div4}>
        <Text size="sm" className={css.text4}>
          {resumen(edit.tipo, edit.datos, edit.contactoNombre, nombreDiario).map((x, i) => (
            <span key={i} style={x.tono ? { color: x.tono === "sale" ? "var(--cs-error)" : "var(--cs-exito)", fontWeight: 600 } : undefined}>{x.t}</span>
          ))}
        </Text>
        {errorEdit && !confirmando && <Text size="xs" className={css.text5}>Para confirmar: {errorEdit}</Text>}
        {duplicado && (
          <Alert color="yellow" mt={4} p={8}>
            <Group gap={8} wrap="wrap">
              <Text size="xs">Posible duplicado: ya hay una operación igual (mismo tipo, contacto, importe y día), TES-{duplicado}.</Text>
              <Button size="compact-xs" variant="subtle" onClick={() => onVerDuplicado(duplicado)}>Ver la existente</Button>
              <Button size="compact-xs" onClick={() => onConfirmar(true)}>Confirmar igual</Button>
              <Button size="compact-xs" variant="default" onClick={onDescartarDuplicado}>Volver</Button>
            </Group>
          </Alert>
        )}
        {error && <Alert color="red" mt={4} p={8}><Text size="xs">{error}</Text></Alert>}
      </div>
    </section>
  );
}
