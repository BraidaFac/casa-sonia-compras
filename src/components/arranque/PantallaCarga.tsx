"use client";
import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import type { DatosVitrina, Etapa } from "@/hooks/useArranque";
import type { IdEtapa } from "@/lib/arranque";
import { Etiqueta } from "./Etiqueta";
import { Cierre, Coleccion, Depositos, ErrorCarga, Intro, Paleta, Proveedores, Talles, Telas } from "./Escenas";
import s from "./PantallaCarga.module.css";

const ESCENAS: Record<IdEtapa, (p: { datos: DatosVitrina }) => React.ReactNode> = {
  coleccion: Coleccion, paleta: Paleta, talles: Talles, telas: Telas, proveedores: Proveedores, depositos: Depositos,
};

/** espera: solo el fondo · compacta: solo la etiqueta · completa: etiqueta + vitrina. */
export type ModoPantalla = "espera" | "compacta" | "completa";

export interface PropsPantallaCarga {
  modo: ModoPantalla;
  etapas: Etapa[];
  datos: DatosVitrina;
  /** Etapas ya mostradas como completas (el cabezal de reproducción). */
  mostradas: number;
  cerrando: boolean;
  destino: string;
  onReintentar: () => void;
  onEntrar: () => void;
}

export default function PantallaCarga({ modo, etapas, datos, mostradas, cerrando, destino, onReintentar, onEntrar }: PropsPantallaCarga) {
  // Si arranca en completa (después del login) se pinta tal cual desde el HTML del servidor, sin animación de entrada.
  const [modoInicial] = useState(modo);
  const entra = modoInicial !== "completa";
  const total = etapas.length;
  const avance = Math.round((mostradas / total) * 100);
  const bloqueada = !cerrando && etapas[mostradas]?.estado === "error";
  const fallidas = etapas.filter((e) => e.estado === "error").map((e) => e.titulo);
  const ultima = mostradas > 0 ? etapas[mostradas - 1] : null;

  const clave = bloqueada ? "error" : cerrando ? "cierre" : ultima ? ultima.id : "intro";
  const Escena = ultima ? ESCENAS[ultima.id] : null;

  return (
    <MotionConfig reducedMotion="user">
      <motion.div className={s.pantalla} data-modo={modo} initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.02 }} transition={{ duration: 0.5, ease: "easeInOut" }}>
        {modo !== "espera" && (
        <div className={s.contenido}>
          <motion.div layout className={s.colEtiqueta} initial={entra && { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}>
            <Etiqueta etapas={etapas} mostradas={mostradas} cerrando={cerrando} />
          </motion.div>

          {modo === "compacta" ? (
            <p className={s.soloLector} role="progressbar" aria-label="Avance de la carga" aria-valuemin={0} aria-valuemax={100} aria-valuenow={avance} aria-live="polite">
              {cerrando ? `Carga completa. Entrando a ${destino}.` : ultima ? `${ultima.titulo} lista: ${ultima.resumen}` : "Cargando datos de Odoo"}
            </p>
          ) : (
          <motion.section className={s.vitrina} aria-label="Carga de datos de Odoo" initial={entra && { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.2 }}>
            <div className={s.cabecera}>
              <span className={s.rotulo}>Vitrina — llegando de Odoo</span>
            </div>

            <div className={s.costura}>
              <span className={s.contador}>{String(Math.min(mostradas + 1, total)).padStart(2, "0")} / {String(total).padStart(2, "0")}</span>
              <div className={s.costuraPista} role="progressbar" aria-label="Avance de la carga" aria-valuemin={0} aria-valuemax={100} aria-valuenow={avance}>
                <motion.div className={s.costuraHecha} initial={{ width: "0%" }} animate={{ width: `${avance}%` }} transition={{ duration: 1, ease: [0.65, 0, 0.35, 1] }}>
                  <svg className={s.aguja} width="14" height="34" viewBox="0 0 14 34" aria-hidden="true">
                    <g className={cerrando ? undefined : s.agujaMueve}>
                      <path className={s.agujaCuerpo} d="M7 2 L9 28 L7 33 L5 28 Z" />
                      <ellipse className={s.agujaOjo} cx="7" cy="7" rx="1.2" ry="3" />
                    </g>
                  </svg>
                </motion.div>
              </div>
            </div>

            <div className={s.escenario}>
              <AnimatePresence mode="wait">
                <motion.div key={clave} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.3 }}>
                  {bloqueada ? (
                    <ErrorCarga etapas={fallidas} onReintentar={onReintentar} onEntrar={onEntrar} />
                  ) : cerrando ? (
                    <Cierre destino={destino} />
                  ) : Escena ? (
                    <Escena datos={datos} />
                  ) : (
                    <Intro />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            <span className={s.nota} data-decorativa>Cada renglón avanza cuando Odoo responde.</span>
            <p className={s.soloLector} aria-live="polite">
              {cerrando ? `Carga completa. Entrando a ${destino}.` : ultima ? `${ultima.titulo} lista: ${ultima.resumen}` : "Cargando datos de Odoo"}
            </p>
          </motion.section>
          )}
        </div>
        )}
      </motion.div>
    </MotionConfig>
  );
}
