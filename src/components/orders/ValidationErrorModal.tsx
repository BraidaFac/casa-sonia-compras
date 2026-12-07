"use client";
import { Modal, Button, Text } from "@mantine/core";
import css from "./ValidationErrorModal.module.css";

interface Props {
  opened: boolean;
  onClose: () => void;
  warnings: string[];
  onEdit: () => void;
}

export function ValidationErrorModal({ opened, onClose, warnings, onEdit }: Props) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      withCloseButton={false}
      centered
      size="sm"
      padding={0}
      radius="md"
      styles={{
        content: {
          background: "var(--cs-superficie)",
          border: "1px solid var(--cs-borde)",
          overflow: "hidden",
        },
        body: { padding: 0 },
      }}
    >
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div
        className={css.div1}
      >
        {/* Icon */}
        <div
          className={css.div2}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 22 22"
            fill="none"
            aria-hidden
          >
            <path
              d="M11 2L20.5 19H1.5L11 2Z"
              stroke="var(--cs-acento)"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M11 9v4"
              stroke="var(--cs-acento)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="11" cy="15.5" r="0.8" fill="var(--cs-acento)" />
          </svg>
        </div>

        {/* Title + subtitle */}
        <div>
          <Text
            size="md"
            fw={600}
            className={css.text1}
          >
            Datos incompletos
          </Text>
          <Text
            size="sm"
            className={css.text2}
          >
            Completá estos campos antes de confirmar la orden.
          </Text>
        </div>
      </div>

      {/* ── Warning list ──────────────────────────────────────────────────── */}
      <div
        className={css.div3}
      >
        {warnings.map((w, i) => (
          <div
            key={i}
            className={css.div4} style={{ borderBottom:
                i < warnings.length - 1
                  ? "1px solid var(--cs-borde)"
                  : undefined }}
          >
            {/* Amber bullet */}
            <span
              className={css.span1}
            />
            <Text
              size="sm"
              className={css.text3}
            >
              {w}
            </Text>
          </div>
        ))}
      </div>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <div
        className={css.div5}
      >
        <Button variant="default" size="sm" onClick={onClose}>
          Cerrar
        </Button>
        <Button color="amber" size="sm" onClick={onEdit}>
          Ir a editar
        </Button>
      </div>
    </Modal>
  );
}
