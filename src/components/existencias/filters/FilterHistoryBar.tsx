"use client";
import { X } from "lucide-react";
import type { FilterHistoryEntry } from "@/types";
import css from "./FilterHistoryBar.module.css";

interface FilterHistoryBarProps {
  history: FilterHistoryEntry[];
  onApply: (entry: FilterHistoryEntry) => void;
  onRemove: (id: string) => void;
}

export function FilterHistoryBar({
  history,
  onApply,
  onRemove,
}: FilterHistoryBarProps) {
  if (history.length === 0) return null;

  return (
    <div className={css.div1}>
      <span
        className={css.span1}
      >
        Búsquedas recientes
      </span>
      <div className={css.div2}>
        {history.map((entry) => (
          <div
            key={entry.id}
            className={css.div3}
          >
            <button
              onClick={() => onApply(entry)}
              className={css.button1}
              title={entry.label}
            >
              {entry.label}
            </button>
            <button
              onClick={() => onRemove(entry.id)}
              aria-label="Eliminar búsqueda"
              className={css.button2}
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
