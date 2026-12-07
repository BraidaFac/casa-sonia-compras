import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { cargarReglas } from "@/lib/contactosConfig";
import { evaluarCredito, parsearDocumento, variantesVat, type Evaluacion, type Sexo } from "@/lib/contactosReglas";
import { buscarPorVat, OdooContactosError, type ContactoEncontrado } from "@/lib/odooContactos";
import { hoyAR } from "@/lib/tesoreria";
import { obtenerInforme, type Consulta } from "@/lib/veraz";

export type ModoAlta = "OCASIONAL" | "CUENTA";

export type BusquedaAlta = {
  modo: ModoAlta;
  documento: { digitos: string; empresa: boolean; tipo: "CUIT" | "DNI" };
  consulta: Consulta | null; // null en el alta ocasional (no se consulta Veraz)
  contactos: (ContactoEncontrado & { evaluacion: Evaluacion })[];
  evaluacionNuevo: Evaluacion;
  minimoScore: number | null;
};

// POST { documento, sexo?, modo }: busca el documento en Odoo y, en cuenta corriente, consulta Veraz (o reutiliza un informe vigente).
export const POST = withAuth(async (req: NextRequest, payload) => {
  const body = (await req.json().catch(() => ({}))) as { documento?: string; sexo?: Sexo; modo?: ModoAlta };
  const modo: ModoAlta = body.modo === "OCASIONAL" ? "OCASIONAL" : "CUENTA";
  const doc = parsearDocumento(body.documento ?? "");
  if (!doc) return NextResponse.json({ error: "El CUIT no es válido: revisá el número y el dígito verificador." }, { status: 400 });
  const sexo = body.sexo === "M" || body.sexo === "F" ? body.sexo : null;
  if (!doc.empresa && !sexo) return NextResponse.json({ error: "Indicá el sexo como figura en el DNI." }, { status: 400 });

  try {
    const reglas = await cargarReglas();
    const [contactos, consulta] = await Promise.all([
      buscarPorVat(variantesVat(doc, sexo ?? undefined)),
      modo === "CUENTA" ? obtenerInforme(doc, sexo, payload.employeeId, reglas.validezConsultaDias) : null,
    ]);
    const hoy = hoyAR();
    const ev = (c: ContactoEncontrado | null) => evaluarCredito(consulta?.informe ?? null, c, reglas, hoy);
    const minimo = [...reglas.tramos].sort((a, b) => a.desde - b.desde).find((t) => t.limite > 0)?.desde ?? null;
    return NextResponse.json({
      modo,
      documento: { digitos: doc.digitos, empresa: doc.empresa, tipo: doc.tipo },
      consulta,
      contactos: contactos.map((c) => ({ ...c, evaluacion: ev(c) })),
      evaluacionNuevo: ev(null),
      minimoScore: minimo,
    } satisfies BusquedaAlta);
  } catch (e) {
    if (e instanceof OdooContactosError) return NextResponse.json({ error: "Odoo no está disponible" }, { status: 503 });
    throw e;
  }
});
