import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { ConfigFacturador, EmisorBody, EmisorDto } from "@/lib/facturadorConfig";

export type MetodoConfig = { odooMetodoId: number; nombre: string; cajas: string; emisorId: number | null };
export type FacturacionConfig = { config: ConfigFacturador; emisores: EmisorDto[]; metodos: MetodoConfig[]; errorOdoo?: string };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? "Error de red");
  return body as T;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function useFacturacionConfig() {
  return useQuery({ queryKey: queryKeys.facturador.config(), queryFn: () => api<FacturacionConfig>("/api/config/facturacion"), staleTime: 0 });
}

function useInvalidar() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["facturador"] });
}

export function useGuardarConfigFacturador() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (c: ConfigFacturador) => api("/api/config/facturacion", json("PUT", c)), onSuccess: invalidar });
}

export function useGuardarEmisor() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, ...b }: EmisorBody & { id?: number }) =>
      api<{ emisor: EmisorDto }>(id ? `/api/config/facturacion/emisores/${id}` : "/api/config/facturacion/emisores", json(id ? "PUT" : "POST", b)),
    onSuccess: invalidar,
  });
}

export function useAsociarMetodo() {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: (m: MetodoConfig) => api("/api/config/facturacion/metodos", json("PUT", m)), onSuccess: invalidar });
}

/** Prende o pausa el automático de uno o varios emisores; guarda al instante. */
export function useCambiarAutomatico() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (b: { ids: number[]; automatico: boolean }) => api("/api/config/facturacion/automatico", json("PUT", b)),
    onSuccess: invalidar,
  });
}

/** Borra los pagos de prueba de un emisor en homologación; vuelven como pendientes en la próxima sincronización. */
export function useReiniciarEmisor() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (id: number) => api<{ borrados: number }>(`/api/config/facturacion/emisores/${id}/reiniciar`, { method: "POST" }),
    onSuccess: invalidar,
  });
}
