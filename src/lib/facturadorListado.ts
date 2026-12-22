// Listado del Facturador (design D9). Se trae el filtrado completo (cientos de filas por mes) y se
// pagina/agrupa/totaliza en memoria. ponytail: si un año supera ~20.000 pagos, pasar agrupación y totales a SQL.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import {
  agrupar, diaAR, estadoVisible, inicioDiaAR, limitesDe, motivoNoFacturable, numeroCompleto, ordenarPagos, ordenPagoDe, totales,
  type EstadoVisible, type OrdenPago, type Periodo, type Totales, type Vista,
} from "@/lib/facturadorReglas";

const TAMANIOS = [25, 50, 100];
const ESTADOS: EstadoVisible[] = ["PENDIENTE", "OMITIDA", "DEBAJO_BASE", "SUPERA_TOPE", "EN_PROCESO", "EMITIDA", "ERROR"];

export type FiltrosFacturador = { emisores: number[]; metodos: number[]; cajas: string[]; desde: string; hasta: string; estado: EstadoVisible | ""; vista: Vista; pagina: number; porPagina: number; orden: OrdenPago; dir: "asc" | "desc" };

export type PagoFila = {
  id: number; fechaPago: string; metodoNombre: string; cajaNombre: string; ordenNombre: string; cliente: string; monto: number;
  estado: EstadoVisible; numero: string | null; cae: string | null; caeVence: string | null; fechaCbte: string | null; errorMensaje: string | null; motivo: string | null;
  /** El que emitió si está Emitida; si no, el asociado hoy a su método (design D14). */
  emisor: { nombre: string; cuit: string; puntoVenta: number } | null;
};

export type RespuestaListado = {
  filas: PagoFila[]; periodos: Periodo[]; paginas: number; totales: Totales;
  automatico: { emisores: { nombre: string; activo: boolean }[]; horasEspera: number }; sinFechaInicio: boolean;
  fechaComprobante: "EMISION" | "VENTA";
  opciones: { emisores: { id: number; nombre: string }[]; metodos: { id: number; nombre: string }[]; cajas: string[] };
};

// Ida y vuelta: rechaza 2026-13-45 y 2026-02-30 (isNaN primero: diaAR lanza con Invalid Date).
const esFecha = (s: string | null) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = inicioDiaAR(s);
  return !isNaN(d.getTime()) && diaAR(d) === s;
};

export function filtrosDe(sp: URLSearchParams): FiltrosFacturador {
  const hoy = diaAR(new Date());
  const estado = sp.get("estado") as EstadoVisible;
  const vista = sp.get("vista");
  const ids = (clave: string) => (sp.get(clave) ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return {
    emisores: ids("emisores"),
    metodos: ids("metodos"),
    cajas: (sp.get("cajas") ?? "").split("|").filter(Boolean),
    desde: esFecha(sp.get("desde")) ? sp.get("desde")! : `${hoy.slice(0, 7)}-01`,
    hasta: esFecha(sp.get("hasta")) ? sp.get("hasta")! : hoy,
    estado: ESTADOS.includes(estado) ? estado : "",
    vista: vista === "mes" || vista === "anio" ? vista : "dia",
    pagina: Number.isInteger(Number(sp.get("pagina"))) && Number(sp.get("pagina")) > 0 ? Number(sp.get("pagina")) : 1,
    porPagina: TAMANIOS.includes(Number(sp.get("porPagina"))) ? Number(sp.get("porPagina")) : 25,
    ...ordenPagoDe(sp.get("orden"), sp.get("dir")),
  };
}

export async function listarPagos(f: FiltrosFacturador): Promise<RespuestaListado> {
  const [cfg, asociados, emisores] = await Promise.all([
    cargarConfigFacturador(),
    prisma.facturadorMetodo.findMany({ include: { emisor: { select: { activo: true } } } }),
    prisma.facturadorEmisor.findMany({ select: { id: true, razonSocial: true, cuit: true, puntoVenta: true, activo: true, automatico: true } }),
  ]);
  // Monotributista: lo emitido, por quien lo emitió; lo demás, por el emisor asociado hoy a su método.
  const porEmisor = f.emisores.length
    ? [{ OR: [
        { estado: "EMITIDA" as const, emisorId: { in: f.emisores } },
        { estado: { not: "EMITIDA" as const }, odooMetodoId: { in: asociados.filter((m) => f.emisores.includes(m.emisorId)).map((m) => m.odooMetodoId) } },
      ] }]
    : [];
  const activoDe = new Map(asociados.map((m) => [m.odooMetodoId, m.emisor.activo]));
  const emisorDeMetodo = new Map(asociados.map((m) => [m.odooMetodoId, m.emisorId]));
  const emisorPorId = new Map(emisores.map((e) => [e.id, e]));
  const hastaExcl = new Date(inicioDiaAR(f.hasta).getTime() + 86_400_000);

  const filas = await prisma.facturadorPago.findMany({
    where: {
      fechaPago: { gte: inicioDiaAR(f.desde), lt: hastaExcl },
      ...(f.metodos.length ? { odooMetodoId: { in: f.metodos } } : {}),
      ...(f.cajas.length ? { cajaNombre: { in: f.cajas } } : {}),
      AND: porEmisor,
      // Visibles: lo emitido siempre; lo demás, solo si el método sigue asociado y es desde la fecha de inicio.
      OR: [
        { estado: "EMITIDA" },
        {
          odooMetodoId: { in: asociados.map((m) => m.odooMetodoId) },
          ...(cfg.fechaInicio ? { fechaPago: { gte: inicioDiaAR(cfg.fechaInicio) } } : {}),
        },
      ],
    },
    orderBy: { fechaPago: "desc" },
  });

  const limites = limitesDe(cfg);
  const todas: PagoFila[] = filas.map((p) => {
    const monto = Number(p.monto);
    const estado = estadoVisible(p.estado, monto, limites);
    const emitida = p.estado === "EMITIDA" && p.emisorId != null;
    const em = emisorPorId.get(emitida ? p.emisorId! : emisorDeMetodo.get(p.odooMetodoId) ?? -1);
    return {
      id: p.id, fechaPago: p.fechaPago.toISOString(), metodoNombre: p.metodoNombre, cajaNombre: p.cajaNombre,
      ordenNombre: p.ordenNombre, cliente: p.cliente, monto, estado,
      numero: p.cbteNro != null && p.ptoVta != null ? numeroCompleto(p.ptoVta, p.cbteNro) : null,
      cae: p.cae, caeVence: p.caeVence?.toISOString() ?? null, fechaCbte: p.fechaCbte, errorMensaje: p.errorMensaje,
      motivo: motivoNoFacturable(estado, activoDe.has(p.odooMetodoId) ? activoDe.get(p.odooMetodoId)! : null),
      emisor: em ? { nombre: em.razonSocial, cuit: em.cuit, puntoVenta: emitida && p.ptoVta != null ? p.ptoVta : em.puntoVenta } : null,
    };
  });
  // Se ordena antes de paginar: el orden abarca todo el filtro, no solo la página.
  const filtradas = ordenarPagos(f.estado ? todas.filter((p) => p.estado === f.estado) : todas, f.orden, f.dir);
  const base = filtradas.map((p) => ({ monto: p.monto, estado: p.estado, fechaPago: new Date(p.fechaPago) }));

  return {
    filas: f.vista === "dia" ? filtradas.slice((f.pagina - 1) * f.porPagina, f.pagina * f.porPagina) : [],
    periodos: f.vista === "dia" ? [] : agrupar(base, f.vista),
    paginas: Math.max(1, Math.ceil(filtradas.length / f.porPagina)),
    totales: totales(base),
    automatico: {
      emisores: emisores.filter((e) => e.activo).map((e) => ({ nombre: e.razonSocial, activo: e.automatico })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
      horasEspera: cfg.horasEspera,
    },
    sinFechaInicio: !cfg.fechaInicio,
    fechaComprobante: cfg.fechaComprobante,
    opciones: {
      emisores: emisores.map((e) => ({ id: e.id, nombre: e.razonSocial })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
      metodos: asociados.map((m) => ({ id: m.odooMetodoId, nombre: m.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
      cajas: [...new Set(asociados.flatMap((m) => m.cajaNombre.split(", ")).filter(Boolean))].sort(),
    },
  };
}
