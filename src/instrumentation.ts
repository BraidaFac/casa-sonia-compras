// Tareas programadas del servidor. Next la llama una vez al arrancar cada runtime.
// Cada tarea se habilita con su propia variable (solo producción) y tiene guardia en globalThis contra el doble registro por HMR.
const ZONA = "America/Argentina/Buenos_Aires";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as { __cronIntereses?: boolean; __cronCreditos?: boolean; __cronRecategorizacion?: boolean; __cronFacturador?: boolean };
  const { Cron } = await import("croner");

  if (process.env.CONTACTOS_INTERESES_CRON === "1" && !g.__cronIntereses) {
    g.__cronIntereses = true;
    const { ejecutarReversion } = await import("@/lib/contactosIntereses");
    // Reversión de intereses de contactos exentos: todas las noches a las 3:00 (hora Argentina).
    new Cron(process.env.CONTACTOS_INTERESES_CRON_EXPR || "0 3 * * *", { timezone: ZONA, protect: true }, async () => {
      try {
        const ej = await ejecutarReversion("AUTOMATICA");
        console.log(`[intereses] ejecución ${ej.id}: ${ej.estado}, ${ej.revertidos} revertidos, ${ej.errores} errores`);
      } catch (e) {
        console.error("[intereses] la reversión automática falló", e);
      }
    });
    console.log("[intereses] reversión automática programada");
  }

  if (process.env.CONTACTOS_CREDITOS_CRON === "1" && !g.__cronCreditos) {
    g.__cronCreditos = true;
    const { ejecutarAplicacion } = await import("@/lib/contactosCreditos");
    // Aplicación de créditos a facturas: 3:30, después de la reversión de intereses.
    new Cron(process.env.CONTACTOS_CREDITOS_CRON_EXPR || "30 3 * * *", { timezone: ZONA, protect: true }, async () => {
      try {
        const ej = await ejecutarAplicacion("AUTOMATICA");
        console.log(`[creditos] ejecución ${ej.id}: ${ej.estado}, ${ej.aplicaciones} conciliaciones, ${ej.errores} errores`);
      } catch (e) {
        console.error("[creditos] la aplicación automática falló", e);
      }
    });
    console.log("[creditos] aplicación automática programada");
  }

  if (process.env.CONTACTOS_RECATEGORIZACION_CRON === "1" && !g.__cronRecategorizacion) {
    g.__cronRecategorizacion = true;
    const { ejecutarRecategorizacion } = await import("@/lib/contactosRecategorizacion");
    // Recategorización de clientes sin compras hace un año o más: 4:00, después de Intereses y Créditos.
    new Cron(process.env.CONTACTOS_RECATEGORIZACION_CRON_EXPR || "0 4 * * *", { timezone: ZONA, protect: true }, async () => {
      try {
        const ej = await ejecutarRecategorizacion("AUTOMATICA");
        console.log(`[recategorizacion] ejecución ${ej.id}: ${ej.estado}, ${ej.cambiados} cambiados, ${ej.errores} errores`);
      } catch (e) {
        console.error("[recategorizacion] la recategorización automática falló", e);
      }
    });
    console.log("[recategorizacion] recategorización automática programada");
  }

  if (process.env.FACTURADOR_CRON === "1" && !g.__cronFacturador) {
    g.__cronFacturador = true;
    const { correrProceso } = await import("@/lib/facturadorProceso");
    // Facturador: sincroniza pagos, repara emisiones colgadas, reintenta notas y, si está activo, factura. Por defecto 0:00 y 12:00.
    new Cron(process.env.FACTURADOR_CRON_EXPR || "0 */12 * * *", { timezone: ZONA, protect: true }, async () => {
      try {
        const r = await correrProceso();
        console.log(`[facturador] corrida: ${r.sincronizados} sincronizados, ${r.reparados} reparados, ${r.notas} notas, ${r.emitidos} emitidos, ${r.errores} errores${r.errorSync ? `, Odoo: ${r.errorSync}` : ""}`);
      } catch (e) {
        console.error("[facturador] la corrida automática falló", e);
      }
    });
    console.log("[facturador] corrida automática programada");
  }
}
