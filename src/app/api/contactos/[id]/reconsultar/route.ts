import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { idDe } from "@/lib/tesoreriaApi";
import { cargarReglas } from "@/lib/contactosConfig";
import { guardarVerazEnOdoo, registrarEvento } from "@/lib/contactosDb";
import { evaluarCredito, parsearDocumento, type Sexo } from "@/lib/contactosReglas";
import { fichaContacto, invalidarListado, OdooContactosError, saldosPorContacto } from "@/lib/odooContactos";
import { hoyAR } from "@/lib/tesoreria";
import { obtenerInforme } from "@/lib/veraz";

// POST { sexo? }: vuelve a consultar Veraz para un contacto existente. Actualiza score y PDF, nunca el límite:
// si el cálculo nuevo da otro límite queda registrado como sugerido para el admin.
export const POST = withAuth(async (req: NextRequest, payload, ctx) => {
  const id = await idDe(ctx);
  const body = (await req.json().catch(() => ({}))) as { sexo?: Sexo };
  if (!id) return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  try {
    const ficha = await fichaContacto(id);
    if (!ficha) return NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 });
    const doc = parsearDocumento(ficha.vat);
    if (!doc) return NextResponse.json({ error: "El contacto no tiene un CUIT o DNI válido en Odoo" }, { status: 400 });
    const sexo = body.sexo === "M" || body.sexo === "F" ? body.sexo : null;
    if (!doc.empresa && doc.tipo === "DNI" && !sexo) return NextResponse.json({ error: "Indicá el sexo para consultar por DNI", pideSexo: true }, { status: 400 });

    const reglas = await cargarReglas();
    const consulta = await obtenerInforme(doc, sexo, payload.employeeId, reglas.validezConsultaDias, true);
    if (consulta.estado !== "OK") {
      return NextResponse.json({ error: consulta.estado === "SIN_DATOS" ? "Veraz no tiene datos de este documento" : "Veraz no está disponible. Probá más tarde." }, { status: 502 });
    }
    const deuda = (await saldosPorContacto(false, [id])).get(id) ?? 0;
    const ev = evaluarCredito(consulta.informe, { limite: ficha.limite, etiquetas: ficha.etiquetas, deuda }, reglas, hoyAR());
    await guardarVerazEnOdoo(id, consulta.id);
    invalidarListado();
    await registrarEvento(id, "CONSULTA_VERAZ", payload.employeeId, {
      anterior: ficha.score != null ? String(ficha.score) : undefined,
      nuevo: JSON.stringify({ score: consulta.informe?.score ?? null, limiteSugerido: ev.limite, consultaId: consulta.id }),
    });
    return NextResponse.json({ score: consulta.informe?.score ?? null, limiteSugerido: ev.limite, evaluacion: ev });
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
});
