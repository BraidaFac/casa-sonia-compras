import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { cargarReglas } from "@/lib/contactosConfig";
import { listado } from "@/lib/contactosDb";
import { estadoCuenta, soloDigitos, tramoDe, type EstadoCuenta } from "@/lib/contactosReglas";
import { etiquetasOdoo, OdooContactosError, type ContactoFila } from "@/lib/odooContactos";

export type { EstadoCuenta };
export type FilaGrilla = ContactoFila & { estado: EstadoCuenta };

const COLUMNAS = ["nombre", "vat", "telefono", "ciudad", "estado", "score", "limite", "deuda", "vencido"] as const;
type Columna = (typeof COLUMNAS)[number];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// GET: grilla de contactos con búsqueda, filtros, orden y paginado en el servidor (sobre el listado cacheado).
export const GET = withAuth(async (req: NextRequest) => {
  const p = req.nextUrl.searchParams;
  const reglas = await cargarReglas();
  let todos: ContactoFila[];
  let etiquetas;
  try {
    [todos, etiquetas] = await Promise.all([listado(p.get("forzar") === "1"), etiquetasOdoo()]);
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }

  const proveedores = new Set(reglas.etiquetas.proveedores);
  const estadoDe = (c: ContactoFila): EstadoCuenta => estadoCuenta(c.limite, c.etiquetas, reglas.etiquetas);

  const q = (p.get("q") ?? "").trim();
  const qTexto = norm(q);
  const qDig = soloDigitos(q);
  // CUIT de persona → también buscar por DNI (dígitos 3 a 10), y viceversa por inclusión
  const qDni = qDig.length === 11 ? String(Number(qDig.slice(2, 10))) : null;
  const estado = p.get("estado") as EstadoCuenta | null;
  const etiqueta = p.get("etiqueta") ? Number(p.get("etiqueta")) : null;
  const tramo = p.get("tramo"); // índice de tramo o "sin"
  const conVencido = p.get("vencido") === "1";
  const verProveedores = p.get("proveedores") === "1";

  let filas: FilaGrilla[] = todos
    .filter((c) => verProveedores || !c.etiquetas.some((t) => proveedores.has(t)))
    .map((c) => ({ ...c, estado: estadoDe(c) }))
    .filter((c) => {
      if (q) {
        const vat = soloDigitos(c.vat);
        const okDoc = qDig.length >= 6 && (vat.includes(qDig) || (qDni != null && vat === qDni));
        const okTel = qDig.length >= 6 && soloDigitos(c.telefono).includes(qDig);
        if (!okDoc && !okTel && !norm(c.nombre).includes(qTexto)) return false;
      }
      if (estado && c.estado !== estado) return false;
      if (etiqueta != null && !c.etiquetas.includes(etiqueta)) return false;
      if (tramo === "sin" && c.score != null) return false;
      if (tramo && tramo !== "sin") {
        const t = reglas.tramos[Number(tramo)];
        if (!t || c.score == null || tramoDe(c.score, [t]) == null) return false;
      }
      if (conVencido && c.vencido <= 0.005) return false;
      return true;
    });

  const orden = (COLUMNAS as readonly string[]).includes(p.get("orden") ?? "") ? (p.get("orden") as Columna) : "nombre";
  const dir = p.get("dir") === "desc" ? -1 : 1;
  filas = filas.sort((a, b) => {
    const x = a[orden];
    const y = b[orden];
    if (x == null && y == null) return 0;
    if (x == null) return 1; // vacíos al final
    if (y == null) return -1;
    return (typeof x === "number" ? x - (y as number) : norm(String(x)).localeCompare(norm(String(y)))) * dir;
  });

  const porPagina = [25, 50, 100].includes(Number(p.get("porPagina"))) ? Number(p.get("porPagina")) : 25;
  const total = filas.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(Math.max(1, Number(p.get("pagina")) || 1), paginas);

  return NextResponse.json({
    filas: filas.slice((pagina - 1) * porPagina, pagina * porPagina),
    total,
    pagina,
    paginas,
    etiquetas,
    tramos: reglas.tramos,
  });
});
