"use client";
import type { CSSProperties, ReactNode } from "react";
import { motion } from "framer-motion";
import type { DatosVitrina } from "@/hooks/useArranque";
import type { IdEtapa } from "@/lib/arranque";
import s from "./PantallaCarga.module.css";

/**
 * Tiempo mínimo en pantalla de cada escena: su animación completa + una pausa para leerla
 * + la salida (0,3 s). Si se cambian demoras o duraciones de una escena, ajustar acá.
 */
export const DURACION_ESCENA_MS: Record<"intro" | IdEtapa, number> = {
  intro: 1600,
  coleccion: 2300,
  paleta: 2500,
  talles: 2400,
  telas: 2100,
  proveedores: 2900,
  depositos: 2400,
};

const EASE_SUBE = [0.16, 1, 0.3, 1] as const;
const DIGITOS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
// Posiciones esquemáticas del mini-mapa (el primero es el depósito central).
const POSICIONES: CSSProperties[] = [
  { left: "48%", top: "52%" }, { left: "24%", top: "28%" }, { left: "74%", top: "22%" },
  { left: "34%", top: "84%" }, { left: "80%", top: "72%" },
];
const COORDS = [[48, 52], [24, 28], [74, 22], [34, 84], [80, 72]];
const ORIGEN_ABANICO = { originX: 0.5, originY: 300 / 320 };
const ORIGEN_IZQ = { originX: 0 };

/** Texto que sube desde una máscara. */
function Sube({ children, demora = 0, className = "" }: { children: ReactNode; demora?: number; className?: string }) {
  return (
    <span className={`${s.mascara} ${className}`}>
      <motion.span className={s.sube} initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: EASE_SUBE, delay: demora }}>
        {children}
      </motion.span>
    </span>
  );
}

function Encabezado({ numero, titulo, cifra }: { numero: string; titulo: string; cifra?: string }) {
  return (
    <div className={s.encabezado}>
      <Sube className={s.ojo}>{numero} · {titulo}</Sube>
      {cifra && <Sube className={`${s.cifra} ${s.editorial}`}>{cifra}</Sube>}
    </div>
  );
}

export function Intro() {
  return (
    <div className={s.escena} data-decorativa>
      <div>
        <Sube className={s.display}>Abriendo</Sube>
        <Sube className={`${s.displayEditorial} ${s.editorial}`} demora={0.12}>la tienda.</Sube>
      </div>
      <motion.span className={s.bajada} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }}>
        Conectando con Odoo y trayendo el catálogo.
      </motion.span>
    </div>
  );
}

export function Coleccion({ datos }: { datos: DatosVitrina }) {
  return (
    <div className={s.escena} data-decorativa>
      <Encabezado numero="01" titulo="La colección" />
      <div className={s.palabras}>
        {datos.categorias.map((c, i) => {
          const estilo = i % 2 ? s.editorial : i % 4 === 2 ? `${s.sans} ${s.contorno}` : s.sans;
          return <Sube key={c} className={`${s.palabra} ${estilo}`} demora={0.12 + i * 0.08}>{c}</Sube>;
        })}
      </div>
    </div>
  );
}

export function Paleta({ datos }: { datos: DatosVitrina }) {
  const n = datos.paleta.length;
  return (
    <div className={s.escena} data-decorativa>
      <Encabezado numero="02" titulo="La paleta" cifra={`${datos.totalColores} colores`} />
      <div className={s.abanico}>
        {datos.paleta.map((c, i) => {
          const giro = n > 1 ? -66 + (i * 132) / (n - 1) : 0;
          const color = { "--muestra": c.hex } as CSSProperties;
          return (
            <motion.div
              key={c.nombre}
              className={s.muestra}
              style={ORIGEN_ABANICO}
              initial={{ rotate: 0, opacity: 0 }}
              animate={{ rotate: giro, opacity: 1 }}
              transition={{ rotate: { duration: 1.1, ease: [0.2, 0.9, 0.2, 1], delay: 0.15 + i * 0.045 }, opacity: { duration: 0.2 } }}
            >
              <div className={s.muestraColor} style={color} />
              <div className={s.muestraPie}>
                <span className={s.muestraNombre}>{c.nombre}</span>
                <span className={s.muestraCodigo}>{c.hex}</span>
              </div>
            </motion.div>
          );
        })}
        <div className={s.remache} />
      </div>
    </div>
  );
}

export function Talles({ datos }: { datos: DatosVitrina }) {
  return (
    <div className={s.escena} data-decorativa>
      <Encabezado numero="03" titulo="La curva de talles" cifra={`${datos.totalTalles} talles`} />
      <div className={s.talles}>
        {datos.talles.map((t, i) => (
          <motion.div
            key={t}
            className={s.talle}
            data-claro={i % 2 === 1 || undefined}
            initial={{ opacity: 0, y: -160, rotate: -14 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 13, delay: 0.1 + i * 0.11 }}
          >
            <span className={s.talleNombre}>{t}</span>
            <span className={s.talleNum}>TALLE</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

export function Telas({ datos }: { datos: DatosVitrina }) {
  return (
    <div className={s.escena} data-decorativa>
      <Encabezado numero="04" titulo="Telas y cortes" cifra={`${datos.totalTelas} atributos`} />
      <div className={s.telas}>
        {datos.telas.map((t, i) => (
          <motion.div
            key={`${t.tipo}-${t.nombre}`}
            className={s.tela}
            data-textura={t.textura}
            style={ORIGEN_IZQ}
            initial={{ opacity: 0, rotateY: -95, transformPerspective: 700 }}
            animate={{ opacity: 1, rotateY: 0, transformPerspective: 700 }}
            transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1], delay: 0.1 + i * 0.09 }}
          >
            <div className={s.telaRotulo}>
              <span className={s.telaNombre}>{t.nombre}</span>
              <span className={s.telaTipo}>{t.tipo}</span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

export function Proveedores({ datos }: { datos: DatosVitrina }) {
  return (
    <div className={s.escena} data-decorativa>
      <Encabezado numero="05" titulo="Proveedores" />
      <div className={s.odometro} aria-hidden="true">
        {String(datos.proveedores).split("").map((d, i) => (
          <div key={i} className={s.digito}>
            <motion.div
              className={s.columna}
              initial={{ y: "0%" }}
              animate={{ y: `-${Number(d) * 10}%` }}
              transition={{ duration: 1.6, ease: [0.2, 0.8, 0.1, 1], delay: 0.15 + i * 0.22 }}
            >
              {DIGITOS.map((x) => <span key={x}>{x}</span>)}
            </motion.div>
          </div>
        ))}
      </div>
      <Sube className={`${s.grande} ${s.editorial}`} demora={0.4}>proveedores activos</Sube>
      <motion.span className={s.bajada} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
        Con la compradora asignada, listos para armar órdenes.
      </motion.span>
    </div>
  );
}

export function Depositos({ datos }: { datos: DatosVitrina }) {
  const puntos = datos.depositos.slice(0, POSICIONES.length);
  return (
    <div className={s.escena} data-decorativa>
      <Encabezado numero="06" titulo="Depósitos y sucursales" cifra={`${datos.totalDepositos} puntos`} />
      <motion.div className={s.mapa} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
        <svg className={s.mapaTrazos} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className={s.calle} d="M0 62 L100 40" vectorEffect="non-scaling-stroke" />
          <path className={s.calle} d="M38 0 L56 100" vectorEffect="non-scaling-stroke" />
          {puntos.slice(1).map((_, i) => {
            const [x, y] = COORDS[i + 1];
            return (
              <motion.path
                key={i}
                className={s.ruta}
                d={`M${COORDS[0][0]} ${COORDS[0][1]} L${x} ${y}`}
                vectorEffect="non-scaling-stroke"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: [0.65, 0, 0.35, 1], delay: 0.3 + i * 0.15 }}
              />
            );
          })}
        </svg>
        {puntos.map((nombre, i) => (
          <div key={i} className={s.punto} style={POSICIONES[i]}>
            <motion.span className={s.pulso} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i ? 0.55 + i * 0.15 : 0 }} />
            <motion.div
              className={s.pin}
              initial={{ opacity: 0, y: -70 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 15, delay: i ? 0.55 + i * 0.15 : 0 }}
            >
              <span className={s.pinCabeza} />
              <span className={s.pinNombre}>{nombre}</span>
            </motion.div>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export function Cierre({ destino }: { destino: string }) {
  return (
    <div className={s.escena}>
      <Sube className={s.final} demora={0.9}>Todo listo.</Sube>
      <Sube className={`${s.finalBajada} ${s.editorial}`} demora={1.05}>Entrando a {destino} →</Sube>
    </div>
  );
}

export function ErrorCarga({ etapas, onReintentar, onEntrar }: { etapas: string[]; onReintentar: () => void; onEntrar: () => void }) {
  return (
    <div className={s.escena} role="alert">
      <Sube className={`${s.displayEditorial} ${s.editorial}`}>Algo no llegó.</Sube>
      <span className={s.bajada}>No pudimos traer de Odoo: {etapas.join(", ")}. Podés reintentar o entrar igual; esas secciones pueden mostrarse incompletas.</span>
      <div className={s.acciones}>
        <button type="button" className={s.boton} data-primario onClick={onReintentar}>Reintentar</button>
        <button type="button" className={s.boton} onClick={onEntrar}>Entrar igual</button>
      </div>
    </div>
  );
}
