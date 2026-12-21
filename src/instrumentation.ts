// Tareas programadas del servidor. Next la llama una vez al arrancar cada runtime.
// Cada tarea se habilita con su propia variable (solo producción) y tiene guardia en globalThis contra el doble registro por HMR.
const ZONA = "America/Argentina/Buenos_Aires";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as { __cronFacturador?: boolean };
  const { Cron } = await import("croner");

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
