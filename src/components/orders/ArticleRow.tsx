"use client";
import React, { useRef, useState, useEffect, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Combobox,
  useCombobox,
  ActionIcon,
  Badge,
  Button,
  Group,
  Loader,
  Modal,
  NumberInput,
  Stack,
  Text,
  TextInput,
  Tabs,
  Textarea,
  Tooltip,
} from "@mantine/core";
import {
  X,
  Plus,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  EyeOff,
  Eye,
  ArrowDownToLine,
  Copy,
} from "lucide-react";
import { SizePickerModal } from "@/components/orders/SizePickerModal";
import { CategoryCombobox } from "@/components/orders/CategoryCombobox";
import {
  ArticleAttributes,
  REQUIRED_ATTR_FAMILIES,
  OPTIONAL_PRELOADED_NAMES,
} from "@/components/orders/ArticleAttributes";
import { useProducts } from "@/hooks/useProducts";
import { useAllAttributes } from "@/hooks/useAllAttributes";
import { ColorProveedorCell } from "@/components/orders/ColorProveedorCell";
import { ColorBaseCell } from "@/components/orders/ColorBaseCell";
import { BarcodeTab } from "@/components/orders/BarcodeTab";
import { generateReferencia } from "@/lib/barcodes";
import type {
  Article,
  ArticleRow as ArticleRowType,
  Warehouse,
  ColorValue,
  SizeValue,
  SizeAttribute,
  OdooProduct,
  OdooProductLite,
  PrintColumn,
  ProductAttribute,
  ProductCategory,
  ProductImage,
} from "@/types";
import css from "./ArticleRow.module.css";

interface Props {
  article: Article;
  coef: number;
  allColors: ColorValue[];
  colorBaseOptions: string[];
  sizeAttributes: SizeAttribute[];
  colorAttributeId: number;
  sizeAttributeId: number;
  categories: ProductCategory[];
  invalidSizes?: string[];
  printColumns: PrintColumn[];
  onAddPrintColumn: () => void;
  onUpdatePrintColumnHeader: (id: string, header: string) => void;
  onRemovePrintColumn: (id: string) => void;
  getPrintValue: (rowId: string, columnId: string) => string;
  onUpdatePrintValue: (rowId: string, columnId: string, value: string) => void;
  selectedWarehouses: Warehouse[];
  onChange: (article: Article) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onOpenSizeModal?: () => void;
  missingRequiredKeys?: string[];
  isFirstMissingArticle?: boolean;
  orderId?: number;
  readOnly?: boolean;
  allowArticleActions?: boolean;
  readOnlyQuantities?: boolean;
}

const COLOR_COL = "__color__";
const DEFAULT_COLOR_W = 140;
const DEFAULT_SIZE_W = 52;
const PRINT_COL_W = 90;
const ADD_BTN_W = 32;

export function ArticleRow({
  article,
  coef,
  allColors,
  colorBaseOptions,
  sizeAttributes,
  colorAttributeId,
  sizeAttributeId,
  categories,
  invalidSizes = [],
  printColumns,
  onAddPrintColumn,
  onUpdatePrintColumnHeader,
  onRemovePrintColumn,
  getPrintValue,
  onUpdatePrintValue,
  selectedWarehouses,
  onChange,
  onRemove,
  onDuplicate,
  onOpenSizeModal,
  missingRequiredKeys = [],
  isFirstMissingArticle = false,
  orderId,
  readOnly = false,
  allowArticleActions = true,
  readOnlyQuantities = false,
}: Props) {
  const [debouncedNameQuery, setDebouncedNameQuery] = useState("");
  const [isFetchingDetail, setIsFetchingDetail] = useState(false);
  const [sizePickerOpen, setSizePickerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string | null>("quantities");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [uploadingColors, setUploadingColors] = useState<Set<string>>(
    new Set(),
  );
  const [focusedColor, setFocusedColor] = useState<string | null>(null);
  const [isCheckingCode, setIsCheckingCode] = useState(false);

  type PendingChange =
    | {
        type: "color";
        rowId: string;
        newColor: ColorValue | null;
        oldColorName: string;
      }
    | {
        type: "category";
        newCategory: ProductCategory;
        previousCategory: ProductCategory | null;
      };
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(
    null,
  );

  // Ref que siempre guarda la última categoría confirmada (no se borra al tipear)
  const lastConfirmedCategoryRef = useRef<ProductCategory | null>(
    article.category,
  );
  useEffect(() => {
    if (article.category) {
      lastConfirmedCategoryRef.current = article.category;
    }
  }, [article.category]);

  const nameTimerRef = useRef<ReturnType<typeof setTimeout>>(null);

  // Auto-switch to attributes tab when this is the first article with missing required attrs
  const didAutoSwitchRef = useRef(false);
  useEffect(() => {
    if (isFirstMissingArticle && missingRequiredKeys.length > 0) {
      if (!didAutoSwitchRef.current) {
        didAutoSwitchRef.current = true;
        setActiveTab("attributes");
      }
    } else {
      didAutoSwitchRef.current = false;
    }
  }, [isFirstMissingArticle, missingRequiredKeys.length]);

  const [colWidths, setColWidths] = useState<Record<string, number>>({});
  const [hiddenPrintCols, setHiddenPrintCols] = useState<Set<string>>(
    new Set(),
  );
  const resizingRef = useRef<{
    col: string;
    startX: number;
    startWidth: number;
  } | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const queryClient = useQueryClient();
  const { data: products, isFetching: isFetchingProducts } =
    useProducts(debouncedNameQuery);
  const { data: allAttributes = [] } = useAllAttributes();

  const handleRefreshAttributes = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["ref", "attr"] });
  }, [queryClient]);

  const nameCombobox = useCombobox({
    onDropdownClose: () => nameCombobox.resetSelectedOption(),
  });


  useEffect(() => {
    if (nameTimerRef.current) clearTimeout(nameTimerRef.current);
    nameTimerRef.current = setTimeout(
      () => setDebouncedNameQuery(article.name),
      500,
    );
    return () => {
      if (nameTimerRef.current) clearTimeout(nameTimerRef.current);
    };
  }, [article.name]);

  function getColWidth(key: string, def: number) {
    return colWidths[key] ?? def;
  }

  function startResize(e: React.MouseEvent, key: string, def: number) {
    e.preventDefault();
    resizingRef.current = {
      col: key,
      startX: e.clientX,
      startWidth: colWidths[key] ?? def,
    };

    function onMove(ev: MouseEvent) {
      const resizing = resizingRef.current;
      if (!resizing) return;
      const delta = ev.clientX - resizing.startX;
      const newW = Math.max(40, resizing.startWidth + delta);
      setColWidths((prev) => ({ ...prev, [resizing.col]: newW }));
    }
    function onUp() {
      resizingRef.current = null;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    }
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  function toggleHidePrintCol(id: string) {
    setHiddenPrintCols((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSelectProduct(lite: OdooProductLite) {
    setIsFetchingDetail(true);
    nameCombobox.closeDropdown();
    let detail: {
      colors: ColorValue[];
      sizes: SizeValue[];
      sizeAttributeId: number | null;
      extraAttributes: ProductAttribute[];
      barcodeMap: Record<number, Record<string, string>>;
    } = {
      colors: [],
      sizes: [],
      sizeAttributeId: null,
      extraAttributes: [],
      barcodeMap: {},
    };
    try {
      const res = await fetch(`/api/products/${lite.id}/detail`);
      if (res.ok) detail = await res.json();
    } catch (err) {
      console.error("Error fetching product detail:", err);
    } finally {
      setIsFetchingDetail(false);
    }
    const p: OdooProduct = { ...lite, ...detail };

    const newRows: ArticleRowType[] =
      p.colors.length > 0
        ? p.colors.map((color) => ({
            id: crypto.randomUUID(),
            color: {
              id: color.id,
              name: color.name,
              colorBase:
                color.colorBase ||
                allColors.find((c) => c.id === color.id)?.colorBase ||
                "",
              hexColor:
                color.hexColor ||
                allColors.find((c) => c.id === color.id)?.hexColor ||
                "",
              isNew: false,
            },
            quantities: Object.fromEntries(p.sizes.map((s) => [s.name, ""])),
            warehouseQuantities: {},
            barcodes: detail.barcodeMap[color.id as number] || {},
          }))
        : [
            {
              id: crypto.randomUUID(),
              color: null,
              quantities: Object.fromEntries(p.sizes.map((s) => [s.name, ""])),
              warehouseQuantities: {},
              barcodes: {},
            },
          ];

    const baseAttributes = (p.extraAttributes || []).map((a) => ({
      ...a,
      locked: true,
    }));
    const existingAttrIds = new Set(baseAttributes.map((a) => a.attributeId));
    const allPreloadedNames = [
      ...REQUIRED_ATTR_FAMILIES.flatMap((f) => f.names),
      ...OPTIONAL_PRELOADED_NAMES,
    ];
    const missingPreloaded = allAttributes.filter((a) => {
      const nameLower = a.name.toLowerCase();
      return (
        allPreloadedNames.some((n) => nameLower.includes(n)) &&
        !existingAttrIds.has(a.id)
      );
    });
    const mergedAttributes = [
      ...baseAttributes,
      ...missingPreloaded.map((a) => ({
        attributeId: a.id,
        attributeName: a.name,
        values: [],
        generatesVariants: false,
        locked: true,
      })),
    ];

    const newArticle = {
      ...article,
      name: p.name,
      existingProductId: p.id,
      referencia: p.referencia || p.defaultCode || "",
      salePrice: p.listPrice ? String(p.listPrice) : "",
      category: p.category || null,
      sizes: p.sizes,
      sizeAttributeId: p.sizeAttributeId ?? null,
      rows: newRows,
      attributes: mergedAttributes,
      colorImages: {},
      deletedOdooImageIds: [],
      clearedPrimaryColorNames: [],
      originalSizeIds: p.sizes.map((s) => s.id),
    };

    onChange(newArticle);

    // Fetch variant images from Odoo asynchronously
    if (p.id) {
      try {
        const res = await fetch(`/api/products/${p.id}/images`);
        if (res.ok) {
          const colorImages = await res.json();
          if (Object.keys(colorImages).length > 0) {
            onChange({ ...newArticle, colorImages });
          }
        }
      } catch (err) {
        console.error("Error fetching product images:", err);
      }
    }
  }

  function updateRow(rowId: string, updates: Partial<ArticleRowType>) {
    onChange({
      ...article,
      rows: article.rows.map((r) =>
        r.id === rowId ? { ...r, ...updates } : r,
      ),
    });
  }

  function addRow() {
    onChange({
      ...article,
      rows: [
        ...article.rows,
        {
          id: crypto.randomUUID(),
          color: null,
          quantities: Object.fromEntries(
            article.sizes.map((s) => [s.name, ""]),
          ),
          warehouseQuantities: {},
          barcodes: {},
        },
      ],
    });
  }

  function isOdooColor(row: { color: ColorValue | null }): boolean {
    return !!(article.existingProductId && row.color && !row.color.isNew);
  }

  function isOdooSize(idx: number): boolean {
    return !!(
      article.existingProductId &&
      article.originalSizeIds?.includes(article.sizes[idx].id)
    );
  }

  function removeRow(rowId: string) {
    const row = article.rows.find((r) => r.id === rowId);
    if (row && isOdooColor(row)) return;
    onChange({ ...article, rows: article.rows.filter((r) => r.id !== rowId) });
  }

  function removeSize(idx: number) {
    if (isOdooSize(idx)) return;
    const sizeName = article.sizes[idx].name;
    const newSizes = article.sizes.filter((_, i) => i !== idx);
    const newRows = article.rows.map((r) => {
      const newQtys = { ...r.quantities };
      delete newQtys[sizeName];
      return { ...r, quantities: newQtys };
    });
    onChange({ ...article, sizes: newSizes, rows: newRows });
  }

  function handleSizeConfirm(
    newSizes: SizeValue[],
    newSizeAttributeId: number,
  ) {
    // Cambio de tipo de talle: los talles anteriores pertenecen a otro atributo
    // y no existen en el nuevo, así que se reemplazan en vez de sumarse.
    if (article.sizeAttributeId && newSizeAttributeId !== article.sizeAttributeId) {
      onChange({
        ...article,
        sizes: newSizes,
        sizeAttributeId: newSizeAttributeId,
        rows: article.rows.map((r) => ({
          ...r,
          quantities: Object.fromEntries(newSizes.map((s) => [s.name, r.quantities[s.name] ?? ""])),
        })),
      });
      setSizePickerOpen(false);
      return;
    }

    const existingIds = new Set(article.sizes.map((s) => s.id));
    const toAdd = newSizes.filter((s) => !existingIds.has(s.id));

    if (toAdd.length === 0) {
      onChange({ ...article, sizeAttributeId: newSizeAttributeId });
      setSizePickerOpen(false);
      return;
    }

    const updatedRows = article.rows.map((r) => ({
      ...r,
      quantities: {
        ...r.quantities,
        ...Object.fromEntries(toAdd.map((s) => [s.name, ""])),
      },
      warehouseQuantities: { ...(r.warehouseQuantities || {}) },
    }));

    onChange({
      ...article,
      sizes: [...article.sizes, ...toAdd],
      sizeAttributeId: newSizeAttributeId,
      rows: updatedRows,
    });

    setSizePickerOpen(false);
  }

  function updateQty(rowId: string, sizeName: string, val: string) {
    const row = article.rows.find((r) => r.id === rowId);
    if (!row) return;
    updateRow(rowId, { quantities: { ...row.quantities, [sizeName]: val } });
  }

  function getWarehouseQty(
    rowId: string,
    warehouseId: number,
    sizeName: string,
  ): string {
    const row = article.rows.find((r) => r.id === rowId);
    return row?.warehouseQuantities?.[`${warehouseId}:${sizeName}`] || "";
  }

  function updateWarehouseQty(
    rowId: string,
    warehouseId: number,
    sizeName: string,
    val: string,
  ) {
    const key = `${warehouseId}:${sizeName}`;
    onChange({
      ...article,
      rows: article.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              warehouseQuantities: { ...r.warehouseQuantities, [key]: val },
            }
          : r,
      ),
    });
  }

  function handleSizeKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.currentTarget.blur();
      return;
    }
    if (e.key !== "Tab") return;

    const inputs = Array.from(
      tableRef.current?.querySelectorAll<HTMLInputElement>(
        "[data-size-cell]",
      ) ?? [],
    );
    const currentIdx = inputs.indexOf(e.currentTarget);
    if (currentIdx === -1) return;

    const nextIdx = e.shiftKey ? currentIdx - 1 : currentIdx + 1;
    if (nextIdx < 0 || nextIdx >= inputs.length) return;

    e.preventDefault();
    inputs[nextIdx].focus();
    inputs[nextIdx].select();
  }

  const articleHasQty = article.rows.some((r) => {
    if (selectedWarehouses.length > 0) {
      return Object.values(r.warehouseQuantities || {}).some(
        (v) => parseInt(v || "0", 10) > 0,
      );
    }
    return article.sizes.some(
      (s) => parseInt(r.quantities[s.name] || "0", 10) > 0,
    );
  });
  const missingGeneralPrice =
    !article.priceGranular && !article.price && articleHasQty;

  const allSizesHaveSpecificPrice =
    article.priceGranular &&
    article.sizes.length > 0 &&
    article.rows.every((row) =>
      article.sizes.every((size) => !!row.prices?.[size.name]),
    );

  const totalUnits = article.rows.reduce((sum, row) => {
    if (selectedWarehouses.length > 0) {
      return (
        sum +
        Object.values(row.warehouseQuantities || {}).reduce(
          (s, v) => s + (parseInt(v) || 0),
          0,
        )
      );
    }
    return (
      sum +
      article.sizes.reduce((s2, size) => {
        const qty = parseInt(row.quantities[size.name] || "0", 10);
        return s2 + (isNaN(qty) ? 0 : qty);
      }, 0)
    );
  }, 0);

  const articleSubtotal = article.rows.reduce((sum, row) => {
    if (selectedWarehouses.length > 0) {
      return (
        sum +
        Object.entries(row.warehouseQuantities || {}).reduce(
          (s, [key, val]) => {
            const qty = parseInt(val || "0", 10);
            if (!qty) return s;
            const sizeName = key.split(":").slice(1).join(":");
            const price = article.priceGranular
              ? parseFloat(row.prices?.[sizeName] || "") ||
                parseFloat(article.price) ||
                0
              : parseFloat(article.price) || 0;
            return s + qty * price;
          },
          0,
        )
      );
    }
    return (
      sum +
      article.sizes.reduce((s, size) => {
        const qty = parseInt(row.quantities[size.name] || "0", 10);
        if (!qty) return s;
        const price = article.priceGranular
          ? parseFloat(row.prices?.[size.name] || "") ||
            parseFloat(article.price) ||
            0
          : parseFloat(article.price) || 0;
        return s + qty * price;
      }, 0)
    );
  }, 0);

  // Suggested price calculation
  const costo = parseFloat(article.price) || 0;
  const precioSugeridoNum = costo > 0 ? costo * coef : null;
  const precioSugerido = precioSugeridoNum
    ? precioSugeridoNum.toLocaleString("es-AR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : null;


  async function handleGenerateDescription() {
    const getAttr = (keyword: string) => {
      const attr = article.attributes.find((a) =>
        a.attributeName.toLowerCase().includes(keyword),
      );
      return attr?.values.map((v) => v.name).join(", ") || undefined;
    };

    const colorProveedor = [
      ...new Set(
        article.rows.map((r) => r.color?.name).filter((c): c is string => !!c),
      ),
    ].join(", ");

    setIsGenerating(true);
    setGenerateError(null);

    try {
      const res = await fetch("/api/description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: article.name,
          sku: article.referencia || undefined,
          brand: getAttr("marca"),
          season: getAttr("temporada"),
          gender: getAttr("genero") ?? getAttr("género"),
          design: getAttr("diseño") ?? getAttr("diseno"),
          cut: getAttr("corte"),
          material: getAttr("material"),
          composition: getAttr("composici"),
          colorProveedor: colorProveedor || undefined,
          warehouseIds: selectedWarehouses.map((w) => w.id),
          userHint: article.description || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          (err as { error?: string }).error || `Error generando descripción (${res.status})`,
        );
      }

      const { description } = await res.json();
      onChange({ ...article, description });
    } catch (error) {
      setGenerateError(
        error instanceof Error ? error.message : "Error generando descripción",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  function handleColorChange(
    rowId: string,
    newColor: ColorValue | null,
    oldColor: ColorValue | null,
  ) {
    const oldColorName = oldColor?.name;
    const hasImages = oldColorName
      ? (article.colorImages[oldColorName] || []).some(
          (i) => !i.error && i.base64,
        )
      : false;

    if (hasImages && oldColorName) {
      setPendingChange({ type: "color", rowId, newColor, oldColorName });
      return;
    }
    updateRow(rowId, { color: newColor });
  }

  function confirmPendingChange() {
    if (!pendingChange) return;

    if (pendingChange.type === "color") {
      const { rowId, newColor, oldColorName } = pendingChange;
      const oldImages = article.colorImages[oldColorName] || [];
      const newColorImages = { ...article.colorImages };
      delete newColorImages[oldColorName];

      const deletedOdooImageIds = [...(article.deletedOdooImageIds || [])];
      const clearedPrimaryColorNames = [
        ...(article.clearedPrimaryColorNames || []),
      ];

      for (const img of oldImages) {
        if (img.odooId) {
          deletedOdooImageIds.push(img.odooId);
        }
      }
      const primaryImg = oldImages[0];
      if (
        primaryImg?.isFromOdoo &&
        !primaryImg.odooId &&
        !clearedPrimaryColorNames.includes(oldColorName)
      ) {
        clearedPrimaryColorNames.push(oldColorName);
      }

      onChange({
        ...article,
        colorImages: newColorImages,
        deletedOdooImageIds,
        clearedPrimaryColorNames,
        rows: article.rows.map((r) =>
          r.id === rowId ? { ...r, color: newColor } : r,
        ),
      });
    } else if (pendingChange.type === "category") {
      const { newCategory } = pendingChange;
      onChange({
        ...article,
        category: newCategory,
        colorImages: {},
        deletedOdooImageIds: [],
        clearedPrimaryColorNames: [],
      });
    }

    setPendingChange(null);
  }

  function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(",")[1]);
      };
      reader.onerror = () => reject(new Error("Error leyendo archivo"));
      reader.readAsDataURL(file);
    });
  }

  async function handleImageUpload(colorName: string, files: FileList) {
    if (!files.length) return;

    setUploadingColors((prev) => new Set(prev).add(colorName));

    const newImages: ProductImage[] = [];
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    const validFiles: File[] = [];

    for (const file of Array.from(files)) {
      if (!allowedTypes.includes(file.type)) {
        newImages.push({
          id: crypto.randomUUID(),
          fileName: file.name,
          base64: "",
          mimeType: file.type,
          previewUrl: "",
          error: "Tipo no permitido. Usar JPG, PNG, WEBP o GIF.",
        });
        continue;
      }

      if (file.size > 10 * 1024 * 1024) {
        newImages.push({
          id: crypto.randomUUID(),
          fileName: file.name,
          base64: "",
          mimeType: file.type,
          previewUrl: "",
          error: "El archivo supera el límite de 10MB.",
        });
        continue;
      }

      validFiles.push(file);
    }

    // Convert valid files to base64 for preview
    const base64Results = await Promise.all(
      validFiles.map(async (file) => {
        try {
          const base64 = await fileToBase64(file);
          return { file, base64, error: null };
        } catch {
          return { file, base64: null, error: "Error procesando la imagen." };
        }
      }),
    );

    // Upload to server if orderId is available
    const tempPaths: Record<string, string> = {};
    if (orderId) {
      try {
        const formData = new FormData();
        formData.append("articleId", article.id);
        formData.append("colorName", colorName);
        for (const { file, base64 } of base64Results) {
          if (base64 !== null) formData.append("file", file);
        }
        if (formData.has("file")) {
          const res = await fetch(`/api/local-orders/${orderId}/images`, {
            method: "POST",
            body: formData,
          });
          if (res.ok) {
            const data = await res.json();
            // API returns results in order of uploaded files
            const validWithBase64 = base64Results.filter(
              (r) => r.base64 !== null,
            );
            (data.results as { imageId: string; tempPath: string }[]).forEach(
              (result, i) => {
                if (validWithBase64[i]) {
                  tempPaths[validWithBase64[i].file.name + i] = result.tempPath;
                }
              },
            );
          }
        }
      } catch {
        // Non-fatal: images remain in memory only
        console.error("Error uploading images to temp storage");
      }
    }

    let tempIndex = 0;
    for (const { file, base64, error } of base64Results) {
      if (error || base64 === null) {
        newImages.push({
          id: crypto.randomUUID(),
          fileName: file.name,
          base64: "",
          mimeType: file.type,
          previewUrl: "",
          error: error ?? "Error procesando la imagen.",
        });
        continue;
      }
      const tempPath = tempPaths[file.name + tempIndex] ?? undefined;
      newImages.push({
        id: crypto.randomUUID(),
        fileName: file.name,
        base64,
        mimeType: file.type,
        previewUrl: `data:${file.type};base64,${base64}`,
        tempPath,
      });
      tempIndex++;
    }

    const existingImages = article.colorImages[colorName] || [];
    onChange({
      ...article,
      colorImages: {
        ...article.colorImages,
        [colorName]: [...existingImages, ...newImages],
      },
    });

    setUploadingColors((prev) => {
      const next = new Set(prev);
      next.delete(colorName);
      return next;
    });
  }

  function handleRemoveImage(colorName: string, imageId: string) {
    const existing = article.colorImages[colorName] || [];
    const imgToRemove = existing.find((i) => i.id === imageId);
    const remaining = existing.filter((i) => i.id !== imageId);

    // Delete temp file from server (best-effort)
    if (orderId && imgToRemove?.tempPath) {
      void fetch(`/api/local-orders/${orderId}/images`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tempPath: imgToRemove.tempPath }),
      });
    }

    const deletedOdooImageIds = [...(article.deletedOdooImageIds || [])];
    const clearedPrimaryColorNames = [
      ...(article.clearedPrimaryColorNames || []),
    ];

    if (imgToRemove) {
      if (imgToRemove.odooId) {
        // Additional image from Odoo — unlink record on save
        deletedOdooImageIds.push(imgToRemove.odooId);
      } else if (imgToRemove.isFromOdoo && remaining.length === 0) {
        // Primary from Odoo, no replacements — clear image_variant_1920 on save
        if (!clearedPrimaryColorNames.includes(colorName)) {
          clearedPrimaryColorNames.push(colorName);
        }
      }
    }

    onChange({
      ...article,
      colorImages: {
        ...article.colorImages,
        [colorName]: remaining,
      },
      deletedOdooImageIds,
      clearedPrimaryColorNames,
    });
  }

  const cellStyle = css.kCellStyle;

  const headerCellStyle = `${cellStyle} ${css.kHeaderCellStyle}`;

  const resizeHandle = css.kResizeHandle;

  const visibleSizes = article.sizes.filter(
    (size, idx, arr) => arr.findIndex((s) => s.id === size.id) === idx,
  );
  const visiblePrintColumns = printColumns.filter(
    (c) => !hiddenPrintCols.has(c.id),
  );
  const hiddenPrintColsList = printColumns.filter((c) =>
    hiddenPrintCols.has(c.id),
  );
  const filteredProducts = products ?? [];

  // Sticky left offsets — computed from visible print cols and current colWidths
  const printColLeftOffsets = visiblePrintColumns.map(
    (_, idx) =>
      ADD_BTN_W +
      visiblePrintColumns
        .slice(0, idx)
        .reduce((sum, c) => sum + getColWidth(c.id, PRINT_COL_W), 0),
  );
  const colorStickyLeft =
    ADD_BTN_W +
    visiblePrintColumns.reduce(
      (sum, c) => sum + getColWidth(c.id, PRINT_COL_W),
      0,
    );

  const pendingColorImages =
    pendingChange?.type === "color"
      ? (article.colorImages[pendingChange.oldColorName] || []).filter(
          (i) => !i.error && i.base64,
        )
      : [];
  const pendingAllImages =
    pendingChange?.type === "category"
      ? Object.values(article.colorImages)
          .flat()
          .filter((i) => !i.error && i.base64)
      : [];

  return (
    <>
      <Modal
        opened={pendingChange !== null}
        onClose={() => {
          if (pendingChange?.type === "category") {
            onChange({ ...article, category: pendingChange.previousCategory });
          }
          setPendingChange(null);
        }}
        title={
          pendingChange?.type === "color"
            ? `Cambiar color "${pendingChange.oldColorName}"`
            : "Cambiar categoría"
        }
        size="sm"
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            {pendingChange?.type === "color" ? (
              <>
                El color <strong>{pendingChange.oldColorName}</strong> tiene{" "}
                <strong>{pendingColorImages.length}</strong> imagen
                {pendingColorImages.length !== 1 ? "es" : ""} cargada
                {pendingColorImages.length !== 1 ? "s" : ""}. Si cambiás el
                color, se eliminarán.
              </>
            ) : (
              <>
                Hay <strong>{pendingAllImages.length}</strong> imagen
                {pendingAllImages.length !== 1 ? "es" : ""} cargada
                {pendingAllImages.length !== 1 ? "s" : ""} en{" "}
                <strong>
                  {
                    Object.keys(article.colorImages).filter((k) =>
                      article.colorImages[k].some((i) => !i.error && i.base64),
                    ).length
                  }
                </strong>{" "}
                color
                {Object.keys(article.colorImages).filter((k) =>
                  article.colorImages[k].some((i) => !i.error && i.base64),
                ).length !== 1
                  ? "es"
                  : ""}
                . Al cambiar la categoría se eliminarán.
              </>
            )}
          </Text>
          <Group justify="flex-end" gap="sm">
            <Button
              variant="subtle"
              color="gray"
              onClick={() => {
                setPendingChange(null);
              }}
            >
              Cancelar
            </Button>
            <Button color="red" onClick={confirmPendingChange}>
              Eliminar y continuar
            </Button>
          </Group>
        </Stack>
      </Modal>

      <div
        className={css.div1}
      >
        {/* Duplicate & Remove — top-right corner */}
        {allowArticleActions && !readOnly && (
          <div
            className={css.div2}
          >
            <Tooltip label="Duplicar artículo (sin nombre ni código)" withArrow>
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={onDuplicate}
                title="Duplicar artículo"
                size="sm"
              >
                <Copy size={14} />
              </ActionIcon>
            </Tooltip>
            <ActionIcon
              variant="subtle"
              color="gray"
              onClick={onRemove}
              title="Eliminar artículo"
              size="sm"
            >
              <X size={14} />
            </ActionIcon>
          </div>
        )}

        {/* Article header — always visible */}
        <div className={readOnly ? `${css.cabeceraArticulo} ${css.soloLectura}` : css.cabeceraArticulo}>
          {/* Product name autocomplete */}
          <div
            className={css.div3} style={{ paddingTop: article.name ? 20 : 0 }}
          >
            {article.name && !article.existingProductId && (
              <Badge
                color="green"
                variant="light"
                size="xs"
                className={css.badge1}
              >
                Artículo nuevo
              </Badge>
            )}
            {article.existingProductId && (
              <Badge
                color="blue"
                variant="light"
                size="xs"
                className={css.badge1}
              >
                Existente en Odoo
              </Badge>
            )}
            <Combobox
              store={nameCombobox}
              onOptionSubmit={(val) => {
                if (val === "__new__") {
                  nameCombobox.closeDropdown();
                  return;
                }
                const p = filteredProducts.find((p) => String(p.id) === val);
                if (p) handleSelectProduct(p);
              }}
              withinPortal
            >
              <Combobox.Target>
                <TextInput
                  label="Nombre del artículo"
                  value={article.name}
                  placeholder="Nombre del artículo..."
                  size="xs"
                  className={css.textInput1}
                  styles={{ input: { fontWeight: 600, color: "var(--cs-texto)", opacity: 1 }, label: { color: "var(--cs-texto)" } }}
                  disabled={readOnlyQuantities}
                  rightSection={
                    isFetchingProducts || isFetchingDetail ? (
                      <Loader size="xs" color="amber" />
                    ) : null
                  }
                  onChange={(e) => {
                    const raw = e.currentTarget.value;
                    const name = raw.replace(/\b\w/g, (c) => c.toUpperCase());
                    onChange({
                      ...article,
                      name,
                      existingProductId: null,
                    });
                    nameCombobox.openDropdown();
                  }}
                  onFocus={() => {
                    if (article.name) nameCombobox.openDropdown();
                  }}
                  onBlur={() => nameCombobox.closeDropdown()}
                  onKeyDown={(e) => {
                    if (!nameCombobox.dropdownOpened) return;
                    if (e.key === "Tab") {
                      const totalOpts =
                        filteredProducts.length + (article.name.trim() ? 1 : 0);
                      if (totalOpts > 0) {
                        e.preventDefault();
                        nameCombobox.selectNextOption();
                      }
                    } else if (
                      e.key === "Enter" &&
                      filteredProducts.length === 1
                    ) {
                      e.preventDefault();
                      handleSelectProduct(filteredProducts[0]);
                    }
                  }}
                />
              </Combobox.Target>
              <Combobox.Dropdown>
                <Combobox.Options
                  mah={200}
                  className={css.options1}
                >
                  {filteredProducts.map((p) => (
                    <Combobox.Option key={p.id} value={String(p.id)}>
                      <div>
                        <span className={css.span1}>{p.name}</span>
                        {p.referencia && (
                          <span
                            className={css.span2}
                          >
                            {p.referencia}
                          </span>
                        )}
                      </div>
                    </Combobox.Option>
                  ))}
                  {article.name.trim() && !isFetchingProducts && (
                    <Combobox.Option
                      value="__new__"
                      className={css.option1} style={{ borderTop:
                          filteredProducts.length > 0
                            ? "1px solid var(--cs-borde)"
                            : undefined }}
                    >
                      + Crear &ldquo;{article.name}&rdquo; como artículo nuevo
                    </Combobox.Option>
                  )}
                </Combobox.Options>
              </Combobox.Dropdown>
            </Combobox>
          </div>

          {/* Código Referencia */}
          <div className={css.div4}>
            <Tooltip
              label="Este código ya existe en Odoo. No se puede confirmar la orden."
              withArrow
              color="red"
              disabled={!article.referenciaExistsInOdoo}
            >
              <TextInput
                label="Cód. Referencia"
                placeholder="Ej: HO15100CS"
                size="xs"
                w={140}
                disabled={readOnlyQuantities}
                styles={{ label: { color: "var(--cs-texto)" }, input: { color: "var(--cs-texto)", opacity: 1 } }}
                value={article.referencia}
                error={
                  article.referenciaExistsInOdoo
                    ? "Ya existe en Odoo"
                    : undefined
                }
                rightSection={isCheckingCode ? <Loader size={12} /> : undefined}
                onChange={(e) =>
                  onChange({
                    ...article,
                    referencia: e.currentTarget.value,
                    referenciaExistsInOdoo: false,
                  })
                }
                onBlur={async () => {
                  const code = article.referencia.trim();
                  if (!code || article.existingProductId) return;
                  setIsCheckingCode(true);
                  try {
                    const res = await fetch(
                      `/api/products/check-code?code=${encodeURIComponent(code)}`,
                    );
                    if (res.ok) {
                      const data = (await res.json()) as { exists: boolean };
                      onChange({
                        ...article,
                        referenciaExistsInOdoo: data.exists,
                      });
                    }
                  } catch {
                    // best-effort — no bloquear al usuario si falla
                  } finally {
                    setIsCheckingCode(false);
                  }
                }}
              />
            </Tooltip>
            {!article.referencia && !readOnly && (
              <Tooltip label="Auto-generar código de referencia" withArrow>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  mb={1}
                  aria-label="Auto-generar código de referencia"
                  onClick={() =>
                    onChange({ ...article, referencia: generateReferencia() })
                  }
                >
                  <Sparkles size={14} />
                </ActionIcon>
              </Tooltip>
            )}
          </div>

          {/* Categoría */}
          <CategoryCombobox
            categories={categories}
            value={article.category}
            onChange={(cat) => onChange({ ...article, category: cat })}
            onImageWarning={(cat) =>
              setPendingChange({
                type: "category",
                newCategory: cat,
                previousCategory: lastConfirmedCategoryRef.current,
              })
            }
            hasImages={Object.values(article.colorImages).some((imgs) =>
              imgs.some((i) => !i.error && i.base64),
            )}
            error={articleHasQty && !article.category}
            size="xs"
            w={220}
          />

          {/* Costo Neto */}
          <NumberInput
            label="Costo Neto $"
            size="xs"
            min={0}
            value={article.price === "" ? "" : Number(article.price)}
            disabled={allSizesHaveSpecificPrice}
            onChange={(val) => onChange({ ...article, price: String(val) })}
            error={missingGeneralPrice}
            hideControls
            thousandSeparator="."
            decimalSeparator=","
            w={120}
          />

          {/* Granular toggle */}
          <Tooltip label="Costo Neto granular por variante" withArrow>
            <ActionIcon
              variant={article.priceGranular ? "filled" : "subtle"}
              color={article.priceGranular ? "amber" : "gray"}
              onClick={() =>
                onChange({ ...article, priceGranular: !article.priceGranular })
              }
              size="md"
              className={css.actionIcon1}
            >
              {article.priceGranular ? (
                <ToggleRight size={16} />
              ) : (
                <ToggleLeft size={16} />
              )}
            </ActionIcon>
          </Tooltip>

          {/* Precio Venta + apply suggested */}
          <div className={css.div4}>
            <NumberInput
              label="Precio Venta $"
              placeholder={
                precioSugerido ? `Sugerido: $${precioSugerido}` : "0,00"
              }
              size="xs"
              min={0}
              error={articleHasQty && !article.salePrice}
              value={article.salePrice === "" ? "" : Number(article.salePrice)}
              onChange={(val) =>
                onChange({ ...article, salePrice: String(val) })
              }
              description={
                precioSugerido && !article.salePrice
                  ? `Sugerido: $${precioSugerido} (× ${coef})`
                  : precioSugerido
                    ? `Sugerido: $${precioSugerido}`
                    : undefined
              }
              hideControls
              thousandSeparator="."
              decimalSeparator=","
              w={140}
            />
            {costo > 0 && precioSugeridoNum && (
              <Tooltip label={`Aplicar precio sugerido: $${precioSugerido}`} withArrow>
                <ActionIcon
                  variant="subtle"
                  color="amber"
                  size="md"
                  className={css.actionIcon2}
                  onClick={() => {
                    onChange({
                      ...article,
                      salePrice: String(precioSugeridoNum.toFixed(2)),
                    });
                  }}
                >
                  <ArrowDownToLine size={13} />
                </ActionIcon>
              </Tooltip>
            )}
          </div>

          {/* Total badge */}
          {totalUnits > 0 && (
            <Badge
              color="amber"
              variant="light"
              className={css.badge2}
            >
              {totalUnits} u.
            </Badge>
          )}
        </div>

        {/* TABS */}
        <Tabs
          value={activeTab}
          onChange={setActiveTab}
          defaultValue="quantities"
        >
          <Tabs.List>
            <Tabs.Tab value="quantities">Cantidades</Tabs.Tab>
            <Tabs.Tab value="attributes">Atributos</Tabs.Tab>
            <Tabs.Tab value="description">Datos Web</Tabs.Tab>
            <Tabs.Tab value="barcodes">Códigos de Barra</Tabs.Tab>
          </Tabs.List>

          {/* Tab panel content — pointer-events disabled in readOnly to allow tab switching but block edits */}
          <div
            style={
              readOnly
                ? { pointerEvents: "none", userSelect: "none", opacity: 0.85 }
                : undefined
            }
          >
            {/* Cantidades tab */}
            <Tabs.Panel value="quantities" pt="sm">
            <div style={readOnlyQuantities ? { pointerEvents: "none", userSelect: "none", opacity: 0.85 } : undefined}>
              {/* Hidden print cols chips */}
              {hiddenPrintColsList.length > 0 && (
                <div
                  className={css.div5}
                >
                  <span
                    className={css.span3}
                  >
                    Col. PDF ocultas:
                  </span>
                  {hiddenPrintColsList.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => toggleHidePrintCol(col.id)}
                      title="Mostrar columna"
                      className={css.button1}
                    >
                      <Eye size={10} />
                      {col.header || "—"}
                    </button>
                  ))}
                </div>
              )}

              {/* Grid */}
              <div className={css.div6}>
                <table
                  ref={tableRef}
                  className={css.table1}
                >
                  <colgroup>
                    <col style={{ width: ADD_BTN_W }} />
                    {visiblePrintColumns.map((col) => (
                      <col
                        key={col.id}
                        style={{ width: getColWidth(col.id, PRINT_COL_W) }}
                      />
                    ))}
                    <col
                      style={{ width: getColWidth(COLOR_COL, DEFAULT_COLOR_W) }}
                    />
                    <col
                      style={{ width: getColWidth("__color_base__", 110) }}
                    />
                    {selectedWarehouses.length > 0 && (
                      <col className={css.col1} />
                    )}
                    {visibleSizes.map((size) => (
                      <col
                        key={size.id}
                        style={{
                          width: getColWidth(size.name, DEFAULT_SIZE_W),
                        }}
                      />
                    ))}
                    <col className={css.col2} />
                  </colgroup>
                  <thead>
                    <tr>
                      {/* + columna de impresión */}
                      <th
                        className={[headerCellStyle, css.th1].filter(Boolean).join(" ")} style={{ width: ADD_BTN_W }}
                      >
                        <Tooltip
                          label="Agregar columna de impresión"
                          withArrow
                          position="right"
                        >
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            size="xs"
                            tabIndex={-1}
                            onClick={onAddPrintColumn}
                          >
                            <Plus size={12} />
                          </ActionIcon>
                        </Tooltip>
                      </th>

                      {/* Columnas de impresión */}
                      {visiblePrintColumns.map((col, colIdx) => (
                        <th
                          key={col.id}
                          className={[headerCellStyle, css.th2].filter(Boolean).join(" ")} style={{ left: printColLeftOffsets[colIdx], zIndex: 3 + (visiblePrintColumns.length - colIdx) }}
                        >
                          <div
                            className={css.div7}
                          >
                            <input
                              type="text"
                              value={col.header}
                              placeholder="Título..."
                              onChange={(e) =>
                                onUpdatePrintColumnHeader(
                                  col.id,
                                  e.target.value,
                                )
                              }
                              className={css.input1}
                            />
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              size={14}
                              tabIndex={-1}
                              title="Ocultar columna"
                              onClick={() => toggleHidePrintCol(col.id)}
                              className={css.actionIcon3}
                            >
                              <EyeOff size={10} />
                            </ActionIcon>
                            <ActionIcon
                              variant="subtle"
                              color="red"
                              size={14}
                              tabIndex={-1}
                              title="Eliminar columna"
                              onClick={() => onRemovePrintColumn(col.id)}
                              className={css.actionIcon3}
                            >
                              <X size={10} />
                            </ActionIcon>
                          </div>
                        </th>
                      ))}

                      {/* Color Proveedor */}
                      <th
                        className={[headerCellStyle, css.th3].filter(Boolean).join(" ")} style={{ left: colorStickyLeft }}
                      >
                        Color Proveedor
                        <div
                          className={resizeHandle}
                          onMouseDown={(e) =>
                            startResize(e, COLOR_COL, DEFAULT_COLOR_W)
                          }
                        />
                      </th>

                      {/* Color Base */}
                      <th className={[headerCellStyle, css.th4].filter(Boolean).join(" ")} >
                        Color Base
                        <div
                          className={resizeHandle}
                          onMouseDown={(e) =>
                            startResize(e, "__color_base__", 110)
                          }
                        />
                      </th>

                      {/* Sucursal — solo cuando hay sucursales seleccionadas */}
                      {selectedWarehouses.length > 0 && (
                        <th className={[headerCellStyle, css.th5].filter(Boolean).join(" ")} >
                          Sucursal
                        </th>
                      )}

                      {visibleSizes.map((size) => {
                        const realIdx = article.sizes.findIndex(
                          (s) => s.id === size.id,
                        );
                        const isInvalid = invalidSizes.includes(size.name);
                        return (
                          <th
                            key={size.id}
                            className={headerCellStyle} style={{ ...(isInvalid
                                ? {
                                    background: "color-mix(in srgb, var(--cs-error) 15%, transparent)",
                                    color: "var(--cs-error)",
                                    border: "1px solid var(--cs-error)",
                                  }
                                : {}) }}
                          >
                            {!isOdooSize(realIdx) && !readOnlyQuantities && (
                              <ActionIcon
                                variant="subtle"
                                color="gray"
                                size={14}
                                title="Eliminar talle"
                                onClick={() => removeSize(realIdx)}
                                className={css.actionIcon4}
                              >
                                <X size={10} />
                              </ActionIcon>
                            )}
                            <div
                              className={css.div8}
                            >
                              <span className={css.span4}>
                                {size.name}
                              </span>
                              {size.equivalencia && (
                                <span
                                  className={css.span5}
                                >
                                  {size.equivalencia}
                                </span>
                              )}
                            </div>
                            <div
                              className={resizeHandle}
                              onMouseDown={(e) =>
                                startResize(e, size.name, DEFAULT_SIZE_W)
                              }
                            />
                          </th>
                        );
                      })}

                      {!readOnly && (
                        <th className={[headerCellStyle, css.th6].filter(Boolean).join(" ")} >
                          <button
                            type="button"
                            onClick={() => {
                              onOpenSizeModal?.();
                              setSizePickerOpen(true);
                            }}
                            className={css.button2}
                          >
                            + talle
                          </button>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {article.rows.map((row) => {
                      const hasQty = article.sizes.some(
                        (s) => parseInt(row.quantities[s.name] || "0", 10) > 0,
                      );

                      if (selectedWarehouses.length === 0) {
                        // ── Original single-row mode ────────────────────────────
                        return (
                          <tr key={row.id}>
                            {/* Celda bajo botón + */}
                            <td
                              className={[cellStyle, css.td1].filter(Boolean).join(" ")} 
                            />

                            {/* Celdas de columnas de impresión */}
                            {visiblePrintColumns.map((col, colIdx) => (
                              <td
                                key={col.id}
                                className={[cellStyle, css.td2].filter(Boolean).join(" ")} style={{ left: printColLeftOffsets[colIdx] }}
                              >
                                <input
                                  type="text"
                                  value={getPrintValue(row.id, col.id)}
                                  onChange={(e) =>
                                    onUpdatePrintValue(
                                      row.id,
                                      col.id,
                                      e.target.value,
                                    )
                                  }
                                  className={css.input2}
                                />
                              </td>
                            ))}

                            {/* Color Proveedor */}
                            <td
                              className={[cellStyle, css.td3].filter(Boolean).join(" ")} style={{ left: colorStickyLeft, pointerEvents: !readOnly ? "auto" : undefined }}
                            >
                              <div
                                className={css.div9}
                              >
                                <div className={css.div10}>
                                  <ColorProveedorCell
                                    value={row.color}
                                    allColors={allColors}
                                    colorBaseOptions={colorBaseOptions}
                                    hasQty={hasQty}
                                    usedColorKeys={
                                      new Set(
                                        article.rows
                                          .filter(
                                            (r) => r.id !== row.id && r.color,
                                          )
                                          .map((r) =>
                                            r.color!.id != null
                                              ? String(r.color!.id)
                                              : r.color!.name.toLowerCase(),
                                          ),
                                      )
                                    }
                                    onChange={(v) =>
                                      handleColorChange(row.id, v, row.color)
                                    }
                                  />
                                </div>
                                {!isOdooColor(row) && !readOnlyQuantities && (
                                  <ActionIcon
                                    variant="subtle"
                                    color="gray"
                                    size="xs"
                                    tabIndex={-1}
                                    onClick={() => removeRow(row.id)}
                                    className={css.actionIcon5}
                                  >
                                    <X size={12} />
                                  </ActionIcon>
                                )}
                              </div>
                            </td>

                            {/* Color Base */}
                            <td className={[cellStyle, css.td4].filter(Boolean).join(" ")} style={{ pointerEvents: !readOnly ? "auto" : undefined }}>
                              <ColorBaseCell
                                color={row.color}
                                colorBaseOptions={colorBaseOptions}
                                onChange={(updatedColor) =>
                                  updateRow(row.id, { color: updatedColor })
                                }
                              />
                            </td>

                            {visibleSizes.map((size) => (
                              <td key={size.id} className={cellStyle}>
                                <input
                                  type="number"
                                  min={0}
                                  data-size-cell
                                  value={row.quantities[size.name] ?? ""}
                                  onChange={(e) =>
                                    updateQty(row.id, size.name, e.target.value)
                                  }
                                  onKeyDown={handleSizeKeyDown}
                                  className={css.input3}
                                />
                                {article.priceGranular &&
                                  (() => {
                                    const hasSpecific =
                                      !!row.prices?.[size.name];
                                    const hasFallback = !!article.price;
                                    const missing =
                                      !hasSpecific && !hasFallback;
                                    return (
                                      <input
                                        type="number"
                                        min={0}
                                        placeholder={missing ? "$ falta" : "$"}
                                        value={row.prices?.[size.name] ?? ""}
                                        onChange={(e) => {
                                          const newPrices = {
                                            ...(row.prices || {}),
                                            [size.name]: e.target.value,
                                          };
                                          updateRow(row.id, {
                                            prices: newPrices,
                                          });
                                        }}
                                        className={css.input4} style={{ background: missing
                                            ? "color-mix(in srgb, var(--cs-error) 12%, transparent)"
                                            : "transparent", borderTop: `1px solid ${missing ? "var(--cs-error)" : "var(--cs-borde)"}`, color: missing
                                            ? "var(--cs-error)"
                                            : "var(--cs-texto-secundario)" }}
                                      />
                                    );
                                  })()}
                              </td>
                            ))}
                            <td className={cellStyle} />
                          </tr>
                        );
                      }

                      // ── Warehouse subrow mode ───────────────────────────────────
                      return (
                        <React.Fragment key={row.id}>
                          {selectedWarehouses.map((warehouse, wIdx) => (
                            <tr key={`${row.id}:${warehouse.id}`}>
                              {/* Celda bajo botón + — solo primera subfila */}
                              {wIdx === 0 && (
                                <td
                                  rowSpan={selectedWarehouses.length}
                                  className={[cellStyle, css.td5].filter(Boolean).join(" ")} 
                                />
                              )}

                              {/* Columnas de impresión — solo primera subfila */}
                              {wIdx === 0 &&
                                visiblePrintColumns.map((col, colIdx) => (
                                  <td
                                    key={col.id}
                                    rowSpan={selectedWarehouses.length}
                                    className={[cellStyle, css.td6].filter(Boolean).join(" ")} style={{ left: printColLeftOffsets[colIdx] }}
                                  >
                                    <input
                                      type="text"
                                      value={getPrintValue(row.id, col.id)}
                                      onChange={(e) =>
                                        onUpdatePrintValue(
                                          row.id,
                                          col.id,
                                          e.target.value,
                                        )
                                      }
                                      className={css.input2}
                                    />
                                  </td>
                                ))}

                              {/* Color Proveedor — solo primera subfila con rowSpan */}
                              {wIdx === 0 && (
                                <td
                                  rowSpan={selectedWarehouses.length}
                                  className={[cellStyle, css.td7].filter(Boolean).join(" ")} style={{ left: colorStickyLeft, pointerEvents: !readOnly ? "auto" : undefined }}
                                >
                                  <div
                                    className={css.div9}
                                  >
                                    <div className={css.div10}>
                                      <ColorProveedorCell
                                        value={row.color}
                                        allColors={allColors}
                                        colorBaseOptions={colorBaseOptions}
                                        hasQty={hasQty}
                                        usedColorKeys={
                                          new Set(
                                            article.rows
                                              .filter(
                                                (r) =>
                                                  r.id !== row.id && r.color,
                                              )
                                              .map((r) =>
                                                r.color!.id != null
                                                  ? String(r.color!.id)
                                                  : r.color!.name.toLowerCase(),
                                              ),
                                          )
                                        }
                                        onChange={(v) =>
                                          handleColorChange(
                                            row.id,
                                            v,
                                            row.color,
                                          )
                                        }
                                      />
                                    </div>
                                    {!isOdooColor(row) && !readOnlyQuantities && (
                                      <ActionIcon
                                        variant="subtle"
                                        color="gray"
                                        size="xs"
                                        tabIndex={-1}
                                        onClick={() => removeRow(row.id)}
                                        className={css.actionIcon5}
                                      >
                                        <X size={12} />
                                      </ActionIcon>
                                    )}
                                  </div>
                                </td>
                              )}

                              {/* Color Base — solo primera subfila con rowSpan */}
                              {wIdx === 0 && (
                                <td
                                  rowSpan={selectedWarehouses.length}
                                  className={[cellStyle, css.td8].filter(Boolean).join(" ")} style={{ pointerEvents: !readOnly ? "auto" : undefined }}
                                >
                                  <ColorBaseCell
                                    color={row.color}
                                    colorBaseOptions={colorBaseOptions}
                                    onChange={(updatedColor) =>
                                      updateRow(row.id, { color: updatedColor })
                                    }
                                  />
                                </td>
                              )}

                              {/* Sucursal */}
                              <td
                                className={[cellStyle, css.td9].filter(Boolean).join(" ")} style={{ borderTop:
                                    wIdx === 0
                                      ? "2px solid var(--cs-borde-2)"
                                      : undefined }}
                              >
                                {warehouse.name}
                              </td>

                              {/* Cantidades por talle */}
                              {visibleSizes.map((size) => (
                                <td
                                  key={size.id}
                                  className={cellStyle} style={{ borderTop:
                                      wIdx === 0
                                        ? "2px solid var(--cs-borde-2)"
                                        : undefined }}
                                >
                                  <input
                                    type="number"
                                    min={0}
                                    data-size-cell
                                    value={getWarehouseQty(
                                      row.id,
                                      warehouse.id,
                                      size.name,
                                    )}
                                    onChange={(e) =>
                                      updateWarehouseQty(
                                        row.id,
                                        warehouse.id,
                                        size.name,
                                        e.target.value,
                                      )
                                    }
                                    onKeyDown={handleSizeKeyDown}
                                    className={css.input3}
                                  />
                                </td>
                              ))}

                              <td
                                className={cellStyle} style={{ borderTop:
                                    wIdx === 0
                                      ? "2px solid var(--cs-borde-2)"
                                      : undefined }}
                              />
                            </tr>
                          ))}

                          {/* Fila de precios granulares — debajo de todas las sucursales */}
                          {article.priceGranular && (
                            <tr key={`${row.id}:prices`}>
                              <td
                                colSpan={4 + visiblePrintColumns.length}
                                className={[cellStyle, css.td10].filter(Boolean).join(" ")} 
                              >
                                Costo X Variante$
                              </td>
                              {visibleSizes.map((size) => {
                                const hasSpecific = !!row.prices?.[size.name];
                                const hasFallback = !!article.price;
                                const missing = !hasSpecific && !hasFallback;
                                return (
                                  <td key={size.id} className={cellStyle}>
                                    <input
                                      type="number"
                                      min={0}
                                      placeholder={missing ? "falta" : ""}
                                      value={row.prices?.[size.name] ?? ""}
                                      onChange={(e) => {
                                        const newPrices = {
                                          ...(row.prices || {}),
                                          [size.name]: e.target.value,
                                        };
                                        updateRow(row.id, {
                                          prices: newPrices,
                                        });
                                      }}
                                      className={css.input4} style={{ background: missing
                                          ? "color-mix(in srgb, var(--cs-error) 12%, transparent)"
                                          : "transparent", borderTop: `1px solid ${missing ? "var(--cs-error)" : "var(--cs-borde)"}`, color: missing
                                          ? "var(--cs-error)"
                                          : "var(--cs-texto-secundario)" }}
                                    />
                                  </td>
                                );
                              })}
                              <td className={cellStyle} />
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <SizePickerModal
                opened={sizePickerOpen}
                onClose={() => setSizePickerOpen(false)}
                sizeAttributes={sizeAttributes}
                currentSizes={article.sizes}
                currentSizeAttributeId={article.sizeAttributeId}
                onConfirm={handleSizeConfirm}
              />
            </div>{/* end readOnlyQuantities wrapper */}

            {/* Add row — outside readOnlyQuantities so it works in edit mode on confirmed orders */}
            {!readOnly && (
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                leftSection={<Plus size={12} />}
                mt="xs"
                onClick={addRow}
                className={css.button3}
              >
                color
              </Button>
            )}
            </Tabs.Panel>

            {/* Atributos tab */}
            <Tabs.Panel value="attributes" pt="sm">
              <ArticleAttributes
                article={article}
                colorAttributeId={colorAttributeId}
                sizeAttributeId={sizeAttributeId}
                allAttributes={allAttributes}
                onChangeTab={setActiveTab}
                onChange={onChange}
                missingRequiredKeys={missingRequiredKeys}
                onRefreshAttributes={handleRefreshAttributes}
                readOnly={readOnly}
              />
            </Tabs.Panel>

            {/* Datos Web tab */}
            <Tabs.Panel value="description" pt="sm">
              <Stack gap="md">
                {/* ── SECCIÓN IMÁGENES ── */}
                <div>
                  <Text size="sm" fw={600} mb="xs" c="var(--cs-texto-secundario)">
                    Imágenes por color
                  </Text>

                  {!article.category ? (
                    <Text size="xs" c="dimmed">
                      Ingresá la categoría del artículo antes de subir imágenes.
                    </Text>
                  ) : !article.referencia ? (
                    <Text size="xs" c="dimmed">
                      Ingresá el código de referencia antes de subir imágenes.
                    </Text>
                  ) : article.rows.filter((r) => r.color).length === 0 ? (
                    <Text size="xs" c="dimmed">
                      Cargá colores en el tab Cantidades para poder subir
                      imágenes.
                    </Text>
                  ) : (
                    <Stack gap="sm">
                      {Array.from(
                        new Map(
                          article.rows
                            .filter((r) => r.color)
                            .map((r) => [r.color!.name, r.color!]),
                        ).values(),
                      ).map((color) => {
                        const images = article.colorImages[color.name] || [];
                        const isUploading = uploadingColors.has(color.name);

                        return (
                          <div
                            key={color.name}
                            tabIndex={0}
                            onFocus={() => setFocusedColor(color.name)}
                            onBlur={() => setFocusedColor(null)}
                            onPaste={(e) => {
                              if (isUploading) return;
                              const items = Array.from(e.clipboardData.items);
                              const imageFiles = items
                                .filter((item) =>
                                  item.type.startsWith("image/"),
                                )
                                .map((item) => item.getAsFile())
                                .filter((f): f is File => f !== null);
                              if (imageFiles.length === 0) return;
                              e.preventDefault();
                              const dt = new DataTransfer();
                              imageFiles.forEach((f) => dt.items.add(f));
                              handleImageUpload(color.name, dt.files);
                            }}
                            className={css.div11} style={{ border:
                                focusedColor === color.name
                                  ? "1px solid var(--cs-acento)"
                                  : "1px solid var(--cs-borde)", boxShadow:
                                focusedColor === color.name
                                  ? "0 0 0 2px color-mix(in srgb, var(--cs-acento) 25%, transparent)"
                                  : "none" }}
                          >
                            <Group justify="space-between" mb="xs">
                              <Text size="sm" fw={600}>
                                {color.name}
                              </Text>
                              <Text size="xs" c="dimmed">
                                {images.filter((i) => !i.error).length} imagen
                                {images.filter((i) => !i.error).length !== 1
                                  ? "es"
                                  : ""}
                              </Text>
                            </Group>

                            {images.length > 0 && (
                              <div
                                className={css.div12}
                              >
                                {images.map((img) => (
                                  <div
                                    key={img.id}
                                    className={css.div13} style={{ border: img.error
                                        ? "1px solid var(--cs-error)"
                                        : "1px solid var(--cs-borde)" }}
                                  >
                                    {img.error ? (
                                      <div
                                        className={css.div14}
                                      >
                                        <Text
                                          size="xs"
                                          c="red"
                                          ta="center"
                                          lh={1.2}
                                        >
                                          Error
                                        </Text>
                                        <Text
                                          size="xs"
                                          c="dimmed"
                                          ta="center"
                                          lh={1.2}
                                        >
                                          {img.fileName}
                                        </Text>
                                      </div>
                                    ) : !img.previewUrl ? (
                                      <div
                                        className={css.div14}
                                      >
                                        <Text
                                          size="xs"
                                          c="dimmed"
                                          ta="center"
                                          lh={1.2}
                                        >
                                          {img.fileName}
                                        </Text>
                                      </div>
                                    ) : (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={img.previewUrl}
                                        alt={img.fileName}
                                        className={css.img1}
                                      />
                                    )}

                                    <ActionIcon
                                      size="xs"
                                      color="red"
                                      variant="filled"
                                      className={css.actionIcon6}
                                      onClick={() =>
                                        handleRemoveImage(color.name, img.id)
                                      }
                                    >
                                      <X size={10} />
                                    </ActionIcon>
                                  </div>
                                ))}
                              </div>
                            )}

                            {!readOnly && (
                              <label
                                className={css.label1} style={{ cursor: isUploading
                                    ? "not-allowed"
                                    : "pointer", color: isUploading
                                    ? "var(--cs-texto-atenuado)"
                                    : "var(--cs-acento)" }}
                              >
                                {isUploading ? (
                                  <>
                                    <Loader size={12} color="amber" />
                                    Subiendo...
                                  </>
                                ) : (
                                  <>
                                    <Plus size={12} />
                                    Agregar imágenes
                                    <span
                                      className={css.span6}
                                    >
                                      · o hacé click acá y pegá con Ctrl+V
                                    </span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,image/gif"
                                  multiple
                                  disabled={isUploading}
                                  className={css.input5}
                                  onChange={(e) => {
                                    if (e.target.files) {
                                      handleImageUpload(
                                        color.name,
                                        e.target.files,
                                      );
                                      e.target.value = "";
                                    }
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </Stack>
                  )}
                </div>

                {/* Divider */}
                <div
                  className={css.div15}
                />

                {/* ── SECCIÓN DESCRIPCIÓN ── */}
                <div>
                  <Text size="sm" fw={600} mb="xs" c="var(--cs-texto-secundario)">
                    Descripción para la web
                  </Text>

                  <Stack gap="xs">
                    <div className={css.div16}>
                      <Textarea
                        placeholder={
                          isGenerating
                            ? ""
                            : "Escribí una sugerencia para guiar la descripción (opcional).\nEj: Remera ideal para el río, muy fresca y cómoda."
                        }
                        minRows={5}
                        autosize
                        disabled={isGenerating}
                        value={article.description}
                        onChange={(e) =>
                          onChange({
                            ...article,
                            description: e.currentTarget.value,
                          })
                        }
                        styles={{
                          input: {
                            opacity: isGenerating ? 0.4 : 1,
                            transition: "opacity 0.2s",
                          },
                        }}
                      />
                      {isGenerating && (
                        <div
                          className={css.div17}
                        >
                          <Loader size="sm" color="amber" />
                          <Text size="xs" c="dimmed">
                            Generando descripción automática...
                          </Text>
                        </div>
                      )}
                    </div>

                    {generateError && (
                      <Text size="xs" c="red">
                        {generateError}
                      </Text>
                    )}

                    <Group justify="flex-end">
                      <Tooltip
                        label={
                          !article.name
                            ? "Ingresá el nombre del artículo primero"
                            : "Genera una descripción automática usando IA"
                        }
                        withArrow
                      >
                        <span>
                          <Button
                            variant="light"
                            color="amber"
                            size="xs"
                            disabled={!article.name || isGenerating}
                            loading={isGenerating}
                            onClick={handleGenerateDescription}
                            leftSection={<Sparkles size={14} />}
                          >
                            {isGenerating
                              ? "Generando..."
                              : "Generar descripción"}
                          </Button>
                        </span>
                      </Tooltip>
                    </Group>

                    <Text size="xs" c="dimmed">
                      La descripción generada se publicará en la web de Odoo.
                      Podés editarla antes de confirmar la orden.
                    </Text>
                  </Stack>
                </div>
              </Stack>
            </Tabs.Panel>

            {/* Códigos de Barra tab */}
            <Tabs.Panel value="barcodes">
              <BarcodeTab
                article={article}
                onChange={onChange}
                readOnly={readOnly}
              />
            </Tabs.Panel>
          </div>
          {/* end readOnly panel wrapper */}
        </Tabs>

        {totalUnits > 0 && (
          <div
            className={css.div18}
          >
            <Text size="xs" c="dimmed">
              {totalUnits} {totalUnits === 1 ? "unidad" : "unidades"}
            </Text>
            {articleSubtotal > 0 && (
              <>
                <span
                  className={css.span7}
                >
                  ·
                </span>
                <Text
                  size="xs"
                  fw={600}
                  className={css.text1}
                >
                  Subtotal $
                  {articleSubtotal.toLocaleString("es-AR", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </Text>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
