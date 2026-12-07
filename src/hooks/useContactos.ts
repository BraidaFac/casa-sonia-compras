import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { ReglasCredito, Tramo } from "@/lib/contactosReglas";
import type { Articulo, FichaOdoo, Opcion, ResumenCuenta } from "@/lib/odooContactos";
import type { FilaGrilla } from "@/app/api/contactos/route";
import type { FilaSeleccion } from "@/app/api/contactos/seleccion/route";
import type { Previa } from "@/lib/contactosIntereses";
import type { PreviaCreditos } from "@/lib/contactosCreditos";
import type { PreviaRecategorizacion } from "@/lib/contactosRecategorizacion";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init?.body ? { ...init, headers: { "Content-Type": "application/json" } } : init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? "Error de red");
  return body as T;
}

export type ContactosConfigResponse = { reglas: ReglasCredito; odoo?: { etiquetas: Opcion[]; plazos: Opcion[] }; error?: string };

export function useContactosConfig(enabled = true) {
  return useQuery({
    queryKey: queryKeys.contactos.config(),
    queryFn: () => api<ContactosConfigResponse>("/api/contactos/config"),
    enabled,
    staleTime: 0,
  });
}

// ─── Grilla ─────────────────────────────────────────────────────────────────

export type ListadoParams = {
  q: string;
  estado: string | null;
  etiqueta: string | null;
  tramo: string | null;
  vencido: boolean;
  proveedores: boolean;
  orden: string;
  dir: "asc" | "desc";
  pagina: number;
  porPagina: number;
};

export type ListadoResponse = {
  filas: FilaGrilla[];
  total: number;
  pagina: number;
  paginas: number;
  etiquetas: Opcion[];
  tramos: Tramo[];
};

export function listadoQuery(p: ListadoParams, forzar = false) {
  const s = new URLSearchParams();
  if (p.q) s.set("q", p.q);
  if (p.estado) s.set("estado", p.estado);
  if (p.etiqueta) s.set("etiqueta", p.etiqueta);
  if (p.tramo) s.set("tramo", p.tramo);
  if (p.vencido) s.set("vencido", "1");
  if (p.proveedores) s.set("proveedores", "1");
  s.set("orden", p.orden);
  s.set("dir", p.dir);
  s.set("pagina", String(p.pagina));
  s.set("porPagina", String(p.porPagina));
  if (forzar) s.set("forzar", "1");
  return s.toString();
}

export function useContactosListado(p: ListadoParams) {
  const qs = listadoQuery(p);
  return useQuery({
    queryKey: queryKeys.contactos.listado(qs),
    queryFn: () => api<ListadoResponse>(`/api/contactos?${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

// ─── Ficha y resumen ────────────────────────────────────────────────────────

export type EventoContacto = { id: number; tipo: string; anterior: string | null; nuevo: string | null; motivo: string | null; usuario: string; fecha: string };

export type FichaResponse = {
  ficha: FichaOdoo;
  deuda: number;
  vencido: number;
  etiquetas: Opcion[];
  listaNegra: number | null;
  sinCuenta: number | null;
  eventos: EventoContacto[];
};

export function useContactoFicha(id: number) {
  return useQuery({ queryKey: queryKeys.contactos.ficha(id), queryFn: () => api<FichaResponse>(`/api/contactos/${id}`), staleTime: 30_000 });
}

export function useContactoResumen(id: number, desde: string, hasta: string) {
  return useQuery({
    queryKey: queryKeys.contactos.resumen(id, desde, hasta),
    queryFn: () => api<ResumenCuenta>(`/api/contactos/${id}/resumen?desde=${desde}&hasta=${hasta}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useArticulos(id: number, moveId: number, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.contactos.articulos(id, moveId),
    queryFn: () => api<{ articulos: Articulo[] }>(`/api/contactos/${id}/articulos?move=${moveId}`),
    enabled,
    staleTime: Infinity,
  });
}

// ─── Intereses ──────────────────────────────────────────────────────────────

export type SeleccionParams = {
  q: string;
  etiquetas: string[];
  exento: "si" | "no" | null;
  saldo: "con" | "sin" | null;
  pagina: number;
  porPagina: number;
  orden: "nombre" | "vat" | "etiquetas" | "exento" | "deuda" | "ultimaFactura";
  dir: "asc" | "desc";
};
export type SeleccionResponse = { filas: FilaSeleccion[]; total: number; pagina: number; paginas: number; etiquetas: Opcion[] };
type FiltroSeleccion = Pick<SeleccionParams, "q" | "etiquetas" | "exento" | "saldo">;

function filtroSeleccion(p: FiltroSeleccion) {
  const s = new URLSearchParams();
  if (p.q) s.set("q", p.q);
  if (p.etiquetas.length) s.set("etiquetas", p.etiquetas.join(","));
  if (p.exento) s.set("exento", p.exento);
  if (p.saldo) s.set("saldo", p.saldo);
  return s;
}

/** Id y estado de exención de todos los clientes del filtro (para seleccionar a través de páginas). */
export async function seleccionarTodos(p: FiltroSeleccion) {
  const s = filtroSeleccion(p);
  s.set("todos", "1");
  return (await api<{ seleccion: [number, boolean][] }>(`/api/contactos/seleccion?${s}`)).seleccion;
}

export function useSeleccionContactos(p: SeleccionParams) {
  const s = filtroSeleccion(p);
  s.set("pagina", String(p.pagina));
  s.set("porPagina", String(p.porPagina));
  s.set("orden", p.orden);
  s.set("dir", p.dir);
  const qs = s.toString();
  return useQuery({
    queryKey: queryKeys.contactos.seleccion(qs),
    queryFn: () => api<SeleccionResponse>(`/api/contactos/seleccion?${qs}`),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useInteresesPrevia(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.contactos.interesesPrevia(), queryFn: () => api<Previa>("/api/contactos/intereses/previa"), enabled, staleTime: 0 });
}

export type EjecucionIntereses = {
  id: number;
  origen: "AUTOMATICA" | "MANUAL";
  estado: string;
  usuario: string | null;
  inicio: string;
  fin: string | null;
  revertidos: number;
  omitidos: number;
  errores: number;
  importeTotal: number;
  motivo: string | null;
  detalle: { moveId: number; comprobante: string; contacto: string; importe: number; estado: string; motivo: string | null }[];
};

export function useInteresesEjecuciones(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.contactos.interesesEjecuciones(),
    queryFn: () => api<{ ejecuciones: EjecucionIntereses[] }>("/api/contactos/intereses/ejecuciones"),
    enabled,
    staleTime: 0,
  });
}

// ─── Créditos ───────────────────────────────────────────────────────────────

export function useCreditosPrevia() {
  return useQuery({ queryKey: queryKeys.contactos.creditosPrevia(), queryFn: () => api<PreviaCreditos>("/api/contactos/creditos/previa"), staleTime: 0 });
}

export type EjecucionCreditos = {
  id: number;
  origen: "AUTOMATICA" | "MANUAL";
  estado: string;
  usuario: string | null;
  inicio: string;
  fin: string | null;
  contactos: number;
  aplicaciones: number;
  errores: number;
  importeTotal: number;
  motivo: string | null;
  detalle: { id: number; partnerId: number; contacto: string; creditoComprobante: string | null; deudaComprobante: string | null; vencimiento: string | null; importe: number; estado: string; error: string | null }[];
};

export function useCreditosEjecuciones() {
  return useQuery({
    queryKey: queryKeys.contactos.creditosEjecuciones(),
    queryFn: () => api<{ ejecuciones: EjecucionCreditos[] }>("/api/contactos/creditos/ejecuciones"),
    staleTime: 0,
  });
}

// ─── Recategorización ───────────────────────────────────────────────────────

export function useRecategorizacionPrevia() {
  return useQuery({
    queryKey: queryKeys.contactos.recategorizacionPrevia(),
    queryFn: () => api<PreviaRecategorizacion & { etiquetas: Opcion[] }>("/api/contactos/recategorizacion/previa"),
    staleTime: 0,
  });
}

export type EjecucionRecategorizacion = {
  id: number;
  origen: "AUTOMATICA" | "MANUAL";
  estado: string;
  usuario: string | null;
  inicio: string;
  fin: string | null;
  etiquetaId: number | null;
  cambiados: number;
  omitidos: number;
  errores: number;
  motivo: string | null;
  detalle: { partnerId: number; contacto: string; anterior: number[]; estado: string; motivo?: string }[];
};

export function useRecategorizacionEjecuciones() {
  return useQuery({
    queryKey: queryKeys.contactos.recategorizacionEjecuciones(),
    queryFn: () => api<{ ejecuciones: EjecucionRecategorizacion[] }>("/api/contactos/recategorizacion/ejecuciones"),
    staleTime: 0,
  });
}
