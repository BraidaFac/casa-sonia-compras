"use client";
import { Button, Group } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { Save, Send } from "lucide-react";
import { MQ_MOVIL } from "@/lib/breakpoints";
import css from "./OrderFormFooter.module.css";

interface OrderFormFooterProps {
  onBack: () => void;
  onSaveDraft: () => void;
  onConfirm?: () => void;
  isSaving: boolean;
  isConfirming: boolean;
  showConfirm?: boolean;
  isNewOrder?: boolean;
}

export function OrderFormFooter({
  onBack,
  onSaveDraft,
  onConfirm,
  isSaving,
  isConfirming,
  showConfirm = false,
  isNewOrder,
}: OrderFormFooterProps) {
  const isMobile = useMediaQuery(MQ_MOVIL);

  return (
    <div
      className={`footer-bar-pad ${css.div1}`}
      
    >
      {!isNewOrder ? (
        <Button
          variant="subtle"
          color="gray"
          onClick={onBack}
          size="sm"
          disabled={isSaving || isConfirming}
        >
          ← Volver
        </Button>
      ) : (
        <div />
      )}

      <Group gap={isMobile ? "xs" : "sm"} align="center">
        <Button
          variant={showConfirm ? "outline" : "filled"}
          color="amber"
          size="sm"
          leftSection={!isMobile ? <Save size={14} /> : undefined}
          onClick={onSaveDraft}
          loading={isSaving}
          disabled={isConfirming}
        >
          {isMobile ? <Save size={14} /> : "Guardar"}
        </Button>

        {showConfirm && (
          <Button
            color="amber"
            size="sm"
            leftSection={!isMobile ? <Send size={14} /> : undefined}
            onClick={onConfirm}
            loading={isConfirming}
            disabled={isSaving}
          >
            {isMobile ? <Send size={14} /> : "Confirmar Orden"}
          </Button>
        )}
      </Group>
    </div>
  );
}
