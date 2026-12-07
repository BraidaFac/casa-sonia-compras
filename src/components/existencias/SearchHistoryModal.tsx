"use client";
import { Modal, Text, ScrollArea } from "@mantine/core";
import { History, Clock } from "lucide-react";
import type { SearchHistoryEntry } from "@/types";
import css from "./SearchHistoryModal.module.css";

interface SearchHistoryModalProps {
  opened: boolean;
  onClose: () => void;
  entries: SearchHistoryEntry[];
  onSelect: (entry: SearchHistoryEntry) => void;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SearchHistoryModal({
  opened,
  onClose,
  entries,
  onSelect,
}: SearchHistoryModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Text fw={700} size="md" className={css.text1}>
          Historial de consultas
        </Text>
      }
      centered
      size="md"
      overlayProps={{ blur: 2, backgroundOpacity: 0.55 }}
    >
      {entries.length === 0 ? (
        <div className={css.div1}>
          <History size={32} color="var(--cs-texto-atenuado)" className={css.history1} />
          <Text c="dimmed" size="sm">
            Sin consultas previas
          </Text>
        </div>
      ) : (
        <ScrollArea.Autosize mah={400}>
          <div className={css.div2}>
            {entries.map((entry) => (
              <button
                key={entry.id}
                onClick={() => {
                  onSelect(entry);
                  onClose();
                }}
                className={css.button1}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = "var(--cs-superficie)")
                }
                onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
              >
                {entry.thumbUrl ? (
                  <img
                    src={entry.thumbUrl}
                    alt=""
                    className={css.img1}
                  />
                ) : (
                  <div
                    className={css.div3}
                  >
                    <History size={16} color="var(--cs-texto-atenuado)" />
                  </div>
                )}
                <div className={css.div4}>
                  <Text
                    size="sm"
                    fw={500}
                    className={css.text2}
                  >
                    {entry.productName}
                  </Text>
                  {entry.productRef && (
                    <Text size="xs" c="dimmed">
                      {entry.productRef}
                    </Text>
                  )}
                </div>
                <div
                  className={css.div5}
                >
                  <Clock size={11} color="var(--cs-texto-atenuado)" />
                  <Text size="xs" c="dimmed">
                    {formatDate(entry.searchedAt)}
                  </Text>
                </div>
              </button>
            ))}
          </div>
        </ScrollArea.Autosize>
      )}
    </Modal>
  );
}
