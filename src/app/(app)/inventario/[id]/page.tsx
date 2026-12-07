"use client";
import { useState, useEffect, useRef, use, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Text,
  Group,
  Tooltip,
  ActionIcon,
  NumberInput,
  TextInput,
  Loader,
  Badge,
  Modal,
  Combobox,
  useCombobox,
  ScrollArea,
} from "@mantine/core";
import { DateInput } from "@/components/ui/DateInput";
import {
  Plus,
  Trash2,
  ScanBarcode,
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Minus,
  AlertCircle,
  CheckCircle2,
  Zap,
  History,
  Search,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useInventory } from "@/hooks/useInventory";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { ResumenModal } from "@/components/inventario/ResumenModal";
import { LlevarACeroSwitch } from "@/components/inventario/LlevarACeroSwitch";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { queryKeys } from "@/lib/queryKeys";
import type { BarcodeLookupResult } from "@/hooks/useBarcodeLookup";
import type { InventoryArticle, LocalInventory } from "@/types";
import css from "./page.module.css";

type Params = Promise<{ id: string }>;
type SearchParamsType = Promise<{ categories?: string }>;

interface VariantSearchResult {
  varianteId: number;
  name: string;
  barcode: string | null;
  defaultCode: string | null;
  qtyOnHand: number;
}

function formatCurrency(n: number) {
  return n.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(s: string | null) {
  if (!s) return "-";
  return s.slice(0, 10).split("-").reverse().join("/");
}

export default function InventarioCargarPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParamsType;
}) {
  const { id } = use(params);
  const { categories } = use(searchParams);
  const warmupCategories = categories
    ? categories
        .split(",")
        .map(Number)
        .filter((n) => !isNaN(n) && n > 0)
    : [];

  const { data: inventory, isLoading } = useInventory(parseInt(id));

  if (isLoading) {
    return (
      <LoadingSpinner size={20} label="Cargando inventario..." />
    );
  }
  if (!inventory) {
    return (
      <div className={css.div1}>
        <Text c="red">Inventario no encontrado</Text>
      </div>
    );
  }

  return (
    <InventarioCargarContent
      inventory={inventory}
      warmupCategories={warmupCategories}
    />
  );
}

// ── Warmup banner ─────────────────────────────────────────────────────────────

type WarmupStatus = "loading" | "done" | "error";

function WarmupBanner({
  status,
  count,
}: {
  status: WarmupStatus;
  count: number;
}) {
  if (status === "loading") {
    return (
      <div
        className={css.div2}
      >
        <Loader size={12} color="amber" />
        <Zap size={12} />
        Preparando caché de artículos — el scanner se habilitará al terminar...
      </div>
    );
  }

  if (status === "done") {
    return (
      <div
        className={css.div3}
      >
        <CheckCircle2 size={12} />
        <Zap size={12} />
        Caché lista — {count} producto{count !== 1 ? "s" : ""} precargado
        {count !== 1 ? "s" : ""}
      </div>
    );
  }

  return (
    <div
      className={css.div4}
    >
      <AlertCircle size={12} />
      Error al precargar caché — el scanner seguirá funcionando con fallback a
      Odoo
    </div>
  );
}

// ── Main content ──────────────────────────────────────────────────────────────

function InventarioCargarContent({
  inventory,
  warmupCategories,
}: {
  inventory: LocalInventory;
  warmupCategories: number[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const invId = inventory.id;

  // Si no vienen categorías por URL (segunda sesión), derivarlas de los artículos ya guardados
  const effectiveWarmupCategories =
    warmupCategories.length > 0
      ? warmupCategories
      : [...new Set(inventory.articles.map((a) => a.categoryId).filter((id) => id > 0))];

  const [articles, setArticles] = useState<InventoryArticle[]>(
    inventory.articles,
  );
  const [inventoryName, setInventoryName] = useState(inventory.name ?? "");
  const [editingName, setEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [scanBuffer, setScanBuffer] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{ type: "success" | "error"; message: string; key: number } | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackKeyRef = useRef(0);
  const [savingIds, setSavingIds] = useState<Set<number>>(new Set());
  const [resumenOpen, setResumenOpen] = useState(false);
  const { data: currentEmployee } = useCurrentEmployee();
  const canConfirm = currentEmployee?.role === "ADMIN" || currentEmployee?.role === "MANAGER";

  // Manual save state
  const [isDirty, setIsDirty] = useState(false);
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [reminderVisible, setReminderVisible] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reminderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Last scanned highlight + scan history
  const [lastScannedId, setLastScannedId] = useState<number | null>(null);
  const [scanHistory, setScanHistory] = useState<InventoryArticle[]>([]);
  const [historialOpen, setHistorialOpen] = useState(false);

  function recordScan(article: InventoryArticle) {
    setLastScannedId(article.varianteId);
    setScanHistory((prev) => [article, ...prev].slice(0, 10));
  }

  const showFeedback = useCallback((type: "success" | "error", message: string) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackKeyRef.current += 1;
    setScanFeedback({ type, message, key: feedbackKeyRef.current });
    if (type === "error") {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = "square";
        osc.frequency.setValueAtTime(320, ctx.currentTime);
        osc.frequency.setValueAtTime(200, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
        osc.start();
        osc.stop(ctx.currentTime + 0.28);
        osc.onended = () => void ctx.close();
      } catch {
        // AudioContext not available
      }
    }
    const duration = type === "success" ? 1400 : 2800;
    feedbackTimerRef.current = setTimeout(() => setScanFeedback(null), duration);
  }, []);

  // Warmup state
  const [warmupStatus, setWarmupStatus] = useState<WarmupStatus | null>(null);
  const [warmupCount, setWarmupCount] = useState(0);
  const warmupDoneRef = useRef(false);
  const warmupBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  // On-demand barcode cache: barcode → InventoryArticle
  const articleCache = useRef<Map<string, InventoryArticle>>(new Map());
  // Guard: which productoIds have had their siblings prefetched
  const prefetchedTemplates = useRef<Set<number>>(new Set());

  // ── Scan queue — prevents lost scans and stale-closure issues ───────────────
  // articlesRef mirrors articles state; updated synchronously before setArticles
  // so queue items always read the latest list without relying on React closures.
  const articlesRef = useRef<InventoryArticle[]>(inventory.articles);
  const scanQueue = useRef<string[]>([]);
  const isProcessingQueue = useRef(false);

  const hiddenInputRef = useRef<HTMLInputElement>(null);

  // ── Warmup: populate articleCache from selected categories ──────────────────
  useEffect(() => {
    if (warmupDoneRef.current || effectiveWarmupCategories.length === 0) return;
    warmupDoneRef.current = true;

    setWarmupStatus("loading");

    fetch(
      `/api/inventario/category-warmup?categoryIds=${effectiveWarmupCategories.join(",")}&warehouseId=${inventory.warehouseId}`,
    )
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error("warmup fetch failed")),
      )
      .then((items: InventoryArticle[]) => {
        let loaded = 0;
        for (const item of items) {
          if (item.barcode && !articleCache.current.has(item.barcode)) {
            articleCache.current.set(item.barcode, item);
            loaded++;
          }
          // Mark template as prefetched — no need to re-fetch siblings
          if (item.productoId) {
            prefetchedTemplates.current.add(item.productoId);
          }
          // Inyectar barcode → templateId en React Query (Tier B lookup).
          // Si el usuario escanea el mismo código en Existencias, useBarcodeLookup
          // encuentra el resultado en caché sin round-trip al servidor.
          // colorAttributeValueId y sizeAttributeValueId no están disponibles en
          // el warmup de inventario; Existencias los ignora cuando vienen null.
          if (item.barcode && item.productoId) {
            queryClient.setQueryData<BarcodeLookupResult>(
              queryKeys.barcode(item.barcode),
              {
                variantId: item.varianteId,
                templateId: item.productoId,
                colorAttributeValueId: null,
                sizeAttributeValueId: null,
              },
            );
          }
        }
        setWarmupCount(loaded);
        setWarmupStatus("done");

        // Hide banner after 4s
        warmupBannerTimerRef.current = setTimeout(
          () => setWarmupStatus(null),
          4000,
        );
      })
      .catch(() => {
        setWarmupStatus("error");
        // Hide error banner after 6s
        warmupBannerTimerRef.current = setTimeout(
          () => setWarmupStatus(null),
          6000,
        );
      });

    return () => {
      if (warmupBannerTimerRef.current)
        clearTimeout(warmupBannerTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Show "Recuerde guardar" reminder after 5 min of unsaved changes
  useEffect(() => {
    if (isDirty) {
      reminderTimerRef.current = setTimeout(
        () => setReminderVisible(true),
        5 * 60 * 1000,
      );
    } else {
      if (reminderTimerRef.current) clearTimeout(reminderTimerRef.current);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReminderVisible(false); // reset reminder when no longer dirty
    }
    return () => {
      if (reminderTimerRef.current) clearTimeout(reminderTimerRef.current);
    };
  }, [isDirty]);

  // Refocus hidden input only when no real input is focused
  useEffect(() => {
    function refocus() {
      // Don't steal focus if user is selecting text
      if (window.getSelection()?.type === "Range") return;
      const active = document.activeElement;
      const isRealInput =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement;
      if (active !== hiddenInputRef.current && !showManual && !isRealInput) {
        hiddenInputRef.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("click", refocus);
    if (!showManual) {
      hiddenInputRef.current?.focus({ preventScroll: true });
    }
    return () => document.removeEventListener("click", refocus);
  }, [showManual]);

  const handleManualSave = useCallback(async () => {
    setIsSavingAll(true);
    try {
      const res = await fetch(`/api/inventario/${invId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articles: articlesRef.current }),
      });
      if (!res.ok) throw new Error(`Error al guardar (${res.status})`);
      setIsDirty(false);
      setSavedAt(new Date());
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSavedAt(null), 2500);
    } catch (err) {
      alert(`No se pudo guardar: ${err instanceof Error ? err.message : "error desconocido"}`);
    } finally {
      setIsSavingAll(false);
    }
  }, [invId]);

  async function handleSaveName() {
    setSavingName(true);
    try {
      await fetch(`/api/inventario/${invId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: inventoryName.trim() || null }),
      });
    } finally {
      setSavingName(false);
      setEditingName(false);
    }
  }

  // ── Core scan processor ────────────────────────────────────────────────────
  // Uses articlesRef (not articles closure) to always work on fresh state.
  const processOneScan = useCallback(
    async (code: string) => {
      const trimmed = code.trim();
      if (!trimmed) return;

      const current = articlesRef.current;

      // Helper: add-or-increment by varianteId, always move to top
      function addOrIncrement(list: InventoryArticle[], article: InventoryArticle): InventoryArticle[] {
        const dupe = list.find((a) => a.varianteId === article.varianteId);
        if (dupe) {
          return [{ ...dupe, qty: dupe.qty + 1 }, ...list.filter((a) => a.varianteId !== dupe.varianteId)];
        }
        return [{ ...article, qty: article.qty }, ...list];
      }

      // Already in list by barcode → increment qty and move to top
      const existing = current.find((a) => a.barcode === trimmed);
      if (existing) {
        const updated = [
          { ...existing, qty: existing.qty + 1 },
          ...current.filter((a) => a.varianteId !== existing.varianteId),
        ];
        articlesRef.current = updated;
        setArticles(updated);
        recordScan({ ...existing, qty: existing.qty + 1 });
        showFeedback("success", existing.name);
        setIsDirty(true);
        return;
      }

      // Cache hit → add-or-increment (same varianteId may already be in list via different barcode)
      const cached = articleCache.current.get(trimmed);
      if (cached) {
        const updated = addOrIncrement(current, { ...cached, qty: 1 });
        articlesRef.current = updated;
        setArticles(updated);
        recordScan(updated[0]);
        showFeedback("success", cached.name);
        setIsDirty(true);
        return;
      }

      // Fetch from API (cache miss)
      setScanning(true);
      try {
        const res = await fetch(
          `/api/inventario/barcode?code=${encodeURIComponent(trimmed)}&warehouseId=${inventory.warehouseId}`,
        );
        if (!res.ok) {
          showFeedback("error", `No encontrado · ${trimmed}`);
          return;
        }
        const article = (await res.json()) as InventoryArticle;
        articleCache.current.set(trimmed, article);

        // Read articlesRef again — another queue item may have modified it during the fetch
        const fresh = articlesRef.current;
        const updated = addOrIncrement(fresh, { ...article, qty: 1 });
        articlesRef.current = updated;
        setArticles(updated);
        recordScan(updated[0]);
        showFeedback("success", article.name);
        setIsDirty(true);

        // Background prefetch siblings of this template
        if (
          article.productoId &&
          !prefetchedTemplates.current.has(article.productoId)
        ) {
          prefetchedTemplates.current.add(article.productoId);
          void fetch(
            `/api/inventario/variants?productoId=${article.productoId}&warehouseId=${inventory.warehouseId}`,
          )
            .then((r) => (r.ok ? r.json() : null))
            .then((siblings: InventoryArticle[] | null) => {
              if (!siblings) return;
              for (const sibling of siblings) {
                if (
                  sibling.barcode &&
                  !articleCache.current.has(sibling.barcode)
                ) {
                  articleCache.current.set(sibling.barcode, sibling);
                }
              }
            });
        }
      } finally {
        setScanning(false);
      }
    },
    [inventory.warehouseId, showFeedback],
  );

  // ── Queue drain — sequential, never loses a scan ───────────────────────────
  const drainQueue = useCallback(async () => {
    if (isProcessingQueue.current) return;
    isProcessingQueue.current = true;
    try {
      while (scanQueue.current.length > 0) {
        const code = scanQueue.current.shift()!;
        await processOneScan(code);
      }
    } finally {
      isProcessingQueue.current = false;
    }
  }, [processOneScan]);

  function enqueueScan(code: string) {
    if (warmupStatus === "loading") return;
    scanQueue.current.push(code);
    void drainQueue();
  }

  function handleHiddenKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (warmupStatus === "loading") {
      setScanBuffer("");
      return;
    }
    if (e.key === "Enter") {
      const code = scanBuffer.trim();
      setScanBuffer("");
      if (code) enqueueScan(code);
    } else if (e.key.length === 1) {
      setScanBuffer((prev) => prev + e.key);
    }
  }

  async function handleAddVariant(varianteId: number) {
    setShowManual(false);

    const current = articlesRef.current;
    const existing = current.find((a) => a.varianteId === varianteId);
    if (existing) {
      const incremented = { ...existing, qty: existing.qty + 1 };
      const updated = [
        incremented,
        ...current.filter((a) => a.varianteId !== varianteId),
      ];
      articlesRef.current = updated;
      setArticles(updated);
      recordScan(incremented);
      showFeedback("success", existing.name);
      setIsDirty(true);
      return;
    }

    setScanning(true);
    try {
      const res = await fetch(
        `/api/inventario/barcode?varianteId=${varianteId}&warehouseId=${inventory.warehouseId}`,
      );
      if (!res.ok) {
        showFeedback("error", "Producto no encontrado");
        return;
      }
      const article = (await res.json()) as InventoryArticle;
      if (article.barcode) {
        articleCache.current.set(article.barcode, article);
      }
      const fresh = articlesRef.current;
      const updated = [article, ...fresh];
      articlesRef.current = updated;
      setArticles(updated);
      recordScan(article);
      showFeedback("success", article.name);
      setIsDirty(true);

      if (
        article.productoId &&
        !prefetchedTemplates.current.has(article.productoId)
      ) {
        prefetchedTemplates.current.add(article.productoId);
        void fetch(
          `/api/inventario/variants?productoId=${article.productoId}&warehouseId=${inventory.warehouseId}`,
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((siblings: InventoryArticle[] | null) => {
            if (!siblings) return;
            for (const sibling of siblings) {
              if (
                sibling.barcode &&
                !articleCache.current.has(sibling.barcode)
              ) {
                articleCache.current.set(sibling.barcode, sibling);
              }
            }
          });
      }
    } finally {
      setScanning(false);
    }
  }

  async function saveArticle(
    updated: InventoryArticle,
    original: InventoryArticle,
  ) {
    const next = articlesRef.current.map((a) =>
      a.varianteId === updated.varianteId ? updated : a,
    );
    articlesRef.current = next;
    setArticles(next);
    setIsDirty(true);
    setSavingIds((prev) => new Set(prev).add(updated.varianteId));
    try {
      if (
        updated.salePrice !== original.salePrice ||
        updated.cost !== original.cost
      ) {
        await fetch("/api/inventario/product-update", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            varianteId: updated.varianteId,
            salePrice: updated.salePrice,
            cost: updated.cost,
          }),
        });
      }
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(updated.varianteId);
        return next;
      });
    }
  }

  function removeArticle(varianteId: number) {
    const updated = articlesRef.current.filter(
      (a) => a.varianteId !== varianteId,
    );
    articlesRef.current = updated;
    setArticles(updated);
    setIsDirty(true);
  }

  function handleQtyChange(varianteId: number, qty: number) {
    const next = articlesRef.current.map((a) =>
      a.varianteId === varianteId ? { ...a, qty } : a,
    );
    articlesRef.current = next;
    setArticles(next);
    setIsDirty(true);
  }

  const isReadonly = inventory.status === "CONFIRMADO";
  const canEdit = inventory.status === "BORRADOR";

  const filteredArticles = searchQuery.trim()
    ? (() => {
        const q = searchQuery.trim().toLowerCase();
        return articles.filter((a) =>
          [a.name, a.barcode, a.defaultCode, a.brand, a.size, a.color]
            .some((v) => v?.toLowerCase().includes(q)),
        );
      })()
    : articles;

  return (
    <div className={css.div5}>
      {/* Sticky header */}
      <div
        className={css.div6}
      >
        <div
          className={css.div7}
        >
          <button
            onClick={() => router.push("/inventario")}
            aria-label="Volver a inventarios"
            className={css.button1}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLElement).style.color = "var(--cs-texto)")
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLElement).style.color = "var(--cs-texto-atenuado)")
            }
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div
              className={css.div8}
            >
              {inventory.warehouseName}
            </div>
            {/* Nombre editable */}
            {editingName ? (
              <div className={css.div9}>
                <input
                  ref={nameInputRef}
                  value={inventoryName}
                  onChange={(e) => setInventoryName(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleSaveName();
                    if (e.key === "Escape") { setInventoryName(inventory.name ?? ""); setEditingName(false); }
                  }}
                  onBlur={() => void handleSaveName()}
                  disabled={savingName}
                  placeholder="Nombre del inventario…"
                  autoFocus
                  className={css.input1}
                />
              </div>
            ) : (
              <div
                onClick={() => { if (!isReadonly) setEditingName(true); }}
                className={css.div10} style={{ color: inventoryName ? "var(--cs-texto-secundario)" : "var(--cs-texto-atenuado)", cursor: isReadonly ? "default" : "text", fontStyle: inventoryName ? "normal" : "italic" }}
              >
                {inventoryName || (isReadonly ? "" : "Agregar nombre…")}
              </div>
            )}
            <div className={css.div11}>
              {inventory.countDate && (
                <span>
                  Conteo: {inventory.countDate.split("-").reverse().join("/")}
                </span>
              )}
              {inventory.accountingDate && (
                <span className={css.span1}>
                  · Contable:{" "}
                  {inventory.accountingDate.split("-").reverse().join("/")}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Search filter */}
        <div className={css.div12}>
          <TextInput
            placeholder="Filtrar escaneados..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.currentTarget.value)}
            leftSection={<Search size={13} color="var(--cs-texto-atenuado)" />}
            rightSection={
              searchQuery ? (
                <button
                  onClick={() => setSearchQuery("")}
                  className={css.button2}
                >
                  <X size={12} />
                </button>
              ) : null
            }
            size="xs"
            styles={{
              input: {
                background: "var(--mantine-color-dark-7)",
                border: "1px solid var(--mantine-color-dark-4)",
                fontSize: "var(--cs-tam-texto-chico)",
              },
            }}
          />
          {searchQuery.trim() && (
            <div
              className={css.div13}
            >
              {filteredArticles.length} de {articles.length}
            </div>
          )}
        </div>

        {canEdit && (
          <Group gap={8}>
            {/* Save reminder — shown after 5 min of unsaved changes */}
            {reminderVisible && (
              <span
                className={css.span2}
              >
                Recuerde guardar
              </span>
            )}

            {/* Save feedback */}
            {savedAt && !isDirty && (
              <div className={css.div14}>
                <div
                  className={css.div15}
                />
                <span className={css.span3}>
                  Guardado
                </span>
              </div>
            )}

            {/* Manual save button */}
            <Button
              size="xs"
              variant={isDirty ? "filled" : "subtle"}
              color={isDirty ? "amber" : "gray"}
              loading={isSavingAll}
              disabled={!isDirty || isSavingAll}
              onClick={() => void handleManualSave()}
            >
              Guardar
            </Button>

            {scanning && <Loader size={14} color="amber" />}
            <Badge
              color="green"
              variant="dot"
              size="sm"
              className={css.badge1}
            >
              Scanner activo
            </Badge>
            <Button
              size="xs"
              variant="subtle"
              color="gray"
              leftSection={<History size={13} />}
              onClick={() => setHistorialOpen(true)}
              disabled={scanHistory.length === 0}
            >
              Historial{scanHistory.length > 0 ? ` · ${scanHistory.length}` : ""}
            </Button>
            <Tooltip
              label={
                warmupStatus === "loading"
                  ? "Esperá a que termine la carga de caché"
                  : "Ingresar código manualmente"
              }
              withArrow
            >
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                leftSection={<Plus size={13} />}
                onClick={() => setShowManual(true)}
                disabled={warmupStatus === "loading"}
              >
                Manual
              </Button>
            </Tooltip>
          </Group>
        )}

        {isReadonly && (
          <Group gap="md">
            <LlevarACeroSwitch value={inventory.zeroUncounted} readOnly />
            <Button
              size="xs"
              variant="subtle"
              color="amber"
              rightSection={<ArrowRight size={13} />}
              onClick={() => setResumenOpen(true)}
            >
              Ver Resumen
            </Button>
          </Group>
        )}

        {/* Scan feedback pill — centered below header */}
        {scanFeedback && (
          <div
            className={css.div16}
          >
            <ScanFeedbackPill
              type={scanFeedback.type}
              message={scanFeedback.message}
              animKey={scanFeedback.key}
            />
          </div>
        )}
      </div>

      {/* Warmup banner */}
      {warmupStatus !== null && (
        <WarmupBanner status={warmupStatus} count={warmupCount} />
      )}

      {/* Hidden barcode input */}
      {canEdit && (
        <input
          ref={hiddenInputRef}
          value={scanBuffer}
          onKeyDown={handleHiddenKeyDown}
          onChange={() => {}}
          className={css.input2}
          aria-hidden="true"
          tabIndex={-1}
        />
      )}

      {/* Scan history modal */}
      <ScanHistoryModal
        opened={historialOpen}
        onClose={() => setHistorialOpen(false)}
        history={scanHistory}
      />

      {/* Manual search modal */}
      <VariantSearchModal
        opened={showManual}
        warehouseId={inventory.warehouseId}
        existingVarianteIds={new Set(articles.map((a) => a.varianteId))}
        onSelectVariant={(varianteId) => void handleAddVariant(varianteId)}
        onSubmitBarcode={(code) => {
          setShowManual(false);
          enqueueScan(code);
        }}
        onClose={() => setShowManual(false)}
      />

      {/* Sticky bottom action bar */}
      {inventory.status === "BORRADOR" && (
        <div
          className={css.div17}
        >
          <Tooltip
            label={
              !canConfirm
                ? "Sin permisos para confirmar"
                : articles.length === 0
                  ? "Agregá al menos un artículo para confirmar"
                  : undefined
            }
            withArrow
            disabled={canConfirm && articles.length > 0}
          >
            <Button
              leftSection={<Check size={14} />}
              color="amber"
              size="sm"
              disabled={!canConfirm || articles.length === 0}
              onClick={() => setResumenOpen(true)}
            >
              Confirmar Inventario
            </Button>
          </Tooltip>
        </div>
      )}

      {/* Articles table */}
      <div className={css.div18}>
        {articles.length === 0 ? (
          <div
            className={css.div19}
          >
            <ScanBarcode size={32} className={css.scanBarcode1} />
            <div>Escaneá un código de barras para comenzar</div>
            <div className={css.div20}>
              o usá el botón &quot;Manual&quot; para ingresar uno a mano
            </div>
          </div>
        ) : filteredArticles.length === 0 ? (
          <div
            className={css.div19}
          >
            <Search size={28} className={css.scanBarcode1} />
            <div>Sin resultados para &quot;{searchQuery.trim()}&quot;</div>
          </div>
        ) : (
          <div className={css.div21}>
            <table
              className={css.table1}
            >
              <thead>
                <tr className={css.tr1}>
                  {[
                    { label: "Código", w: 120 },
                    { label: "Descripción", w: undefined },
                    { label: "Marca", w: 110 },
                    { label: "Talle", w: 70 },
                    { label: "Color", w: 90 },
                    { label: "Precio Venta", w: 130 },
                    { label: "Costo", w: 120 },
                    { label: "Últ. Compra", w: 120 },
                    { label: "En Mano", w: 80 },
                    { label: "Contado", w: 140 },
                    { label: "", w: 64 },
                  ].map(({ label, w }) => (
                    <th
                      key={label || "acc"}
                      className={css.th1} style={{ width: w }}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredArticles.map((a) => (
                  <ArticleRow
                    key={a.varianteId}
                    article={a}
                    readonly={isReadonly}
                    isSaving={savingIds.has(a.varianteId)}
                    isLastScanned={lastScannedId === a.varianteId}
                    onSave={saveArticle}
                    onQtyChange={handleQtyChange}
                    onRemove={removeArticle}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Resumen modal */}
      <ResumenModal
        opened={resumenOpen}
        onClose={() => setResumenOpen(false)}
        inventory={inventory}
        articles={articles}
      />
    </div>
  );
}

// ── ScanFeedbackPill ──────────────────────────────────────────────────────────

function ScanFeedbackPill({
  type,
  message,
  animKey,
}: {
  type: "success" | "error";
  message: string;
  animKey: number;
}) {
  const isSuccess = type === "success";
  const duration = isSuccess ? 1.4 : 2.8;

  return (
    <>
      <style>{`
        @keyframes scanPill {
          0%   { opacity: 0; translate: 0 -80px; }
          18%  { opacity: 1; translate: 0 0;     }
          80%  { opacity: 1; translate: 0 0;     }
          100% { opacity: 0; translate: 0 -12px; }
        }
      `}</style>
      <div
        key={animKey}
        className={css.div22} style={{ background: isSuccess
            ? "color-mix(in srgb, var(--mantine-color-green-9) 96%, transparent)"
            : "color-mix(in srgb, var(--mantine-color-red-9) 96%, transparent)", border: `1px solid ${isSuccess
            ? "color-mix(in srgb, var(--mantine-color-green-5) 40%, transparent)"
            : "color-mix(in srgb, var(--mantine-color-red-5) 40%, transparent)"}`, boxShadow: isSuccess
            ? "0 4px 20px color-mix(in srgb, var(--cs-exito) 18%, transparent), 0 1px 4px rgba(0,0,0,0.3)"
            : "0 4px 20px color-mix(in srgb, var(--cs-error) 22%, transparent), 0 1px 4px rgba(0,0,0,0.3)", color: isSuccess
            ? "var(--mantine-color-green-3)"
            : "var(--mantine-color-red-3)", animation: `scanPill ${duration}s cubic-bezier(0.22, 1, 0.36, 1) forwards` }}
      >
        {isSuccess ? (
          <CheckCircle2 size={13} className={css.checkCircle21} />
        ) : (
          <AlertCircle size={13} className={css.checkCircle21} />
        )}
        <span
          className={css.span4}
        >
          {message}
        </span>
      </div>
    </>
  );
}

// ── VariantSearchModal ────────────────────────────────────────────────────────

function VariantSearchModal({
  opened,
  warehouseId,
  existingVarianteIds,
  onSelectVariant,
  onSubmitBarcode,
  onClose,
}: {
  opened: boolean;
  warehouseId: number;
  existingVarianteIds: Set<number>;
  onSelectVariant: (varianteId: number) => void;
  onSubmitBarcode: (code: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<VariantSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const combobox = useCombobox({
    onDropdownClose: () => combobox.resetSelectedOption(),
  });

  useEffect(() => {
    if (!opened) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery("");
     
    setResults([]);
    combobox.closeDropdown();
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim() || query.trim().length < 2) {
      setResults([]); // eslint-disable-line react-hooks/set-state-in-effect
      combobox.closeDropdown();
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/inventario/variant-search?q=${encodeURIComponent(query.trim())}&warehouseId=${warehouseId}`,
        );
        if (res.ok) {
          const data = (await res.json()) as VariantSearchResult[];
          setResults(data);
          if (data.length > 0) combobox.openDropdown();
          else combobox.closeDropdown();
        }
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, warehouseId]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleSelect(varianteId: number) {
    combobox.closeDropdown();
    setQuery("");
    setResults([]);
    onSelectVariant(varianteId);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && query.trim() && !combobox.dropdownOpened) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const code = query.trim();
      setQuery("");
      setResults([]);
      onSubmitBarcode(code);
    }
    if (e.key === "Tab" && combobox.dropdownOpened) {
      e.preventDefault();
      combobox.selectNextOption();
    }
  }

  const noResults =
    !loading && query.trim().length >= 2 && results.length === 0;

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      zIndex={300}
      title={
        <Group gap={10} align="center">
          <div
            className={css.div23}
          >
            <ScanBarcode size={16} color="var(--mantine-color-amber-4)" />
          </div>
          <Text
            fw={700}
            size="md"
            className={css.text1}
          >
            Buscar Artículo
          </Text>
        </Group>
      }
      size="md"
      overlayProps={{ blur: 2, backgroundOpacity: 0.45 }}
      styles={{ inner: { alignItems: "flex-start", paddingTop: 60 } }}
    >
      <Text size="xs" c="dimmed" mb="sm">
        Buscá por descripción, referencia o talle.
      </Text>

      <Combobox
        store={combobox}
        onOptionSubmit={(val) => handleSelect(parseInt(val))}
        zIndex={500}
      >
        <Combobox.Target>
          <TextInput
            ref={inputRef}
            placeholder="Ej: remera azul, XL, 7790001234567…"
            value={query}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              combobox.updateSelectedOptionIndex();
            }}
            onKeyDown={handleKeyDown}
            rightSection={loading ? <Loader size={14} color="amber" /> : null}
            autoComplete="off"
          />
        </Combobox.Target>

        <Combobox.Dropdown hidden={results.length === 0}>
          <Combobox.Options>
            <ScrollArea.Autosize mah={320} type="scroll">
              {results.map((r) => {
                const alreadyInList = existingVarianteIds.has(r.varianteId);
                const meta = [r.defaultCode, r.barcode]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <Combobox.Option
                    key={r.varianteId}
                    value={String(r.varianteId)}
                  >
                    <Group justify="space-between" wrap="nowrap" gap="xs">
                      <div className={css.div24}>
                        <Text
                          size="sm"
                          fw={500}
                          className={css.text2}
                        >
                          {r.name}
                        </Text>
                        {meta && (
                          <Text
                            size="xs"
                            c="dimmed"
                            className={css.text3}
                          >
                            {meta}
                          </Text>
                        )}
                      </div>
                      <Group gap={4} className={css.checkCircle21}>
                        {r.qtyOnHand > 0 && (
                          <Badge
                            size="xs"
                            variant="light"
                            color="blue"
                            radius="sm"
                          >
                            Stock: {r.qtyOnHand}
                          </Badge>
                        )}
                        {alreadyInList && (
                          <Badge
                            size="xs"
                            variant="light"
                            color="amber"
                            radius="sm"
                          >
                            En lista
                          </Badge>
                        )}
                      </Group>
                    </Group>
                  </Combobox.Option>
                );
              })}
            </ScrollArea.Autosize>
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>

      {noResults && (
        <Text size="xs" c="dimmed" mt="xs" className={css.text4}>
          Sin resultados para &quot;{query.trim()}&quot;
        </Text>
      )}

      <Group
        justify="flex-end"
        pt="sm"
        mt="md"
        className={css.group1}
      >
        <Button size="sm" variant="subtle" color="gray" onClick={onClose}>
          Cancelar
        </Button>
      </Group>
    </Modal>
  );
}

// ── ArticleRow ────────────────────────────────────────────────────────────────

interface ArticleRowProps {
  article: InventoryArticle;
  readonly: boolean;
  isSaving: boolean;
  isLastScanned: boolean;
  onSave: (
    updated: InventoryArticle,
    original: InventoryArticle,
  ) => Promise<void>;
  onQtyChange: (varianteId: number, qty: number) => void;
  onRemove: (varianteId: number) => void;
}

function ArticleRow({
  article,
  readonly,
  isSaving,
  isLastScanned,
  onSave,
  onQtyChange,
  onRemove,
}: ArticleRowProps) {
  const [local, setLocal] = useState<InventoryArticle>(article);
  const [editingPrice, setEditingPrice] = useState(false);
  const [editingCost, setEditingCost] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocal(article); // sync local form state when article prop updates from parent
  }, [article]);

  const isDirty =
    local.salePrice !== article.salePrice ||
    local.cost !== article.cost ||
    local.lastPurchaseDate !== article.lastPurchaseDate;

  function setField<K extends keyof InventoryArticle>(
    field: K,
    value: InventoryArticle[K],
  ) {
    setLocal((prev) => ({ ...prev, [field]: value }));
  }

  function handleCancel() {
    setLocal(article);
    setEditingPrice(false);
    setEditingCost(false);
  }

  async function handleSave() {
    await onSave(local, article);
    setEditingPrice(false);
    setEditingCost(false);
  }

  return (
    <tr
      className={css.tr1} style={{ background: isLastScanned
          ? "color-mix(in srgb, var(--mantine-color-amber-4) 18%, transparent)"
          : isDirty
            ? "color-mix(in srgb, var(--mantine-color-amber-4) 4%, transparent)"
            : undefined, boxShadow: isLastScanned
          ? "inset 4px 0 0 var(--mantine-color-amber-4), 0 0 16px color-mix(in srgb, var(--mantine-color-amber-4) 25%, transparent)"
          : undefined }}
    >
      {/* Código */}
      <td
        className={css.td1}
      >
        {article.barcode}
      </td>

      {/* Descripción */}
      <td className={css.td2}>
        {article.name}
      </td>

      {/* Marca */}
      <td className={css.td3}>
        {article.brand ?? "-"}
      </td>

      {/* Talle */}
      <td className={css.td3}>
        {article.size ?? "-"}
      </td>

      {/* Color */}
      <td className={css.td3}>
        {article.color ?? "-"}
      </td>

      {/* Precio Venta */}
      <td className={css.td4}>
        {readonly ? (
          <span
            className={css.span5}
          >
            {formatCurrency(local.salePrice)}
          </span>
        ) : editingPrice ? (
          <NumberInput
            value={local.salePrice}
            onChange={(v) =>
              setField("salePrice", typeof v === "number" ? v : 0)
            }
            onBlur={() => setEditingPrice(false)}
            size="xs"
            w={110}
            decimalScale={2}
            min={0}
            autoFocus
            hideControls
            styles={{ input: { fontFamily: "var(--cs-numeros-fuente)" } }}
          />
        ) : (
          <div
            onClick={() => setEditingPrice(true)}
            className={css.div25}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLElement).style.borderColor =
                "var(--cs-borde)")
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLElement).style.borderColor =
                "transparent")
            }
          >
            {formatCurrency(local.salePrice)}
          </div>
        )}
      </td>

      {/* Costo */}
      <td className={css.td4}>
        {readonly ? (
          <span
            className={css.span5}
          >
            {formatCurrency(local.cost)}
          </span>
        ) : editingCost ? (
          <NumberInput
            value={local.cost}
            onChange={(v) => setField("cost", typeof v === "number" ? v : 0)}
            onBlur={() => setEditingCost(false)}
            size="xs"
            w={100}
            decimalScale={2}
            min={0}
            autoFocus
            hideControls
            styles={{ input: { fontFamily: "var(--cs-numeros-fuente)" } }}
          />
        ) : (
          <div
            onClick={() => setEditingCost(true)}
            className={css.div25}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLElement).style.borderColor =
                "var(--cs-borde)")
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLElement).style.borderColor =
                "transparent")
            }
          >
            {formatCurrency(local.cost)}
          </div>
        )}
      </td>

      {/* Últ. Compra */}
      <td className={css.td4}>
        {readonly ? (
          <span
            className={css.span6}
          >
            {formatDate(local.lastPurchaseDate)}
          </span>
        ) : (
          <DateInput
            value={
              local.lastPurchaseDate
                ? new Date(local.lastPurchaseDate.slice(0, 10) + "T12:00:00")
                : null
            }
            onChange={(d) =>
              setField("lastPurchaseDate", d ? d.toISOString().slice(0, 10) : null)
            }
            locale="es"
            clearable
            size="xs"
            w={130}
            styles={{ input: { color: "var(--cs-texto-atenuado)", fontSize: "calc(var(--cs-tam-texto) - 1px)" } }}
          />
        )}
      </td>

      {/* En Mano */}
      <td className={css.td5}>
        <span
          className={css.span7} style={{ color:
              local.qty === local.qtyOnHand
                ? "var(--mantine-color-green-5)"
                : "var(--mantine-color-red-5)" }}
        >
          {article.qtyOnHand}
        </span>
      </td>

      {/* Cantidad */}
      <td className={css.td4}>
        {readonly ? (
          <span
            className={css.span8}
          >
            {local.qty}
          </span>
        ) : (
          <div className={css.div14}>
            <ActionIcon
              size="xs"
              variant="subtle"
              color="gray"
              onClick={() => {
                const next = Math.max(0, local.qty - 1);
                setField("qty", next);
                void onQtyChange(article.varianteId, next);
              }}
            >
              <Minus size={11} />
            </ActionIcon>
            <NumberInput
              value={local.qty}
              onChange={(v) => {
                const next =
                  typeof v === "number" ? Math.max(0, Math.round(v)) : 0;
                setField("qty", next);
              }}
              onBlur={() => {
                if (local.qty !== article.qty)
                  void onQtyChange(article.varianteId, local.qty);
              }}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => {
                if (e.key === "Backspace" || e.key === "Delete") {
                  const el = e.currentTarget;
                  setTimeout(() => el.select(), 0);
                }
              }}
              size="xs"
              w={60}
              decimalScale={0}
              min={0}
              hideControls
              styles={{
                input: {
                  fontFamily: "var(--cs-numeros-fuente)",
                  color: "var(--mantine-color-amber-4)",
                  fontWeight: 700,
                  fontSize: "var(--cs-tam-titulo-seccion)",
                  textAlign: "center",
                },
              }}
            />
            <ActionIcon
              size="xs"
              variant="subtle"
              color="gray"
              onClick={() => {
                const next = local.qty + 1;
                setField("qty", next);
                void onQtyChange(article.varianteId, next);
              }}
            >
              <Plus size={11} />
            </ActionIcon>
          </div>
        )}
      </td>

      {/* Acciones */}
      <td className={css.td6}>
        <div className={css.div14}>
          {!readonly && isDirty && (
            <>
              {isSaving ? (
                <Loader size={12} color="amber" />
              ) : (
                <Tooltip label="Guardar cambios" withArrow>
                  <ActionIcon
                    size="xs"
                    variant="filled"
                    color="amber"
                    onClick={() => void handleSave()}
                  >
                    <Check size={11} />
                  </ActionIcon>
                </Tooltip>
              )}
              <Tooltip label="Cancelar cambios" withArrow>
                <ActionIcon
                  size="xs"
                  variant="subtle"
                  color="gray"
                  onClick={handleCancel}
                  disabled={isSaving}
                >
                  <X size={11} />
                </ActionIcon>
              </Tooltip>
            </>
          )}
          {!readonly && !isDirty && (
            <Tooltip label="Eliminar" withArrow>
              <ActionIcon
                size="xs"
                variant="subtle"
                color="red"
                onClick={() => onRemove(article.varianteId)}
              >
                <Trash2 size={12} />
              </ActionIcon>
            </Tooltip>
          )}
        </div>
      </td>
    </tr>
  );
}

// ── ScanHistoryModal ──────────────────────────────────────────────────────────

function ScanHistoryModal({
  opened,
  onClose,
  history,
}: {
  opened: boolean;
  onClose: () => void;
  history: InventoryArticle[];
}) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      zIndex={300}
      size="lg"
      title={
        <Group gap={10} align="center">
          <div
            className={css.div23}
          >
            <History size={16} color="var(--mantine-color-amber-4)" />
          </div>
          <Text fw={700} size="md" className={css.text1}>
            Últimos escaneos
          </Text>
        </Group>
      }
      overlayProps={{ blur: 2, backgroundOpacity: 0.45 }}
    >
      {history.length === 0 ? (
        <Text size="sm" c="dimmed" ta="center" py="xl">
          Todavía no se escaneó ningún artículo.
        </Text>
      ) : (
        <div className={css.div21}>
          <table
            className={css.table1}
          >
            <thead>
              <tr className={css.tr1}>
                {["#", "Código", "Descripción", "Marca", "Color", "Talle"].map(
                  (label) => (
                    <th
                      key={label}
                      className={css.th2}
                    >
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {history.map((a, i) => (
                <tr
                  key={i}
                  className={css.tr1} style={{ background: i === 0 ? "color-mix(in srgb, var(--mantine-color-amber-4) 18%, transparent)" : undefined, boxShadow:
                      i === 0
                        ? "inset 4px 0 0 var(--mantine-color-amber-4)"
                        : undefined }}
                >
                  <td
                    className={css.td7}
                  >
                    {i + 1}
                  </td>
                  <td
                    className={css.td8}
                  >
                    {a.barcode}
                  </td>
                  <td className={css.td9}>
                    {a.name}
                  </td>
                  <td
                    className={css.td10}
                  >
                    {a.brand ?? "-"}
                  </td>
                  <td
                    className={css.td10}
                  >
                    {a.color ?? "-"}
                  </td>
                  <td
                    className={css.td10}
                  >
                    {a.size ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Group
        justify="flex-end"
        pt="sm"
        mt="md"
        className={css.group1}
      >
        <Button size="sm" variant="subtle" color="gray" onClick={onClose}>
          Cerrar
        </Button>
      </Group>
    </Modal>
  );
}
