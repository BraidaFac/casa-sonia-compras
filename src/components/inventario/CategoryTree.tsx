"use client";
import { useState, useMemo } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { InventoryArticle } from "@/types";
import css from "./CategoryTree.module.css";

interface CategoryTreeProps {
  articles: InventoryArticle[];
}

export function CategoryTree({ articles }: CategoryTreeProps) {
  // Collect unique leaf categories
  const leafCategories = useMemo(() => {
    const map = new Map<number, {
      categoryId: number;
      categoryName: string;
      categoryParentId: number | null;
      categoryParentName: string | null;
    }>();
    for (const a of articles) {
      if (!map.has(a.categoryId)) {
        map.set(a.categoryId, {
          categoryId: a.categoryId,
          categoryName: a.categoryName,
          categoryParentId: a.categoryParentId,
          categoryParentName: a.categoryParentName,
        });
      }
    }
    return Array.from(map.values());
  }, [articles]);

  // Group leaf categories by parent (null parent = top-level)
  const grouped = useMemo(() => {
    const byParent = new Map<string, typeof leafCategories>();
    for (const cat of leafCategories) {
      const key = cat.categoryParentId !== null ? String(cat.categoryParentId) : "__root__";
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(cat);
    }
    return byParent;
  }, [leafCategories]);

  const parentKeys = Array.from(grouped.keys());

  if (articles.length === 0) {
    return (
      <div className={css.div1}>
        Escaneá un artículo para comenzar.
      </div>
    );
  }

  return (
    <div>
      {parentKeys.map((parentKey) => {
        const cats = grouped.get(parentKey)!;
        const parentName = cats[0].categoryParentName;
        const isRoot = parentKey === "__root__";

        const parentArticles = articles.filter((a) =>
          cats.some((c) => c.categoryId === a.categoryId),
        );
        const parentTotal = parentArticles.reduce((s, a) => s + a.qty, 0);
        const parentDistinct = new Set(parentArticles.map((a) => a.varianteId)).size;

        return (
          <ParentSection
            key={parentKey}
            parentName={isRoot ? null : parentName}
            parentTotal={parentTotal}
            parentDistinct={parentDistinct}
            categories={cats}
            articles={articles}
          />
        );
      })}
    </div>
  );
}

function ParentSection({
  parentName,
  parentTotal,
  parentDistinct,
  categories,
  articles,
}: {
  parentName: string | null;
  parentTotal: number;
  parentDistinct: number;
  categories: { categoryId: number; categoryName: string }[];
  articles: InventoryArticle[];
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className={css.div2}>
      {parentName && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className={css.button1}
        >
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className={css.span1}>{parentName}</span>
          <span className={css.span2}>
            {parentDistinct} art. · {parentTotal} uds
          </span>
        </button>
      )}

      {expanded && categories.map((cat) => {
        const catArticles = articles.filter((a) => a.categoryId === cat.categoryId);
        return (
          <LeafCategory
            key={cat.categoryId}
            categoryName={cat.categoryName}
            articles={catArticles}
            indented={!!parentName}
          />
        );
      })}
    </div>
  );
}

function LeafCategory({
  categoryName,
  articles,
  indented,
}: {
  categoryName: string;
  articles: InventoryArticle[];
  indented: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const total = articles.reduce((s, a) => s + a.qty, 0);

  return (
    <div className={css.div3} style={{ marginLeft: indented ? 16 : 0 }}>
      <button
        onClick={() => setExpanded((v) => !v)}
        className={css.button2}
      >
        {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span className={css.span1}>{categoryName}</span>
        <span className={css.span3}>
          {articles.length} art. · {total} uds
        </span>
      </button>

      {expanded && (
        <table className={css.table1}>
          <tbody>
            {articles.map((a) => (
              <tr key={a.varianteId} className={css.tr1}>
                <td className={css.td1}>
                  {a.barcode}
                </td>
                <td className={css.td2}>{a.name}</td>
                <td className={css.td3}>
                  {a.brand}{a.brand && a.size ? " · " : ""}{a.size}
                </td>
                <td className={css.td4}>
                  {a.qty}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
