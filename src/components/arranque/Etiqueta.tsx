"use client";
import { motion } from "framer-motion";
import type { Etapa } from "@/hooks/useArranque";
import s from "./PantallaCarga.module.css";

const BARRAS = [3, 1, 2, 1, 4, 1, 1, 3, 2, 1, 1, 4, 2, 1, 3, 1, 2, 2, 1, 4, 1, 1, 3, 1, 2, 1, 3, 2];
const EASE = [0.2, 0.8, 0.2, 1] as const;
const HILO = "M30 0 L30 50 C30 64 18 66 18 74 C18 82 42 82 42 74 C42 66 30 64 30 54";

interface Props {
  etapas: Etapa[];
  mostradas: number;
  cerrando: boolean;
}

/** Etiqueta colgante de cartón: un renglón por etapa, avance como precio, código de barras y sello. */
export function Etiqueta({ etapas, mostradas, cerrando }: Props) {
  const avance = Math.round((mostradas / etapas.length) * 100);

  return (
    <div className={s.colgante} data-sacudon={cerrando || undefined}>
      <svg className={s.hilo} width="60" height="84" viewBox="0 0 60 84" aria-hidden="true">
        <path className={s.hiloBase} d={HILO} />
        <path className={s.hiloTrenza} d={HILO} />
      </svg>

      <div className={s.etiqueta}>
        <svg className={s.grano} aria-hidden="true">
          <filter id="cs-grano-carton">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="4" />
            <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.33  0 0 0 0 0.2  0 0 0 0.55 0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#cs-grano-carton)" />
        </svg>
        <div className={s.costuraBorde} />
        <div className={s.ojal} />

        <div className={s.marca}>
          <span className={s.marcaNombre}>CASA SONIA</span>
          <div className={s.meta}>
            <span>COMPRAS · ODOO</span>
            <span>INICIO DE SESIÓN</span>
          </div>
        </div>

        <div className={s.corte} />
        <span className={s.rotuloEtiqueta}>CONTENIDO DE ESTA CARGA</span>

        <ul className={s.renglones} aria-hidden="true">
          {etapas.map((e, i) => {
            const lista = i < mostradas;
            const actual = i === mostradas && !cerrando;
            const error = !lista && e.estado === "error";
            return (
              <li key={e.id} className={s.renglon} data-estado={lista || actual || error ? "visible" : "pendiente"}>
                <span className={s.casilla}>
                  {lista && (
                    <svg className={s.tilde} width="22" height="20" viewBox="0 0 22 20">
                      <motion.path
                        d="M3 11 L8 16 L20 2"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.35, ease: "easeOut" }}
                      />
                    </svg>
                  )}
                </span>
                <span className={s.renglonTitulo}>{e.titulo}</span>
                <span className={s.guia} />
                {lista ? (
                  <motion.span
                    className={s.valor}
                    initial={{ opacity: 0, scale: 1.7, filter: "blur(3px)" }}
                    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                    transition={{ duration: 0.5, ease: EASE }}
                  >
                    {e.resumen}
                  </motion.span>
                ) : error ? (
                  <span className={s.valorError}>ERROR</span>
                ) : actual ? (
                  <span className={s.puntos}>· · ·</span>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className={s.relleno} />
        <div className={s.corte} />

        <div className={s.pie}>
          <div className={s.avance}>
            <span className={s.rotuloEtiqueta}>AVANCE</span>
            <div className={s.avanceCifra}>
              <span className={s.avanceNumero}>{avance}</span>
              <span className={s.avancePorcentaje}>%</span>
            </div>
          </div>
          <div className={s.codigoBarras}>
            <div className={s.barras} data-listo={cerrando || undefined}>
              {BARRAS.map((w, i) => (
                <span key={i} className={s.barra} data-ancho={w} data-alta={i % 9 === 0 || undefined} />
              ))}
              {cerrando && (
                <motion.span
                  className={s.laser}
                  initial={{ left: "0%", opacity: 0 }}
                  animate={{ left: "100%", opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 0.9, ease: "easeInOut" }}
                />
              )}
            </div>
            <span className={s.codigo}>CASA SONIA · ODOO</span>
          </div>
        </div>

        {cerrando && (
          <motion.div
            className={s.sello}
            initial={{ opacity: 0, scale: 2.6, rotate: -24 }}
            animate={{ opacity: 1, scale: 1, rotate: -12 }}
            transition={{ type: "spring", stiffness: 380, damping: 16, delay: 0.3 }}
          >
            <div className={s.selloInterno}>
              <span className={s.selloChico}>CONTROLADO</span>
              <span className={s.selloGrande}>LISTO</span>
              <span className={s.selloChico}>CASA SONIA</span>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
