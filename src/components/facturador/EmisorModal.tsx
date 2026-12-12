"use client";
import { useState } from "react";
import { Alert, Button, Group, Modal, NumberInput, Select, Stack, Textarea, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useGuardarEmisor } from "@/hooks/useFacturacionConfig";
import type { EmisorDto } from "@/lib/facturadorConfig";

/** Alta (emisor undefined) o edición. La clave nunca se muestra: vacía = conservar la actual. */
export function EmisorModal({ emisor, onClose }: { emisor?: EmisorDto; onClose: () => void }) {
  const guardar = useGuardarEmisor();
  const [f, setF] = useState({
    cuit: emisor?.cuit ?? "",
    razonSocial: emisor?.razonSocial ?? "",
    puntoVenta: emisor?.puntoVenta ?? 1,
    entorno: emisor?.entorno ?? "HOMOLOGACION",
    certPem: "",
    keyPem: "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string | number | null) => setF((x) => ({ ...x, [k]: v ?? "" }));

  const enviar = () => {
    setError(null);
    guardar.mutate(
      { id: emisor?.id, ...f },
      {
        onSuccess: () => {
          notifications.show({ color: "green", message: emisor ? "Emisor actualizado" : "Emisor dado de alta" });
          onClose();
        },
        onError: (e) => setError(e.message),
      },
    );
  };

  return (
    <Modal opened onClose={onClose} title={emisor ? `Editar ${emisor.razonSocial}` : "Nuevo emisor"} size="lg">
      <Stack>
        {error && <Alert color="red">{error}</Alert>}
        <TextInput label="CUIT" description="11 dígitos, sin guiones" value={f.cuit} onChange={(e) => set("cuit")(e.currentTarget.value)} required />
        <TextInput label="Razón social" value={f.razonSocial} onChange={(e) => set("razonSocial")(e.currentTarget.value)} required />
        <Group grow>
          <NumberInput label="Punto de venta de ARCA" min={1} value={f.puntoVenta} onChange={set("puntoVenta")} required />
          <Select
            label="Entorno"
            data={[{ value: "HOMOLOGACION", label: "Homologación (pruebas)" }, { value: "PRODUCCION", label: "Producción" }]}
            value={f.entorno}
            onChange={set("entorno")}
            allowDeselect={false}
          />
        </Group>
        <Textarea
          label="Certificado (PEM)"
          placeholder={emisor ? "Dejar vacío para conservar el actual" : "-----BEGIN CERTIFICATE-----"}
          autosize minRows={3} maxRows={8}
          value={f.certPem}
          onChange={(e) => set("certPem")(e.currentTarget.value)}
          required={!emisor}
        />
        <Textarea
          label="Clave privada (PEM)"
          description="Se guarda cifrada y no se vuelve a mostrar"
          placeholder={emisor ? "Dejar vacío para conservar la actual" : "-----BEGIN PRIVATE KEY-----"}
          autosize minRows={3} maxRows={8}
          value={f.keyPem}
          onChange={(e) => set("keyPem")(e.currentTarget.value)}
          required={!emisor}
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancelar</Button>
          <Button onClick={enviar} loading={guardar.isPending}>Guardar</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
