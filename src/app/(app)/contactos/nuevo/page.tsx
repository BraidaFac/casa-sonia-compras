"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Group, Modal, PasswordInput, Radio, SegmentedControl, Select, Text, TextInput, VisuallyHidden } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Check, CreditCard, FileSearch, Search, Store, User, X } from "lucide-react";
import { api } from "@/hooks/useContactos";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { queryKeys } from "@/lib/queryKeys";
import { esEmpresa, formatearCuit, normalizarTelefonoAR, soloDigitos, type Evaluacion, type Sexo } from "@/lib/contactosReglas";
import type { DatosAlta } from "@/lib/contactosAlta";
import type { BusquedaAlta, ModoAlta } from "@/app/api/contactos/alta/buscar/route";
import type { Opcion } from "@/lib/odooContactos";
import { fecha, H2, pesos, SECTION } from "@/components/contactos/comunes";
import { PageHeader } from "@/components/ui/Base";
import css from "./page.module.css";

type Catalogos = {
  responsabilidades: Opcion[];
  provincias: Opcion[];
  asignacion: { toleranciaDias: number; plazoPago: string | null; etiquetaCuenta: string | null; etiquetaSinCuenta: string | null };
};
type Form = Omit<DatosAlta, "documento" | "sexo" | "partnerExistenteId" | "crearSinCuenta" | "ocasional">;
type Veraz = "ok" | "distinto" | undefined;

const TIPOS: { valor: ModoAlta; titulo: string; detalle: string; Icono: typeof CreditCard }[] = [
  { valor: "CUENTA", titulo: "Cuenta corriente", detalle: "Consulta Veraz y asigna límite", Icono: CreditCard },
  { valor: "OCASIONAL", titulo: "Ocasional", detalle: "Sin Veraz · límite 1", Icono: User },
];

const FORM_VACIO: Form = { nombre: "", telefono: "", email: "", calle: "", ciudad: "", provinciaId: null, cp: "", responsabilidadId: null };
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const emailValido = (e: string) => !e.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/** Coincidencia aproximada de calle: una contiene a la otra y la más corta tiene al menos 4 caracteres. */
function calleCoincide(a: string, b: string) {
  const [x, y] = [norm(a), norm(b)];
  const corta = x.length < y.length ? x : y;
  return corta.length >= 4 && (x.includes(y) || y.includes(x));
}

export default function NuevoContactoPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const yo = useCurrentEmployee();
  const [modo, setModo] = useState<ModoAlta>("CUENTA");
  const [documento, setDocumento] = useState("");
  const [sexo, setSexo] = useState<Sexo | null>(null);
  const [busqueda, setBusqueda] = useState<BusquedaAlta | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [elegidoId, setElegidoId] = useState<number | null>(null);
  const [form, setForm] = useState<Form>(FORM_VACIO);
  const [tocado, setTocado] = useState<{ telefono?: boolean; calle?: boolean }>({});
  const [firmando, setFirmando] = useState(false);
  const [clave, setClave] = useState("");
  const [errorFirma, setErrorFirma] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [altaPendiente, setAltaPendiente] = useState<number | null>(null);
  const cat = useQuery({ queryKey: queryKeys.contactos.catalogosAlta(), queryFn: () => api<Catalogos>("/api/contactos/alta/catalogos"), staleTime: 5 * 60_000 });

  const empresa = esEmpresa(documento);
  const ocasional = busqueda?.modo === "OCASIONAL";
  const candidato = busqueda?.contactos.find((c) => c.id === elegidoId) ?? null;
  const elegir = !!busqueda && busqueda.contactos.length > 0 && !candidato;
  const ev: Evaluacion | null = busqueda ? (candidato?.evaluacion ?? busqueda.evaluacionNuevo) : null;
  const informe = busqueda?.consulta?.informe ?? null;
  const bloqueado = ev?.caso === "CON_CUENTA" || ev?.caso === "LISTA_NEGRA";

  const telefono = normalizarTelefonoAR(form.telefono);
  const telError = tocado.telefono && form.telefono.trim() && !telefono ? "Debe tener 10 dígitos: característica y número" : null;
  // Comparación con Veraz: solo en cuenta corriente, al salir del campo. Nunca se muestran los datos de Veraz.
  const telVeraz: Veraz = !ocasional && informe?.telefonos.length && tocado.telefono && telefono
    ? (informe.telefonos.some((t) => normalizarTelefonoAR(t) === telefono || soloDigitos(t).slice(-8) === telefono.slice(-8)) ? "ok" : "distinto")
    : undefined;
  const domVeraz: Veraz = !ocasional && informe?.domicilios.length && tocado.calle && form.calle.trim()
    ? (informe.domicilios.some((d) => calleCoincide(d.calle, form.calle)) ? "ok" : "distinto")
    : undefined;

  const puedeCrear = !!busqueda && !!ev && !elegir && !bloqueado
    && !!form.nombre.trim() && !!telefono && emailValido(form.email);

  function limpiarBusqueda() {
    setBusqueda(null);
    setElegidoId(null);
    setAltaPendiente(null);
  }

  async function buscar(m: ModoAlta = modo) {
    setBuscando(true);
    try {
      const r = await api<BusquedaAlta>("/api/contactos/alta/buscar", { method: "POST", body: JSON.stringify({ documento, sexo: empresa ? null : sexo, modo: m }) });
      setBusqueda(r);
      setElegidoId(r.contactos.length === 1 ? r.contactos[0].id : null);
      setAltaPendiente(null);
      const i = r.consulta?.informe;
      const provincia = i?.domicilios[0] && cat.data?.provincias.find((p) => norm(p.nombre) === norm(i.domicilios[0].provincia));
      const resp = i?.condicionIva && cat.data?.responsabilidades.find((x) => norm(x.nombre).includes(norm(i.condicionIva!).replace(/^iva/, "")));
      setForm((f) => ({
        ...f,
        nombre: i?.nombre ?? r.contactos[0]?.nombre ?? f.nombre,
        provinciaId: provincia ? provincia.id : f.provinciaId,
        responsabilidadId: resp ? resp.id : f.responsabilidadId,
      }));
    } catch (e) {
      notifications.show({ color: "red", message: (e as Error).message });
    } finally {
      setBuscando(false);
    }
  }

  function cambiarModo(m: ModoAlta) {
    setModo(m);
    if (busqueda && busqueda.modo !== m) buscar(m);
  }

  async function crear() {
    setCreando(true);
    setErrorFirma(null);
    const datos: DatosAlta = { ...form, documento, sexo: empresa ? null : sexo, partnerExistenteId: candidato?.id ?? null, crearSinCuenta: ocasional || !ev?.califica, ocasional };
    const r = await fetch(altaPendiente ? `/api/contactos/alta/${altaPendiente}/confirmar` : "/api/contactos/alta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: altaPendiente ? undefined : JSON.stringify({ datos, consultaId: busqueda?.consulta?.id ?? null, clave }),
    });
    const body = await r.json().catch(() => ({}));
    setCreando(false);
    setClave("");
    if (r.status === 401) return setErrorFirma(body.error ?? "Contraseña incorrecta");
    setFirmando(false);
    if (!r.ok) {
      if (body.altaId && body.reintentable) setAltaPendiente(body.altaId);
      notifications.show({
        color: "red",
        title: "No se pudo dar de alta",
        message: body.partnerId ? <>{body.error} <Link href={`/contactos/${body.partnerId}`}>Ver el contacto</Link></> : (body.error ?? "Error inesperado"),
      });
      return;
    }
    qc.invalidateQueries({ queryKey: ["contactos"] });
    notifications.show({ color: "green", title: `${form.nombre} quedó dado de alta`, message: body.califica ? `Cuenta corriente con límite ${pesos(body.limite)}` : "Sin cuenta corriente (límite 1)" });
    router.push(`/contactos/${body.partnerId}`);
  }

  const set = (k: keyof Form, v: string | number | null) => setForm((f) => ({ ...f, [k]: v }));
  const nombresDistintos = !!candidato && !!informe && norm(candidato.nombre) !== norm(informe.nombre);
  const etiquetaSinCuenta = cat.data?.asignacion.etiquetaSinCuenta ?? null;
  const sinCuenta = `límite ${pesos(1)}${etiquetaSinCuenta ? `, etiqueta "${etiquetaSinCuenta}"` : ""}`;
  const habilitado = !!busqueda && !elegir && !bloqueado;

  return (
    <div className={css.pagina}>
      <Link href="/contactos" className={css.volver}>← Contactos</Link>
      <PageHeader titulo="Nuevo contacto" compacto />

      <div className={css.tipos} role="radiogroup" aria-label="Tipo de alta">
        {TIPOS.map((t) => (
          <button
            key={t.valor}
            type="button"
            role="radio"
            aria-checked={modo === t.valor}
            data-activo={modo === t.valor || undefined}
            className={css.tipo}
            disabled={buscando}
            onClick={() => cambiarModo(t.valor)}
          >
            <t.Icono size={20} aria-hidden className={css.tipoIcono} />
            <span>
              <span className={css.tipoTitulo}>{t.titulo}</span>
              <span className={css.tipoDetalle}>{t.detalle}</span>
            </span>
          </button>
        ))}
      </div>

      <div className={css.grilla}>

        <section className={[SECTION, css.formulario].join(" ")} aria-label="Datos del contacto">
          <form
            className={css.busqueda}
            onSubmit={(e) => {
              e.preventDefault();
              buscar();
            }}
          >
            <TextInput
              className={css.documento}
              label="CUIT, CUIL o DNI"
              inputMode="numeric"
              placeholder="27-30111222-4"
              value={documento}
              onChange={(e) => {
                setDocumento(e.currentTarget.value);
                if (busqueda) limpiarBusqueda();
              }}
              classNames={{ input: css.numeros }}
            />
            {!empresa && (
              <div>
                <Text size="sm" fw={500} mb={4}>Sexo</Text>
                <SegmentedControl
                  aria-label="Sexo como figura en el DNI"
                  data={[{ value: "M", label: "M" }, { value: "F", label: "F" }]}
                  value={sexo ?? ""}
                  onChange={(v) => {
                    setSexo(v as Sexo);
                    if (busqueda) limpiarBusqueda();
                  }}
                />
              </div>
            )}
            <Button type="submit" leftSection={<Search size={16} />} loading={buscando} disabled={soloDigitos(documento).length < 7 || (!empresa && !sexo)}>
              {modo === "CUENTA" ? "Buscar en Veraz y Odoo" : "Buscar en Odoo"}
            </Button>
          </form>

          <fieldset className={css.campos} disabled={!habilitado}>
            <h2 className={[H2, css.grupo].join(" ")}>Contacto</h2>
            <div className={css.filaContacto}>
              {nombresDistintos ? (
                <Radio.Group className={css.ancho2} label="El nombre en Odoo es distinto al de Veraz. ¿Cuál usamos?" value={form.nombre} onChange={(v) => set("nombre", v)}>
                  <Radio value={informe!.nombre} label={`${informe!.nombre} (Veraz)`} mt={6} />
                  <Radio value={candidato!.nombre} label={`${candidato!.nombre} (Odoo)`} mt={6} />
                </Radio.Group>
              ) : (
                <TextInput className={css.ancho2} label="Nombre" required value={form.nombre} onChange={(e) => set("nombre", e.currentTarget.value)} readOnly={!!informe} />
              )}
              <Select
                label="Condición frente al IVA"
                data={(cat.data?.responsabilidades ?? []).map((r) => ({ value: String(r.id), label: r.nombre }))}
                value={form.responsabilidadId ? String(form.responsabilidadId) : null}
                onChange={(v) => set("responsabilidadId", v ? Number(v) : null)}
                searchable
                clearable
                placeholder="Consumidor final"
              />
              <CampoVeraz
                estado={telVeraz}
                label="Teléfono"
                required
                inputMode="tel"
                placeholder="3482 412345"
                value={form.telefono}
                error={telError}
                onChange={(v) => {
                  set("telefono", v);
                  setTocado((t) => ({ ...t, telefono: false }));
                }}
                onBlur={() => setTocado((t) => ({ ...t, telefono: true }))}
              />
              <TextInput
                className={css.ancho2}
                label="Email"
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.currentTarget.value)}
                error={!emailValido(form.email) ? "El email no es válido" : null}
              />
            </div>

            <h2 className={[H2, css.grupo].join(" ")}>Domicilio</h2>
            <div className={css.filaDomicilio}>
              <CampoVeraz
                estado={domVeraz}
                label="Calle y número"
                value={form.calle}
                onChange={(v) => {
                  set("calle", v);
                  setTocado((t) => ({ ...t, calle: false }));
                }}
                onBlur={() => setTocado((t) => ({ ...t, calle: true }))}
              />
              <TextInput label="Ciudad" value={form.ciudad} onChange={(e) => set("ciudad", e.currentTarget.value)} />
              <Select
                label="Provincia"
                data={(cat.data?.provincias ?? []).map((p) => ({ value: String(p.id), label: p.nombre }))}
                value={form.provinciaId ? String(form.provinciaId) : null}
                onChange={(v) => set("provinciaId", v ? Number(v) : null)}
                searchable
                clearable
              />
              <TextInput label="Código postal" value={form.cp} onChange={(e) => set("cp", e.currentTarget.value)} />
            </div>
          </fieldset>
        </section>

        <aside className={css.ficha} aria-label="Odoo y Veraz" aria-busy={buscando}>
          {busqueda && ev && !buscando && (
            <Veredicto
              b={busqueda}
              ev={ev}
              candidato={candidato}
              elegir={elegir}
              etiquetaSinCuenta={etiquetaSinCuenta}
            />
          )}
          <div className={css.bloque}>
            <h3 className={css.bloqueTitulo}><Store size={14} aria-hidden /> Odoo</h3>
            {busqueda && ev && !buscando ? (
              <>
                <EstadoOdoo b={busqueda} elegidoId={elegidoId} setElegidoId={setElegidoId} />
                <Reglas reglas={ev.reglas.filter((r) => REGLAS_ODOO.has(r.clave))} />
              </>
            ) : (
              <Text size="sm" c="dimmed">—</Text>
            )}
          </div>
          <div className={css.bloque}>
            <h3 className={css.bloqueTitulo}>
              <FileSearch size={14} aria-hidden /> Veraz
              {busqueda?.consulta?.estado === "OK" && !buscando && (
                <span className={css.bloqueMeta}>
                  {busqueda.consulta.reutilizada ? `Informe del ${fecha(busqueda.consulta.fecha)}` : "Consultado ahora"} · <a href={`/api/contactos/consultas/${busqueda.consulta.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                </span>
              )}
            </h3>
            {busqueda && ev && !buscando && !ocasional ? <DatosVeraz b={busqueda} ev={ev} sexo={empresa ? null : sexo} /> : <VerazVacio ocasional={modo === "OCASIONAL"} />}
          </div>
        </aside>
      </div>

      <div className={css.barra}>
        <Button variant="default" component={Link} href="/contactos">Cancelar</Button>
        <Button onClick={() => (altaPendiente ? crear() : setFirmando(true))} disabled={!puedeCrear} loading={creando && !firmando}>
          {altaPendiente ? "Reintentar alta" : "Crear contacto"}
        </Button>
      </div>

      <Modal
        opened={firmando}
        onClose={() => {
          setFirmando(false);
          setClave("");
          setErrorFirma(null);
        }}
        title="Confirmar alta"
        centered
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            crear();
          }}
        >
          {ev && (
            <div className={css.veredicto} data-tono={ocasional ? "info" : ev.califica ? "ok" : "aviso"}>
              <Text fw={600}>{ocasional ? "Se crea como ocasional" : ev.califica ? "Se crea con cuenta corriente" : "Se crea sin cuenta corriente"}</Text>
              <div className={css.veredictoDetalle}>
                {!ocasional && ev.califica
                  ? `Límite ${pesos(ev.limite)}.`
                  : ocasional ? `Sin cuenta corriente, ${sinCuenta}.` : <>No califica para cuenta corriente. {motivoTexto(ev.motivos.filter((m) => m !== "Sin informe de Veraz"))} Queda con {sinCuenta}.</>}
              </div>
            </div>
          )}
          <Text size="sm" c="dimmed" my="sm">
            El alta de {form.nombre || "este contacto"} queda registrada a nombre de {yo.data?.name ?? "tu usuario"}.
          </Text>
          <PasswordInput label="Contraseña" autoComplete="current-password" data-autofocus value={clave} onChange={(e) => setClave(e.currentTarget.value)} error={errorFirma} required />
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setFirmando(false)}>Volver</Button>
            <Button type="submit" loading={creando} disabled={!clave}>Crear contacto</Button>
          </Group>
        </form>
      </Modal>
    </div>
  );
}

/** Input con marca discreta de coincidencia con Veraz: label y borde en verde, o "No coincide con Veraz" debajo. */
function CampoVeraz({ estado, label, onChange, ...props }: {
  estado: Veraz;
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  error?: string | null;
  required?: boolean;
  inputMode?: "tel";
  placeholder?: string;
}) {
  return (
    <TextInput
      {...props}
      label={estado === "ok" ? <>{label} <Check size={13} aria-label="coincide con Veraz" /></> : label}
      onChange={(e) => onChange(e.currentTarget.value)}
      description={estado === "distinto" && !props.error ? "No coincide con Veraz" : undefined}
      inputWrapperOrder={["label", "input", "description", "error"]}
      wrapperProps={{ "data-veraz": estado }}
      classNames={{ root: css.campoVeraz }}
    />
  );
}

/** "Motivo: x." o "Motivos: x; y." para explicar por qué no califica. */
const motivoTexto = (motivos: string[]) => (motivos.length ? `${motivos.length > 1 ? "Motivos" : "Motivo"}: ${motivos.join("; ")}.` : null);

type ContactoOdoo = BusquedaAlta["contactos"][number];

/** Reglas que dependen de Odoo; el resto (score, BCRA, cheques, juicios, edad) son de Veraz. */
const REGLAS_ODOO = new Set(["listaNegra", "deuda"]);
const TITULOS_VERAZ = ["Nombre", "Score", "Situación BCRA", "Cheques rechazados", "Juicios", "Edad"];

/** Qué va a pasar con el alta, en una línea. Es lo único que hay que leer para decidir. */
function Veredicto({ b, ev, candidato, elegir, etiquetaSinCuenta }: {
  b: BusquedaAlta;
  ev: Evaluacion;
  candidato: ContactoOdoo | null;
  elegir: boolean;
  etiquetaSinCuenta: string | null;
}) {
  const sinCuenta = `límite ${pesos(1)}${etiquetaSinCuenta ? `, etiqueta "${etiquetaSinCuenta}"` : ""}`;
  const ver = candidato && <Button size="xs" variant="default" component={Link} href={`/contactos/${candidato.id}`} target="_blank">Ver contacto</Button>;
  const estado = b.consulta?.estado;
  let tono: "ok" | "info" | "aviso" | "error";
  let titulo: string;
  let detalle: ReactNode = null;

  if (elegir) {
    [tono, titulo, detalle] = ["aviso", "Elegí el contacto de Odoo", "El documento está en más de un contacto."];
  } else if (ev.caso === "CON_CUENTA") {
    [tono, titulo] = ["info", "Ya tiene cuenta corriente"];
    detalle = <>Límite actual {pesos(candidato?.limite ?? 0)}. Solo un admin lo cambia desde la ficha.</>;
  } else if (ev.caso === "LISTA_NEGRA") {
    [tono, titulo, detalle] = ["error", "Está en la lista negra", "No se le puede abrir cuenta corriente."];
  } else if (b.modo === "OCASIONAL") {
    [tono, titulo, detalle] = ["info", "Se crea como ocasional", `Sin cuenta corriente, ${sinCuenta}.`];
  } else if (ev.califica) {
    [tono, titulo] = ["ok", "Se crea con cuenta corriente"];
    detalle = <>Límite {pesos(ev.limite)}{candidato ? ". Actualiza el contacto de Odoo." : ""}</>;
  } else {
    tono = estado === "OK" ? "error" : "aviso";
    titulo = estado === "OK" ? "No califica para cuenta corriente" : estado === "SIN_DATOS" ? "Veraz no tiene datos de este documento" : "Veraz no está disponible";
    const motivos = ev.motivos.filter((m) => m !== "Sin informe de Veraz");
    detalle = motivoTexto(motivos);
  }

  return (
    <div className={css.veredicto} data-tono={tono} role="status">
      <Text fw={600}>{titulo}</Text>
      {detalle && <div className={css.veredictoDetalle}>{detalle}</div>}
      {(ev.caso === "CON_CUENTA" || ev.caso === "LISTA_NEGRA") && !elegir && <Group>{ver}</Group>}
    </div>
  );
}

/** Contacto en Odoo: nuevo, existente o elección entre duplicados. */
function EstadoOdoo({ b, elegidoId, setElegidoId }: { b: BusquedaAlta; elegidoId: number | null; setElegidoId: (id: number) => void }) {
  const linea = (x: ContactoOdoo) => (
    <span>{x.nombre} · {x.limite > 1 ? `límite ${pesos(x.limite)}` : "sin cuenta"} <Link href={`/contactos/${x.id}`} target="_blank">ver</Link></span>
  );
  if (!b.contactos.length) return <Text size="sm">No existe. Se crea un contacto nuevo.</Text>;
  if (b.contactos.length === 1) return <Text size="sm">{linea(b.contactos[0])}</Text>;
  return (
    <Radio.Group value={elegidoId ? String(elegidoId) : ""} onChange={(v) => setElegidoId(Number(v))} label={`Está en ${b.contactos.length} contactos (duplicados)`}>
      {b.contactos.map((x) => <Radio key={x.id} value={String(x.id)} mt={6} label={linea(x)} />)}
    </Radio.Group>
  );
}

/** Bloque Veraz sin datos: antes de buscar, o siempre en el alta ocasional. */
function VerazVacio({ ocasional }: { ocasional: boolean }) {
  if (ocasional) return <Text size="sm" c="dimmed">No se consulta en el alta ocasional.</Text>;
  return (
    <>
      <ul className={css.reglas}>
        {TITULOS_VERAZ.map((t) => (
          <li key={t} className={[css.regla, css.atenuado].join(" ")}>
            <span><b>{t}:</b> —</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Datos del informe de Veraz: identidad, score con su tramo y condiciones. */
function DatosVeraz({ b, ev, sexo }: { b: BusquedaAlta; ev: Evaluacion; sexo: Sexo | null }) {
  const c = b.consulta;
  const i = c?.informe;
  if (!i) {
    const importa = ev.caso !== "CON_CUENTA" && ev.caso !== "LISTA_NEGRA";
    return <Text size="sm" className={!importa ? css.atenuado : c?.estado === "SIN_DATOS" ? css.textoAviso : css.textoError}>{c?.estado === "SIN_DATOS" ? "Sin datos de este documento." : "No respondió."}</Text>;
  }
  const doc = b.documento.tipo === "CUIT" ? formatearCuit(b.documento.digitos) : b.documento.digitos;
  return (
    <>
      <div>
        <Text fw={600}>{i.nombre}</Text>
        <Text size="sm" c="dimmed" className={css.numeros}>{doc}{sexo ? ` · ${sexo}` : ""}{i.fechaNacimiento ? ` · ${fecha(i.fechaNacimiento)}` : ""}</Text>
      </div>
      <div className={css.scoreFila}>
        <Text className={css.score}>{i.score ?? "—"}</Text>
        <Text size="sm" c="dimmed">{ev.tramo ? `tramo ${ev.tramo.desde}–${ev.tramo.hasta}` : "score"}</Text>
      </div>
      <Reglas reglas={ev.reglas.filter((r) => !REGLAS_ODOO.has(r.clave) && r.clave !== "score" && r.clave !== "veraz")} />
      {ev.avisos.map((a) => <Text key={a} size="sm" className={css.textoAviso}>{a}</Text>)}
    </>
  );
}

function Reglas({ reglas }: { reglas: Evaluacion["reglas"] }) {
  if (!reglas.length) return null;
  return (
    <ul className={css.reglas}>
      {reglas.map((r) => (
        <li key={r.clave} className={css.regla} data-estado={r.ok ? "ok" : r.bloquea ? "error" : "aviso"}>
          <span aria-hidden className={css.icono}>{r.ok ? <Check size={14} /> : <X size={14} />}</span>
          <span><b>{r.nombre}:</b> {r.detalle}{!r.ok && !r.bloquea ? " (no bloquea)" : ""}</span>
          <VisuallyHidden>{r.ok ? "cumple" : "no cumple"}</VisuallyHidden>
        </li>
      ))}
    </ul>
  );
}
