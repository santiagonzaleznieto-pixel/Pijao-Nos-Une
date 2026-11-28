// Pestaña «Personas»: pide la lista al servidor (que decide qué ve cada quien) y, sin señal o en práctica, la arma con
// lo guardado en el teléfono. Guardar dónde vota funciona sin señal: va a la cola y sale apenas haya conexión.
import type { Almacen } from "@/datos/tipos";
import { conteoLocal, type PersonaLocal } from "@/core/clasificaciones";
import { CANAL_A_PROPOSITO, evidenciaPara, nuevoConsentimiento, type Consentimiento, type Metodo } from "@/core/consentimiento";
import { mascaraCorreo, nombreVisible, type PersonaV } from "@/core/enmascarado";
import { sinSensibles, tieneSensibles } from "@/core/envio";
import { iso } from "@/core/reglas";
import { edad } from "@/core/validadores";
import { CAMPOS_PERSONA, type PersonaBorrador } from "@/core/visita";
import {
  limpiarFiltros, listaLocal, type EventoHistoria, type FiltrosPersonas, type PersonaLista, type ResumenPersonas,
} from "@/core/personas";
import { encolarAccion } from "./campo";
import { cliente } from "./contexto";

export const POR_PAGINA = 40;

export interface PaginaPersonas { total: number; filas: PersonaLista[]; local: boolean; aviso?: string }

interface Entorno { almacen: Almacen; conectado: boolean; practica: boolean; usuarioId: string | null }

async function paginaLocal(app: Entorno, filtros: FiltrosPersonas, desde: number, aviso?: string): Promise<PaginaPersonas> {
  const personas = (await app.almacen.listar("personas")) as PersonaV[];
  const viviendas = (await app.almacen.listar("viviendas")) as Record<string, unknown>[];
  const hogares = (await app.almacen.listar("hogares")) as Record<string, unknown>[];
  const todas = listaLocal(personas, viviendas, filtros, app.usuarioId, hogares);
  return { total: todas.length, filas: todas.slice(desde, desde + POR_PAGINA), local: true, aviso };
}

export async function listarPersonas(app: Entorno, filtros: FiltrosPersonas, desde = 0): Promise<PaginaPersonas> {
  if (app.practica) return paginaLocal(app, filtros, desde);
  if (!app.conectado) return paginaLocal(app, filtros, desde, "Sin señal: se ven las personas guardadas en este teléfono, con los datos en parte.");
  const { data, error } = await cliente.rpc("rpc_personas_lista", { p: { ...limpiarFiltros(filtros), desde, limite: POR_PAGINA } });
  if (error) {
    return paginaLocal(app, filtros, desde, "No se pudo traer la lista completa del servidor: se ven las personas guardadas en este teléfono.");
  }
  const d = data as { total: number; filas: PersonaLista[] };
  return { total: d.total ?? 0, filas: d.filas ?? [], local: false };
}

/** Una persona con todo lo que quien consulta puede ver (del servidor; sin señal, lo del teléfono). */
export async function obtenerPersona(app: Entorno, id: string): Promise<PersonaLista | null> {
  const r = await listarPersonas(app, { id }, 0);
  return r.filas[0] ?? null;
}

export async function resumenPersonas(app: Entorno): Promise<ResumenPersonas | null> {
  if (app.practica || !app.conectado) return null;
  const { data, error } = await cliente.rpc("rpc_personas_resumen");
  return error ? null : (data as ResumenPersonas);
}

/** null: sin señal (o en práctica); «error»: el servidor no la entregó. */
export async function historiaPersona(app: Entorno, id: string): Promise<EventoHistoria[] | null | "error"> {
  if (app.practica || !app.conectado) return null;
  const { data, error } = await cliente.rpc("rpc_persona_historia", { p_id: id });
  return error ? "error" : (data as EventoHistoria[]);
}

/** Guarda dónde vota: queda en el teléfono al instante y se envía al servidor (con o sin señal). */
export async function guardarDondeVota(app: Entorno, id: string, v: { vota: string | null; puesto: string; mesa: string }): Promise<void> {
  if (!app.usuarioId) throw new Error("Sin sesión");
  const puesto = v.vota === "no" ? null : v.puesto.trim() || null;
  const mesa = v.vota === "no" ? null : v.mesa.replace(/\D/g, "").replace(/^0+/, "") || null;
  const vota = v.vota ?? (puesto ? "si" : null);
  // Con señal se guarda de una vez (y así se ve enseguida si el servidor no lo acepta); sin señal va a la cola.
  if (app.conectado && !app.practica) {
    const { error } = await cliente.rpc("rpc_persona_votacion", { p_id: id, p_vota: vota, p_puesto: puesto, p_mesa: mesa });
    if (error) {
      const m = `${error.message ?? ""} ${(error as { code?: string }).code ?? ""}`;
      if (/PGRST202|Could not find the function/i.test(m)) throw new Error("Guardar dónde vota se activa cuando se actualice el servidor (migración 0021).");
      if (!/fetch|network|timeout/i.test(m)) throw new Error(error.message || "No se pudo guardar.");
      await encolarAccion(app.almacen, app.usuarioId, "votacion", { persona_id: id, vota, puesto, mesa });
    }
  } else {
    await encolarAccion(app.almacen, app.usuarioId, "votacion", { persona_id: id, vota, puesto, mesa });
  }
  const local = await app.almacen.obtener("personas", id);
  if (local) await app.almacen.guardar("personas", { ...local, vota_en_pijao: vota, puesto_votacion: puesto, mesa_votacion: mesa } as never, true);
}

// ======================================================================= 0022

const sinFuncion = (m: string) => /PGRST202|Could not find the function/i.test(m);
const deRed = (m: string) => /fetch|network|timeout/i.test(m);
const mensajeDe = (e: { message?: string; code?: string }) => `${e.message ?? ""} ${e.code ?? ""}`;

export interface Clasificaciones { total: number; sensibles: boolean; clases: Record<string, number>; local: boolean }

/** Cuántas personas hay en cada clase (del servidor; sin señal, lo del teléfono, sin las sensibles). */
export async function clasificacionesPersonas(app: Entorno): Promise<Clasificaciones> {
  if (!app.practica && app.conectado) {
    const { data, error } = await cliente.rpc("rpc_personas_clasificaciones");
    if (!error && data) {
      const d = data as { total?: number; sensibles?: boolean; clases?: Record<string, number> };
      return { total: d.total ?? 0, sensibles: Boolean(d.sensibles), clases: d.clases ?? {}, local: false };
    }
  }
  const personas = (await app.almacen.listar("personas")) as PersonaLocal[];
  const viviendas = (await app.almacen.listar("viviendas")) as Record<string, unknown>[];
  const hogares = (await app.almacen.listar("hogares")) as Record<string, unknown>[];
  const clases = conteoLocal(personas, viviendas, hogares);
  const total = personas.filter((p) => !p.eliminado_en && p.estado !== "solicito_eliminacion" && p.nombre_visible).length;
  return { total, sensibles: false, clases, local: true };
}

export interface AutorizacionPersona { metodo: Metodo; datos: boolean; contacto: boolean; simpatia: boolean; sensibles: boolean; firma?: unknown }

/** Las autorizaciones de una persona, como en la visita: una por propósito (y una por cada canal de contacto). */
export function autorizacionesDe(p: PersonaBorrador, aut: AutorizacionPersona, versionTexto: string, ahora: Date = new Date()): Consentimiento[] {
  const base = { versionTexto, personaId: p.id, evidencia: evidenciaPara(aut.metodo, { firma: aut.firma, ahora }), ahora };
  const cons: Consentimiento[] = [];
  if (aut.datos) cons.push(nuevoConsentimiento("datos_personales", aut.metodo, base));
  const canales = (p.canales_preferidos as string[] | undefined) ?? (p.canal_preferido ? [String(p.canal_preferido)] : []);
  for (const c of new Set(canales)) {
    const proposito = CANAL_A_PROPOSITO[c];
    if (aut.contacto && p.interes_info && proposito) cons.push(nuevoConsentimiento(proposito, aut.metodo, base));
  }
  if (aut.simpatia && p.simpatia && p.simpatia !== "no_registrado") cons.push(nuevoConsentimiento("dato_sensible_simpatia", aut.metodo, base));
  if (aut.sensibles && tieneSensibles(p)) cons.push(nuevoConsentimiento("datos_sensibles", aut.metodo, base));
  return cons;
}

/** Registra a quien vive fuera de Pijao: sin casa (no sale en el mapa), solo en Personas. Va a la cola cifrada y queda
 *  en el teléfono una copia enmascarada, sin datos sensibles. */
export async function registrarPersonaFuera(app: Entorno, p: PersonaBorrador, aut: AutorizacionPersona, versionTexto: string): Promise<void> {
  if (!app.usuarioId) throw new Error("Sin sesión");
  if (!aut.datos) throw new Error("Sin la autorización de datos personales no se puede registrar a la persona.");
  let limpia: PersonaBorrador = aut.simpatia ? p : { ...p, simpatia: null };
  if (!aut.sensibles) limpia = sinSensibles(limpia);
  const persona: Record<string, unknown> = {};
  for (const k of CAMPOS_PERSONA) if (k in limpia && limpia[k] !== undefined) persona[k] = limpia[k];
  const consentimientos = autorizacionesDe(limpia, aut, versionTexto);
  await encolarAccion(app.almacen, app.usuarioId, "registrar_persona", { persona, consentimientos });
  await app.almacen.guardar("personas", {
    id: p.id, vivienda_id: null, hogar_id: null, nombre_visible: nombreVisible(p.primer_nombre, p.primer_apellido),
    edad_anios: edad(p.fecha_nacimiento), cedula_ult3: String(p.cedula ?? "").replace(/\D/g, "").slice(-3) || null,
    telefono_ult4: String(p.telefono ?? "").replace(/\D/g, "").slice(-4) || null, correo_parcial: mascaraCorreo(p.correo) || null,
    estado: "activa", creado_por: app.usuarioId, actualizado_en: iso(), vive_en_otra_ciudad: p.vive_en_otra_ciudad ?? null,
    vota_en_pijao: p.vota_en_pijao ?? null, sexo: p.sexo ?? null, ocupacion: p.ocupacion ?? null, voluntario: p.voluntario ?? null,
    interes_info: p.interes_info ?? null, temas_interes: p.temas_interes ?? null, canales_preferidos: p.canales_preferidos ?? null,
    cumple_mes: p.cumple_mes ?? null, cumple_dia: p.cumple_dia ?? null,
    tiene_contacto_autorizado: consentimientos.some((c) => c.proposito.startsWith("contacto_")),
  } as never, true);
}

export interface Sensibles {
  simpatia: string | null; discapacidad: string | null; victima_conflicto: string | null; etnia: string | null;
  autorizo_simpatia: boolean; autorizo_sensibles: boolean;
}

/** Ver los datos sensibles (Director, Administrador u O-02; queda en la auditoría). Necesita señal. */
export async function verSensibles(app: Entorno, id: string): Promise<Sensibles> {
  if (app.practica) throw new Error("En el modo práctica no hay datos sensibles.");
  if (!app.conectado) throw new Error("Necesita conexión.");
  const { data, error } = await cliente.rpc("rpc_persona_sensibles", { p_id: id });
  if (error) {
    const m = mensajeDe(error);
    if (sinFuncion(m)) {
      // Servidor sin 0022: solo la simpatía, como antes.
      const r = await cliente.rpc("rpc_persona_completa", { p_id: id });
      if (r.error) throw new Error("No tiene permiso para ver los datos sensibles.");
      const simpatia = ((r.data as { simpatia?: string | null })?.simpatia) ?? null;
      return { simpatia, discapacidad: null, victima_conflicto: null, etnia: null, autorizo_simpatia: Boolean(simpatia), autorizo_sensibles: false };
    }
    throw new Error(/42501|permiso|solo los ven/i.test(m) ? "No tiene permiso para ver los datos sensibles." : error.message || "No se pudo cargar.");
  }
  return data as Sensibles;
}

/** Guarda datos sensibles con la autorización de la persona. Con señal, de una vez; sin señal, en la cola cifrada. */
export async function guardarSensibles(app: Entorno, id: string, datos: { simpatia?: string | null; sensibles?: Record<string, string | null> },
  consentimientos: Consentimiento[]): Promise<void> {
  if (!app.usuarioId) throw new Error("Sin sesión");
  const p = { ...datos, consentimientos };
  if (app.conectado && !app.practica) {
    const { error } = await cliente.rpc("rpc_guardar_sensibles", { p_id: id, p });
    if (!error) return;
    const m = mensajeDe(error);
    if (sinFuncion(m)) throw new Error("Esto se activa cuando se actualice el servidor (migración 0022).");
    if (!deRed(m)) throw new Error(error.message || "No se pudo guardar.");
  }
  await encolarAccion(app.almacen, app.usuarioId, "sensibles", { persona_id: id, datos: p });
}
