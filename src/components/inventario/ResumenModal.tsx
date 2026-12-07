"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Modal,
  Button,
  Text,
  Group,
  Tooltip,
  Checkbox,
  Radio,
  Stack,
  Loader,
  Tabs,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Check, AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { InventoryStatusBadge } from "@/components/inventario/InventoryStatusBadge";
import { LlevarACeroSwitch } from "@/components/inventario/LlevarACeroSwitch";
import {
  calcularAdvertencias,
  calcularImpactoLlevarACero,
  nivelesCategoria,
  rutaCategoria,
  type Advertencias,
} from "@/lib/inventarioResumen";
import type { InventoryArticle, LocalInventory } from "@/types";
import type {
  SummaryCategory,
  SummaryDataResponse,
  SummaryProduct,
} from "@/app/api/inventario/[id]/summary-data/route";
import css from "./ResumenModal.module.css";

interface ResumenModalProps {
  opened: boolean;
  onClose: () => void;
  inventory: LocalInventory;
  articles: InventoryArticle[];
  onSuccess?: () => void;
}

export function ResumenModal({
  opened,
  onClose,
  inventory,
  articles,
  onSuccess,
}: ResumenModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [manuallyUnchecked, setManuallyUnchecked] = useState<Set<number>>(
    new Set(),
  );
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [splitAction, setSplitAction] = useState<"discard" | "new_draft">(
    "discard",
  );
  const isBorrador = inventory.status === "BORRADOR";
  // Borrador: la elección guardada (null = conteo previo al registro → apagado).
  // Confirmado: el valor usado; null = confirmado con el default viejo (encendido).
  const [zeroUncounted, setZeroUncounted] = useState(
    isBorrador
      ? (inventory.zeroUncounted ?? false)
      : (inventory.zeroUncounted ?? true),
  );
  const [advertencias, setAdvertencias] = useState<Advertencias | null>(null);

  const { data: summaryData, isLoading: summaryLoading } =
    useQuery<SummaryDataResponse>({
      queryKey: ["inventario-summary", inventory.id],
      queryFn: () =>
        fetch(`/api/inventario/${inventory.id}/summary-data`).then((r) =>
          r.json(),
        ),
      enabled: opened,
      staleTime: 0,
      gcTime: 0,
    });

  const allCategoryIds = summaryData?.categories.map((c) => c.categoryId) ?? [];
  const checkedCategoryIds = new Set(
    allCategoryIds.filter((id) => !manuallyUnchecked.has(id)),
  );

  function setCheckedIds(next: Set<number>) {
    setManuallyUnchecked(new Set(allCategoryIds.filter((id) => !next.has(id))));
  }

  function handleClose() {
    setManuallyUnchecked(new Set());
    onClose();
  }

  function afterAction() {
    queryClient.invalidateQueries({ queryKey: ["inventories"] });
    queryClient.invalidateQueries({ queryKey: ["inventory", inventory.id] });
    handleClose();
    if (onSuccess) {
      onSuccess();
    } else {
      router.push("/inventario");
    }
  }

  function handleConfirmarClick() {
    if (summaryData) {
      const adv = calcularAdvertencias(
        summaryData.categories.filter((c) =>
          checkedCategoryIds.has(c.categoryId),
        ),
        articles,
        zeroUncounted,
      );
      if (adv.categorias.length > 0 || adv.variantes.length > 0) {
        setAdvertencias(adv);
        return;
      }
    }
    continuarConfirmacion();
  }

  function continuarConfirmacion() {
    setAdvertencias(null);
    const unchecked = allCategoryIds.filter(
      (id) => !checkedCategoryIds.has(id),
    );
    if (unchecked.length > 0) {
      setSplitDialogOpen(true);
    } else {
      void executeConfirm([]);
    }
  }

  async function executeConfirm(excludedCategoryIds: number[]) {
    const spawnNewDraft = splitAction === "new_draft";
    setLoading(true);
    setSplitDialogOpen(false);
    try {
      const res = await fetch(`/api/inventario/${inventory.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          excludedCategoryIds,
          spawnNewDraft,
          zeroUncounted,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        notifications.show({
          color: "red",
          title: "Error al confirmar",
          message: err?.error ?? "No se pudo confirmar el inventario.",
        });
        return;
      }
      notifications.show({
        color: "green",
        title: "Inventario confirmado",
        message: "El inventario fue sincronizado con Odoo.",
      });
      afterAction();
    } finally {
      setLoading(false);
    }
  }

  const uncheckedIds = allCategoryIds.filter(
    (id) => !checkedCategoryIds.has(id),
  );
  const uncheckedCategories =
    summaryData?.categories.filter((c) =>
      uncheckedIds.includes(c.categoryId),
    ) ?? [];

  return (
    <>
      <Modal
        opened={opened}
        onClose={handleClose}
        title={
          <Group gap={10} align="center" wrap="nowrap">
            <Text
              fw={700}
              size="md"
              className={css.text1}
            >
              Resumen #{inventory.id}
            </Text>
            <InventoryStatusBadge status={inventory.status} />
          </Group>
        }
        centered
        size="90%"
        overlayProps={{ blur: 2, backgroundOpacity: 0.55 }}
        closeOnClickOutside={!loading}
        closeOnEscape={!loading}
        styles={{
          content: {
            display: "flex",
            flexDirection: "column",
            maxHeight: "85vh",
          },
          body: {
            flex: 1,
            minHeight: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
          },
        }}
      >
        <div className={css.div1}>
          <Text size="xs" c="dimmed" mb="md">
            {inventory.warehouseName}
            {inventory.countDate &&
              ` · Conteo: ${inventory.countDate.split("-").reverse().join("/")}`}
          </Text>

          {summaryLoading && (
            <div
              className={css.div2}
            >
              <Loader size="sm" color="amber" />
              <Text size="sm" c="dimmed">
                Generando resumen...
              </Text>
            </div>
          )}

          {!summaryLoading && summaryData && (
            <div>
              <div className={css.bloqueLlevarACero}>
                {isBorrador ? (
                  <LlevarACeroSwitch
                    value={zeroUncounted}
                    onChange={setZeroUncounted}
                    impacto={calcularImpactoLlevarACero(
                      summaryData.categories.filter((c) =>
                        checkedCategoryIds.has(c.categoryId),
                      ),
                      articles,
                    )}
                  />
                ) : (
                  <LlevarACeroSwitch value={inventory.zeroUncounted} readOnly />
                )}
              </div>
              <Text size="xs" c="dimmed" mb="sm">
                Seleccioná las categorías a confirmar. Las categorías sin check
                quedarán excluidas.
              </Text>
              <CategoryCheckboxList
                categories={summaryData.categories}
                articles={articles}
                checkedIds={checkedCategoryIds}
                setCheckedIds={setCheckedIds}
                zeroUncounted={zeroUncounted}
              />
            </div>
          )}
        </div>

        <Group
          justify="flex-end"
          gap="xs"
          className={css.group1}
        >
          <Button
            size="sm"
            variant="subtle"
            color="gray"
            onClick={handleClose}
            disabled={loading}
          >
            Cerrar
          </Button>

          {isBorrador && (
            <Tooltip
              label={
                summaryLoading
                  ? "Generando resumen..."
                  : "No hay artículos para confirmar"
              }
              withArrow
              disabled={!summaryLoading && articles.length > 0}
            >
              <Button
                leftSection={<Check size={15} />}
                size="sm"
                color="amber"
                loading={loading}
                disabled={summaryLoading || articles.length === 0}
                onClick={handleConfirmarClick}
              >
                Confirmar Inventario
              </Button>
            </Tooltip>
          )}
        </Group>
      </Modal>

      {/* Advertencias no bloqueantes antes de confirmar */}
      <AdvertenciasModal
        advertencias={advertencias}
        onVolver={() => setAdvertencias(null)}
        onConfirmar={continuarConfirmacion}
      />

      {/* Split dialog: qué hacer con categorías no chequeadas */}
      <Modal
        opened={splitDialogOpen}
        onClose={() => setSplitDialogOpen(false)}
        title={
          <Text
            fw={700}
            size="md"
            className={css.text1}
          >
            Categorías sin confirmar
          </Text>
        }
        centered
        size="sm"
        overlayProps={{ blur: 2, backgroundOpacity: 0.55 }}
      >
        <Text size="sm" mb="md">
          Las siguientes categorías quedaron sin seleccionar:
        </Text>
        <Stack gap={4} mb="lg">
          {uncheckedCategories.map((c) => (
            <Text key={c.categoryId} size="sm" c="dimmed">
              · {rutaCategoria(c).join(" › ")}
            </Text>
          ))}
        </Stack>
        <Text size="sm" fw={600} mb="sm">
          ¿Qué hacemos con ellas?
        </Text>
        <Radio.Group
          value={splitAction}
          onChange={(v) => setSplitAction(v as "discard" | "new_draft")}
        >
          <Stack gap="sm" mb="xl">
            <Radio
              value="discard"
              label="Descartarlas (no se sincronizan con Odoo)"
            />
            <Radio
              value="new_draft"
              label="Crear un nuevo inventario en Borrador con esas categorías"
            />
          </Stack>
        </Radio.Group>
        <Group justify="flex-end" gap="xs">
          <Button
            size="sm"
            variant="subtle"
            color="gray"
            onClick={() => setSplitDialogOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            color="amber"
            onClick={() => void executeConfirm(uncheckedIds)}
          >
            Aceptar
          </Button>
        </Group>
      </Modal>
    </>
  );
}

// ── Advertencias previas a confirmar ─────────────────────────────────────────

const MAX_VARIANTES_ADVERTENCIA = 50;

function AdvertenciasModal({
  advertencias,
  onVolver,
  onConfirmar,
}: {
  advertencias: Advertencias | null;
  onVolver: () => void;
  onConfirmar: () => void;
}) {
  const cats = advertencias?.categorias ?? [];
  const vars = advertencias?.variantes ?? [];
  const visibles = vars.slice(0, MAX_VARIANTES_ADVERTENCIA);
  const porRuta = new Map<string, typeof visibles>();
  for (const v of visibles)
    porRuta.set(v.ruta, [...(porRuta.get(v.ruta) ?? []), v]);
  const fmt = (n: number) => `${n > 0 ? "+" : ""}${n}`;

  return (
    <Modal
      opened={advertencias !== null}
      onClose={onVolver}
      title={
        <Group gap={8}>
          <AlertTriangle size={18} color="var(--mantine-color-orange-5)" />
          <Text
            fw={700}
            size="md"
            className={css.tituloAdvertencia}
          >
            Revisá antes de confirmar
          </Text>
        </Group>
      }
      centered
      size="lg"
      overlayProps={{ blur: 2, backgroundOpacity: 0.55 }}
    >
      <Stack gap="md">
        {cats.length > 0 && (
          <div>
            <Text size="sm" fw={600} mb={4}>
              Categorías con diferencia de más de 10 unidades
            </Text>
            {cats.map((c) => (
              <Text key={c.ruta} size="sm" c="dimmed">
                · {c.ruta}:{" "}
                <Text span fw={600} c={c.diferencia > 0 ? "green.4" : "red.4"}>
                  {fmt(c.diferencia)}
                </Text>{" "}
                unidades
              </Text>
            ))}
          </div>
        )}
        {vars.length > 0 && (
          <div>
            <Text size="sm" fw={600} mb={4}>
              Artículos con diferencia mayor al 10% de su stock ({vars.length})
            </Text>
            <div className={css.listaVariaciones}>
              {[...porRuta.entries()].map(([ruta, items]) => (
                <div key={ruta} className={css.grupoVariaciones}>
                  <Text size="xs" fw={600} c="dimmed">
                    {ruta}
                  </Text>
                  {items.map((v, i) => (
                    <Text key={i} size="xs" c="dimmed" pl="md">
                      · {v.nombre}: stock {v.stock} → contado {v.contado} (
                      {fmt(v.diferencia)})
                    </Text>
                  ))}
                </div>
              ))}
              {vars.length > visibles.length && (
                <Text size="xs" c="dimmed">
                  … y {vars.length - visibles.length} más
                </Text>
              )}
            </div>
          </div>
        )}
        <Text size="xs" c="dimmed">
          Son advertencias: podés volver a revisar o confirmar igual.
        </Text>
        <Group justify="flex-end" gap="xs">
          <Button size="sm" variant="subtle" color="gray" onClick={onVolver}>
            Volver
          </Button>
          <Button size="sm" color="orange" onClick={onConfirmar}>
            Confirmar igual
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// ── Lista de categorías con checkboxes (tabs por nivel 1) ──────────────────────

function CategoryCheckboxList({
  categories,
  articles,
  checkedIds,
  setCheckedIds,
  zeroUncounted,
}: {
  categories: SummaryCategory[];
  articles: InventoryArticle[];
  checkedIds: Set<number>;
  setCheckedIds: (v: Set<number>) => void;
  zeroUncounted: boolean;
}) {
  const [tab, setTab] = useState<string | null>("__todas");
  // Ruta: nivel 1 (p. ej. Hombres) va en la tab; nivel 2 (Remeras) como prefijo de la hoja.
  const items = [...categories]
    .sort((a, b) =>
      rutaCategoria(a).join(" / ").localeCompare(rutaCategoria(b).join(" / "), "es"),
    )
    .map((cat) => ({ cat, ...nivelesCategoria(cat) }));
  const grupos = [...new Set(items.map((i) => i.n1))];
  const visibles = tab === "__todas" ? items : items.filter((i) => i.n1 === tab);

  return (
    <Stack gap={6}>
      {grupos.length > 1 && (
        <Tabs value={tab} onChange={setTab} color="amber">
          <Tabs.List>
            <Tabs.Tab value="__todas">Todas ({items.length})</Tabs.Tab>
            {grupos.map((g) => (
              <Tabs.Tab key={g} value={g}>
                {g || "Sin rama"} ({items.filter((i) => i.n1 === g).length})
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
      )}
      {visibles.map(({ cat, n2 }) => (
        <LeafCategoryRow
          key={cat.categoryId}
          cat={cat}
          prefijo={n2}
          articles={articles}
          checked={checkedIds.has(cat.categoryId)}
          onToggle={(v) => {
            const next = new Set(checkedIds);
            if (v) next.add(cat.categoryId);
            else next.delete(cat.categoryId);
            setCheckedIds(next);
          }}
          zeroUncounted={zeroUncounted}
        />
      ))}
    </Stack>
  );
}

function StatPill({
  label,
  value,
  sign,
}: {
  label: string;
  value: string;
  sign: number;
}) {
  const color =
    sign === 0
      ? "var(--cs-texto-atenuado)"
      : sign > 0
        ? "var(--mantine-color-green-4)"
        : "var(--mantine-color-red-4)";
  const bg =
    sign === 0
      ? "color-mix(in srgb, var(--cs-texto-atenuado) 10%, transparent)"
      : sign > 0
        ? "color-mix(in srgb, var(--mantine-color-green-6) 12%, transparent)"
        : "color-mix(in srgb, var(--mantine-color-red-6) 12%, transparent)";

  return (
    <div
      className={css.div4} style={{ background: bg }}
    >
      <span
        className={css.span1}
      >
        {label}
      </span>
      <span className={css.valorResumen} style={{ color }}>
        {value}
      </span>
    </div>
  );
}

function LeafCategoryRow({
  cat,
  prefijo,
  articles,
  checked,
  onToggle,
  zeroUncounted,
}: {
  cat: SummaryCategory;
  prefijo: string;
  articles: InventoryArticle[];
  checked: boolean;
  onToggle: (v: boolean) => void;
  zeroUncounted: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const catArticles = articles.filter((a) => a.categoryId === cat.categoryId);
  const countedMap = new Map(catArticles.map((a) => [a.varianteId, a.qty]));
  const { aggDiff, aggCostDiff } = cat.products.reduce(
    (acc, p) => {
      const isCounted = countedMap.has(p.varianteId);
      const diff = isCounted
        ? countedMap.get(p.varianteId)! - p.qtyOnHand
        : zeroUncounted
          ? -p.qtyOnHand
          : 0;
      return {
        aggDiff: acc.aggDiff + diff,
        aggCostDiff: acc.aggCostDiff + diff * p.cost,
      };
    },
    { aggDiff: 0, aggCostDiff: 0 },
  );
  const hasWarning = Math.abs(aggDiff) > 10;
  const countedCount = cat.products.filter((p) =>
    countedMap.has(p.varianteId),
  ).length;

  return (
    <div className={css.div5}>
      <div
        className={css.div6}
      >
        <Checkbox
          checked={checked}
          onChange={(e) => onToggle(e.currentTarget.checked)}
        />
        <button
          onClick={() => setExpanded((v) => !v)}
          className={css.button1}
        >
          {expanded ? (
            <ChevronDown size={13} color="var(--mantine-color-amber-5)" />
          ) : (
            <ChevronRight size={13} color="var(--mantine-color-amber-5)" />
          )}
          <Text size="sm" fw={500} c="amber.3" className={css.text2}>
            {prefijo && (
              <span className={css.span2}>
                {prefijo} ›{" "}
              </span>
            )}
            {cat.categoryName}
          </Text>
          <Text size="xs" c="dimmed" className={css.text3}>
            {countedCount} de {cat.products.length} variantes
          </Text>
        </button>
        <div
          className={css.div7}
        >
          {hasWarning && (
            <AlertTriangle
              size={13}
              color="var(--mantine-color-orange-4)"
              className={css.alertTriangle1}
            />
          )}
          <StatPill
            label="VAR."
            value={`${aggDiff > 0 ? "+" : ""}${aggDiff}`}
            sign={aggDiff}
          />
          {aggCostDiff !== 0 && (
            <StatPill
              label="Δ $"
              value={`${aggCostDiff > 0 ? "+" : ""}$ ${aggCostDiff.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              sign={aggCostDiff}
            />
          )}
        </div>
      </div>

      {expanded && (
        <ProductTable
          cat={cat}
          countedMap={countedMap}
          zeroUncounted={zeroUncounted}
        />
      )}
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function extractTemplateName(displayName: string): string {
  const idx = displayName.lastIndexOf(" (");
  return idx > 0 ? displayName.slice(0, idx) : displayName;
}

function extractVariantLabel(displayName: string): string {
  const idx = displayName.lastIndexOf(" (");
  return idx > 0 ? displayName.slice(idx + 2, -1) : "";
}

interface ProductGroupData {
  productoId: number;
  templateName: string;
  variants: SummaryProduct[];
  countedCount: number;
  aggCounted: number;
  aggOnHand: number;
  aggDiff: number;
  aggCostDiff: number;
}

// ── ProductTable ──────────────────────────────────────────────────────────────

function ProductTable({
  cat,
  countedMap,
  zeroUncounted,
}: {
  cat: SummaryCategory;
  countedMap: Map<number, number>;
  zeroUncounted: boolean;
}) {
  // Group variants by productoId (template)
  const groupMap = new Map<
    number,
    { templateName: string; variants: SummaryProduct[] }
  >();
  for (const p of cat.products) {
    if (!groupMap.has(p.productoId)) {
      groupMap.set(p.productoId, {
        templateName: extractTemplateName(p.name),
        variants: [],
      });
    }
    groupMap.get(p.productoId)!.variants.push(p);
  }

  const groups: ProductGroupData[] = Array.from(groupMap.entries()).map(
    ([productoId, { templateName, variants }]) => ({
      productoId,
      templateName,
      variants,
      countedCount: variants.filter((v) => countedMap.has(v.varianteId)).length,
      aggCounted: variants.reduce(
        (s, v) => s + (countedMap.get(v.varianteId) ?? 0),
        0,
      ),
      aggOnHand: variants.reduce((s, v) => s + v.qtyOnHand, 0),
      aggDiff: variants.reduce((s, v) => {
        const isCounted = countedMap.has(v.varianteId);
        const diff = isCounted
          ? countedMap.get(v.varianteId)! - v.qtyOnHand
          : zeroUncounted
            ? -v.qtyOnHand
            : 0;
        return s + diff;
      }, 0),
      aggCostDiff: variants.reduce((s, v) => {
        const isCounted = countedMap.has(v.varianteId);
        const diff = isCounted
          ? countedMap.get(v.varianteId)! - v.qtyOnHand
          : zeroUncounted
            ? -v.qtyOnHand
            : 0;
        return s + diff * v.cost;
      }, 0),
    }),
  );

  // Sort by aggCostDiff: negative first (most negative), positive after (most positive), zero/neutral last (alpha)
  const costBucket = (c: number) => (c < 0 ? 0 : c > 0 ? 1 : 2);
  groups.sort((a, b) => {
    const aBucket = costBucket(a.aggCostDiff);
    const bBucket = costBucket(b.aggCostDiff);
    if (aBucket !== bBucket) return aBucket - bBucket;
    if (aBucket === 0) return a.aggCostDiff - b.aggCostDiff;
    if (aBucket === 1) return b.aggCostDiff - a.aggCostDiff;
    return a.templateName.localeCompare(b.templateName, "es");
  });

  const countedGroups = groups.filter((g) => g.countedCount > 0);
  const uncountedGroups = groups.filter((g) => g.countedCount === 0);

  return (
    <div className={css.div8}>
      {/* Column header */}
      <div
        className={css.div9}
      >
        {[
          { label: "Código", align: "left" },
          { label: "Variante", align: "left" },
          { label: "Contado", align: "right" },
          { label: "En Mano", align: "right" },
          { label: "Dif.", align: "right" },
          { label: "Costo", align: "right" },
        ].map(({ label, align }) => (
          <span
            key={label}
            className={css.span3} style={{ textAlign: align as "left" | "right" }}
          >
            {label}
          </span>
        ))}
      </div>

      {/* Counted / partial groups */}
      <div className={css.div10}>
        {countedGroups.map((g) => (
          <ProductGroup
            key={g.productoId}
            group={g}
            countedMap={countedMap}
            zeroUncounted={zeroUncounted}
          />
        ))}
      </div>

      {/* Uncounted groups — dimmed section */}
      {uncountedGroups.length > 0 && (
        <>
          <div
            className={css.div11}
          >
            <div className={css.div12} />
            <span
              className={css.span4}
            >
              Sin conteo ({uncountedGroups.length})
            </span>
            <div className={css.div12} />
          </div>
          <div className={css.div10}>
            {uncountedGroups.map((g) => (
              <ProductGroup
                key={g.productoId}
                group={g}
                countedMap={countedMap}
                zeroUncounted={zeroUncounted}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── ProductGroup ──────────────────────────────────────────────────────────────

function ProductGroup({
  group,
  countedMap,
  zeroUncounted,
}: {
  group: ProductGroupData;
  countedMap: Map<number, number>;
  zeroUncounted: boolean;
}) {
  const [expanded, setExpanded] = useState(group.countedCount > 0);
  const isMulti = group.variants.length > 1;

  if (!isMulti) {
    return (
      <VariantRow
        variant={group.variants[0]}
        label={group.templateName}
        countedMap={countedMap}
        zeroUncounted={zeroUncounted}
      />
    );
  }

  const allCounted = group.countedCount === group.variants.length;
  const partiallyCounted = group.countedCount > 0 && !allCounted;

  return (
    <div>
      <button
        onClick={() => setExpanded((v) => !v)}
        className={css.button2} style={{ background:
            group.countedCount > 0
              ? "color-mix(in srgb, var(--mantine-color-amber-6) 7%, transparent)"
              : "color-mix(in srgb, var(--mantine-color-dark-5) 40%, transparent)", borderColor:
            group.countedCount > 0
              ? "color-mix(in srgb, var(--mantine-color-amber-6) 20%, transparent)"
              : "var(--mantine-color-dark-4)" }}
      >
        {expanded ? (
          <ChevronDown
            size={11}
            color="var(--mantine-color-amber-5)"
            className={css.alertTriangle1}
          />
        ) : (
          <ChevronRight
            size={11}
            color="var(--mantine-color-amber-5)"
            className={css.alertTriangle1}
          />
        )}

        <span
          className={css.span5} style={{ color: group.countedCount > 0 ? "var(--cs-texto)" : "var(--cs-texto-atenuado)" }}
        >
          {group.templateName}
        </span>

        <span
          className={css.span6} style={{ color: partiallyCounted
              ? "var(--mantine-color-orange-4)"
              : allCounted
                ? "var(--mantine-color-green-5)"
                : "var(--cs-texto-atenuado)" }}
        >
          {group.countedCount}/{group.variants.length}
        </span>

        {group.countedCount > 0 && (
          <div
            className={css.div13}
          >
            <span
              className={css.span7}
            >
              {group.aggCounted}
            </span>
            <span className={css.span8}>·</span>
            <span
              className={css.span9}
            >
              {group.aggOnHand}
            </span>
            <StatPill
              label="Δ"
              value={`${group.aggDiff > 0 ? "+" : ""}${group.aggDiff}`}
              sign={group.aggDiff}
            />
          </div>
        )}
      </button>

      {expanded && (
        <div
          className={css.div14}
        >
          {[...group.variants]
            .sort((a, b) => {
              const aCounted = countedMap.has(a.varianteId);
              const bCounted = countedMap.has(b.varianteId);
              // Truly uncounted (zeroUncounted=false, not in countedMap) → last
              const aTrulyUncounted = !aCounted && !zeroUncounted;
              const bTrulyUncounted = !bCounted && !zeroUncounted;
              if (aTrulyUncounted !== bTrulyUncounted)
                return aTrulyUncounted ? 1 : -1;
              if (aTrulyUncounted && bTrulyUncounted) return 0;
              // Compute costDiff
              const aDiff = aCounted
                ? countedMap.get(a.varianteId)! - a.qtyOnHand
                : -a.qtyOnHand;
              const bDiff = bCounted
                ? countedMap.get(b.varianteId)! - b.qtyOnHand
                : -b.qtyOnHand;
              const aCostDiff = aDiff * a.cost;
              const bCostDiff = bDiff * b.cost;
              // Bucket: negative=0, positive=1, zero=2
              const bucket = (c: number) => (c < 0 ? 0 : c > 0 ? 1 : 2);
              const aBucket = bucket(aCostDiff);
              const bBucket = bucket(bCostDiff);
              if (aBucket !== bBucket) return aBucket - bBucket;
              if (aBucket === 0) return aCostDiff - bCostDiff;
              if (aBucket === 1) return bCostDiff - aCostDiff;
              return 0;
            })
            .map((v) => (
              <VariantRow
                key={v.varianteId}
                variant={v}
                label={extractVariantLabel(v.name) || v.name}
                countedMap={countedMap}
                zeroUncounted={zeroUncounted}
              />
            ))}
        </div>
      )}
    </div>
  );
}

// ── VariantRow ────────────────────────────────────────────────────────────────

function VariantRow({
  variant,
  label,
  countedMap,
  zeroUncounted,
}: {
  variant: SummaryProduct;
  label: string;
  countedMap: Map<number, number>;
  zeroUncounted: boolean;
}) {
  const counted = countedMap.get(variant.varianteId) ?? 0;
  const isCounted = countedMap.has(variant.varianteId);
  const diff = isCounted
    ? counted - variant.qtyOnHand
    : zeroUncounted
      ? -variant.qtyOnHand
      : 0;
  const diffColor =
    diff === 0
      ? "var(--cs-texto-atenuado)"
      : diff > 0
        ? "var(--mantine-color-green-5)"
        : "var(--mantine-color-red-5)";

  return (
    <div
      className={css.div15} style={{ opacity: isCounted ? 1 : 0.75 }}
    >
      <span
        className={css.span10}
      >
        {variant.barcode}
      </span>

      <span
        className={css.span11}
      >
        {label}
      </span>

      <span
        className={css.span12}
      >
        {isCounted ? counted : "—"}
      </span>

      <span
        className={css.span13}
      >
        {variant.qtyOnHand}
      </span>

      <span
        className={css.span14} style={{ color: diffColor }}
      >
        {diff === 0
          ? isCounted
            ? "0"
            : ""
          : diff > 0
            ? `+${diff}`
            : String(diff)}
      </span>

      <span
        className={css.span15} style={{ color: diffColor }}
      >
        ${" "}
        {variant.cost.toLocaleString("es-AR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </span>
    </div>
  );
}
