import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { FiltrosFacturador, RespuestaListado } from "@/lib/facturadorListado";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? "Error de red");
  return body as T;
}

const qs = (f: FiltrosFacturador) =>
  new URLSearchParams({
    emisores: f.emisores.join(","), metodos: f.metodos.join(","), cajas: f.cajas.join("|"), desde: f.desde, hasta: f.hasta,
    estado: f.estado, vista: f.vista, pagina: String(f.pagina), porPagina: String(f.porPagina), orden: f.orden, dir: f.dir,
  }).toString();

export function useFacturadorPagos(f: FiltrosFacturador, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.facturador.pagos(f),
    queryFn: () => api<RespuestaListado>(`/api/facturador/pagos?${qs(f)}`),
    staleTime: 0,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSincronizarFacturador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ nuevos: number }>("/api/facturador/sincronizar", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["facturador", "pagos"] }),
  });
}

export function useFacturarPago() {
  const qc = useQueryClient();
  return useMutation({
    // fecha (YYYY-MM-DD) opcional: si falta, la del comprobante sale de la configuración (design D14).
    mutationFn: ({ id, fecha }: { id: number; fecha?: string }) =>
      api<{ numero: string }>(`/api/facturador/pagos/${id}/facturar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fecha ? { fecha } : {}),
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["facturador", "pagos"] }),
  });
}
