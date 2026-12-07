"use client";
/**
 * Precarga de arranque (Tier A) + estado por etapa para la pantalla de carga.
 * Montar una sola vez (AppInitGate): cada hook suscribe su query y, con staleTime Infinity,
 * las secciones encuentran el caché caliente.
 */
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSuppliers } from "@/hooks/useSuppliers";
import { useWarehouses } from "@/hooks/useWarehouses";
import { useOdooLocations } from "@/hooks/useOdooLocations";
import { useColorBaseOptions } from "@/hooks/useColorBaseOptions";
import { useAllAttributes } from "@/hooks/useAllAttributes";
import { useProductTypes } from "@/hooks/useProductTypes";
import { useCompradora } from "@/hooks/useCompradora";
import { useConfigVigente } from "@/hooks/useConfigVigente";
import { useCategoriasFlat } from "@/hooks/useCategoriasFlat";
import { useFilterOptions } from "@/hooks/useFilterOptions";
import { ETAPAS, estadoEtapa, muestra, texturaDe, type EstadoEtapa, type IdEtapa, type Textura } from "@/lib/arranque";

export interface Etapa {
  id: IdEtapa;
  titulo: string;
  estado: EstadoEtapa;
  resumen: string;
}

export interface DatosVitrina {
  categorias: string[];
  paleta: { nombre: string; hex: string }[];
  totalColores: number;
  talles: string[];
  totalTalles: number;
  telas: { nombre: string; tipo: string; textura: Textura }[];
  totalTelas: number;
  proveedores: number;
  depositos: string[];
  totalDepositos: number;
}

export function useArranque() {
  const qc = useQueryClient();

  // Precarga (useFilterOptions ya cubre categorías, marcas, talles, colores y los atributos de telas/cortes).
  const opciones = useFilterOptions();
  const proveedoresQ = useSuppliers();
  const depositosQ = useWarehouses();
  useOdooLocations();
  useColorBaseOptions();
  useAllAttributes();
  useProductTypes();
  useCompradora();
  useConfigVigente();
  useCategoriasFlat();

  const firma = useCallback(
    () => ETAPAS.map((e) => e.claves.map((k) => qc.getQueryState(k)?.status ?? "-").join(",")).join("|"),
    [qc],
  );
  const estados = useSyncExternalStore(
    useCallback((cb: () => void) => qc.getQueryCache().subscribe(cb), [qc]),
    firma,
    () => "",
  );

  // Se decide una sola vez, con lo que había en caché al montar.
  const [habiaCache] = useState(() => ETAPAS.every((e) => e.claves.every((k) => qc.getQueryState(k)?.data !== undefined)));

  const datos = useMemo<DatosVitrina>(() => {
    const raices = [...new Set(opciones.categories.map((c) => c.completeName.split(" / ")[0].trim()))]
      .sort((a, b) => a.localeCompare(b, "es"));
    const telas = [
      ...opciones.materials.map((v) => ({ nombre: v.name, tipo: "Material" })),
      ...opciones.disenos.map((v) => ({ nombre: v.name, tipo: "Diseño" })),
      ...opciones.cortes.map((v) => ({ nombre: v.name, tipo: "Corte" })),
      ...opciones.calces.map((v) => ({ nombre: v.name, tipo: "Calce" })),
    ];
    // Primero los que tienen textura reconocible: lucen más en la vitrina.
    const conTextura = [...telas].sort((a, b) => Number(texturaDe(a.nombre) === "liso") - Number(texturaDe(b.nombre) === "liso"));
    return {
      categorias: muestra(raices, 8),
      paleta: muestra(opciones.colors.filter((c) => c.hexColor), 12).map((c) => ({ nombre: c.name, hex: c.hexColor })),
      totalColores: opciones.colors.length,
      talles: muestra(opciones.talles.map((t) => t.equivalencia), 6),
      totalTalles: opciones.talles.length,
      telas: conTextura.slice(0, 6).map((t) => ({ ...t, textura: texturaDe(t.nombre) })),
      totalTelas: telas.length,
      proveedores: proveedoresQ.data?.length ?? 0,
      depositos: (depositosQ.data ?? []).map((w) => w.name).slice(0, 5),
      totalDepositos: depositosQ.data?.length ?? 0,
    };
  }, [opciones, proveedoresQ.data, depositosQ.data]);

  const etapas = useMemo<Etapa[]>(() => {
    const porEtapa = estados.split("|");
    const resumenes: Record<IdEtapa, string> = {
      coleccion: `${opciones.categories.length} CAT.`,
      paleta: `${datos.totalColores} COL.`,
      talles: `${datos.totalTalles} TL.`,
      telas: `${datos.totalTelas} ATR.`,
      proveedores: `${datos.proveedores} ACT.`,
      depositos: `${datos.totalDepositos} DEP.`,
    };
    return ETAPAS.map((e, i) => ({
      id: e.id,
      titulo: e.titulo,
      estado: estadoEtapa((porEtapa[i] ?? "").split(",").map((s) => (s === "-" ? undefined : s)) as Parameters<typeof estadoEtapa>[0]),
      resumen: resumenes[e.id],
    }));
  }, [estados, opciones.categories.length, datos]);

  /** Vuelve a pedir solo las queries con error. */
  const reintentar = useCallback(() => {
    for (const e of ETAPAS) {
      for (const k of e.claves) if (qc.getQueryState(k)?.status === "error") void qc.refetchQueries({ queryKey: k, exact: true });
    }
  }, [qc]);

  return {
    etapas,
    datos,
    habiaCache,
    todoListo: etapas.every((e) => e.estado === "lista"),
    hayError: etapas.some((e) => e.estado === "error"),
    reintentar,
  };
}
