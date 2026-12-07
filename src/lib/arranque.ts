// Etapas de la precarga de arranque: qué queries integran cada una (ver openspec/specs/arranque).
import { queryKeys } from "@/lib/queryKeys";

/**
 * Roles que usan los datos de referencia. Tesorero y Empleado básico no tienen acceso a esas APIs
 * (src/proxy.ts responde 403): para ellos no hay precarga ni pantalla de carga.
 */
export const ROLES_CON_PRECARGA = ["ADMIN", "MANAGER", "EMPLEADO"];

/** Cookie que setea el login para mostrar la experiencia completa en la primera carga. */
export const COOKIE_BIENVENIDA = "cs_bienvenida";

export type IdEtapa = "coleccion" | "paleta" | "talles" | "telas" | "proveedores" | "depositos";
export type EstadoEtapa = "pendiente" | "cargando" | "lista" | "error";

export interface DefEtapa {
  id: IdEtapa;
  titulo: string;
  claves: readonly (readonly unknown[])[];
}

export const ETAPAS: DefEtapa[] = [
  { id: "coleccion", titulo: "Colección", claves: [queryKeys.categories(), queryKeys.config.categorias(), queryKeys.productTypes(), queryKeys.attributes.brand()] },
  { id: "paleta", titulo: "Paleta", claves: [queryKeys.attributes.color(), queryKeys.attributes.colorBaseOptions()] },
  { id: "talles", titulo: "Talles", claves: [queryKeys.attributes.size(), queryKeys.attributes.all()] },
  {
    id: "telas", titulo: "Telas y cortes",
    claves: [queryKeys.attributes.corte(), queryKeys.attributes.modelo(), queryKeys.attributes.calce(), queryKeys.attributes.fit(), queryKeys.attributes.material(), queryKeys.attributes.diseno()],
  },
  { id: "proveedores", titulo: "Proveedores", claves: [queryKeys.suppliers(), queryKeys.compradora()] },
  { id: "depositos", titulo: "Depósitos", claves: [queryKeys.warehouses(), queryKeys.locations(), queryKeys.config.vigente()] },
];

type EstadoQuery = "pending" | "success" | "error" | undefined;

/** Estado de una etapa a partir del estado de sus queries. */
export function estadoEtapa(estados: EstadoQuery[]): EstadoEtapa {
  if (estados.some((e) => e === "error")) return "error";
  if (estados.every((e) => e === "success")) return "lista";
  if (estados.some((e) => e === "success")) return "cargando";
  return "pendiente";
}

/** Hasta `n` elementos repartidos a lo largo de la lista (conserva el orden). */
export function muestra<T>(lista: T[], n: number): T[] {
  if (lista.length <= n) return lista;
  return Array.from({ length: n }, (_, i) => lista[Math.round((i * (lista.length - 1)) / (n - 1))]);
}

/** Textura CSS sugerida por el nombre de un valor de tela o diseño. */
export type Textura = "denim" | "lino" | "rayado" | "vichy" | "espiga" | "lunares" | "liso";
export function texturaDe(nombre: string): Textura {
  const n = nombre.toLowerCase();
  if (/denim|jean/.test(n)) return "denim";
  if (/lino/.test(n)) return "lino";
  if (/raya/.test(n)) return "rayado";
  if (/cuadr|vichy|escoc/.test(n)) return "vichy";
  if (/espiga/.test(n)) return "espiga";
  if (/lunar/.test(n)) return "lunares";
  return "liso";
}
