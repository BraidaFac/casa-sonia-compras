"use client";
import { Skeleton, Text } from "@mantine/core";
import type { ExistenciasTemplateCard } from "@/types";
import css from "./ExistenciasResultCard.module.css";

interface ExistenciasResultCardProps {
  item: ExistenciasTemplateCard;
  onClick: (item: ExistenciasTemplateCard) => void;
}

export function ExistenciasResultCard({ item, onClick }: ExistenciasResultCardProps) {
  return (
    <button
      onClick={() => onClick(item)}
      className={css.button1}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.borderColor =
          "var(--mantine-color-amber-6)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--cs-borde)";
      }}
    >
      {/* Thumbnail */}
      <div
        className={css.div1}
      >
        {item.thumbUrl ? (
          <img
            src={item.thumbUrl}
            alt={item.name}
            className={css.img1}
          />
        ) : (
          <Text size="xs" c="dimmed">
            Sin foto
          </Text>
        )}
      </div>

      {/* Info */}
      <div className={css.div2}>
        <Text
          size="xs"
          fw={600}
          lineClamp={2}
          className={css.text1}
        >
          {item.name}
        </Text>
        {item.defaultCode && (
          <Text
            size="xs"
            c="dimmed"
            className={css.text2}
          >
            {item.defaultCode}
          </Text>
        )}
        {item.brand && (
          <Text
            size="xs"
            className={css.text3}
          >
            {item.brand}
          </Text>
        )}
      </div>
    </button>
  );
}

export function ExistenciasResultCardSkeleton() {
  return (
    <div
      className={css.div3}
    >
      <Skeleton height={120} radius={0} />
      <div className={css.div2}>
        <Skeleton height={12} mb={4} />
        <Skeleton height={10} width="60%" />
      </div>
    </div>
  );
}
