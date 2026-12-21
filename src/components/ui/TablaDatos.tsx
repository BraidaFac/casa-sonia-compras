"use client";
// Tabla de listado estándar (openspec tabla-estandar). Ver docs/diseno.md → Componentes base.
import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from "lucide-react";
import { ordenarPor, type Dir, type ValorOrden } from "@/lib/ordenTabla";
import css from "./TablaDatos.module.css";

export type Orden = { id: string; dir: Dir };

export type Columna<T> = {
  id: string;
  titulo: ReactNode;
  render: (fila: T) => ReactNode;
  /** Lo que se compara al ordenar. Sin `valor`, la columna no es ordenable. */
  valor?: (fila: T) => ValorOrden;
  /** Alinea a la derecha con la fuente de números. */
  numero?: boolean;
  /** Por defecto true si hay `valor`. Solo casillas y acciones lo apagan. */
  ordenable?: boolean;
  /** Sentido del primer click. Por defecto: desc para números, asc para el resto. Las fechas suelen querer "desc". */
  primerDir?: Dir;
  /** Clase de las celdas de la columna (no del encabezado). */
  className?: string;
};

type Props<T> = {
  filas: readonly T[];
  columnas: Columna<T>[];
  claveFila: (fila: T) => string | number;
  /** Mensaje cuando no hay filas. */
  vacio: ReactNode;
  /** Modo interno: orden de arranque. */
  ordenInicial?: Orden;
  /** Modo controlado: las filas llegan ordenadas; el componente solo muestra el estado y avisa. */
  orden?: Orden;
  onOrden?: (orden: Orden) => void;
  onFilaClick?: (fila: T) => void;
  /** Atributos data-* por fila (p. ej. para resaltarla desde el CSS de la pantalla). */
  atributosFila?: (fila: T) => Record<`data-${string}`, string | boolean | undefined>;
  /** Contenido desplegable debajo de la fila; null = la fila no se despliega. */
  detalle?: (fila: T) => ReactNode | null;
  /** Filas fijas antes de las ordenadas (<tr> completos). */
  antes?: ReactNode;
  /** Ancho mínimo en px antes de desplazarse horizontalmente. */
  anchoMinimo?: number;
  className?: string;
};

export function TablaDatos<T>({
  filas, columnas, claveFila, vacio, ordenInicial, orden: ordenExterno, onOrden, onFilaClick, atributosFila, detalle, antes, anchoMinimo, className,
}: Props<T>) {
  const controlado = ordenExterno !== undefined;
  const [ordenInterno, setOrdenInterno] = useState<Orden | undefined>(ordenInicial);
  const orden = controlado ? ordenExterno : ordenInterno;
  const [abiertas, setAbiertas] = useState<Set<string | number>>(new Set());

  const visibles = useMemo(() => {
    if (controlado || !orden) return filas;
    const col = columnas.find((c) => c.id === orden.id);
    return col?.valor ? ordenarPor(filas, col.valor, orden.dir) : filas;
  }, [controlado, orden, filas, columnas]);

  const ordenable = (c: Columna<T>) => !!c.valor && c.ordenable !== false;
  const clickEncabezado = (c: Columna<T>) => {
    const nuevo: Orden = orden?.id === c.id ? { id: c.id, dir: orden.dir === "asc" ? "desc" : "asc" } : { id: c.id, dir: c.primerDir ?? (c.numero ? "desc" : "asc") };
    if (!controlado) setOrdenInterno(nuevo);
    onOrden?.(nuevo);
  };
  const alternar = (k: string | number) =>
    setAbiertas((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  if (!filas.length && !antes) return <div className={css.vacio}>{vacio}</div>;

  const totalColumnas = columnas.length + (detalle ? 1 : 0);
  const estiloAncho = anchoMinimo ? ({ "--tabla-ancho-minimo": `${anchoMinimo}px` } as CSSProperties) : undefined;

  return (
    <div className={[css.scroll, className].filter(Boolean).join(" ")}>
      <table className={css.tabla} style={estiloAncho}>
        <thead>
          <tr>
            {detalle && <th className={`${css.th} ${css.thDesplegar}`} aria-label="Desplegar" />}
            {columnas.map((c) => {
              const activo = orden?.id === c.id;
              const clases = [css.th, c.numero && css.thNum, activo && css.activo].filter(Boolean).join(" ");
              if (!ordenable(c)) return <th key={c.id} className={clases}>{c.titulo}</th>;
              return (
                <th key={c.id} className={clases} aria-sort={activo ? (orden!.dir === "asc" ? "ascending" : "descending") : "none"}>
                  <button type="button" className={css.ordenar} onClick={() => clickEncabezado(c)}>
                    {c.titulo}
                    {activo && (orden!.dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {antes}
          {!filas.length && (
            <tr><td colSpan={totalColumnas} className={css.vacioFila}>{vacio}</td></tr>
          )}
          {visibles.map((f) => {
            const k = claveFila(f);
            const contenido = detalle?.(f) ?? null;
            const abierta = contenido !== null && abiertas.has(k);
            return (
              <Fragment key={k}>
                <tr
                  className={["fila-hover", onFilaClick && css.clickeable].filter(Boolean).join(" ")}
                  {...atributosFila?.(f)}
                  {...(onFilaClick && {
                    tabIndex: 0,
                    onClick: () => onFilaClick(f),
                    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") onFilaClick(f); },
                  })}
                >
                  {detalle && (
                    <td className={`${css.td} ${css.tdDesplegar}`}>
                      {contenido !== null && (
                        <button type="button" className={css.desplegar} aria-expanded={abierta} aria-label="Ver detalle" onClick={(e) => { e.stopPropagation(); alternar(k); }}>
                          {abierta ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      )}
                    </td>
                  )}
                  {columnas.map((c) => (
                    <td key={c.id} className={[css.td, c.numero && css.num, c.className].filter(Boolean).join(" ")}>{c.render(f)}</td>
                  ))}
                </tr>
                {abierta && (
                  <tr className={css.filaDetalle}>
                    <td />
                    <td colSpan={columnas.length} className={css.td}>{contenido}</td>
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
