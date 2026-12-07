"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Group,
  Text,
  ActionIcon,
  Tooltip,
  Modal,
  Stack,
} from "@mantine/core";
import { Plus, Eye, CheckCheck, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useInventories } from "@/hooks/useInventories";
import { useInventory } from "@/hooks/useInventory";
import { usePagination } from "@/hooks/usePagination";
import { InventoryStatusBadge } from "@/components/inventario/InventoryStatusBadge";
import { NuevoInventarioModal } from "@/components/inventario/NuevoInventarioModal";
import { ResumenModal } from "@/components/inventario/ResumenModal";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { PaginationControls } from "@/components/ui/PaginationControls";
import type { LocalInventorySummary } from "@/types";
import { PageHeader } from "@/components/ui/Base";
import css from "./page.module.css";

const PAGE_SIZE = 30;

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function InventarioPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pagination = usePagination(PAGE_SIZE);
  const [nuevoOpen, setNuevoOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<LocalInventorySummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resumenInvId, setResumenInvId] = useState<number | null>(null);

  const { data, isLoading } = useInventories({ limit: PAGE_SIZE, offset: pagination.offset });

  const inventories = data?.data ?? [];

  function handleConfirmar(inv: LocalInventorySummary) {
    setResumenInvId(inv.id);
  }

  function handleEliminar(inv: LocalInventorySummary) {
    setDeleteConfirm(inv);
  }

  async function executeDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      await fetch(`/api/inventario/${deleteConfirm.id}`, { method: "DELETE" });
      queryClient.invalidateQueries({ queryKey: ["inventories"] });
      setDeleteConfirm(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className={css.div1}>
      {/* Header */}
      <PageHeader
        titulo="Inventario"
        subtitulo={<>{data?.total ?? 0} inventario{(data?.total ?? 0) !== 1 ? "s" : ""} registrado{(data?.total ?? 0) !== 1 ? "s" : ""}</>}
        acciones={
        <Button leftSection={<Plus size={16} />} onClick={() => setNuevoOpen(true)}>Nuevo inventario</Button>
      } />

      {/* Table */}
      {isLoading ? (
        <LoadingSpinner size={20} label="Cargando..." />
      ) :inventories.length === 0 ? (
        <div
          className={css.div2}
        >
          <Text size="sm" mb={8}>No hay inventarios registrados</Text>
          <Button
            size="xs"
            variant="subtle"
            color="amber"
            leftSection={<Plus size={14} />}
            onClick={() => setNuevoOpen(true)}
          >
            Crear el primero
          </Button>
        </div>
      ) : (
        <>
          <div className={css.div3}>
            <table
              className={css.table1}
            >
              <thead>
                <tr className={css.tr1}>
                  {["#", "Nombre", "Depósito", "Estado", "Artículos", "Fecha Conteo", "Creado por", "Acciones"].map(
                    (h) => (
                      <th
                        key={h}
                        className={css.th1}
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {inventories.map((inv) => (
                  <tr
                    key={inv.id}
                    className={css.tr2}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--cs-superficie-2)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.background = "transparent";
                    }}
                  >
                    <td className={css.td1}>
                      #{inv.id}
                    </td>
                    <td className={css.td2}>
                      {inv.name ?? <span className={css.span1}>—</span>}
                    </td>
                    <td className={css.td3}>
                      {inv.warehouseName}
                    </td>
                    <td className={css.td4}>
                      <InventoryStatusBadge status={inv.status} />
                    </td>
                    <td className={css.td2}>
                      {inv.articleCount}
                    </td>
                    <td className={css.td5}>
                      {inv.countDate ? inv.countDate.split("-").reverse().join("/") : formatDate(inv.createdAt)}
                    </td>
                    <td className={css.td6}>
                      {inv.createdByName ?? <span className={css.span2}>—</span>}
                    </td>
                    <td className={css.td4}>
                      <Group gap={4} wrap="nowrap">
                        <Tooltip label="Ver detalle" withArrow>
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            size="sm"
                            onClick={() => router.push(`/inventario/${inv.id}`)}
                          >
                            <Eye size={14} />
                          </ActionIcon>
                        </Tooltip>

                        {inv.status === "BORRADOR" && (
                          <Tooltip
                            label={inv.articleCount === 0 ? "Sin artículos — no se puede confirmar" : "Confirmar / Aplicar"}
                            withArrow
                          >
                            <ActionIcon
                              variant="subtle"
                              color="green"
                              size="sm"
                              disabled={inv.articleCount === 0}
                              onClick={() => handleConfirmar(inv)}
                            >
                              <CheckCheck size={14} />
                            </ActionIcon>
                          </Tooltip>
                        )}

                        <Tooltip label="Eliminar" withArrow>
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            size="sm"
                            onClick={() => handleEliminar(inv)}
                          >
                            <Trash2 size={14} />
                          </ActionIcon>
                        </Tooltip>
                      </Group>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <PaginationControls
            total={data?.total ?? 0}
            offset={pagination.offset}
            limit={PAGE_SIZE}
            onNext={pagination.goNext}
            onPrev={pagination.goPrev}
            entityLabel={`inventario${(data?.total ?? 0) !== 1 ? "s" : ""}`}
          />
        </>
      )}

      {/* Nuevo inventario modal */}
      <NuevoInventarioModal opened={nuevoOpen} onClose={() => setNuevoOpen(false)} />

      {/* Resumen modal (revision / confirmar) */}
      {resumenInvId !== null && (
        <ResumenModalFetcher
          invId={resumenInvId}
          onClose={() => setResumenInvId(null)}
          onSuccess={() => {
            setResumenInvId(null);
          }}
        />
      )}

      {/* Delete confirm modal */}
      <Modal
        opened={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        title="Eliminar Inventario"
        centered
        size="sm"
      >
        <Stack>
          <Text size="sm" c="dimmed">
            ¿Estás seguro de eliminar el inventario <strong>#{deleteConfirm?.id}</strong>?
            Esta acción no tiene vuelta atrás.
          </Text>
          <Group justify="flex-end" gap="xs">
            <Button variant="subtle" color="gray" size="sm" onClick={() => setDeleteConfirm(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button color="red" size="sm" loading={deleting} onClick={executeDelete}>
              Eliminar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </div>
  );
}

// Wrapper que fetchea el inventario completo para pasarlo al ResumenModal
function ResumenModalFetcher({
  invId,
  onClose,
  onSuccess,
}: {
  invId: number;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { data: inventory, isLoading } = useInventory(invId);

  if (isLoading || !inventory) return null;

  return (
    <ResumenModal
      opened
      onClose={onClose}
      inventory={inventory}
      articles={inventory.articles}
      onSuccess={onSuccess}
    />
  );
}
