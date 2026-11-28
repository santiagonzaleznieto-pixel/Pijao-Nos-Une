// Clasificaciones de las personas (0022, pedido del dueño del 28 de noviembre de 2026): todo lo que se pregunta en la
// visita, como listas para encontrar fácil a las personas («solo las personas con discapacidad», «solo las que viven
// fuera de Pijao»…). Cada clase es «campo:valor», igual que en el servidor (_clases_persona). Las sensibles (simpatía,
// discapacidad, víctima del conflicto y pertenencia étnica) solo las cuenta el servidor y solo para quien tiene O-02;
// el teléfono nunca las guarda. Aquí no hay pantallas (se prueba en __tests__/clasificaciones.test.ts).
import { opciones, RANGOS_ADULTOS } from "./catalogos";

export interface GrupoClase { campo: string; titulo: string; sensible?: boolean; opciones: (readonly [string, string])[] }

const SIN: readonly [string, string] = ["sin_dato", "Sin dato"];
const SI_NO: (readonly [string, string])[] = [["si", "Sí"], ["no", "No"]];

export const GRUPOS: GrupoClase[] = [
  { campo: "vive", titulo: "Dónde vive", opciones: [["urbana", "En el casco urbano"], ["rural", "En zona rural"], ["fuera", "Fuera de Pijao"], SIN] },
  { campo: "vota", titulo: "¿Vota en Pijao?", opciones: [["si", "Sí, en Pijao"], ["no", "En otro municipio"], ["no_sabe", "No sabe"], SIN] },
  { campo: "puesto", titulo: "Puesto de votación", opciones: [["con_puesto", "Con puesto registrado"], ["sin_puesto", "Sin puesto"]] },
  { campo: "simpatia", titulo: "Simpatía", sensible: true, opciones: opciones("C-09") },
  { campo: "discapacidad", titulo: "Discapacidad", sensible: true, opciones: [...opciones("C-22"), SIN] },
  { campo: "victima", titulo: "Víctima del conflicto armado", sensible: true, opciones: [...opciones("C-23"), SIN] },
  { campo: "etnia", titulo: "Pertenencia étnica", sensible: true, opciones: [...opciones("C-24"), SIN] },
  { campo: "sexo", titulo: "Sexo", opciones: [["mujer", "Mujer"], ["hombre", "Hombre"], ["prefiere_no_decir", "Prefiere no decir"], SIN] },
  { campo: "edad", titulo: "Edad", opciones: [...RANGOS_ADULTOS.map((r) => [r, r === "65+" ? "65 años o más" : `${r.replace("-", " a ")} años`] as const), ["sin_dato", "Sin fecha de nacimiento"]] },
  { campo: "ocupacion", titulo: "Ocupación", opciones: [...opciones("C-07"), SIN] },
  { campo: "tema", titulo: "Temas de interés", opciones: opciones("C-08") },
  { campo: "voluntario", titulo: "Quiere ser voluntario", opciones: [["si", "Sí"], ["tal_vez", "Tal vez"], ["no", "No"], SIN] },
  { campo: "anfitrion", titulo: "Anfitrión de reuniones en su casa", opciones: SI_NO },
  { campo: "interes", titulo: "Quiere recibir información", opciones: SI_NO },
  { campo: "canal", titulo: "Por dónde quiere recibirla", opciones: opciones("C-10").filter(([k]) => k !== "ninguno") },
  { campo: "contacto", titulo: "Autorizó que lo contacten", opciones: SI_NO },
  { campo: "sosten", titulo: "Sostén del hogar", opciones: [["si", "Es el sostén del hogar"], ["no", "No"]] },
  { campo: "anios", titulo: "Años viviendo en Pijao", opciones: [["menos_1", "Menos de 1"], ["1_5", "1 a 5"], ["5_mas", "Más de 5"], ["fuera", "Vive fuera"], SIN] },
  { campo: "estado", titulo: "Estado", opciones: [["activa", "Activa"], ["no_contactar", "No contactar"], ["se_mudo", "Se mudó"], ["fallecida", "Falleció"]] },
];

const POR_CAMPO = new Map(GRUPOS.map((g) => [g.campo, g]));
export const CAMPOS_SENSIBLES = new Set(GRUPOS.filter((g) => g.sensible).map((g) => g.campo));

export function partesClase(clase: string): { campo: string; valor: string } {
  const i = clase.indexOf(":");
  return i < 0 ? { campo: clase, valor: "" } : { campo: clase.slice(0, i), valor: clase.slice(i + 1) };
}

export function esClaseSensible(clase: string | null | undefined): boolean {
  return Boolean(clase) && CAMPOS_SENSIBLES.has(partesClase(String(clase)).campo);
}

/** «Discapacidad · Visual», «Dónde vive · Fuera de Pijao». */
export function etiquetaClase(clase: string): string {
  const { campo, valor } = partesClase(clase);
  const g = POR_CAMPO.get(campo);
  if (!g) return clase;
  const o = g.opciones.find(([k]) => k === valor);
  return `${g.titulo} · ${o ? o[1] : valor.replace(/_/g, " ")}`;
}

export interface OpcionConteo { clase: string; texto: string; n: number }
export interface GrupoConteo { campo: string; titulo: string; sensible: boolean; opciones: OpcionConteo[] }

/** Los grupos con cuántas personas hay en cada valor (solo los que tienen alguien), en el orden de GRUPOS. Un valor que no
 *  está en la lista (por ejemplo una ocupación escrita a mano) aparece al final de su grupo con su propio texto. */
export function gruposConConteo(conteos: Record<string, number>, verSensibles: boolean): GrupoConteo[] {
  const r: GrupoConteo[] = [];
  for (const g of GRUPOS) {
    if (g.sensible && !verSensibles) continue;
    const conocidas = new Set(g.opciones.map(([k]) => k));
    const ops: OpcionConteo[] = g.opciones
      .map(([k, t]) => ({ clase: `${g.campo}:${k}`, texto: t, n: conteos[`${g.campo}:${k}`] ?? 0 }))
      .filter((o) => o.n > 0);
    for (const [clase, n] of Object.entries(conteos)) {
      const { campo, valor } = partesClase(clase);
      if (campo === g.campo && !conocidas.has(valor) && n > 0) ops.push({ clase, texto: valor.replace(/_/g, " "), n });
    }
    if (ops.length) r.push({ campo: g.campo, titulo: g.titulo, sensible: Boolean(g.sensible), opciones: ops });
  }
  return r;
}

function rangoEdad(edad: number | null | undefined): string {
  if (edad == null || !Number.isFinite(edad)) return "sin_dato";
  if (edad < 25) return "18-24";
  if (edad < 35) return "25-34";
  if (edad < 45) return "35-44";
  if (edad < 55) return "45-54";
  if (edad < 65) return "55-64";
  return "65+";
}

/** Fila de personas_v como la guarda el teléfono (sin datos sensibles). */
export type PersonaLocal = Record<string, unknown> & { id: string };

/** Las mismas clases que arma el servidor, menos las sensibles (que el teléfono no tiene). */
export function clasesLocal(p: PersonaLocal, vivienda: Record<string, unknown> | undefined, sostenes: ReadonlySet<string> = new Set()): string[] {
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const fuera = !p.vivienda_id || Boolean(texto(p.vive_en_otra_ciudad));
  const zona = texto(vivienda?.zona_urbana_rural);
  const c = [
    `vive:${fuera ? "fuera" : zona === "urbana" || zona === "rural" ? zona : "sin_dato"}`,
    `vota:${texto(p.vota_en_pijao) ?? "sin_dato"}`,
    `puesto:${texto(p.puesto_votacion) ? "con_puesto" : "sin_puesto"}`,
    `sexo:${texto(p.sexo) ?? "sin_dato"}`,
    `edad:${rangoEdad(p.edad_anios as number | null | undefined)}`,
    `ocupacion:${texto(p.ocupacion) ?? "sin_dato"}`,
    `anios:${!p.vivienda_id ? "fuera" : texto(p.anios_en_pijao) ?? "sin_dato"}`,
    `voluntario:${texto(p.voluntario) ?? "sin_dato"}`,
    `anfitrion:${p.anfitrion === true ? "si" : "no"}`,
    `interes:${p.interes_info === true ? "si" : "no"}`,
    `contacto:${p.tiene_contacto_autorizado === true ? "si" : "no"}`,
    `sosten:${sostenes.has(String(p.id)) ? "si" : "no"}`,
    `estado:${texto(p.estado) ?? "activa"}`,
  ];
  const lista = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  for (const x of new Set(lista(p.canales_preferidos).filter((k) => k !== "ninguno"))) c.push(`canal:${x}`);
  for (const x of new Set(lista(p.temas_interes))) c.push(`tema:${x}`);
  return c;
}

/** Conteo sin señal, con lo guardado en el teléfono. */
export function conteoLocal(personas: PersonaLocal[], viviendas: Record<string, unknown>[], hogares: Record<string, unknown>[] = []): Record<string, number> {
  const casas = new Map(viviendas.map((v) => [String(v.id), v]));
  const sostenes = new Set(hogares.map((h) => h.sosten_persona_id).filter(Boolean).map(String));
  const r: Record<string, number> = {};
  for (const p of personas) {
    if (p.eliminado_en || p.estado === "solicito_eliminacion" || !p.nombre_visible) continue;
    for (const c of clasesLocal(p, p.vivienda_id ? casas.get(String(p.vivienda_id)) : undefined, sostenes)) r[c] = (r[c] ?? 0) + 1;
  }
  return r;
}
