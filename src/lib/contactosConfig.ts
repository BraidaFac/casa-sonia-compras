import { prisma } from "@/lib/prisma";
import { conDefaults, type ReglasCredito } from "@/lib/contactosReglas";

/** Reglas de crédito vigentes (valores por defecto si nunca se guardaron). */
export async function cargarReglas(): Promise<ReglasCredito> {
  const fila = await prisma.contactosConfig.findUnique({ where: { id: 1 } });
  return conDefaults(fila?.datos as Partial<ReglasCredito> | undefined);
}

export async function guardarReglas(r: ReglasCredito, empleadoId: number) {
  await prisma.contactosConfig.upsert({
    where: { id: 1 },
    create: { id: 1, datos: r, creadoPorId: empleadoId },
    update: { datos: r },
  });
}
