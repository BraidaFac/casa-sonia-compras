"use client";
import { useMemo, useState } from "react";
import { Modal, ScrollArea, Text } from "@mantine/core";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Article } from "@/types";
import { computeOrderSummary, type CategorySummary } from "@/lib/orderSummary";
import css from "./ResumenModal.module.css";

interface Props {
  opened: boolean;
  onClose: () => void;
  articles: Article[];
}

// ── Tree types ────────────────────────────────────────────────────────────────

interface TreeNode {
  label: string;
  completeName: string;
  children: Map<string, TreeNode>;
  summary?: CategorySummary; // only on leaves
  totalUnits: number;
  totalCost: number;
  avgCost: number;
}

function buildTree(summaries: CategorySummary[]): Map<string, TreeNode> {
  const root = new Map<string, TreeNode>();
  for (const summary of summaries) {
    const parts = summary.completeName.split(" / ");
    let level = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const pathSoFar = parts.slice(0, i + 1).join(" / ");
      if (!level.has(part)) {
        level.set(part, {
          label: part,
          completeName: pathSoFar,
          children: new Map(),
          totalUnits: 0,
          totalCost: 0,
          avgCost: 0,
        });
      }
      const node = level.get(part)!;
      if (i === parts.length - 1) node.summary = summary;
      node.totalUnits += summary.totalUnits;
      node.totalCost += summary.totalCost;
      node.avgCost = node.totalUnits > 0 ? node.totalCost / node.totalUnits : 0;
      level = node.children;
    }
  }
  return root;
}

// ── Shared styles ─────────────────────────────────────────────────────────────

const thBase = css.kThBase;

const thAccent = `${thBase} ${css.kThAccent}`;

const tdBase = css.kTdBase;

const tdAccent = `${tdBase} ${css.kTdAccent}`;

const tdZero = `${tdBase} ${css.kTdZero}`;

function formatCost(n: number): string {
  return "$" + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ── Size table (leaf level) ───────────────────────────────────────────────────

function SizeTable({ summary }: { summary: CategorySummary }) {
  return (
    <div className={css.div1}>
      <table className={css.table1}>
        <thead>
          <tr>
            <th scope="col" className={[thBase, css.th1].filter(Boolean).join(" ")} >
              —
            </th>
            {summary.canonicalSizes.map((cs) => (
              <th scope="col" key={cs} className={[thBase, css.th2].filter(Boolean).join(" ")} >{cs}</th>
            ))}
            <th scope="col" className={[thAccent, css.th3].filter(Boolean).join(" ")} >Total</th>
            <th scope="col" className={[thAccent, css.th4].filter(Boolean).join(" ")} >Costo total</th>
            <th scope="col" className={[thAccent, css.th4].filter(Boolean).join(" ")} >Costo prom.</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={`${tdBase} ${css.kTdLabel}`}>
              Totales
            </td>
            {summary.canonicalSizes.map((cs) => {
              const qty = summary.quantityBySize[cs] ?? 0;
              return (
                <td key={cs} className={qty === 0 ? tdZero : tdBase}>
                  {qty === 0 ? "—" : qty}
                </td>
              );
            })}
            <td className={tdAccent}>{summary.totalUnits}</td>
            <td className={tdAccent}>{formatCost(summary.totalCost)}</td>
            <td className={tdAccent}>{formatCost(summary.avgCost)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ── Tree node row (recursive) ─────────────────────────────────────────────────

function TreeNodeRow({ node, depth }: { node: TreeNode; depth: number }) {
  const [expanded, setExpanded] = useState(false);
  const isLeaf = node.children.size === 0;
  const isTopLevel = depth === 0;
  const indent = depth * 20;

  const sortedChildren = useMemo(
    () =>
      Array.from(node.children.entries()).sort(([a], [b]) =>
        a.localeCompare(b, "es"),
      ),
    [node.children],
  );

  return (
    <div className={css.div2}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={css.button1} style={{ background: isTopLevel
            ? "color-mix(in srgb, var(--cs-acento) 9%, transparent)"
            : "var(--cs-superficie-2)", border: `1px solid ${isTopLevel ? "color-mix(in srgb, var(--cs-acento) 28%, transparent)" : "var(--cs-borde)"}`, padding: isTopLevel ? "9px 12px" : "6px 12px", paddingLeft: 12 + indent }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background = isTopLevel
            ? "color-mix(in srgb, var(--cs-acento) 14%, transparent)"
            : "var(--cs-superficie-3)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = isTopLevel
            ? "color-mix(in srgb, var(--cs-acento) 9%, transparent)"
            : "var(--cs-superficie-2)";
        }}
      >
        {expanded ? (
          <ChevronDown size={13} color={isTopLevel ? "var(--cs-acento)" : "var(--cs-texto-atenuado)"} />
        ) : (
          <ChevronRight size={13} color={isTopLevel ? "var(--cs-acento)" : "var(--cs-texto-atenuado)"} />
        )}

        <span
          className={css.span1} style={{ fontSize: isTopLevel ? "var(--cs-tam-texto-chico)" : "var(--cs-tam-etiqueta)", fontWeight: isTopLevel ? 700 : 500, color: isTopLevel ? "var(--cs-acento)" : "var(--cs-texto)", letterSpacing: isTopLevel ? "0.05em" : 0, textTransform: isTopLevel ? "uppercase" : "none" }}
        >
          {node.label}
        </span>

        <div
          className={css.div3}
        >
          <span className={css.span2}>{node.totalUnits} u.</span>
          <span className={css.span3}>{formatCost(node.totalCost)}</span>
          {node.totalUnits > 0 && (
            <span className={css.span4}>{formatCost(node.avgCost)}/u.</span>
          )}
        </div>
      </button>

      {expanded && (
        <div className={css.div4} style={{ marginLeft: indent + 12 }}>
          {isLeaf && node.summary ? (
            <SizeTable summary={node.summary} />
          ) : (
            sortedChildren.map(([, child]) => (
              <TreeNodeRow key={child.completeName} node={child} depth={depth + 1} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────────────────────

export function ResumenModal({ opened, onClose, articles }: Props) {
  const summaries = useMemo(() => computeOrderSummary(articles), [articles]);
  const tree = useMemo(() => buildTree(summaries), [summaries]);

  const rootEntries = useMemo(
    () =>
      Array.from(tree.entries()).sort(([a], [b]) => a.localeCompare(b, "es")),
    [tree],
  );

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="Resumen de orden"
      size="xl"
      scrollAreaComponent={ScrollArea.Autosize}
      styles={{
        content: { background: "var(--cs-superficie)" },
        header: { background: "var(--cs-superficie)", borderBottom: "1px solid var(--cs-borde)" },
        title: { fontSize: "var(--cs-tam-texto)", fontWeight: 600, color: "var(--cs-texto)" },
      }}
    >
      {rootEntries.length === 0 ? (
        <Text
          size="sm"
          className={css.text1}
        >
          No hay artículos cargados.
        </Text>
      ) : (
        <div className={css.div5}>
          {rootEntries.map(([, node]) => (
            <TreeNodeRow key={node.completeName} node={node} depth={0} />
          ))}
        </div>
      )}
    </Modal>
  );
}
