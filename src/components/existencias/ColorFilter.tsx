"use client";
import type { ExistenciasVariant } from "@/types";
import css from "./ColorFilter.module.css";

interface ColorFilterProps {
  variants: ExistenciasVariant[];
  selectedColorValueId: number | null;
  onChange: (colorValueId: number | null) => void;
}

export function ColorFilter({ variants, selectedColorValueId, onChange }: ColorFilterProps) {
  // Get unique colors sorted alphabetically
  const colors = variants
    .filter((v) => v.colorAttributeValueId !== null && v.colorName !== null)
    .reduce<Array<{ id: number; name: string }>>((acc, v) => {
      if (!acc.find((c) => c.id === v.colorAttributeValueId)) {
        acc.push({ id: v.colorAttributeValueId!, name: v.colorName! });
      }
      return acc;
    }, [])
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  if (colors.length === 0) return null;

  return (
    <div
      className={css.div1}
    >
      {colors.map((color) => {
        const isSelected = color.id === selectedColorValueId;
        return (
          <button
            key={color.id}
            onClick={() => onChange(color.id)}
            className={css.button1} style={{ border: `1px solid ${isSelected ? "var(--mantine-color-amber-6)" : "var(--cs-borde)"}`, background: isSelected
                ? "color-mix(in srgb, var(--mantine-color-amber-6) 20%, transparent)"
                : "var(--cs-superficie)", color: isSelected ? "var(--mantine-color-amber-4)" : "var(--cs-texto-secundario)", fontWeight: isSelected ? 600 : 400 }}
          >
            {color.name}
          </button>
        );
      })}
    </div>
  );
}
