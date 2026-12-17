"use client";
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ActionIcon, Alert, Badge, Button, Checkbox, Group, MultiSelect, Pagination, SegmentedControl, Select, Text, TextInput, Tooltip } from "@mantine/core";
import { useDebouncedValue, useSessionStorage } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { Eye, ListChecks, Search, X } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { colorEtiqueta, fecha, pesos } from "@/components/contactos/comunes";
import { TablaDatos, type Columna, type Orden } from "@/components/ui/TablaDatos";
import type { FilaSeleccion } from "@/app/api/contactos/seleccion/route";
import { seleccionarTodos, useSeleccionContactos, type SeleccionParams } from "@/hooks/useContactos";
import css from "./SeleccionContactos.module.css";

type Filtros = Omit<SeleccionParams, "q">;
type Estado = { busqueda: string; f: Filtros; sel: [number, boolean][] };
const INICIAL: Estado = { busqueda: "", f: { etiquetas: [], exento: null, saldo: null, pagina: 1, porPagina: 25, orden: "nombre", dir: "asc" }, sel: [] };

/** Selección: id del cliente → si es exento de intereses (para que cada pantalla habilite solo la acción que aplica). */
export type Seleccion = Map<number, boolean>;

const COLUMNAS = {
  exento: { label: "Intereses", num: false },
  deuda: { label: "Saldo", num: true },
  ultimaFactura: { label: "Última factura", num: false },
} as const;

/**
 * Grilla de clientes con búsqueda, filtros, orden, paginado y selección (por fila, página o todo el filtro).
 * Búsqueda, filtros, orden, página y selección viven en sessionStorage bajo `storageKey`: al volver de la ficha se recupera la pantalla.
 * Las acciones sobre la selección las pone cada pantalla.
 */
export function SeleccionContactos({ storageKey, filtros = [], columnas = [], acciones }: {
  storageKey: string;
  filtros?: ("exento" | "saldo")[];
  columnas?: (keyof typeof COLUMNAS)[];
  acciones: (sel: Seleccion, limpiar: () => void) => ReactNode;
}) {
  const [est, setEst] = useSessionStorage<Estado>({ key: storageKey, defaultValue: INICIAL });
  const { busqueda } = est;
  const f = { ...INICIAL.f, ...est.f };
  const setBusqueda = (v: string) => setEst((e) => ({ ...e, busqueda: v }));
  const setF = (fn: (x: Filtros) => Filtros) => setEst((e) => ({ ...e, f: fn({ ...INICIAL.f, ...e.f }) }));
  const sel = useMemo(() => new Map(est.sel), [est.sel]);
  const setSel = (fn: Seleccion | ((m: Seleccion) => Seleccion)) =>
    setEst((e) => ({ ...e, sel: [...(typeof fn === "function" ? fn(new Map(e.sel)) : fn)] }));
  const limpiar = () => setSel(new Map());
  const [q] = useDebouncedValue(busqueda.trim(), 300);
  const { data, isLoading, isFetching, error } = useSeleccionContactos({ ...f, q });

  // Cambiar filtros limpia la selección (no actuar sobre clientes que ya no se ven); cambiar de página la conserva.
  const set = (cambio: Partial<Filtros>) => { limpiar(); setF((x) => ({ ...x, pagina: 1, ...cambio })); };
  const nombreEtiqueta = new Map((data?.etiquetas ?? []).map((e) => [e.id, e.nombre]));
  const filasPagina = data?.filas ?? [];
  const idsPagina = filasPagina.map((c) => c.id);
  const todosPagina = idsPagina.length > 0 && idsPagina.every((id) => sel.has(id));
  const algunoPagina = idsPagina.some((id) => sel.has(id));

  // Ordenar no cambia el conjunto filtrado: conserva la selección y vuelve a la página 1.
  const onOrden = (o: Orden) => setF((x) => ({ ...x, pagina: 1, orden: o.id as SeleccionParams["orden"], dir: o.dir }));
  const toggle = (id: number, exento: boolean) => setSel((s) => { const n = new Map(s); if (n.has(id)) n.delete(id); else n.set(id, exento); return n; });
  const togglePagina = () => setSel((s) => { const n = new Map(s); for (const c of filasPagina) if (todosPagina) n.delete(c.id); else n.set(c.id, c.exento); return n; });
  const [cargandoTodos, setCargandoTodos] = useState(false);
  const total = data?.total ?? 0;
  const todoElFiltro = total > 0 && sel.size >= total;

  async function seleccionarFiltro() {
    setCargandoTodos(true);
    try {
      setSel(new Map(await seleccionarTodos({ ...f, q })));
    } catch (e) {
      notifications.show({ color: "red", message: (e as Error).message });
    } finally {
      setCargandoTodos(false);
    }
  }

  const cols: Columna<FilaSeleccion>[] = [
    {
      id: "check",
      titulo: <Checkbox aria-label="Seleccionar la página" checked={todosPagina} indeterminate={!todosPagina && algunoPagina} onChange={togglePagina} />,
      render: (c) => <Checkbox aria-label={`Seleccionar ${c.nombre}`} checked={sel.has(c.id)} onChange={() => toggle(c.id, c.exento)} onClick={(e) => e.stopPropagation()} />,
      className: css.check,
    },
    { id: "nombre", titulo: "Nombre", valor: (c) => c.nombre, render: (c) => c.nombre, className: css.nombre },
    { id: "vat", titulo: "Documento", valor: (c) => c.vat, render: (c) => c.vat || "—", className: css.doc },
    {
      id: "etiquetas",
      titulo: "Etiquetas",
      valor: (c) => c.etiquetas.map((e) => nombreEtiqueta.get(e) ?? "").sort().join(", "),
      render: (c) => (
        <Group gap={4}>
          {c.etiquetas.map((e) => <Badge key={e} variant="light" color={colorEtiqueta(e)} size="xs">{nombreEtiqueta.get(e) ?? `#${e}`}</Badge>)}
        </Group>
      ),
    },
    ...columnas.map((col): Columna<FilaSeleccion> =>
      col === "exento"
        ? { id: col, titulo: COLUMNAS[col].label, valor: (c) => c.exento, render: (c) => (c.exento ? <Badge color="green" variant="light" size="sm">Exento</Badge> : <Text size="xs" c="dimmed">Paga</Text>) }
        : col === "deuda"
          ? { id: col, titulo: COLUMNAS[col].label, valor: (c) => c.deuda, numero: true, render: (c) => (c.deuda > 0.005 ? pesos(c.deuda) : "—") }
          : { id: col, titulo: COLUMNAS[col].label, valor: (c) => c.ultimaFactura, primerDir: "desc", render: (c) => fecha(c.ultimaFactura) },
    ),
    {
      id: "acciones",
      titulo: "",
      render: (c) => (
        <Tooltip label="Ver contacto" withArrow>
          <ActionIcon component={Link} href={`/contactos/${c.id}`} size="sm" variant="subtle" color="gray" aria-label={`Ver ${c.nombre}`} onClick={(e) => e.stopPropagation()}>
            <Eye size={14} />
          </ActionIcon>
        </Tooltip>
      ),
      className: css.check,
    },
  ];
  return (
    <>
      <Group mb="lg" gap="md" align="flex-end" wrap="wrap">
        <TextInput
          label={<Text size="xs" c="dimmed" fw={500}>Buscar</Text>}
          placeholder="Nombre"
          leftSection={<Search size={14} />}
          value={busqueda}
          onChange={(e) => { setBusqueda(e.currentTarget.value); set({}); }}
          w={260}
        />
        <MultiSelect
          label={<Text size="xs" c="dimmed" fw={500}>Etiquetas</Text>}
          placeholder={f.etiquetas.length ? undefined : "Todas"}
          data={(data?.etiquetas ?? []).map((e) => ({ value: String(e.id), label: e.nombre }))}
          value={f.etiquetas}
          onChange={(v) => set({ etiquetas: v })}
          searchable
          clearable
          w={320}
        />
        {filtros.includes("exento") && (
          <div>
            <Text size="xs" c="dimmed" fw={500} mb={4}>Intereses</Text>
            <SegmentedControl
              data={[{ value: "todos", label: "Todos" }, { value: "si", label: "Exentos" }, { value: "no", label: "No exentos" }]}
              value={f.exento ?? "todos"}
              onChange={(v) => set({ exento: v === "todos" ? null : (v as "si" | "no") })}
            />
          </div>
        )}
        {filtros.includes("saldo") && (
          <div>
            <Text size="xs" c="dimmed" fw={500} mb={4}>Saldo</Text>
            <SegmentedControl
              data={[{ value: "todos", label: "Todos" }, { value: "con", label: "Con saldo" }, { value: "sin", label: "Sin saldo" }]}
              value={f.saldo ?? "todos"}
              onChange={(v) => set({ saldo: v === "todos" ? null : (v as "con" | "sin") })}
            />
          </div>
        )}
      </Group>

      {/* Seleccionar la página ofrece extender a todo el filtro (todas las páginas). */}
      {todosPagina && total > idsPagina.length && (
        <Group className={css.avisoSeleccion} justify="center" gap="xs" mb="sm">
          <Text size="sm">
            {todoElFiltro ? `Están seleccionados los ${total} contactos del filtro.` : `${sel.size} seleccionado${sel.size === 1 ? "" : "s"}.`}
          </Text>
          {todoElFiltro ? (
            <Button variant="default" size="xs" leftSection={<X size={14} />} onClick={limpiar}>Limpiar selección</Button>
          ) : (
            <Button size="xs" leftSection={<ListChecks size={14} />} loading={cargandoTodos} onClick={seleccionarFiltro}>Seleccionar los {total} contactos del filtro</Button>
          )}
        </Group>
      )}

      {error ? (
        <Alert color="red">{(error as Error).message}</Alert>
      ) : isLoading || !data ? (
        <LoadingSpinner size={20} label="Cargando contactos desde Odoo…" />
      ) : (
        <>
          <div className={css.tabla} data-cargando={isFetching || undefined}>
            <TablaDatos
              filas={data.filas}
              columnas={cols}
              claveFila={(c) => c.id}
              vacio="No hay contactos con esos filtros"
              orden={{ id: f.orden, dir: f.dir }}
              onOrden={onOrden}
              onFilaClick={(c) => toggle(c.id, c.exento)}
            />
          </div>
          <Group justify="space-between" mt="md" gap="md">
            <Text size="sm" c="dimmed">{data.total} contacto{data.total === 1 ? "" : "s"}</Text>
            <Group gap="md">
              <Select aria-label="Contactos por página" data={["25", "50", "100"]} value={String(f.porPagina)} onChange={(v) => set({ porPagina: Number(v) || 25 })} allowDeselect={false} w={80} size="xs" />
              <Pagination total={data.paginas} value={data.pagina} onChange={(p) => setF((x) => ({ ...x, pagina: p }))} size="sm" />
            </Group>
          </Group>
        </>
      )}

      {sel.size > 0 && (
        <Group className={css.barra} justify="space-between">
          <Text size="sm">{sel.size} seleccionado{sel.size === 1 ? "" : "s"}</Text>
          <Group gap="sm">
            <Button variant="subtle" onClick={limpiar}>Limpiar</Button>
            {acciones(sel, limpiar)}
          </Group>
        </Group>
      )}
    </>
  );
}
