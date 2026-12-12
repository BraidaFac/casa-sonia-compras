// Listado del Facturador (design D9). Se trae el filtrado completo (cientos de filas por mes) y se
// pagina/agrupa/totaliza en memoria. ponytail: si un año supera ~20.000 pagos, pasar agrupación y totales a SQL.
import { prisma } from "@/lib/prisma";
import { cargarConfigFacturador } from "@/lib/facturadorConfig";
import {
  agrupar, diaAR, estadoVisible, inicioDiaAR, motivoNoFacturable, numeroCompleto, totales,
  type EstadoVisible, type Periodo, type Totales, type Vista,
} from "@/lib/facturadorReglas";

const POR_PAGINA = 100;
const ESTADOS: EstadoVisible[] = ["PENDIENTE", "SUPERA_TOPE", "EN_PROCESO", "EMITIDA", "ERROR"];

export type FiltrosFacturador = { metodos: number[]; cajas: string[]; desde: string; hasta: string; estado: EstadoVisible | ""; vista: Vista; pagina: number };

export type PagoFila = {
  id: number; fechaPago: string; metodoNombre: string; cajaNombre: string; ordenNombre: string; cliente: string; monto: number;
  estado: EstadoVisible; numero: string | null; cae: string | null; caeVence: string | null; errorMensaje: string | null; motivo: string | null;
};

export type RespuestaListado = {
  filas: PagoFila[]; periodos: Periodo[]; paginas: number; totales: Totales;
  automatico: { activo: boolean; horasEspera: number }; sinFechaInicio: boolean;
  opciones: { metodos: { id: number; nombre: string }[]; cajas: string[] };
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
  return {
    metodos: (sp.get("metodos") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    cajas: (sp.get("cajas") ?? "").split("|").filter(Boolean),
    desde: esFecha(sp.get("desde")) ? sp.get("desde")! : `${hoy.slice(0, 7)}-01`,
    hasta: esFecha(sp.get("hasta")) ? sp.get("hasta")! : hoy,
    estado: ESTADOS.includes(estado) ? estado : "",
    vista: vista === "mes" || vista === "anio" ? vista : "dia",
    pagina: Number.isInteger(Number(sp.get("pagina"))) && Number(sp.get("pagina")) > 0 ? Number(sp.get("pagina")) : 1,
  };
}

export async function listarPagos(f: FiltrosFacturador): Promise<RespuestaListado> {
  const [cfg, asociados] = await Promise.all([
    cargarConfigFacturador(),
    prisma.facturadorMetodo.findMany({ include: { emisor: { select: { activo: true } } } }),
  ]);
  const activoDe = new Map(asociados.map((m) => [m.odooMetodoId, m.emisor.activo]));
  const hastaExcl = new Date(inicioDiaAR(f.hasta).getTime() + 86_400_000);

  const filas = await prisma.facturadorPago.findMany({
    where: {
      fechaPago: { gte: inicioDiaAR(f.desde), lt: hastaExcl },
      ...(f.metodos.length ? { odooMetodoId: { in: f.metodos } } : {}),
      ...(f.cajas.length ? { cajaNombre: { in: f.cajas } } : {}),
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

  const todas: PagoFila[] = filas.map((p) => {
    const monto = Number(p.monto);
    const estado = estadoVisible(p.estado, monto, cfg.tope);
    return {
      id: p.id, fechaPago: p.fechaPago.toISOString(), metodoNombre: p.metodoNombre, cajaNombre: p.cajaNombre,
      ordenNombre: p.ordenNombre, cliente: p.cliente, monto, estado,
      numero: p.cbteNro != null && p.ptoVta != null ? numeroCompleto(p.ptoVta, p.cbteNro) : null,
      cae: p.cae, caeVence: p.caeVence?.toISOString() ?? null, errorMensaje: p.errorMensaje,
      motivo: motivoNoFacturable(estado, activoDe.has(p.odooMetodoId) ? activoDe.get(p.odooMetodoId)! : null),
    };
  });
  const filtradas = f.estado ? todas.filter((p) => p.estado === f.estado) : todas;
  const base = filtradas.map((p) => ({ monto: p.monto, estado: p.estado, fechaPago: new Date(p.fechaPago) }));

  return {
    filas: f.vista === "dia" ? filtradas.slice((f.pagina - 1) * POR_PAGINA, f.pagina * POR_PAGINA) : [],
    periodos: f.vista === "dia" ? [] : agrupar(base, f.vista),
    paginas: Math.max(1, Math.ceil(filtradas.length / POR_PAGINA)),
    totales: totales(base),
    automatico: { activo: cfg.activo, horasEspera: cfg.horasEspera },
    sinFechaInicio: !cfg.fechaInicio,
    opciones: {
      metodos: asociados.map((m) => ({ id: m.odooMetodoId, nombre: m.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
      cajas: [...new Set(asociados.flatMap((m) => m.cajaNombre.split(", ")).filter(Boolean))].sort(),
    },
  };
}
