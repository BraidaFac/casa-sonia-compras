"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal, Button, Text, Group, Loader, Tooltip, TextInput } from "@mantine/core";
import { DateInput } from "@/components/ui/DateInput";
import { useWarehouses } from "@/hooks/useWarehouses";
import { CategoryPicker } from "@/components/inventario/CategoryPicker";
import { LlevarACeroSwitch } from "@/components/inventario/LlevarACeroSwitch";
import type { Warehouse } from "@/types";
import css from "./NuevoInventarioModal.module.css";

interface NuevoInventarioModalProps {
  opened: boolean;
  onClose: () => void;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export function NuevoInventarioModal({ opened, onClose }: NuevoInventarioModalProps) {
  const router = useRouter();
  const { data: warehouses = [], isLoading: wLoading } = useWarehouses();

  const [selectedWarehouse, setSelectedWarehouse] = useState<Warehouse | null>(null);
  const [name, setName] = useState("");
  const [countDate, setCountDate] = useState<string | null>(todayStr());
  const [accountingDate, setAccountingDate] = useState<string | null>(todayStr());
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [zeroUncounted, setZeroUncounted] = useState(false);
  const [creating, setCreating] = useState(false);

  const canSubmit =
    !!selectedWarehouse &&
    !!countDate &&
    !!accountingDate &&
    selectedCategories.length > 0 &&
    !creating;

  function handleClose() {
    if (creating) return;
    setSelectedWarehouse(null);
    setName("");
    setCountDate(todayStr());
    setAccountingDate(todayStr());
    setSelectedCategories([]);
    setZeroUncounted(false);
    onClose();
  }

  async function handleStart() {
    if (!selectedWarehouse || !countDate || !accountingDate || selectedCategories.length === 0) return;
    setCreating(true);
    try {
      const res = await fetch("/api/inventario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouseId: selectedWarehouse.id,
          warehouseName: selectedWarehouse.name,
          name: name.trim() || null,
          countDate,
          accountingDate,
          zeroUncounted,
        }),
      });
      const { id } = await res.json();
      onClose();
      // Pass selected category IDs as URL params for warmup on the scan page
      router.push(`/inventario/${id}?categories=${selectedCategories.join(",")}`);
    } finally {
      setCreating(false);
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={
        <Text fw={700} size="md" className={css.text1}>
          Nuevo Inventario
        </Text>
      }
      centered
      size="lg"
      overlayProps={{ blur: 2, backgroundOpacity: 0.55 }}
      closeOnClickOutside={!creating}
      closeOnEscape={!creating}
    >
      <div className={css.div1}>
        {/* Nombre */}
        <div>
          <Text
            size="xs"
            fw={600}
            c="dimmed"
            mb="sm"
            className={css.text2}
          >
            Nombre <span className={css.span1}>(opcional)</span>
          </Text>
          <TextInput
            placeholder="Ej: Conteo enero 2026, Cierre de temporada…"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            size="sm"
            disabled={creating}
          />
        </div>

        {/* Fechas */}
        <div className={css.div2}>
          <div className={css.div3}>
            <Text
              size="xs"
              fw={600}
              c="dimmed"
              mb="sm"
              className={css.text2}
            >
              Fecha de Conteo
            </Text>
            <DateInput
              value={countDate ? new Date(countDate + "T12:00:00") : null}
              onChange={(d) => setCountDate(d ? d.toISOString().slice(0, 10) : null)}
              clearable={false}
              size="sm"
            />
          </div>
          <div className={css.div3}>
            <Text
              size="xs"
              fw={600}
              c="dimmed"
              mb="sm"
              className={css.text2}
            >
              Fecha Contable
            </Text>
            <DateInput
              value={accountingDate ? new Date(accountingDate + "T12:00:00") : null}
              onChange={(d) => setAccountingDate(d ? d.toISOString().slice(0, 10) : null)}
              clearable={false}
              size="sm"
            />
          </div>
        </div>

        {/* Depósito */}
        <div>
          <Text
            size="xs"
            fw={600}
            c="dimmed"
            mb="sm"
            className={css.text2}
          >
            Depósito
          </Text>

          {wLoading ? (
            <div
              className={css.div4}
            >
              <Loader size={14} color="gray" /> Cargando depósitos...
            </div>
          ) : (
            <div className={css.div5}>
              {warehouses.map((wh) => {
                const active = selectedWarehouse?.id === wh.id;
                return (
                  <button
                    key={wh.id}
                    onClick={() => setSelectedWarehouse(wh)}
                    className={css.button1} style={{ border: active
                        ? "2px solid var(--mantine-color-amber-6)"
                        : "1px solid var(--cs-borde)", background: active
                        ? "color-mix(in srgb, var(--mantine-color-amber-6) 10%, transparent)"
                        : "var(--cs-superficie)", color: active ? "var(--mantine-color-amber-4)" : "var(--cs-texto-secundario)", fontWeight: active ? 600 : 400 }}
                    onMouseEnter={(e) => {
                      if (!active)
                        (e.currentTarget as HTMLElement).style.borderColor =
                          "var(--mantine-color-amber-8)";
                    }}
                    onMouseLeave={(e) => {
                      if (!active)
                        (e.currentTarget as HTMLElement).style.borderColor = "var(--cs-borde)";
                    }}
                  >
                    {wh.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Categorías */}
        <CategoryPicker value={selectedCategories} onChange={setSelectedCategories} />

        {/* Llevar a cero no contados */}
        <LlevarACeroSwitch value={zeroUncounted} onChange={setZeroUncounted} />
      </div>

      <Group
        justify="flex-end"
        gap="xs"
        pt="md"
        className={css.group1}
      >
        <Button
          size="sm"
          variant="subtle"
          color="gray"
          onClick={handleClose}
          disabled={creating}
        >
          Cancelar
        </Button>
        <Tooltip
          label="Seleccioná al menos una categoría"
          withArrow
          disabled={selectedCategories.length > 0}
        >
          <Button
            size="sm"
            color="amber"
            loading={creating}
            disabled={!canSubmit}
            onClick={handleStart}
          >
            Comenzar Inventario
          </Button>
        </Tooltip>
      </Group>
    </Modal>
  );
}
