import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { cargarReglas } from "@/lib/contactosConfig";
import { listado } from "@/lib/contactosDb";
import { etiquetasOdoo, OdooContactosError } from "@/lib/odooContactos";

export type FilaSeleccion = { id: number; nombre: string; vat: string; etiquetas: number[]; exento: boolean; deuda: number; ultimaFactura: string | null };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// GET: clientes (sin proveedores) para las grillas de selección de Contactos (exentos de intereses, recategorización).
// Filtros: q (nombre), etiquetas, exento (si|no), saldo (con|sin). todos=1 devuelve id y exención de todo el filtro.
export const GET = withAuth(async (req: NextRequest) => {
  const p = req.nextUrl.searchParams;
  try {
    const [todos, etiquetas, reglas] = await Promise.all([listado(), etiquetasOdoo(), cargarReglas()]);
    const proveedores = new Set(reglas.etiquetas.proveedores);
    const q = norm((p.get("q") ?? "").trim());
    const conEtiquetas = (p.get("etiquetas") ?? "").split(",").filter(Boolean).map(Number);
    const exento = p.get("exento");
    const saldo = p.get("saldo");

    const filas: FilaSeleccion[] = todos
      .filter((c) => !c.etiquetas.some((t) => proveedores.has(t)))
      .filter((c) => !q || norm(c.nombre).includes(q))
      .filter((c) => !conEtiquetas.length || c.etiquetas.some((t) => conEtiquetas.includes(t)))
      .filter((c) => (exento === "si" ? c.exento : exento === "no" ? !c.exento : true))
      .filter((c) => (saldo === "con" ? c.deuda > 0.005 : saldo === "sin" ? c.deuda <= 0.005 : true))
      .map((c) => ({ id: c.id, nombre: c.nombre, vat: c.vat, etiquetas: c.etiquetas, exento: c.exento, deuda: c.deuda, ultimaFactura: c.ultimaFactura }));

    // Orden por columna; etiquetas por sus nombres concatenados. Vacíos siempre al final.
    const nombreEtiqueta = new Map(etiquetas.map((e) => [e.id, e.nombre]));
    const clave: Record<string, (f: FilaSeleccion) => string | number> = {
      nombre: (f) => f.nombre,
      vat: (f) => f.vat,
      etiquetas: (f) => f.etiquetas.map((t) => nombreEtiqueta.get(t) ?? "").sort().join(", "),
      exento: (f) => (f.exento ? "1" : "0"),
      deuda: (f) => f.deuda,
      ultimaFactura: (f) => f.ultimaFactura ?? "",
    };
    const k = clave[p.get("orden") ?? ""] ?? clave.nombre;
    const s = p.get("dir") === "desc" ? -1 : 1;
    filas.sort((a, b) => {
      const x = k(a), y = k(b);
      if (typeof x === "number" && typeof y === "number") return (x - y) * s || a.nombre.localeCompare(b.nombre, "es");
      if (!x || !y) return x ? -1 : y ? 1 : 0;
      return String(x).localeCompare(String(y), "es", { numeric: true }) * s || a.nombre.localeCompare(b.nombre, "es");
    });

    if (p.get("todos") === "1") return NextResponse.json({ seleccion: filas.map((f) => [f.id, f.exento]) });

    const porPagina = [25, 50, 100].includes(Number(p.get("porPagina"))) ? Number(p.get("porPagina")) : 25;
    const total = filas.length;
    const paginas = Math.max(1, Math.ceil(total / porPagina));
    const pagina = Math.min(Math.max(1, Number(p.get("pagina")) || 1), paginas);
    return NextResponse.json({ filas: filas.slice((pagina - 1) * porPagina, pagina * porPagina), total, pagina, paginas, etiquetas });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN", "MANAGER"] });
