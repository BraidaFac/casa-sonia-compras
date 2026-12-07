"use client";
import css from "./ColorChipGroup.module.css";

interface ColorOption {
  colorBase: string;
  name: string;
  hexColor: string;
}

interface ColorChipGroupProps {
  colors: ColorOption[];
  selected: string[]; // colorBase values
  onChange: (bases: string[]) => void;
  showLabel?: boolean;
}

export function ColorChipGroup({ colors, selected, onChange, showLabel = true }: ColorChipGroupProps) {
  if (colors.length === 0) return null;

  function toggle(base: string) {
    onChange(
      selected.includes(base) ? selected.filter((x) => x !== base) : [...selected, base],
    );
  }

  return (
    <div style={{ marginBottom: showLabel ? 20 : 4 }}>
      {showLabel && (
        <span
          className={css.span1}
        >
          Color
        </span>
      )}
      <div className={css.div1}>
        {colors.map((color) => {
          const active = selected.includes(color.colorBase);
          const hasHex = color.hexColor && color.hexColor.startsWith("#");
          return (
            <button
              key={color.colorBase}
              onClick={() => toggle(color.colorBase)}
              title={color.name}
              className={css.button1} style={{ border: `1px solid ${active ? "var(--mantine-color-amber-6)" : "var(--cs-borde)"}`, background: active
                  ? "color-mix(in srgb, var(--mantine-color-amber-6) 18%, transparent)"
                  : "var(--cs-superficie)", color: active ? "var(--mantine-color-amber-4)" : "var(--cs-texto-secundario)", fontWeight: active ? 600 : 400 }}
            >
              <span
                className={css.span2} style={{ background: hasHex ? color.hexColor : "var(--cs-fondo)", border: `1px solid ${hasHex ? "transparent" : "var(--cs-borde)"}` }}
              />
              {color.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
