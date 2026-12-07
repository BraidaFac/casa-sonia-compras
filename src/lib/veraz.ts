// Veraz (Equifax): consulta de informes. Hoy solo existe el adaptador simulado (VERAZ_MODO=simulado);
// el real (OAuth2 de Equifax LATAM) se suma en otro cambio sin tocar reglas ni UI: todo lee InformeVeraz.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { cuilDesdeDni, formatearCuit, mesesAtras, type Documento, type InformeVeraz, type Sexo } from "@/lib/contactosReglas";
import { hoyAR } from "@/lib/tesoreria";

export type ResultadoVeraz =
  | { estado: "OK"; informe: InformeVeraz; pdf: Buffer }
  | { estado: "SIN_DATOS" }
  | { estado: "ERROR"; error: string };

/** CUIT/CUIL a consultar: el ingresado, o el CUIL derivado del DNI y el sexo. */
export const cuitConsulta = (doc: Documento, sexo: Sexo | null) =>
  doc.tipo === "CUIT" ? doc.digitos : cuilDesdeDni(doc.digitos, sexo ?? "M");

export async function consultarVeraz(doc: Documento, sexo: Sexo | null): Promise<ResultadoVeraz> {
  const modo = process.env.VERAZ_MODO ?? "simulado";
  if (modo !== "simulado") return { estado: "ERROR", error: `Modo de Veraz no soportado: ${modo}` };
  return simulado(cuitConsulta(doc, sexo), doc.empresa, sexo);
}

// ─── Simulador ──────────────────────────────────────────────────────────────
// El último dígito del DNI (o del CUIT de empresa antes del verificador) decide el escenario:
// 0 ok 712 · 1 score bajo 430 · 2 BCRA situación 3 · 3 cheque rechazado · 4 juicio · 5 joven (20 años, 920)
// 6 sin fecha de nacimiento (850) · 7 sin datos · 8 Veraz no responde · 9 excelente (950). Empresas: score 810.

const NOMBRES = ["Acosta, Lucía Belén", "Benítez, Marcos Daniel", "Cabrera, Sofía Inés", "Domínguez, Julián Pablo", "Escobar, Carla Noemí", "Ferreyra, Tomás Ezequiel", "Giménez, Ana Paula", "Herrera, Diego Martín", "Ibarra, Valeria Soledad", "Juárez, Ramón Alberto"];
const EMPRESAS = ["Textil del Norte S.A.", "Distribuidora Litoral S.R.L.", "Comercial Reconquista S.A.", "Indumentaria Avellaneda S.R.L."];

async function simulado(cuit: string, empresa: boolean, sexo: Sexo | null): Promise<ResultadoVeraz> {
  await new Promise((r) => setTimeout(r, 500));
  const esc = Number(cuit[9]);
  if (!empresa && esc === 7) return { estado: "SIN_DATOS" };
  if (!empresa && esc === 8) return { estado: "ERROR", error: "Veraz no respondió (simulado)" };

  const hoy = hoyAR();
  const y = Number(hoy.slice(0, 4));
  const informe: InformeVeraz = {
    documento: cuit,
    empresa,
    nombre: empresa ? EMPRESAS[esc % EMPRESAS.length] : NOMBRES[Number(cuit.slice(2, 10)) % NOMBRES.length],
    sexo: empresa ? null : sexo,
    fechaNacimiento: empresa || esc === 6 ? null : esc === 5 ? `${y - 20}-03-15` : `${y - 36}-05-01`,
    condicionIva: empresa ? "IVA Responsable Inscripto" : "Consumidor Final",
    domicilios: [{ calle: "Av. San Martín 1234", ciudad: "Reconquista", provincia: "Santa Fe", cp: "3560" }],
    telefonos: ["3482 412345"],
    score: empresa ? 810 : [712, 430, 680, 720, 700, 920, 850, 0, 0, 950][esc],
    bcra: !empresa && esc === 2 ? [{ periodo: mesesAtras(hoy, 6).slice(0, 7), entidad: "Banco de la Nación Argentina", situacion: 3, monto: 850_000 }] : [],
    chequesRechazados: !empresa && esc === 3 ? [{ fecha: mesesAtras(hoy, 5), monto: 230_000, causal: "Sin fondos suficientes" }] : [],
    juicios: !empresa && esc === 4 ? [{ fecha: mesesAtras(hoy, 24), tipo: "Ejecutivo", monto: 410_000 }] : [],
  };
  return { estado: "OK", informe, pdf: await pdfInforme(informe, hoy) };
}

async function pdfInforme(i: InformeVeraz, hoy: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  let yy = 790;
  const t = (s: string, bold = false, size = 10) => {
    // Helvetica estándar no tiene todos los caracteres: se normalizan acentos
    page.drawText(s.normalize("NFD").replace(/[̀-ͯ]/g, ""), { x: 50, y: yy, size, font: bold ? b : f, color: rgb(0, 0, 0) });
    yy -= size + 8;
  };
  t("INFORME VERAZ - SIMULADO (sin validez)", true, 16);
  t(`Fecha de consulta: ${hoy.split("-").reverse().join("/")}`);
  yy -= 6;
  t(i.nombre, true, 12);
  t(`${i.empresa ? "CUIT" : "CUIL"}: ${formatearCuit(i.documento)}${i.sexo ? `   Sexo: ${i.sexo}` : ""}`);
  if (i.fechaNacimiento) t(`Fecha de nacimiento: ${i.fechaNacimiento.split("-").reverse().join("/")}`);
  if (i.condicionIva) t(`Condición frente al IVA: ${i.condicionIva}`);
  for (const d of i.domicilios) t(`Domicilio: ${d.calle}, ${d.ciudad}, ${d.provincia} (${d.cp})`);
  for (const tel of i.telefonos) t(`Teléfono: ${tel}`);
  yy -= 6;
  t(`SCORE: ${i.score ?? "sin score"}`, true, 14);
  t("Situación BCRA (24 meses):", true);
  if (!i.bcra.length) t("  Normal");
  for (const x of i.bcra) t(`  ${x.periodo}  ${x.entidad}  situación ${x.situacion}  $ ${x.monto.toLocaleString("es-AR")}`);
  t("Cheques rechazados:", true);
  if (!i.chequesRechazados.length) t("  Sin registros");
  for (const x of i.chequesRechazados) t(`  ${x.fecha}  $ ${x.monto.toLocaleString("es-AR")}  ${x.causal}`);
  t("Juicios:", true);
  if (!i.juicios.length) t("  Sin registros");
  for (const x of i.juicios) t(`  ${x.fecha}  ${x.tipo}${x.monto ? `  $ ${x.monto.toLocaleString("es-AR")}` : ""}`);
  return Buffer.from(await doc.save());
}

// ─── Registro y reutilización ───────────────────────────────────────────────

export type Consulta = { id: number; estado: "OK" | "SIN_DATOS" | "ERROR"; informe: InformeVeraz | null; error: string | null; fecha: string; reutilizada: boolean };

/**
 * Devuelve el informe vigente del documento: reutiliza una consulta OK más nueva que `validezDias`
 * (cada consulta se paga) o consulta Veraz y la registra, aunque el alta después se abandone.
 */
export async function obtenerInforme(doc: Documento, sexo: Sexo | null, empleadoId: number, validezDias: number, forzar = false): Promise<Consulta> {
  const cuit = cuitConsulta(doc, sexo);
  if (!forzar && validezDias > 0) {
    const desde = new Date(Date.now() - validezDias * 86_400_000);
    const previa = await prisma.verazConsulta.findFirst({ where: { documento: cuit, estado: "OK", creadoEn: { gte: desde } }, orderBy: { id: "desc" } });
    if (previa) return { id: previa.id, estado: "OK", informe: previa.informe as InformeVeraz, error: null, fecha: previa.creadoEn.toISOString(), reutilizada: true };
  }
  const r = await consultarVeraz(doc, sexo);
  const c = await prisma.verazConsulta.create({
    data: {
      documento: cuit,
      sexo: doc.empresa ? null : sexo,
      estado: r.estado,
      informe: r.estado === "OK" ? r.informe : undefined,
      pdf: r.estado === "OK" ? new Uint8Array(r.pdf) : undefined,
      error: r.estado === "ERROR" ? r.error : null,
      creadoPorId: empleadoId,
    },
  });
  return { id: c.id, estado: r.estado, informe: r.estado === "OK" ? r.informe : null, error: r.estado === "ERROR" ? r.error : null, fecha: c.creadoEn.toISOString(), reutilizada: false };
}
