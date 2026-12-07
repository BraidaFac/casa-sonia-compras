"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarClock, Clock, CreditCard, Percent, RotateCcw,
  Banknote, FileDown,
} from "lucide-react";
import { Button } from "@mantine/core";
import { useConfigVigente } from "@/hooks/useConfigVigente";
import { getBankIcon, BANK_ICON_VIEWBOX } from "@/lib/bankIcons";
import { PROMO_TOKENS_PAGE } from "@/lib/promoTokens";
import { GenerarPdfPromoModal } from "@/components/config/GenerarPdfPromoModal";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import type { PromoVigente } from "@/lib/configPricing";
import { PageHeader } from "@/components/ui/Base";
import css from "./page.module.css";

const T = PROMO_TOKENS_PAGE;

// ─── TIPO CONFIG (unified color — label + icon only) ──────────────────────────

const TIPO_CONFIG: Record<string, { label: string; icon: React.ReactNode }> = {
  cuotas_sin_interes:   { label: "Sin interés",       icon: <CreditCard size={11} /> },
  cuotas_con_interes:   { label: "Con interés",        icon: <CreditCard size={11} /> },
  reintegro:            { label: "Reintegro",          icon: <RotateCcw size={11} /> },
  descuento_directo:    { label: "Descuento",          icon: <Percent size={11} /> },
  cuotas_con_descuento: { label: "Cuotas + desc.",     icon: <CreditCard size={11} /> },
  cuotas_con_reintegro: { label: "Cuotas + reintegro", icon: <CreditCard size={11} /> },
};

// ─── CONSTANTS ────────────────────────────────────────────────────────────────

const DIAS_SEMANA = ["lunes","martes","miercoles","jueves","viernes","sabado","domingo"] as const;
const DIA_LABEL_CORTO: Record<string, string> = {
  lunes: "Lun", martes: "Mar", miercoles: "Mié",
  jueves: "Jue", viernes: "Vie", sabado: "Sáb", domingo: "Dom",
};
const DIA_LABEL_LARGO: Record<string, string> = {
  lunes: "Lunes", martes: "Martes", miercoles: "Miércoles",
  jueves: "Jueves", viernes: "Viernes", sabado: "Sábado", domingo: "Domingo",
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function parseDias(diasJson: string | null): string[] {
  if (!diasJson) return [];
  try { return JSON.parse(diasJson); } catch { return []; }
}

function formatFecha(iso: string | null | undefined): string {
  if (!iso) return "∞";
  return new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "short" });
}

function getBeneficioMain(promo: PromoVigente): string {
  switch (promo.tipoBeneficio) {
    case "cuotas_sin_interes":
    case "cuotas_con_interes":
    case "cuotas_con_descuento":
    case "cuotas_con_reintegro":
      return `${promo.cantidadCuotas}`;
    case "reintegro":
    case "descuento_directo":
      return `${Number(promo.valorPorcentaje)}%`;
    default: return "-";
  }
}

function getBeneficioSub(promo: PromoVigente): string {
  switch (promo.tipoBeneficio) {
    case "cuotas_sin_interes": return "cuotas sin interés";
    case "cuotas_con_interes": return `cuotas (coef. ${Number(promo.coeficienteInteres).toFixed(2)})`;
    case "reintegro":
      return promo.topeReintegro
        ? `reintegro (tope $${Number(promo.topeReintegro).toLocaleString("es-AR")})`
        : "de reintegro";
    case "descuento_directo": return "de descuento";
    case "cuotas_con_descuento": {
      const pct = Number(promo.valorPorcentaje);
      const tope = promo.topeReintegro ? ` · tope $${Number(promo.topeReintegro).toLocaleString("es-AR")}` : "";
      return `cuotas sin interés · ${pct}% desc. en caja${tope}`;
    }
    case "cuotas_con_reintegro": {
      const pct = Number(promo.valorPorcentaje);
      const tope = promo.topeReintegro ? ` · tope $${Number(promo.topeReintegro).toLocaleString("es-AR")}` : "";
      return `cuotas sin interés · ${pct}% reintegro${tope}`;
    }
    default: return "";
  }
}

// Groups promos by their day-applicability pattern for visual sectioning
function groupPromosByDays(promos: PromoVigente[]): { key: string; label: string; promos: PromoVigente[] }[] {
  const groups = new Map<string, PromoVigente[]>();
  for (const promo of promos) {
    const dias = parseDias(promo.diasAplicables);
    const sorted = dias.length === 0
      ? []
      : [...dias].sort((a, b) =>
          DIAS_SEMANA.indexOf(a as typeof DIAS_SEMANA[number]) -
          DIAS_SEMANA.indexOf(b as typeof DIAS_SEMANA[number])
        );
    const key = sorted.length === 0 ? "__todos__" : sorted.join(",");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(promo);
  }

  const result: { key: string; label: string; promos: PromoVigente[] }[] = [];

  if (groups.has("__todos__")) {
    result.push({ key: "__todos__", label: "Todos los días", promos: groups.get("__todos__")! });
  }

  const remaining = [...groups.entries()]
    .filter(([k]) => k !== "__todos__")
    .sort(([a], [b]) => {
      const firstA = a.split(",")[0];
      const firstB = b.split(",")[0];
      return (
        DIAS_SEMANA.indexOf(firstA as typeof DIAS_SEMANA[number]) -
        DIAS_SEMANA.indexOf(firstB as typeof DIAS_SEMANA[number])
      );
    });

  for (const [key, dayPromos] of remaining) {
    const dias = key.split(",");
    const label = dias.map((d) => DIA_LABEL_LARGO[d] ?? d).join(" · ");
    result.push({ key, label, promos: dayPromos });
  }

  return result;
}

// ─── BankLogosStack ───────────────────────────────────────────────────────────

function BankLogosStack({ bancos }: { bancos: PromoVigente["bancos"] }) {
  const visible = bancos.slice(0, 3);
  const extra = bancos.length - 3;
  const iconSize = 32;
  const overlap = 10;
  const totalW = visible.length * iconSize - (visible.length - 1) * overlap;

  return (
    <div className={css.div1}>
      <div className={css.div2} style={{ width: totalW, height: iconSize }}>
        {visible.map((b, i) => {
          const entry = getBankIcon(b.icono);
          const initials = b.nombre.slice(0, 2).toUpperCase();
          return (
            <div
              key={b.id}
              title={b.nombre}
              className={css.div3} style={{ left: i * (iconSize - overlap), width: iconSize, height: iconSize, border: `1.5px solid ${T.cardBorder}`, zIndex: visible.length - i }}
            >
              {entry ? (
                entry.svgSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={entry.svgSrc}
                    width={Math.round(18 * (entry.scale ?? 1))}
                    height={Math.round(18 * (entry.scale ?? 1))}
                    alt={entry.nombre}
                    className={css.img1}
                  />
                ) : (
                  <svg viewBox={entry.viewBox ?? BANK_ICON_VIEWBOX} width={18} height={18} fill={`#${entry.color}`}>
                    <path d={entry.svgPath} />
                  </svg>
                )
              ) : (
                <span className={css.span1} style={{ color: T.text2 }}>
                  {initials}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {extra > 0 && (
        <span className={css.span2} style={{ color: T.text3 }}>+{extra}</span>
      )}
    </div>
  );
}

// ─── PromoCard ────────────────────────────────────────────────────────────────

function PromoCard({ promo, dimmed }: { promo: PromoVigente; dimmed?: boolean }) {
  const tipo = TIPO_CONFIG[promo.tipoBeneficio] ?? { label: promo.tipoBeneficio, icon: <Banknote size={11} /> };
  const dias = parseDias(promo.diasAplicables);
  const beneficioMain = getBeneficioMain(promo);
  const beneficioSub = getBeneficioSub(promo);
  const bancoNames = promo.bancos.map((b) => b.nombre).join(" · ");
  const accent = dimmed ? T.text3 : T.accent;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: dimmed ? 0.5 : 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      whileHover={dimmed ? {} : { y: -2, transition: { duration: 0.13 } }}
      className={css.div4} style={{ background: T.cardBg, border: `1px solid ${T.cardBorder}`, boxShadow: dimmed ? "none" : "0 1px 4px rgba(0,0,0,0.06)" }}
    >
      {/* Left accent bar — fixed 3px strip */}
      <div className={css.div5} style={{ background: accent }} />

      {/* Card content */}
      <div className={css.div6}>

        {/* Header: logos + bank name + badge */}
        <div className={css.div7}>
          <div className={css.div8}>
            <BankLogosStack bancos={promo.bancos} />
            <div className={css.div9}>
              <div className={css.div10} style={{ color: T.text1 }}>
                {bancoNames}
              </div>
              {promo.marcaTarjeta && (
                <div className={css.div11} style={{ color: T.text2 }}>
                  {promo.marcaTarjeta}
                </div>
              )}
            </div>
          </div>

          {/* Type badge — same accent for all, differentiated by label + icon */}
          <div className={css.div12} style={{ background: dimmed ? "rgba(0,0,0,0.04)" : T.accentBg, border: `1px solid ${dimmed ? T.cardBorder : T.accentBorder}` }}>
            <span className={css.span3} style={{ color: accent }}>{tipo.icon}</span>
            <span className={css.span4} style={{ color: accent }}>
              {tipo.label}
            </span>
          </div>
        </div>

        {/* Dashed divider */}
        <div className={css.div13} style={{ borderTop: `1px dashed ${T.cardBorder}` }} />

        {/* Main benefit */}
        <div className={css.div14}>
          <span className={css.span5} style={{ color: accent }}>
            {beneficioMain}
          </span>
          <span className={css.span6} style={{ color: T.text2 }}>
            {beneficioSub}
          </span>
        </div>

        {/* Optional: title */}
        {promo.titulo && (
          <div className={css.div15} style={{ color: T.text2 }}>
            {promo.titulo}
          </div>
        )}

        {/* Optional: special conditions / description */}
        {promo.descripcion && (
          <div className={css.div16} style={{ border: `1px solid ${T.cardBorder}`, color: T.text2 }}>
            {promo.descripcion}
          </div>
        )}

        {/* Footer: day indicators + vigencia */}
        <div className={css.div17}>
          {/* Day dots */}
          <div className={css.div18}>
            {DIAS_SEMANA.map((dia) => {
              const activo = dias.length === 0 || dias.includes(dia);
              return (
                <div
                  key={dia}
                  title={DIA_LABEL_LARGO[dia]}
                  className={css.div19} style={{ background: activo ? (dimmed ? "rgba(0,0,0,0.06)" : T.accentBg) : "transparent", color: activo ? accent : T.text3, border: `1px solid ${activo ? (dimmed ? T.cardBorder : T.accentBorder) : "transparent"}`, opacity: activo ? 1 : 0.22 }}
                >
                  {DIA_LABEL_CORTO[dia].slice(0, 1)}
                </div>
              );
            })}
          </div>

          {/* Vigencia */}
          <span className={css.span7} style={{ color: T.text3 }}>
            {formatFecha(promo.vigenciaDesde as unknown as string)} →{" "}
            {formatFecha(promo.vigenciaHasta as unknown as string | null)}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

// ─── PromoGrid ────────────────────────────────────────────────────────────────

const gridVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05 } },
};

function PromoGrid({ promos, dimmed }: { promos: PromoVigente[]; dimmed?: boolean }) {
  return (
    <motion.div
      key={JSON.stringify(promos.map((p) => p.id))}
      variants={gridVariants}
      initial="hidden"
      animate="visible"
      className={css.div20}
    >
      <AnimatePresence>
        {promos.map((p) => (
          <div key={p.id} className={css.div21}>
            <PromoCard promo={p} dimmed={dimmed} />
          </div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── DayGroupSection ──────────────────────────────────────────────────────────

function DayGroupSection({ label, promos, dimmed }: {
  label: string;
  promos: PromoVigente[];
  dimmed?: boolean;
}) {
  const accent = dimmed ? T.text3 : T.accent;
  return (
    <section>
      {/* Section header with horizontal rule */}
      <div className={css.div22}>
        <span className={css.span8} style={{ color: dimmed ? T.text3 : T.text2 }}>
          {label}
        </span>
        <div className={css.div23} style={{ background: T.sectionLine }} />
        <span className={css.span9} style={{ color: accent, background: dimmed ? "rgba(0,0,0,0.04)" : T.accentBg, border: `1px solid ${dimmed ? T.cardBorder : T.accentBorder}` }}>
          {promos.length}
        </span>
      </div>
      <PromoGrid promos={promos} dimmed={dimmed} />
    </section>
  );
}

// ─── EmptyState ───────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={css.div24}
    >
      <CalendarClock size={36} strokeWidth={1.3} style={{ color: T.text3 }} />
      <span className={css.span10} style={{ color: T.text2 }}>
        Sin promociones vigentes hoy
      </span>
      <span className={css.span11} style={{ color: T.text3 }}>
        No hay promociones bancarias activas para la fecha de hoy.
      </span>
    </motion.div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function PromocionesVigentesPage() {
  const { data: config, isLoading, error } = useConfigVigente();
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const promosHoy = config?.promos.hoy ?? [];
  const otrosDiasGroups = config ? groupPromosByDays(config.promos.otrosDias) : [];
  const proximasGroups = config ? groupPromosByDays(config.promos.proximas) : [];

  return (
    <div className={css.div25}>
      <PageHeader titulo="Promociones bancarias" subtitulo="Promociones bancarias vigentes hoy" acciones={
        <Button
          color="amber"
          variant="filled"
          size="sm"
          leftSection={<FileDown size={14} />}
          disabled={!config}
          onClick={() => setPdfModalOpen(true)}
        >
          Generar PDF
        </Button>
      } />

      {isLoading && <LoadingSpinner size={20} label="Cargando..." />}
      {error && (
        <div className={css.div26}>
          Error al cargar las promociones.
        </div>
      )}

      {config && (
          <div className={css.div27}>

            {/* ── HOY ── */}
            {promosHoy.length === 0 && otrosDiasGroups.length === 0 ? (
              <EmptyState />
            ) : (
              <>
                {promosHoy.length > 0 && (
                  <DayGroupSection
                    key="hoy"
                    label="Hoy"
                    promos={promosHoy}
                  />
                )}

                {/* ── VIGENTES OTROS DÍAS ── */}
                {otrosDiasGroups.length > 0 && (
                  <>
                    {otrosDiasGroups.map((group) => (
                      <DayGroupSection
                        key={group.key}
                        label={group.label}
                        promos={group.promos}
                      />
                    ))}
                  </>
                )}
              </>
            )}

            {/* ── PRÓXIMAS (vigenciaDesde futuro) ── */}
            {proximasGroups.length > 0 && (
              <>
                <div className={css.div28}>
                  <Clock size={13} className={css.clock1} style={{ color: T.text3 }} />
                  <span className={css.span8} style={{ color: T.text3 }}>
                    Próximas
                  </span>
                  <div className={css.div23} style={{ background: T.sectionLine }} />
                </div>
                {proximasGroups.map((group) => (
                  <DayGroupSection
                    key={`proximas-${group.key}`}
                    label={group.label}
                    promos={group.promos}
                    dimmed
                  />
                ))}
              </>
            )}

          </div>
        )}

      {config && (
        <GenerarPdfPromoModal
          opened={pdfModalOpen}
          onClose={() => setPdfModalOpen(false)}
          promosHoy={config.promos.hoy}
          promosOtrosDias={config.promos.otrosDias}
          promosProximas={config.promos.proximas}
          descuentos={config.descuentos}
        />
      )}
    </div>
  );
}
