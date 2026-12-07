"use client";
import { Text } from "@mantine/core";
import {
  resolveDescuento,
  calcularPrecioConDescuento,
  calcularPreciosPromo,
} from "@/lib/configPricing";
import type { DescuentoVigente, PromoVigente, CategoriaFlat } from "@/lib/configPricing";
import { getBankIcon, BANK_ICON_VIEWBOX } from "@/lib/bankIcons";
import css from "./PreciosCalculados.module.css";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmt(n: number) {
  return n.toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function fmtLabel(desc: DescuentoVigente): string {
  const val = typeof desc.valor === "string" ? parseFloat(desc.valor) : desc.valor;
  if (desc.tipo === "porcentaje") return `${val}% desc. ${desc.medioPago.nombre}`;
  return `-$${fmt(val)} ${desc.medioPago.nombre}`;
}

export interface DescuentoResuelto {
  medioPagoId: number;
  nombre: string;
  precio: number;
  label: string;
  descuento: DescuentoVigente;
}

/** Resuelve todos los descuentos vigentes para el producto */
export function resolverTodos(
  listPrice: number,
  categoryId: number | null,
  descuentos: DescuentoVigente[],
  categorias: CategoriaFlat[],
): DescuentoResuelto[] {
  const mediosIds = [...new Set(descuentos.map((d) => d.medioPagoId))];
  return mediosIds
    .map((medioId) => {
      const desc = resolveDescuento(medioId, categoryId, descuentos, categorias);
      if (!desc || !desc.medioPago) return null;
      return {
        medioPagoId: medioId,
        nombre: desc.medioPago.nombre,
        precio: calcularPrecioConDescuento(listPrice, desc),
        label: fmtLabel(desc),
        descuento: desc,
      };
    })
    .filter((x): x is DescuentoResuelto => x !== null);
}

/** Elige el "precio efectivo": prioriza nombre con "efectivo/contado", luego el más bajo */
function elegirEfectivo(descuentos: DescuentoResuelto[]): DescuentoResuelto | null {
  if (descuentos.length === 0) return null;
  const keywords = ["efectivo", "contado", "transferencia"];
  const porNombre = descuentos.find((d) =>
    keywords.some((k) => d.nombre.toLowerCase().includes(k)),
  );
  if (porNombre) return porNombre;
  return descuentos.reduce((best, cur) => (cur.precio < best.precio ? cur : best));
}

// ---------------------------------------------------------------------------
// Exportaciones para ArticleHeader
// ---------------------------------------------------------------------------

export interface PrecioEfectivo {
  precio: number;
  label: string | null; // null = sin descuento (igual a tarjeta)
}

export function calcPrecioEfectivo(
  listPrice: number,
  categoryId: number | null,
  descuentos: DescuentoVigente[],
  categorias: CategoriaFlat[],
): PrecioEfectivo {
  const todos = resolverTodos(listPrice, categoryId, descuentos, categorias);
  const efectivo = elegirEfectivo(todos);
  if (!efectivo || efectivo.precio === listPrice) return { precio: listPrice, label: null };
  return { precio: efectivo.precio, label: efectivo.label };
}

// ---------------------------------------------------------------------------
// Banda de descuentos + promos (fila horizontal scrollable)
// ---------------------------------------------------------------------------

interface BandaProps {
  listPrice: number;
  categoryId: number | null;
  descuentos: DescuentoVigente[];
  promosHoy: PromoVigente[];
  categorias: CategoriaFlat[];
}

function ChipsContent({
  todosDesc,
  promosHoy,
  listPrice,
  tieneDescuentos,
  tienePromos,
  keyPrefix,
}: {
  todosDesc: DescuentoResuelto[];
  promosHoy: PromoVigente[];
  listPrice: number;
  tieneDescuentos: boolean;
  tienePromos: boolean;
  keyPrefix: string;
}) {
  const separator = (
    <div
      className={css.div1}
    />
  );

  return (
    <>
      {separator}
      {todosDesc.map((d) => (
        <div
          key={`${keyPrefix}-desc-${d.medioPagoId}`}
          className={css.div2}
        >
          <span className={css.span1}>
            🏷
          </span>
          <Text size="xs" c="var(--mantine-color-green-3)" fw={500} className={css.text1}>
            {d.label}
          </Text>
        </div>
      ))}

      {tieneDescuentos && tienePromos && separator}

      {promosHoy.map((promo, idx) => {
        const PROMO_COLORS = ["blue", "violet", "cyan", "grape", "teal", "pink", "orange"];
        const color = PROMO_COLORS[idx % PROMO_COLORS.length];
        const calc = calcularPreciosPromo(listPrice, promo);
        const bancosStr = promo.bancos.filter((b) => b != null).map((b) => b.nombre).join(" · ");
        const banco = promo.marcaTarjeta ? `${bancosStr} · ${promo.marcaTarjeta}` : bancosStr;
        const precioStr =
          calc.tipo === "cuotas" || calc.tipo === "cuotas_con_descuento" || calc.tipo === "cuotas_con_reintegro"
            ? `${calc.cuotas}x $${fmt(calc.cuotaMonto)}`
            : `$${fmt(calc.precioFinal)}`;

        return (
          <div
            key={`${keyPrefix}-promo-${promo.id}`}
            className={css.div3} style={{ background: `color-mix(in srgb, var(--mantine-color-${color}-6) 10%, transparent)`, border: `1px solid color-mix(in srgb, var(--mantine-color-${color}-6) 30%, transparent)` }}
          >
            {promo.bancos.filter((b) => b != null).map((b) => {
              const icon = getBankIcon(b.icono);
              if (!icon) return null;
              const sz = Math.round(14 * (icon.scale ?? 1));
              return icon.svgSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={b.id} src={icon.svgSrc} width={sz} height={sz} alt={icon.nombre} className={css.img1} />
              ) : (
                <svg
                  key={b.id}
                  viewBox={icon.viewBox ?? BANK_ICON_VIEWBOX}
                  width={14}
                  height={14}
                  fill={`#${icon.color}`}
                  className={css.svg1}
                  aria-label={icon.nombre}
                >
                  <path d={icon.svgPath} />
                </svg>
              );
            })}
            {promo.bancos.every((b) => !b?.icono) && (
              <span className={css.span2}>💳</span>
            )}
            <Text size="xs" c={`var(--mantine-color-${color}-3)`} fw={500} className={css.text1}>
              {banco} — {promo.titulo} {precioStr}
            </Text>
          </div>
        );
      })}

    </>
  );
}

export function BandaDescuentosPromos({
  listPrice,
  categoryId,
  descuentos,
  promosHoy,
  categorias,
}: BandaProps) {
  const todosDesc = resolverTodos(listPrice, categoryId, descuentos, categorias);
  const tieneDescuentos = todosDesc.length > 0;
  const tienePromos = promosHoy.length > 0;

  if (!tieneDescuentos && !tienePromos) return null;

  const totalItems = todosDesc.length + promosHoy.length;
  // ~4s por item, mínimo 10s
  const duration = Math.max(10, totalItems * 4);

  return (
    <div
      className={css.div4}
    >
      <style>{`
        @keyframes banda-marquee {
          from { transform: translateX(0); }
          to   { transform: translateX(-50%); }
        }
      `}</style>
      <div
        className={css.div5} style={{ animation: `banda-marquee ${duration}s linear infinite` }}
      >
        <ChipsContent
          todosDesc={todosDesc}
          promosHoy={promosHoy}
          listPrice={listPrice}
          tieneDescuentos={tieneDescuentos}
          tienePromos={tienePromos}
          keyPrefix="a"
        />
        <ChipsContent
          todosDesc={todosDesc}
          promosHoy={promosHoy}
          listPrice={listPrice}
          tieneDescuentos={tieneDescuentos}
          tienePromos={tienePromos}
          keyPrefix="b"
        />
      </div>
    </div>
  );
}
