import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { Overrides } from "@/lib/estilosTema";
import type { EstilosGuardados, FuenteSubidaDto } from "@/lib/estilosDb";

/** Error de la API con la clave del token inválido (si la hay). */
export class ErrorEstilos extends Error {
  clave?: string;
  constructor(mensaje: string, clave?: string) {
    super(mensaje);
    this.clave = clave;
  }
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorEstilos(body.error ?? "Error de red", body.clave);
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function useEstilos() {
  return useQuery({ queryKey: queryKeys.estilos.config(), queryFn: () => api<EstilosGuardados>("/api/config/estilos"), staleTime: 0 });
}

function useInvalidar() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: queryKeys.estilos.config() });
}

export function useGuardarEstilos() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (overrides: Overrides) => api<{ overrides: Overrides }>("/api/config/estilos", json("PUT", { overrides })),
    onSuccess: invalidar,
  });
}

export function useRestaurarEstilos() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: () => api("/api/config/estilos", { method: "DELETE" }), onSuccess: invalidar });
}

export function useSubirFuente() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ nombre, archivo }: { nombre: string; archivo: File }) => {
      const fd = new FormData();
      fd.set("nombre", nombre);
      fd.set("archivo", archivo);
      return api<{ fuente: FuenteSubidaDto }>("/api/config/estilos/fuentes", { method: "POST", body: fd });
    },
    onSuccess: invalidar,
  });
}

export function useBorrarFuente() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (id: number) => api(`/api/config/estilos/fuentes/${id}`, { method: "DELETE" }), onSuccess: invalidar });
}
