import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe } from "@/lib/tesoreriaApi";
import { registrarEvento } from "@/lib/contactosDb";
import { actualizarPartner, etiquetasOdoo, fichaContacto, invalidarListado, OdooContactosError } from "@/lib/odooContactos";

type Body = { limite?: number; etiquetas?: number[]; motivo?: string };

// PATCH: el admin cambia límite y/o etiquetas de un contacto, con motivo obligatorio (queda en el historial).
export const PATCH = withAuth(async (req: NextRequest, payload, ctx) => {
  const id = await idDe(ctx);
  const body = (await req.json().catch(() => null)) as Body | null;
  const motivo = body?.motivo?.trim();
  if (!id || !body) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  if (!motivo) return NextResponse.json({ error: "Indicá el motivo del cambio" }, { status: 400 });
  if (body.limite != null && (!Number.isFinite(body.limite) || body.limite < 0)) return NextResponse.json({ error: "Límite inválido" }, { status: 400 });
  if (body.etiquetas != null && (!Array.isArray(body.etiquetas) || body.etiquetas.some((e) => !Number.isInteger(e)))) {
    return NextResponse.json({ error: "Etiquetas inválidas" }, { status: 400 });
  }
  try {
    const [ficha, catalogo] = await Promise.all([fichaContacto(id), etiquetasOdoo()]);
    if (!ficha) return NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 });
    const nombre = new Map(catalogo.map((e) => [e.id, e.nombre]));
    if (body.etiquetas?.some((e) => !nombre.has(e))) return NextResponse.json({ error: "Hay una etiqueta que no existe en Odoo" }, { status: 400 });

    const cambiaLimite = body.limite != null && body.limite !== ficha.limite;
    const cambiaEtiquetas = body.etiquetas != null && [...body.etiquetas].sort().join() !== [...ficha.etiquetas].sort().join();
    if (!cambiaLimite && !cambiaEtiquetas) return NextResponse.json({ error: "No hay cambios" }, { status: 400 });

    const vals: Record<string, unknown> = {};
    if (cambiaLimite) Object.assign(vals, { credit_limit: body.limite, use_partner_credit_limit: true });
    if (cambiaEtiquetas) vals.category_id = [[6, 0, body.etiquetas]];
    await actualizarPartner(id, vals);
    invalidarListado();

    const nombres = (ids: number[]) => ids.map((e) => nombre.get(e) ?? `#${e}`).join(", ") || "Sin etiquetas";
    if (cambiaLimite) await registrarEvento(id, "LIMITE", payload.employeeId, { anterior: String(ficha.limite), nuevo: String(body.limite), motivo });
    if (cambiaEtiquetas) await registrarEvento(id, "ETIQUETAS", payload.employeeId, { anterior: nombres(ficha.etiquetas), nuevo: nombres(body.etiquetas!), motivo });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}, { roles: ["ADMIN"] });
