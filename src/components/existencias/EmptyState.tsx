"use client";
import { Text } from "@mantine/core";
import { ScanBarcode } from "lucide-react";
import type { SearchHistoryEntry } from "@/types";
import css from "./EmptyState.module.css";

interface EmptyStateProps {
  recentEntries: SearchHistoryEntry[];
  onSelect: (entry: SearchHistoryEntry) => void;
}

export function EmptyState({ recentEntries, onSelect }: EmptyStateProps) {
  if (recentEntries.length === 0) {
    return (
      <div
        className={css.div1}
      >
        <div
          className={css.div2}
        >
          <ScanBarcode size={28} color="var(--mantine-color-amber-5)" />
        </div>
        <Text fw={600} size="lg" className={css.text1}>
          Consultá el stock
        </Text>
        <Text c="dimmed" size="sm" ta="center">
          Escaneá un código de barras o buscá manualmente un artículo para ver su stock por
          depósito y talle.
        </Text>
      </div>
    );
  }

  return (
    <div className={css.div3}>
      <Text
        size="xs"
        fw={600}
        c="dimmed"
        mb={12}
        className={css.text2}
      >
        Últimas consultas
      </Text>
      <div
        className={css.div4}
      >
        {recentEntries.slice(0, 5).map((entry) => (
          <button
            key={entry.id}
            onClick={() => onSelect(entry)}
            className={css.button1}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "var(--mantine-color-amber-6)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "var(--cs-borde)";
            }}
          >
            {entry.thumbUrl ? (
              <img
                src={entry.thumbUrl}
                alt=""
                className={css.img1}
              />
            ) : (
              <div
                className={css.div5}
              />
            )}
            <div className={css.div6}>
              <Text
                size="sm"
                fw={500}
                className={css.text3}
              >
                {entry.productName}
              </Text>
              {entry.productRef && (
                <Text size="xs" c="dimmed">
                  {entry.productRef}
                </Text>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
