"use client";
import { useState } from "react";
import { Badge, Group, Select, Text } from "@mantine/core";
import { DateInput } from "@/components/ui/DateInput";
import { SupplierSearch } from "@/components/orders/SupplierSearch";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { useOdooOrders } from "@/hooks/useOdooOrders";
import { usePagination } from "@/hooks/usePagination";
import type { Supplier } from "@/types";
import { PageHeader } from "@/components/ui/Base";
import css from "./page.module.css";

const PAGE_SIZE = 30;

const STATE_LABELS: Record<string, { label: string; color: string }> = {
  draft: { label: "Borrador", color: "gray" },
  sent: { label: "Enviada", color: "yellow" },
  purchase: { label: "Confirmada", color: "green" },
};

function formatDate(d: string) {
  if (!d) return "-";
  return d.split(" ")[0].split("-").reverse().join("/");
}

export default function OdooOrdersPage() {
  const pagination = usePagination(PAGE_SIZE);
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [stateFilter, setStateFilter] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState<Date | null>(null);
  const [dateTo, setDateTo] = useState<Date | null>(null);

  const { data, isLoading } = useOdooOrders({
    offset: pagination.offset,
    limit: PAGE_SIZE,
    supplierId: supplier?.id,
    state: stateFilter ?? undefined,
    dateFrom: dateFrom ? dateFrom.toISOString().split("T")[0] : undefined,
    dateTo: dateTo ? dateTo.toISOString().split("T")[0] : undefined,
  });

  const orders = data?.orders ?? [];

  return (
    <div className={css.div1}>
      {/* Header */}
      <PageHeader titulo="Historial Odoo" subtitulo="Vista de solo lectura de órdenes en Odoo." />

      {/* Filters */}
      <Group mb="lg" gap="md" align="flex-end" wrap="wrap">
        <div>
          <Text size="xs" c="dimmed" fw={500} mb={4}>Proveedor</Text>
          <SupplierSearch
            value={supplier}
            onChange={(v) => { setSupplier(v); pagination.reset(); }}
          />
        </div>
        <Select
          label={<Text size="xs" c="dimmed" fw={500}>Estado</Text>}
          placeholder="Todos"
          data={[
            { value: "draft", label: "Borrador" },
            { value: "sent", label: "Enviada" },
            { value: "purchase", label: "Confirmada" },
          ]}
          value={stateFilter}
          onChange={(v) => { setStateFilter(v); pagination.reset(); }}
          clearable
          w={160}
          size="sm"
        />
        <DateInput
          label={<Text size="xs" c="dimmed" fw={500}>Desde</Text>}
          value={dateFrom}
          onChange={(d) => { setDateFrom(d); pagination.reset(); }}
          clearable
          w={150}
          size="sm"
        />
        <DateInput
          label={<Text size="xs" c="dimmed" fw={500}>Hasta</Text>}
          value={dateTo}
          onChange={(d) => { setDateTo(d); pagination.reset(); }}
          clearable
          w={150}
          size="sm"
        />
      </Group>

      {isLoading ? (
        <LoadingSpinner size={20} label="Cargando desde Odoo..." />
      ) :orders.length === 0 ? (
        <div
          className={css.div2}
        >
          <Text size="sm">No hay órdenes</Text>
        </div>
      ) : (
        <>
          <div className={css.div3}>
            <table className={css.table1}>
              <thead>
                <tr className={css.tr1}>
                  {["N° Orden", "Proveedor", "Estado", "Fecha", "Total"].map((h) => (
                    <th
                      key={h}
                      className={css.th1}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.map((row) => {
                  const cfg = STATE_LABELS[row.state] ?? { label: row.state, color: "gray" };
                  const proveedorName = Array.isArray(row.partner_id) ? row.partner_id[1] : "";
                  return (
                    <tr
                      key={row.id}
                      className={css.tr2}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--cs-superficie-2)"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
                    >
                      <td className={css.td1}>
                        {row.name}
                      </td>
                      <td className={css.td2}>
                        {proveedorName}
                      </td>
                      <td className={css.td3}>
                        <Badge color={cfg.color} variant="light" size="sm">{cfg.label}</Badge>
                      </td>
                      <td className={css.td4}>
                        {formatDate(row.date_order)}
                      </td>
                      <td className={css.td5}>
                        ${row.amount_total.toLocaleString("es-AR", { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PaginationControls
            total={data?.total ?? 0}
            offset={pagination.offset}
            limit={PAGE_SIZE}
            onNext={pagination.goNext}
            onPrev={pagination.goPrev}
            entityLabel={`orden${(data?.total ?? 0) !== 1 ? "es" : ""}`}
          />
        </>
      )}
    </div>
  );
}
