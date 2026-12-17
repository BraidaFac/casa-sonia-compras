"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Group, Pagination, Select, Stack, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { Plus, RefreshCw, Search } from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { api, listadoQuery, useContactosListado, type ListadoParams } from "@/hooks/useContactos";
import { EstadoBadge, pesosCortos } from "@/components/contactos/comunes";
import { TablaDatos, type Columna } from "@/components/ui/TablaDatos";
import type { FilaGrilla } from "@/app/api/contactos/route";
import { PageHeader } from "@/components/ui/Base";
import { PestanasContactos } from "@/components/contactos/PestanasContactos";
import css from "./page.module.css";

// Orden en el servidor (GET /api/contactos): la tabla va en modo controlado.
const COLUMNAS: Columna<FilaGrilla>[] = [
  { id: "nombre", titulo: "Nombre", valor: (c) => c.nombre, render: (c) => c.nombre, className: css.nombre },
  { id: "vat", titulo: "CUIT/DNI", valor: (c) => c.vat, render: (c) => c.vat || "—", className: css.mono },
  { id: "telefono", titulo: "Teléfono", valor: (c) => c.telefono, render: (c) => c.telefono || "—", className: css.mono },
  { id: "estado", titulo: "Cuenta", valor: (c) => c.estado, render: (c) => <EstadoBadge estado={c.estado} /> },
  { id: "score", titulo: "Score", valor: (c) => c.score, numero: true, render: (c) => c.score ?? "—" },
  { id: "limite", titulo: "Límite", valor: (c) => c.limite, numero: true, render: (c) => (c.limite > 1 ? pesosCortos(c.limite) : "—") },
  { id: "deuda", titulo: "Deuda", valor: (c) => c.deuda, numero: true, render: (c) => (c.deuda ? pesosCortos(c.deuda) : "—") },
  { id: "vencido", titulo: "Vencido", valor: (c) => c.vencido, numero: true, render: (c) => (c.vencido ? <span className={c.vencido > 0 ? css.vencido : undefined}>{pesosCortos(c.vencido)}</span> : "—") },
];

export default function ContactosPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [busqueda, setBusqueda] = useState("");
  const [q] = useDebouncedValue(busqueda.trim(), 300);
  const [f, setF] = useState<Omit<ListadoParams, "q">>({
    estado: null, etiqueta: null, tramo: null, vencido: false, proveedores: false, orden: "nombre", dir: "asc", pagina: 1, porPagina: 25,
  });
  const params = { ...f, q };
  const { data, isLoading, isFetching, error } = useContactosListado(params);
  const [actualizando, setActualizando] = useState(false);

  const set = (cambio: Partial<typeof f>) => setF((x) => ({ ...x, pagina: 1, ...cambio }));

  async function actualizar() {
    setActualizando(true);
    try {
      await api(`/api/contactos?${listadoQuery({ ...params, pagina: 1, porPagina: 25 }, true)}`);
      await qc.invalidateQueries({ queryKey: ["contactos", "listado"] });
    } finally {
      setActualizando(false);
    }
  }

  const tramos = (data?.tramos ?? []).map((t, i) => ({ value: String(i), label: `${t.desde}–${t.hasta}` }));

  return (
    <div className={css.div1}>
      <PageHeader titulo="Contactos" acciones={<>
        <Button variant="default" leftSection={<RefreshCw size={14} />} loading={actualizando} onClick={actualizar}>Actualizar</Button>
        <Button leftSection={<Plus size={16} />} onClick={() => router.push("/contactos/nuevo")}>Nuevo contacto</Button>
      </>} />
      <PestanasContactos />

      <Group mb="lg" gap="md" align="flex-end" wrap="wrap">
        <TextInput
          label={<Text size="xs" c="dimmed" fw={500}>Buscar</Text>}
          placeholder="Nombre, CUIT, DNI o teléfono"
          leftSection={<Search size={14} />}
          value={busqueda}
          onChange={(e) => { setBusqueda(e.currentTarget.value); setF((x) => ({ ...x, pagina: 1 })); }}
          w={280}
        />
        <Select
          label={<Text size="xs" c="dimmed" fw={500}>Cuenta</Text>}
          placeholder="Todas"
          data={[{ value: "CON", label: "Habilitada" }, { value: "SIN", label: "Cerrada" }, { value: "NUNCA", label: "Sin cuenta" }, { value: "NEGRA", label: "Lista negra" }]}
          value={f.estado}
          onChange={(v) => set({ estado: v })}
          clearable
          w={150}
        />
        <Select
          label={<Text size="xs" c="dimmed" fw={500}>Etiqueta</Text>}
          placeholder="Todas"
          data={(data?.etiquetas ?? []).map((e) => ({ value: String(e.id), label: e.nombre }))}
          value={f.etiqueta}
          onChange={(v) => set({ etiqueta: v })}
          clearable
          searchable
          w={260}
        />
        <Select
          label={<Text size="xs" c="dimmed" fw={500}>Score</Text>}
          placeholder="Todos"
          data={[...tramos, { value: "sin", label: "Sin score" }]}
          value={f.tramo}
          onChange={(v) => set({ tramo: v })}
          clearable
          w={130}
        />
        {/* Un solo bloque apilado, del alto de los selects: no se parte en dos renglones al achicar la pantalla. */}
        <Stack gap={6}>
          <Text size="xs" c="dimmed" fw={500}>Mostrar</Text>
          <Checkbox size="xs" label="Solo con deuda vencida" checked={f.vencido} onChange={(e) => set({ vencido: e.currentTarget.checked })} />
          <Checkbox size="xs" label="Proveedores" checked={f.proveedores} onChange={(e) => set({ proveedores: e.currentTarget.checked })} />
        </Stack>
      </Group>

      {error ? (
        <Alert color="red">{(error as Error).message}</Alert>
      ) : isLoading || !data ? (
        <LoadingSpinner size={20} label="Cargando contactos desde Odoo…" />
      ) : (
        <>
          <div className={css.div2} style={{ opacity: isFetching ? 0.6 : 1 }}>
            <TablaDatos
              filas={data.filas}
              columnas={COLUMNAS}
              claveFila={(c) => c.id}
              vacio="No hay contactos con esos filtros"
              orden={{ id: f.orden, dir: f.dir }}
              onOrden={(o) => set({ orden: o.id, dir: o.dir })}
              onFilaClick={(c) => router.push(`/contactos/${c.id}`)}
            />
          </div>
          <Group justify="flex-end" mt="md" gap="md">
            <Select
              aria-label="Contactos por página"
              data={["25", "50", "100"]}
              value={String(f.porPagina)}
              onChange={(v) => set({ porPagina: Number(v) || 25 })}
              allowDeselect={false}
              w={80}
              size="xs"
            />
            <Pagination total={data.paginas} value={data.pagina} onChange={(p) => setF((x) => ({ ...x, pagina: p }))} size="sm" />
          </Group>
        </>
      )}
    </div>
  );
}
