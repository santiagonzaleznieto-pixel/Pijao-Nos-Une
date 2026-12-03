// Postura de cada casa frente a la campaña (0025, pedido del dueño del 3 de diciembre de 2026): los 4 colores del mapa.
// - Gris: la casa solo se marcó o todavía no hubo conversación («falta visitarla»).
// - Verde: se visitó y la familia apoya la campaña.
// - Amarillo: se visitó y está en duda o no sabe todavía.
// - Rojo con candado: se visitó y ya está comprometida con otro candidato.
// «No contactar» y las casas sin uso conservan su propio ícono: no son una postura y no se deben confundir con ella.
// La usan la app y el panel web (alias @nucleo), así ambos pintan igual. Aquí no hay pantallas (__tests__/postura.test.ts).

export type Postura = "apoya" | "duda" | "otro_candidato";
export type ClaseCasa = "apoya" | "duda" | "otro" | "marcada" | "no_contactar" | "sin_uso";

/** Lo que elige quien hace la visita (paso «Resultado»), en el orden en que se muestra. */
export const POSTURAS: [Postura, string][] = [
  ["apoya", "Apoya nuestra campaña"],
  ["duda", "Está en duda o no sabe todavía"],
  ["otro_candidato", "Ya está comprometida con otro candidato"],
];

const SIN_USO = new Set(["deshabitada", "direccion_inexistente", "fuera_de_pijao"]);

export function posturaValida(v: unknown): Postura | null {
  return v === "apoya" || v === "duda" || v === "otro_candidato" ? v : null;
}

/** Clase de la casa para el mapa y la leyenda. «No contactar» y «sin uso» mandan sobre la postura. */
export function claseCasa(v: { estado?: unknown; postura?: unknown }): ClaseCasa {
  if (v.estado === "no_contactar") return "no_contactar";
  if (SIN_USO.has(String(v.estado ?? ""))) return "sin_uso";
  const p = posturaValida(v.postura);
  if (p === "apoya") return "apoya";
  if (p === "duda") return "duda";
  if (p === "otro_candidato") return "otro";
  return "marcada";
}

/** Imagen del mapa de cada clase (app/assets/mapa). */
export const ICONO_CLASE: Record<ClaseCasa, string> = {
  apoya: "m-apoya", duda: "m-duda", otro: "m-otro", marcada: "m-marcada", no_contactar: "m-no-contactar", sin_uso: "m-deshabitada",
};

/** Colores de cada clase (los de los íconos), para los grupos del mapa, la leyenda y el panel. */
export const COLOR_CLASE: Record<ClaseCasa, string> = {
  apoya: "#2F7D22", duda: "#E0A800", otro: "#C62828", marcada: "#7E8794", no_contactar: "#1E2A3A", sin_uso: "#B0B0B0",
};

export const TEXTO_CLASE: Record<ClaseCasa, { titulo: string; detalle: string }> = {
  apoya: { titulo: "Apoya", detalle: "Se visitó y apoya nuestra campaña." },
  duda: { titulo: "En duda", detalle: "Se visitó y todavía no sabe si nos apoya." },
  otro: { titulo: "Otro candidato", detalle: "Se visitó y ya está comprometida con otro candidato." },
  marcada: { titulo: "Falta visitarla", detalle: "Solo está marcada o todavía no hubo conversación." },
  no_contactar: { titulo: "No contactar", detalle: "La familia pidió no ser contactada." },
  sin_uso: { titulo: "Sin uso", detalle: "Deshabitada, no existe o queda fuera de Pijao." },
};

/** Orden de la leyenda (las 4 de la postura primero). */
export const ORDEN_CLASES: ClaseCasa[] = ["apoya", "duda", "otro", "marcada", "no_contactar", "sin_uso"];

/** Cuántas casas hay de cada clase (para la leyenda y el panel). */
export function contarClases(viviendas: { estado?: unknown; postura?: unknown }[]): Record<ClaseCasa, number> {
  const c = Object.fromEntries(ORDEN_CLASES.map((k) => [k, 0])) as Record<ClaseCasa, number>;
  for (const v of viviendas) c[claseCasa(v)] += 1;
  return c;
}

/** Las opciones de Cifras («vpostura:…» del servidor), con «sin_dato» como las casas que faltan por visitar. */
export const POSTURAS_CIFRAS: [string, string][] = [
  ["apoya", "Apoyan"], ["duda", "En duda"], ["otro_candidato", "Con otro candidato"], ["sin_dato", "Falta visitarlas"],
];
