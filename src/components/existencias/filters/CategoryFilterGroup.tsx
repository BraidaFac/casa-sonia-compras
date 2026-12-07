"use client";
import { CategoryPicker } from "@/components/inventario/CategoryPicker";
import css from "./CategoryFilterGroup.module.css";

interface CategoryFilterGroupProps {
  selected: number[];
  onChange: (ids: number[]) => void;
  showLabel?: boolean;
}

export function CategoryFilterGroup({ selected, onChange, showLabel = true }: CategoryFilterGroupProps) {
  return (
    <div style={{ marginBottom: showLabel ? 20 : 4 }}>
      {showLabel && (
        <span
          className={css.span1}
        >
          Categoría
        </span>
      )}
      <CategoryPicker value={selected} onChange={onChange} />
    </div>
  );
}
