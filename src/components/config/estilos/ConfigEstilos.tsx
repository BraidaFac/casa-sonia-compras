"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionIcon, Alert, Button, ColorInput, DEFAULT_THEME, FileInput, Group, Modal, NumberInput, Select, Text, TextInput, Tooltip, useMantineColorScheme } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { RotateCcw, Trash2, Upload } from "lucide-react";
import { Card, SectionTitle, Subtitle } from "@/components/ui/Base";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ErrorEstilos, useBorrarFuente, useEstilos, useGuardarEstilos, useRestaurarEstilos, useSubirFuente } from "@/hooks/useEstilos";
import {
  CONTRASTE_MINIMO, FUENTES_PRECARGADAS, PARES_CONTRASTE, PESOS, SOMBRAS, TOKEN_POR_CLAVE, TOKENS,
  contraste, declaracionesTema, esquemaDeColor, familiaDe, idFuenteSubida, paletasMantine, parsearColor, temaEfectivo,
  type DefToken, type GrupoToken, type Overrides, type ValorToken,
} from "@/lib/estilosTema";
import type { FuenteSubidaDto } from "@/lib/estilosDb";
import s from "./ConfigEstilos.module.css";

const GRUPOS: { grupo: GrupoToken; titulo: string; ayuda: string }[] = [
  { grupo: "colores", titulo: "Colores", ayuda: "Colores generales de la app: fondos, textos, color principal y colores de avisos." },
  { grupo: "tipografia", titulo: "Letras", ayuda: "Tipo de letra y color de títulos, subtítulos, texto y números." },
  { grupo: "tamanos", titulo: "Tamaños y esquinas", ayuda: "Tamaño de las letras y cuánto se redondean las esquinas." },
  { grupo: "componentes", titulo: "Partes de la pantalla", ayuda: "Botones, tarjetas, tablas, campos, menú lateral y etiquetas. Si no les cambiás el valor, usan el de la sección general." },
];

const SOMBRA_LABEL: Record<string, string> = { ninguna: "Sin sombra", suave: "Suave", media: "Media", fuerte: "Fuerte" };

/** Configuración → Estilos (solo ADMIN): tema global con vista previa en vivo. */
export function ConfigEstilos() {
  const { data, isLoading, error } = useEstilos();
  if (isLoading) return <LoadingSpinner size={20} label="Cargando estilos…" />;
  if (error || !data) return <Alert color="red">{(error as Error)?.message ?? "No se pudieron cargar los estilos"}</Alert>;
  return <Editor guardado={data.overrides} fuentes={data.fuentes} />;
}

const PALETAS_ESTADO = ["red", "green", "yellow", "orange", "blue", "gray"] as const;

/** El borrador solo se previsualiza si todos sus colores son válidos (ColorInput emite valores a medio escribir). */
const coloresValidos = (b: Overrides) =>
  Object.entries(b).every(([k, v]) => TOKEN_POR_CLAVE[k]?.tipo !== "color" || parsearColor(String(v)) !== null);

/** Aplica el borrador como variables inline en <html>; devuelve la función que las quita. */
function useVistaPrevia(borrador: Overrides, idsSubidas: number[], activa: boolean) {
  const aplicadas = useRef<string[]>([]);
  const { colorScheme } = useMantineColorScheme();
  const esquemaActual = colorScheme === "light" ? "light" : "dark";
  useEffect(() => {
    const html = document.documentElement;
    const raiz = html.style;
    const quitar = () => {
      aplicadas.current.forEach((k) => raiz.removeProperty(k));
      aplicadas.current = [];
      html.setAttribute("data-mantine-color-scheme", esquemaActual); // el forzado por el provider (tema guardado)
    };
    quitar();
    if (!activa || !coloresValidos(borrador)) return quitar;
    html.setAttribute("data-mantine-color-scheme", esquemaDeColor(borrador));
    const vars: Record<string, string> = { ...declaracionesTema(borrador, idsSubidas) };
    // Las paletas de estado se emiten siempre: si el borrador vuelve un token al default, se ve el default y no el guardado.
    const paletas = { ...Object.fromEntries(PALETAS_ESTADO.map((n) => [n, [...DEFAULT_THEME.colors[n]]])), ...paletasMantine(borrador) };
    for (const [nombre, tonos] of Object.entries(paletas)) {
      tonos.forEach((t, i) => { vars[`--mantine-color-${nombre}-${i}`] = t; });
    }
    for (const [k, v] of Object.entries(vars)) raiz.setProperty(k, v);
    aplicadas.current = Object.keys(vars);
    return quitar;
  }, [borrador, idsSubidas, activa, esquemaActual]);
}

function Editor({ guardado, fuentes }: { guardado: Overrides; fuentes: FuenteSubidaDto[] }) {
  const router = useRouter();
  const [borrador, setBorrador] = useState<Overrides>(guardado);
  const [errorClave, setErrorClave] = useState<{ clave: string; mensaje: string } | null>(null);
  const [confirmarRestaurar, setConfirmarRestaurar] = useState(false);
  const guardar = useGuardarEstilos();
  const restaurar = useRestaurarEstilos();

  const idsSubidas = useMemo(() => fuentes.map((f) => f.id), [fuentes]);
  const sucio = JSON.stringify(borrador) !== JSON.stringify(guardado);
  useVistaPrevia(borrador, idsSubidas, sucio);

  const tema = temaEfectivo(borrador);
  const opcionesFuente = [
    ...FUENTES_PRECARGADAS.map((f) => ({ value: f.id, label: f.nombre })),
    ...fuentes.map((f) => ({ value: idFuenteSubida(f.id), label: `${f.nombre} (subida)` })),
  ];
  const avisos = PARES_CONTRASTE.flatMap(([a, b]) => {
    const r = contraste(String(tema[a]), String(tema[b]));
    return r !== null && r < CONTRASTE_MINIMO ? [`${TOKEN_POR_CLAVE[a].etiqueta} sobre ${TOKEN_POR_CLAVE[b].etiqueta.toLowerCase()}: ${r.toFixed(1)}:1`] : [];
  });

  const cambiar = (clave: string, valor: ValorToken | null) => {
    setErrorClave(null);
    setBorrador((b) => {
      const n = { ...b };
      if (valor === null || valor === "") delete n[clave];
      else n[clave] = valor;
      return n;
    });
  };

  async function onGuardar() {
    try {
      const r = await guardar.mutateAsync(borrador);
      setBorrador(r.overrides); // el servidor normaliza (p. ej. recorta espacios)
      router.refresh();
      notifications.show({ color: "green", message: "Estilos guardados" });
    } catch (e) {
      if (e instanceof ErrorEstilos && e.clave) setErrorClave({ clave: e.clave, mensaje: e.message });
      notifications.show({ color: "red", message: (e as Error).message });
    }
  }

  async function onRestaurar() {
    await restaurar.mutateAsync();
    setBorrador({});
    setConfirmarRestaurar(false);
    router.refresh();
    notifications.show({ color: "green", message: "Se restauraron los valores por defecto" });
  }

  return (
    <div>
      <div className={s.barra}>
        <span className={sucio ? `${s.estado} ${s.estadoSucio}` : s.estado}>
          {sucio ? "Cambios sin guardar · vista previa solo en tu sesión" : "Tema guardado"}
        </span>
        <Group gap="xs">
          <Button variant="default" leftSection={<RotateCcw size={14} />} onClick={() => setConfirmarRestaurar(true)}>
            Restaurar valores por defecto
          </Button>
          <Button variant="default" disabled={!sucio} onClick={() => { setBorrador(guardado); setErrorClave(null); }}>Descartar</Button>
          <Button disabled={!sucio} loading={guardar.isPending} onClick={onGuardar}>Guardar</Button>
        </Group>
      </div>

      {avisos.length > 0 && (
        <Alert color="yellow" mb="md" title="Contraste insuficiente">
          {avisos.map((a) => <div key={a}>{a} (mínimo recomendado {CONTRASTE_MINIMO}:1)</div>)}
        </Alert>
      )}

      <div className={s.secciones}>
        {GRUPOS.map(({ grupo, titulo, ayuda }) => {
          const tokens = TOKENS.filter((t) => t.grupo === grupo);
          const secciones = [...new Set(tokens.map((t) => t.seccion ?? ""))];
          return (
            <Card key={grupo}>
              <SectionTitle>{titulo}</SectionTitle>
              <Subtitle>{ayuda}</Subtitle>
              {secciones.map((sec) => (
                <div key={sec} className={sec ? s.subseccion : undefined}>
                  {sec && <Text size="sm" fw={600}>{sec}</Text>}
                  <div className={s.grilla}>
                    {tokens.filter((t) => (t.seccion ?? "") === sec).map((def) => (
                      <CampoToken
                        key={def.clave}
                        def={def}
                        propio={borrador[def.clave]}
                        efectivo={tema[def.clave]}
                        opcionesFuente={opcionesFuente}
                        idsSubidas={idsSubidas}
                        error={errorClave?.clave === def.clave ? errorClave.mensaje : undefined}
                        onCambio={(v) => cambiar(def.clave, v)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </Card>
          );
        })}

        <Fuentes fuentes={fuentes} enUso={new Set(TOKENS.filter((t) => t.tipo === "fuente").map((t) => String(guardado[t.clave] ?? "")))} />
      </div>

      <Modal opened={confirmarRestaurar} onClose={() => setConfirmarRestaurar(false)} title="Restaurar valores por defecto" centered>
        <Text size="sm" mb="md">Se borra el tema guardado y toda la app vuelve al aspecto original para todos los usuarios. Las fuentes subidas se conservan.</Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setConfirmarRestaurar(false)}>Cancelar</Button>
          <Button color="red" loading={restaurar.isPending} onClick={onRestaurar}>Restaurar</Button>
        </Group>
      </Modal>
    </div>
  );
}

const PESO_LABEL: Record<number, string> = { 400: "Normal", 500: "Media", 600: "Semi negrita", 700: "Negrita", 800: "Extra negrita" };

function CampoToken({ def, propio, efectivo, opcionesFuente, idsSubidas, error, onCambio }: {
  def: DefToken;
  propio: ValorToken | undefined;
  efectivo: ValorToken;
  opcionesFuente: { value: string; label: string }[];
  idsSubidas: number[];
  error?: string;
  onCambio: (v: ValorToken | null) => void;
}) {
  const padre = def.heredaDe ? TOKEN_POR_CLAVE[def.heredaDe] : null;
  const descripcion = padre && propio === undefined ? `Si no lo cambiás, usa: ${padre.etiqueta.toLowerCase()}` : undefined;
  const comun = { label: def.etiqueta, description: descripcion, error, className: s.campo };
  const v = String(propio ?? efectivo);

  let campo: React.ReactNode;
  switch (def.tipo) {
    case "color":
      campo = <ColorInput {...comun} error={error ?? (propio === undefined || parsearColor(v) ? undefined : "Color incompleto o inválido")} format="hexa" value={v} onChange={(x) => onCambio(x)} />;
      break;
    case "px":
      campo = <NumberInput {...comun} min={def.min} max={def.max} suffix=" px" value={Number(v)} onChange={(x) => onCambio(x === "" ? null : Number(x))} />;
      break;
    case "peso":
      campo = <Select {...comun} data={PESOS.map((p) => ({ value: String(p), label: PESO_LABEL[p] }))} value={v} allowDeselect={false} onChange={(x) => onCambio(x ? Number(x) : null)} />;
      break;
    case "sombra":
      campo = <Select {...comun} data={Object.keys(SOMBRAS).map((k) => ({ value: k, label: SOMBRA_LABEL[k] ?? k }))} value={v} allowDeselect={false} onChange={(x) => onCambio(x)} />;
      break;
    case "fuente":
      campo = (
        <Select
          {...comun}
          data={opcionesFuente}
          value={v}
          allowDeselect={false}
          searchable
          onChange={(x) => onCambio(x)}
          renderOption={({ option }) => <span className={s.muestraFuente} style={{ fontFamily: familiaDe(option.value, idsSubidas) ?? undefined }}>{option.label}</span>}
        />
      );
      break;
  }

  const restablecible = propio !== undefined && (def.heredaDe || propio !== def.porDefecto);
  return (
    <div className={s.token}>
      {campo}
      <Tooltip label={def.heredaDe ? "Volver a heredar" : "Volver al valor por defecto"} disabled={!restablecible}>
        <ActionIcon variant="subtle" color="gray" mb={error ? 22 : 4} disabled={!restablecible} onClick={() => onCambio(null)} aria-label={`Restablecer ${def.etiqueta}`}>
          <RotateCcw size={14} />
        </ActionIcon>
      </Tooltip>
    </div>
  );
}

function Fuentes({ fuentes, enUso }: { fuentes: FuenteSubidaDto[]; enUso: Set<string> }) {
  const router = useRouter();
  const subir = useSubirFuente();
  const borrar = useBorrarFuente();
  const [nombre, setNombre] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);

  async function onSubir() {
    if (!archivo) return;
    try {
      await subir.mutateAsync({ nombre: nombre.trim(), archivo });
      setNombre("");
      setArchivo(null);
      router.refresh(); // trae el @font-face nuevo
      notifications.show({ color: "green", message: "Fuente subida: ya se puede asignar a cualquier rol tipográfico" });
    } catch (e) {
      notifications.show({ color: "red", message: (e as Error).message });
    }
  }

  async function onBorrar(f: FuenteSubidaDto) {
    try {
      await borrar.mutateAsync(f.id);
      router.refresh();
    } catch (e) {
      notifications.show({ color: "red", message: (e as Error).message });
    }
  }

  return (
    <Card>
      <SectionTitle>Letras propias</SectionTitle>
      <Subtitle>Subí archivos de letra (woff2, woff, ttf u otf) de hasta 2 MB para usarlos arriba. Una letra en uso no se puede borrar.</Subtitle>
      <div className={s.fuentes}>
        {fuentes.length === 0 && <Text size="sm" c="dimmed">Todavía no se subió ninguna fuente.</Text>}
        {fuentes.map((f) => (
          <div key={f.id} className={s.fuente}>
            <span className={s.muestraFuente} style={{ fontFamily: familiaDe(idFuenteSubida(f.id), [f.id]) ?? undefined }}>{f.nombre}</span>
            <Group gap="xs">
              <Text size="xs" c="dimmed">{f.formato} · {Math.ceil(f.bytes / 1024)} KB{enUso.has(idFuenteSubida(f.id)) ? " · en uso" : ""}</Text>
              <ActionIcon variant="subtle" color="red" loading={borrar.isPending && borrar.variables === f.id} onClick={() => onBorrar(f)} aria-label={`Borrar ${f.nombre}`}>
                <Trash2 size={14} />
              </ActionIcon>
            </Group>
          </div>
        ))}
      </div>
      <div className={s.subida}>
        <TextInput label="Nombre visible" placeholder="Ej.: Marca" value={nombre} maxLength={80} onChange={(e) => setNombre(e.currentTarget.value)} />
        <FileInput label="Archivo" placeholder="Elegir fuente…" accept=".woff2,.woff,.ttf,.otf" value={archivo} onChange={setArchivo} clearable />
        <Button leftSection={<Upload size={14} />} disabled={!archivo || !nombre.trim()} loading={subir.isPending} onClick={onSubir}>Subir</Button>
      </div>
    </Card>
  );
}
