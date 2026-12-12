import { prisma } from "@/lib/prisma";
import type { AlmacenTokens } from "@/lib/afip";

/** Tickets de WSAA por (CUIT, servicio, entorno). Se guarda antes de usarse: perderlo bloquea el login hasta 12 h. */
export const almacenTokensPrisma: AlmacenTokens = {
  async leer(cuit, servicio, entorno) {
    const t = await prisma.afipToken.findUnique({ where: { cuit_servicio_entorno: { cuit, servicio, entorno } } });
    return t && { token: t.token, sign: t.sign, vence: t.vence };
  },
  async guardar(cuit, servicio, entorno, { token, sign, vence }) {
    await prisma.afipToken.upsert({
      where: { cuit_servicio_entorno: { cuit, servicio, entorno } },
      create: { cuit, servicio, entorno, token, sign, vence },
      update: { token, sign, vence },
    });
  },
};
