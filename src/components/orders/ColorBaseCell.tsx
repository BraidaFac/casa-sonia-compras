import { useState } from "react";
import { Combobox, InputBase, useCombobox } from "@mantine/core";
import type { ColorValue } from "@/types";
import css from "./ColorBaseCell.module.css";

interface Props {
  color: ColorValue | null;
  colorBaseOptions: string[];
  onChange: (color: ColorValue) => void;
}

export function ColorBaseCell({ color, colorBaseOptions, onChange }: Props) {
  const [search, setSearch] = useState(color?.colorBase || "");

  const combobox = useCombobox({
    onDropdownClose: () => combobox.resetSelectedOption(),
  });

  if (!color) {
    return (
      <div className={css.div1}>
        —
      </div>
    );
  }

  if (!color.isNew) {
    return (
      <div
        className={css.div2} style={{ color: color.colorBase ? "var(--cs-texto-secundario)" : "var(--cs-texto-atenuado)", fontStyle: color.colorBase ? "normal" : "italic" }}
      >
        {color.colorBase || "—"}
      </div>
    );
  }

  const filtered = colorBaseOptions.filter((opt) =>
    opt.toLowerCase().includes(search.toLowerCase()),
  );

  function selectOption(val: string) {
    onChange({ ...color!, colorBase: val });
    setSearch(val);
    combobox.closeDropdown();
  }

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={selectOption}
      withinPortal
    >
      <Combobox.Target>
        <InputBase
          value={search}
          placeholder="Color base..."
          size="xs"
          error={!color.colorBase}
          styles={{
            input: { fontSize: "var(--cs-tam-etiqueta)", background: "transparent" },
            wrapper: { padding: "2px 4px" },
          }}
          onChange={(e) => {
            setSearch(e.currentTarget.value);
            combobox.openDropdown();
          }}
          onFocus={() => combobox.openDropdown()}
          onBlur={() => {
            combobox.closeDropdown();
            setSearch(color.colorBase || "");
          }}
          onKeyDown={(e) => {
            if (!combobox.dropdownOpened) return;
            if ((e.key === "Tab" || e.key === "ArrowDown") && filtered.length > 0) {
              e.preventDefault();
              combobox.selectNextOption();
            } else if (e.key === "ArrowUp" && filtered.length > 0) {
              e.preventDefault();
              combobox.selectPreviousOption();
            } else if (e.key === "Enter" && filtered.length > 0) {
              e.preventDefault();
              if (filtered.length === 1) {
                selectOption(filtered[0]);
              } else {
                combobox.clickSelectedOption();
              }
            }
          }}
        />
      </Combobox.Target>
      <Combobox.Dropdown className={css.dropdown1}>
        <Combobox.Options mah={200} className={css.options1}>
          {filtered.length > 0 ? (
            filtered.map((opt) => (
              <Combobox.Option key={opt} value={opt}>
                {opt}
              </Combobox.Option>
            ))
          ) : (
            <Combobox.Empty>Sin resultados</Combobox.Empty>
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
