// Equipo en terreno (0024): quién tiene la jornada abierta, dónde se vio por última vez y qué alertas tiene. Lo usan la
// pestaña Mapa de la app y el panel web, y por ahora solo lo ven el Director y el Administrador (decisión del dueño).
// Aquí solo hay cálculos (sin pantallas ni servidor) para poder probarlos.

export type TipoAlertaTerreno = "no_regreso" | "sin_senales" | "nocturna";

export interface MiembroTerreno {
  jornada_id: string;
  usuario_id: string;
  nombre: string;
  celular: string | null;
  rol?: string | null;
  emergencia?: string | null;
  emergencia_celular?: string | null;
  inicio: string;
  fin_previsto?: string | null;
  en_pareja?: boolean | null;
  companero?: string | null;
  lat: number | null;
  lng: number | null;
  precision_m?: number | null;
  visto_en: string | null;
  ultima_senal?: string | null;
  visitas?: number | null;
  alertas?: TipoAlertaTerreno[];
  sos?: boolean;
}

export interface AlertaTerreno {
  id: string;
  tipo: TipoAlertaTerreno;
  /** 0025: de quién es la alerta (para no avisarle a la misma persona). */
  usuario_id?: string | null;
  creada_en: string;
  atendida_en: string | null;
  jornada_id: string;
  jornada_abierta: boolean;
  nombre: string | null;
  celular: string | null;
  emergencia: string | null;
  emergencia_celular: string | null;
  fin_previsto: string | null;
  en_pareja: boolean | null;
  ultima_senal: string | null;
  lat: number | null;
  lng: number | null;
  visto_en: string | null;
}

export type EstadoMiembro = "sos" | "alerta" | "sin_ubicacion" | "desactualizado" | "al_dia";

/** Desde cuántos minutos sin ubicación nueva el punto se muestra como «ubicación vieja». */
export const MINUTOS_DESACTUALIZADO = 15;

export const TEXTO_ESTADO: Record<EstadoMiembro, string> = {
  sos: "Pidió ayuda (SOS)",
  alerta: "Tiene una alerta",
  sin_ubicacion: "Todavía sin ubicación",
  desactualizado: "Ubicación de hace rato",
  al_dia: "Ubicación al día",
};

export const TEXTO_ALERTA: Record<TipoAlertaTerreno, { titulo: string; detalle: string }> = {
  no_regreso: { titulo: "No ha regresado", detalle: "Pasó su hora de regreso y no ha cerrado la jornada." },
  sin_senales: { titulo: "Sin señales", detalle: "Lleva más de 2 horas sin responder «¿Todo bien?» ni enviar su ubicación." },
  nocturna: { titulo: "En terreno de noche", detalle: "Sigue con la jornada abierta después de las 9 de la noche." },
};

export function minutosDesde(iso: string | null | undefined, ahora: number = Date.now()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((ahora - t) / 60_000));
}

/** «ahora», «hace 5 min», «hace 2 h 10 min». */
export function haceTexto(iso: string | null | undefined, ahora: number = Date.now()): string {
  const m = minutosDesde(iso, ahora);
  if (m === null) return "sin datos";
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `hace ${h} h ${r} min` : `hace ${h} h`;
}

export function tieneUbicacion(m: Pick<MiembroTerreno, "lat" | "lng">): m is MiembroTerreno & { lat: number; lng: number } {
  return typeof m.lat === "number" && typeof m.lng === "number" && Number.isFinite(m.lat) && Number.isFinite(m.lng);
}

export function estadoMiembro(m: MiembroTerreno, ahora: number = Date.now()): EstadoMiembro {
  if (m.sos) return "sos";
  if (m.alertas?.length) return "alerta";
  if (!tieneUbicacion(m)) return "sin_ubicacion";
  const min = minutosDesde(m.visto_en, ahora);
  return min === null || min > MINUTOS_DESACTUALIZADO ? "desactualizado" : "al_dia";
}

const PESO: Record<EstadoMiembro, number> = { sos: 0, alerta: 1, sin_ubicacion: 2, desactualizado: 3, al_dia: 4 };

/** Primero quien pidió ayuda, luego las alertas, luego quien no se ve bien; dentro de cada grupo, por nombre. */
export function ordenarEquipo(lista: MiembroTerreno[], ahora: number = Date.now()): MiembroTerreno[] {
  return [...lista].sort((a, b) => PESO[estadoMiembro(a, ahora)] - PESO[estadoMiembro(b, ahora)] || a.nombre.localeCompare(b.nombre, "es"));
}

export function iniciales(nombre: string | null | undefined): string {
  const partes = (nombre ?? "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  return ((partes[0][0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] ?? "" : "")).toUpperCase();
}

/** Resumen corto para la lista: «Desde las 8:05 a. m. · en pareja con Beto · 6 visitas». */
export function detalleMiembro(m: MiembroTerreno, hora: (iso: string) => string): string {
  const partes = [`Desde las ${hora(m.inicio)}`];
  if (m.fin_previsto) partes.push(`regresa a las ${hora(m.fin_previsto)}`);
  if (m.en_pareja === true) partes.push(m.companero ? `en pareja con ${m.companero}` : "en pareja");
  if (m.en_pareja === false) partes.push("sin pareja");
  if (typeof m.visitas === "number") partes.push(m.visitas === 1 ? "1 visita" : `${m.visitas} visitas`);
  return partes.join(" · ");
}

/**
 * Si el servidor todavía no tiene la 0024, el mapa igual funciona con la lista de jornadas del panel de seguridad
 * (0018): nombre, celular, inicio y última ubicación.
 */
export function deSeguridadPanel(jornadas: { id: string; usuario_id: string; nombre: string | null; celular: string | null; inicio: string; lat: number | null; lng: number | null; visto_en: string | null }[]): MiembroTerreno[] {
  return jornadas.map((j) => ({
    jornada_id: j.id, usuario_id: j.usuario_id, nombre: j.nombre ?? "Sin nombre", celular: j.celular, inicio: j.inicio,
    lat: j.lat, lng: j.lng, visto_en: j.visto_en, alertas: [], sos: false,
  }));
}

/** Caja [[oeste, sur], [este, norte]] que encierra a todos los que tienen ubicación (null si nadie la tiene). */
export function cajaEquipo(lista: Pick<MiembroTerreno, "lat" | "lng">[]): [[number, number], [number, number]] | null {
  const con = lista.filter(tieneUbicacion);
  if (!con.length) return null;
  const lngs = con.map((m) => m.lng);
  const lats = con.map((m) => m.lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

/** Las alertas sin atender que todavía no se notificaron en este teléfono (para avisar una sola vez cada una). */
export function alertasNuevas(abiertas: Pick<AlertaTerreno, "id">[], vistas: readonly string[]): string[] {
  const ya = new Set(vistas);
  return abiertas.map((a) => a.id).filter((id) => !ya.has(id));
}

/** Las alertas de los demás (a nadie se le avisa de su propia jornada: el 2 de diciembre el Administrador recibió la
 *  alerta «de noche» de una jornada de prueba que él mismo abrió). */
export function alertasDeOtros<T extends Pick<AlertaTerreno, "usuario_id">>(abiertas: T[], miId: string | null | undefined): T[] {
  return miId ? abiertas.filter((a) => a.usuario_id !== miId) : abiertas;
}

const CUERPO_ALERTA: Record<TipoAlertaTerreno, string> = {
  no_regreso: "Una persona del equipo pasó su hora de regreso y no ha cerrado la jornada. Abra la app para ver quién.",
  sin_senales: "Una persona del equipo lleva más de 2 horas sin dar señales. Abra la app para ver quién.",
  nocturna: "Una persona del equipo sigue en jornada después de las 9 de la noche. Abra la app para ver quién.",
};

/**
 * 3 de diciembre de 2026: qué notificar. Solo las alertas nuevas de los demás, una vez cada una, y con un texto que dice
 * qué pasó (sin nombres ni ubicación, 3.5). Antes decía siempre «necesita una llamada» y se repetía varias veces.
 */
export function avisoTerreno(abiertas: Pick<AlertaTerreno, "id" | "tipo" | "usuario_id">[], vistas: readonly string[], miId: string | null | undefined):
  { nuevas: string[]; titulo: string; cuerpo: string } | null {
  const ya = new Set(vistas);
  const nuevas = alertasDeOtros(abiertas, miId).filter((a) => !ya.has(a.id));
  if (!nuevas.length) return null;
  if (nuevas.length === 1) {
    const t = nuevas[0].tipo;
    return { nuevas: [nuevas[0].id], titulo: TEXTO_ALERTA[t]?.titulo ?? "Alerta de seguridad en terreno",
      cuerpo: CUERPO_ALERTA[t] ?? "Alguien del equipo en terreno necesita atención. Abra la app para ver quién." };
  }
  return { nuevas: nuevas.map((a) => a.id), titulo: "Alertas de seguridad en terreno", cuerpo: `${nuevas.length} alertas del equipo en terreno. Abra la app para ver quiénes.` };
}
