"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useArranque } from "@/hooks/useArranque";
import { COOKIE_BIENVENIDA, ROLES_CON_PRECARGA } from "@/lib/arranque";
import { etiquetaDeRuta } from "@/components/layout/Sidebar";
import PantallaCarga, { type ModoPantalla } from "@/components/arranque/PantallaCarga";
import { DURACION_ESCENA_MS } from "@/components/arranque/Escenas";

/** Sin login reciente: si todo llega antes de esto, se entra directo; si no, modo compacto hasta el final. */
const UMBRAL_MS = 600;
/** Mínimo por renglón en modo compacto. */
const RENGLON_MS = 200;
/** Escaneo + sello (+ "Todo listo" en la completa). */
const CIERRE_MS: Record<ModoPantalla, number> = { espera: 0, compacta: 1100, completa: 2300 };

type Fase = "cargando" | "cierre" | "fin";

/**
 * Precarga los datos de referencia de Odoo y muestra la pantalla de carga mientras hace falta.
 * Los roles sin acceso a esos datos entran directo (ver openspec/specs/arranque).
 */
export function AppInitGate({ rol, bienvenida = false, children }: { rol?: string; bienvenida?: boolean; children: React.ReactNode }) {
  if (!rol || !ROLES_CON_PRECARGA.includes(rol)) return <>{children}</>;
  return <GateConPrecarga bienvenida={bienvenida}>{children}</GateConPrecarga>;
}

function GateConPrecarga({ bienvenida, children }: { bienvenida: boolean; children: React.ReactNode }) {
  const arranque = useArranque();
  const pathname = usePathname();
  const [fase, setFase] = useState<Fase>(arranque.habiaCache ? "fin" : "cargando");
  const [modo, setModo] = useState<ModoPantalla>(bienvenida ? "completa" : "espera");
  const [mostradas, setMostradas] = useState(0);
  const inicio = useRef(0);
  const ultimoAvance = useRef(0);

  const total = arranque.etapas.length;
  const { todoListo } = arranque;
  const siguienteLista = arranque.etapas[mostradas]?.estado === "lista";
  const completas = mostradas >= total;
  const enPantalla = mostradas === 0 ? "intro" : arranque.etapas[mostradas - 1].id;

  useEffect(() => {
    inicio.current = ultimoAvance.current = Date.now();
    // La marca del login se usa una sola vez.
    document.cookie = `${COOKIE_BIENVENIDA}=; max-age=0; path=/`;
  }, []);

  // Espera: si todo llega antes del umbral se entra directo; si no, modo compacto.
  useEffect(() => {
    if (fase !== "cargando" || modo !== "espera") return;
    if (todoListo) {
      const t = setTimeout(() => setFase("fin"), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      ultimoAvance.current = Date.now();
      setModo("compacta");
    }, Math.max(0, UMBRAL_MS - (Date.now() - inicio.current)));
    return () => clearTimeout(t);
  }, [fase, modo, todoListo]);

  // Fuera del login la carga se queda en compacto aunque tarde: la experiencia completa es solo la bienvenida.

  // Avance: una etapa por vez, solo cuando está lista y la anterior cumplió su mínimo.
  useEffect(() => {
    if (fase !== "cargando" || modo === "espera" || (!completas && !siguienteLista)) return;
    const minimo = modo === "completa" ? DURACION_ESCENA_MS[enPantalla] : RENGLON_MS;
    const t = setTimeout(() => {
      ultimoAvance.current = Date.now();
      if (completas) setFase("cierre");
      else setMostradas(mostradas + 1);
    }, Math.max(0, minimo - (Date.now() - ultimoAvance.current)));
    return () => clearTimeout(t);
  }, [fase, modo, mostradas, siguienteLista, enPantalla, completas]);

  useEffect(() => {
    if (fase !== "cierre") return;
    const t = setTimeout(() => setFase("fin"), CIERRE_MS[modo]);
    return () => clearTimeout(t);
  }, [fase, modo]);

  return (
    <>
      {/* La sección se monta al cierre, detrás de la pantalla, para no competir con la precarga. */}
      {fase !== "cargando" && children}
      <AnimatePresence>
        {fase !== "fin" && (
          <PantallaCarga
            key="pantalla-carga"
            modo={modo}
            etapas={arranque.etapas}
            datos={arranque.datos}
            mostradas={mostradas}
            cerrando={fase === "cierre"}
            destino={etiquetaDeRuta(pathname) ?? "la app"}
            onReintentar={arranque.reintentar}
            onEntrar={() => setFase("fin")}
          />
        )}
      </AnimatePresence>
    </>
  );
}
