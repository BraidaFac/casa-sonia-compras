"use client";
import { Badge, Group, Text } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { ArrowLeft, LayoutList } from "lucide-react";
import type { Article, Supplier } from "@/types";
import { MQ_MOVIL } from "@/lib/breakpoints";
import css from "./OrderStickyBar.module.css";

function getBrandFromArticles(articles: Article[]): string | null {
  for (const a of articles) {
    const brandAttr = a.attributes.find((attr) =>
      attr.attributeName.toLowerCase().includes("marca"),
    );
    if (brandAttr?.values[0]?.name) return brandAttr.values[0].name;
  }
  return null;
}

interface Props {
  title: string;
  supplier: Supplier | null;
  articles: Article[];
  totalUnits: number;
  totalAmount: number;
  onBack?: () => void;
  onOpenResumen?: () => void;
}

const SEP = (
  <div
    className={css.div1}
  />
);

export function OrderStickyBar({
  title,
  supplier,
  articles,
  totalUnits,
  totalAmount,
  onBack,
  onOpenResumen,
}: Props) {
  const brand = getBrandFromArticles(articles);
  const isMobile = useMediaQuery(MQ_MOVIL);

  return (
    <div
      className={`sticky-bar-pad ${css.div2}`}
      style={{ gap: isMobile ? 8 : 12 }}
    >
      {onBack && (
        <button
          onClick={onBack}
          aria-label="Volver"
          className={css.button1}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLElement).style.color = "var(--cs-texto)")
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLElement).style.color = "var(--cs-texto-atenuado)")
          }
        >
          <ArrowLeft size={16} />
        </button>
      )}

      <Text size="xs" className={css.text1}>
        {title}
      </Text>

      {!isMobile && (supplier || brand) && SEP}

      {supplier && (
        <Group
          gap={5}
          align="center"
          className={css.group1}
        >
          {!isMobile && (
            <Text size="xs" c="dimmed" className={css.text2}>
              Proveedor
            </Text>
          )}
          <Text
            size="xs"
            fw={600}
            className={css.text3}
          >
            {supplier.name}
          </Text>
        </Group>
      )}

      {!isMobile && supplier && brand && SEP}

      {!isMobile && brand && (
        <Group gap={5} align="center" className={css.group2}>
          <Text size="xs" c="dimmed">
            Marca
          </Text>
          <Text size="xs" fw={600}>
            {brand}
          </Text>
        </Group>
      )}

      <div
        className={css.div3}
      >
        {onOpenResumen && (
          <button
            type="button"
            onClick={onOpenResumen}
            className={css.button2}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.color = "var(--cs-texto)";
              (e.currentTarget as HTMLElement).style.borderColor =
                "var(--cs-borde-2)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.color = "var(--cs-texto-secundario)";
              (e.currentTarget as HTMLElement).style.borderColor =
                "var(--cs-borde-2)";
            }}
          >
            <LayoutList size={12} />
            Ver resumen
          </button>
        )}
        {totalUnits > 0 && (
          <Badge color="amber" variant="light" size="sm">
            {totalUnits} u.
          </Badge>
        )}
        {totalAmount > 0 && !isMobile && (
          <Badge color="amber" variant="outline" size="sm">
            $
            {totalAmount.toLocaleString("es-AR", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </Badge>
        )}
      </div>
    </div>
  );
}
