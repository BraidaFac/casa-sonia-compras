import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { AltaError, confirmarAlta, respuestaError, verificarFirma, type DatosAlta } from "@/lib/contactosAlta";
import { normalizarTelefonoAR, parsearDocumento } from "@/lib/contactosReglas";
import { cargarReglas } from "@/lib/contactosConfig";
import { cuitConsulta } from "@/lib/veraz";

// POST { datos, consultaId, clave }: verifica la contraseña del usuario logueado, registra el alta y la confirma en Odoo. Si falla, se reintenta con /alta/[id]/confirmar.
export const POST = withAuth(async (req: NextRequest, payload) => {
  const body = (await req.json().catch(() => null)) as { datos?: DatosAlta; consultaId?: number | null; clave?: string } | null;
  const d = body?.datos;
  const doc = d ? parsearDocumento(d.documento) : null;
  if (!d || !doc) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  if (!d.nombre?.trim()) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
  const telefono = normalizarTelefonoAR(d.telefono ?? "");
  if (!telefono) return NextResponse.json({ error: "El teléfono debe tener 10 dígitos: característica y número" }, { status: 400 });
  d.telefono = telefono;
  // Ocasional: sin Veraz y siempre sin cuenta corriente
  if (d.ocasional) d.crearSinCuenta = true;
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return NextResponse.json({ error: "El email no es válido" }, { status: 400 });

  let firmadoPorId: number;
  try {
    firmadoPorId = await verificarFirma(payload.employeeId, body?.clave);
  } catch (e) {
    if (e instanceof AltaError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }

  // La consulta tiene que ser de este documento y estar vigente: no se puede usar el informe de otra persona ni uno vencido
  let consulta = null;
  if (body?.consultaId && !d.ocasional) {
    const { validezConsultaDias } = await cargarReglas();
    consulta = await prisma.verazConsulta.findFirst({
      where: {
        id: body.consultaId,
        documento: cuitConsulta(doc, d.sexo),
        ...(validezConsultaDias > 0 ? { creadoEn: { gte: new Date(Date.now() - validezConsultaDias * 86_400_000) } } : {}),
      },
    });
    if (!consulta) return NextResponse.json({ error: "El informe de Veraz no corresponde a este documento o está vencido. Volvé a buscar el documento." }, { status: 400 });
  }
  const alta = await prisma.contactoAlta.create({
    data: { documento: doc.digitos, datos: d, consultaId: consulta?.id ?? null, creadoPorId: payload.employeeId, firmadoPorId },
  });
  try {
    return NextResponse.json({ altaId: alta.id, ...(await confirmarAlta(alta.id, payload.employeeId)) });
  } catch (e) {
    return respuestaError(e, alta.id);
  }
});
