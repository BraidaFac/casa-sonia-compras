// Alta de contactos: confirmación idempotente en Odoo (crear o actualizar, crédito, score y PDF).
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { cargarReglas } from "@/lib/contactosConfig";
import { guardarVerazEnOdoo, registrarEvento } from "@/lib/contactosDb";
import { casoDe, evaluarCredito, parsearDocumento, variantesVat, type InformeVeraz, type Sexo } from "@/lib/contactosReglas";
import { cuitConsulta } from "@/lib/veraz";
import {
  actualizarPartner, buscarPorRef, CAMPO_EXENTO, OdooContactosError, buscarPorVat, crearPartner, invalidarListado, responsabilidadesOdoo, saldosPorContacto, sr, TIPO_IDENT,
} from "@/lib/odooContactos";
import { hoyAR } from "@/lib/tesoreria";

/** Lo que carga el usuario en el alta (guardado en ContactoAlta.datos). */
export type DatosAlta = {
  documento: string; // tal como se buscó
  sexo: Sexo | null;
  partnerExistenteId: number | null; // contacto de Odoo elegido (sin cuenta) o null = nuevo
  nombre: string;
  telefono: string;
  email: string;
  calle: string;
  ciudad: string;
  provinciaId: number | null;
  cp: string;
  responsabilidadId: number | null;
  crearSinCuenta: boolean; // confirmó crear el contacto aunque no califique
  ocasional?: boolean; // alta sin Veraz: siempre sin cuenta corriente
};

export class AltaError extends Error {
  constructor(message: string, public status = 400, public partnerId: number | null = null) {
    super(message);
  }
}

/** Firma del alta: el usuario logueado confirma con su contraseña (la sesión dura 365 días y la PC puede ser compartida). */
export async function verificarFirma(employeeId: number, clave: string | undefined): Promise<number> {
  if (!clave) throw new AltaError("Ingresá tu contraseña para confirmar el alta", 401);
  const e = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, active: true, passwordHash: true } });
  // ponytail: sin límite de intentos, igual que el login; agregar si se expone fuera de la red interna
  if (!e || !e.active || !(await bcrypt.compare(clave, e.passwordHash))) throw new AltaError("Contraseña incorrecta", 401);
  return e.id;
}

const pesos = (n: number) => `$ ${n.toLocaleString("es-AR")}`;

let paisAR: Promise<number | null> | null = null;
const idArgentina = () => (paisAR ??= sr<{ id: number }>("res.country", [["code", "=", "AR"]], ["id"]).then((r) => r[0]?.id ?? null));

async function responsabilidadPorDefecto(informe: InformeVeraz | null, empresa: boolean): Promise<number | null> {
  const rs = await responsabilidadesOdoo();
  const buscar = (re: RegExp) => rs.find((r) => re.test(r.nombre))?.id ?? null;
  const veraz = informe?.condicionIva ?? "";
  if (/inscripto/i.test(veraz)) return buscar(/inscripto/i);
  if (/monotrib/i.test(veraz)) return buscar(/monotrib/i);
  if (/exento/i.test(veraz)) return buscar(/exento/i);
  return empresa ? buscar(/inscripto/i) : buscar(/consumidor final/i);
}

/**
 * Ejecuta (o reanuda) un alta. Cada paso guarda lo que Odoo devolvió, así reintentar no duplica:
 * partner (por id guardado o por `ref` ALTA-{id}) → crédito → score y PDF → listo.
 */
export async function confirmarAlta(altaId: number, empleadoId: number): Promise<{ partnerId: number; califica: boolean; limite: number }> {
  const alta = await prisma.contactoAlta.findUnique({ where: { id: altaId }, include: { consulta: true } });
  if (!alta) throw new AltaError("Alta no encontrada", 404);
  const d = alta.datos as DatosAlta;
  const doc = parsearDocumento(d.documento);
  if (!doc) throw new AltaError("El documento no es válido");
  // El informe tiene que ser del mismo documento: no se puede usar el score de otra persona
  if (alta.consulta && alta.consulta.documento !== cuitConsulta(doc, d.sexo)) throw new AltaError("El informe de Veraz no corresponde a este documento");
  const informe = alta.consulta?.estado === "OK" ? (alta.consulta.informe as InformeVeraz) : null;
  const reglas = await cargarReglas();
  const fallo = (e: unknown) => prisma.contactoAlta.update({ where: { id: altaId }, data: { error: e instanceof Error ? e.message : String(e) } });

  try {
    // 0. Contacto existente elegido: tiene que ser del mismo documento y no tener cuenta ni estar en lista negra
    if (d.partnerExistenteId && !alta.partnerId) {
      const [p] = await sr<{ id: number; vat: string | false; credit_limit: number; category_id: number[] }>(
        "res.partner",
        [["id", "=", d.partnerExistenteId]],
        ["vat", "credit_limit", "category_id"],
      );
      if (!p || !p.vat || !variantesVat(doc, d.sexo ?? undefined).includes(p.vat)) throw new AltaError("El contacto elegido no corresponde a este documento", 403);
      const caso = casoDe({ limite: p.credit_limit, etiquetas: p.category_id, deuda: 0 }, reglas);
      if (caso === "CON_CUENTA" || caso === "LISTA_NEGRA") {
        throw new AltaError(caso === "LISTA_NEGRA" ? "El contacto está en la lista negra" : "El contacto ya tiene cuenta corriente: solo un admin cambia el límite", 403);
      }
    }

    // 1. Partner
    let partnerId = alta.partnerId ?? d.partnerExistenteId ?? (await buscarPorRef(`ALTA-${altaId}`));
    if (!partnerId) {
      const existentes = await buscarPorVat(variantesVat(doc, d.sexo ?? undefined));
      if (existentes.length) throw new AltaError("Mientras cargabas los datos alguien dio de alta este documento.", 409, existentes[0].id);
      const [pais, resp] = await Promise.all([idArgentina(), d.responsabilidadId ? d.responsabilidadId : responsabilidadPorDefecto(informe, doc.empresa)]);
      // Convención de la base: personas con DNI, empresas con CUIT
      const persona = !doc.empresa;
      partnerId = await crearPartner({
        name: d.nombre.trim(),
        company_type: persona ? "person" : "company",
        l10n_latam_identification_type_id: persona ? TIPO_IDENT.DNI : TIPO_IDENT.CUIT,
        vat: persona ? doc.dni : doc.digitos,
        l10n_ar_afip_responsibility_type_id: resp,
        phone: d.telefono.trim() || false,
        email: d.email.trim() || false,
        street: d.calle.trim() || false,
        city: d.ciudad.trim() || false,
        state_id: d.provinciaId,
        zip: d.cp.trim() || false,
        country_id: pais,
        customer_rank: 1,
        ref: `ALTA-${altaId}`,
        [CAMPO_EXENTO]: false, // la exención la cambia después un admin o manager
        ...(persona && informe?.fechaNacimiento ? { x_studio_fecha_cumpleanos: informe.fechaNacimiento } : {}),
      });
    } else if (d.partnerExistenteId && !alta.partnerId) {
      // Contacto existente sin cuenta: se actualizan los datos de contacto cargados
      await actualizarPartner(partnerId, {
        ...(d.telefono.trim() ? { phone: d.telefono.trim() } : {}),
        ...(d.email.trim() ? { email: d.email.trim() } : {}),
        ...(d.calle.trim() ? { street: d.calle.trim(), city: d.ciudad.trim() || false, state_id: d.provinciaId, zip: d.cp.trim() || false } : {}),
      });
    }
    if (alta.partnerId !== partnerId) await prisma.contactoAlta.update({ where: { id: altaId }, data: { partnerId } });

    // 2. Crédito (se recalcula con los datos actuales de Odoo; escribir lo mismo dos veces es inocuo)
    const [actual] = await sr<{ id: number; credit_limit: number; category_id: number[] }>("res.partner", [["id", "=", partnerId]], ["credit_limit", "category_id"]);
    const etiquetasActuales = actual?.category_id ?? [];
    const yaHecho = alta.estado === "LISTA";
    const deuda = d.partnerExistenteId ? ((await saldosPorContacto(false, [partnerId])).get(partnerId) ?? 0) : 0;
    const ev = evaluarCredito(informe, d.partnerExistenteId ? { limite: actual?.credit_limit ?? 0, etiquetas: etiquetasActuales, deuda } : null, reglas, hoyAR());
    if (!ev.califica && !d.crearSinCuenta && !yaHecho) throw new AltaError(`No califica para cuenta corriente: ${ev.motivos.join("; ")}`);

    const { cuentaAbierta, sinCuenta } = reglas.etiquetas;
    const sinEstado = etiquetasActuales.filter((e) => e !== cuentaAbierta && e !== sinCuenta);
    const etiqueta = ev.califica ? cuentaAbierta : sinCuenta;
    await actualizarPartner(partnerId, {
      credit_limit: ev.califica ? ev.limite : 1,
      use_partner_credit_limit: true,
      ...(ev.califica ? { credit_tolerance_days: reglas.toleranciaDias } : {}),
      ...(ev.califica && reglas.plazoPagoId ? { property_payment_term_id: reglas.plazoPagoId } : {}),
      category_id: [[6, 0, etiqueta != null ? [...sinEstado, etiqueta] : sinEstado]],
    });

    // 3. Score y PDF (idempotente por nombre del adjunto)
    const adjuntoId = alta.consultaId ? await guardarVerazEnOdoo(partnerId, alta.consultaId) : null;

    // 4. Listo
    if (!yaHecho) {
      await prisma.contactoAlta.update({ where: { id: altaId }, data: { estado: "LISTA", adjuntoId, error: null } });
      await registrarEvento(partnerId, "ALTA", alta.firmadoPorId ?? empleadoId, {
        nuevo: ev.califica ? `cuenta corriente con límite ${pesos(ev.limite)}` : "sin cuenta corriente (límite 1)",
        motivo: ev.califica ? undefined : ev.motivos.join("; ") || undefined,
      });
    }
    invalidarListado();
    return { partnerId, califica: ev.califica, limite: ev.califica ? ev.limite : 1 };
  } catch (e) {
    await fallo(e);
    throw e;
  }
}

/** Respuesta HTTP para un error de alta (AltaError o de Odoo); relanza los inesperados. */
export function respuestaError(e: unknown, altaId: number) {
  if (e instanceof AltaError) return NextResponse.json({ error: e.message, altaId, partnerId: e.partnerId }, { status: e.status });
  if (e instanceof OdooContactosError) return NextResponse.json({ error: `Odoo: ${e.message}`, altaId, reintentable: true }, { status: 503 });
  throw e;
}
