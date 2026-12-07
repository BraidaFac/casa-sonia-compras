"use client";
import css from "./TalleChipGroup.module.css";

interface TalleChipGroupProps {
  talles: { equivalencia: string }[];
  selected: string[];
  onChange: (equivalencias: string[]) => void;
  showLabel?: boolean;
}

export function TalleChipGroup({ talles, selected, onChange, showLabel = true }: TalleChipGroupProps) {
  if (talles.length === 0) return null;

  function toggle(eq: string) {
    onChange(
      selected.includes(eq) ? selected.filter((x) => x !== eq) : [...selected, eq],
    );
  }

  return (
    <div style={{ marginBottom: showLabel ? 20 : 4 }}>
      {showLabel && (
        <span
          className={css.span1}
        >
          Talle
        </span>
      )}
      <div className={css.div1}>
        {talles.map(({ equivalencia }) => {
          const active = selected.includes(equivalencia);
          return (
            <button
              key={equivalencia}
              onClick={() => toggle(equivalencia)}
              className={css.button1} style={{ border: `1px solid ${
                  active ? "var(--mantine-color-amber-6)" : "var(--cs-borde)"
                }`, background: active
                  ? "color-mix(in srgb, var(--mantine-color-amber-6) 18%, transparent)"
                  : "var(--cs-superficie)", color: active ? "var(--mantine-color-amber-4)" : "var(--cs-texto-secundario)", fontWeight: active ? 700 : 400 }}
            >
              {equivalencia}
            </button>
          );
        })}
      </div>
    </div>
  );
}
