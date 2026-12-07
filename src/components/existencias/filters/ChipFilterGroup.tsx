"use client";
import { useState } from "react";
import css from "./ChipFilterGroup.module.css";

interface Option {
  id: number;
  name: string;
}

interface ChipFilterGroupProps {
  label: string;
  options: Option[];
  selected: number[];
  onChange: (ids: number[]) => void;
  showLabel?: boolean;
  searchable?: boolean;
}

export function ChipFilterGroup({
  label,
  options,
  selected,
  onChange,
  showLabel = true,
  searchable = false,
}: ChipFilterGroupProps) {
  const [query, setQuery] = useState("");

  if (options.length === 0) return null;

  function toggle(id: number) {
    onChange(
      selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id],
    );
  }

  const visible = searchable && query.trim()
    ? options.filter((o) => o.name.toLowerCase().includes(query.toLowerCase()))
    : options;

  return (
    <div style={{ marginBottom: showLabel ? 20 : 4 }}>
      {showLabel && (
        <span
          className={css.span1}
        >
          {label}
        </span>
      )}
      {searchable && (
        <input
          type="text"
          placeholder="Buscar marca…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={css.input1}
        />
      )}
      <div className={css.div1}>
        {visible.map((opt) => {
          const active = selected.includes(opt.id);
          return (
            <button
              key={opt.id}
              onClick={() => toggle(opt.id)}
              className={css.button1} style={{ border: `1px solid ${
                  active
                    ? "var(--mantine-color-amber-6)"
                    : "var(--cs-borde)"
                }`, background: active
                  ? "color-mix(in srgb, var(--mantine-color-amber-6) 18%, transparent)"
                  : "var(--cs-superficie)", color: active
                  ? "var(--mantine-color-amber-4)"
                  : "var(--cs-texto-secundario)", fontWeight: active ? 600 : 400 }}
            >
              {opt.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
