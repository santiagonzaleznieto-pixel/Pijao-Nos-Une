// Operaciones de campo: borradores, guardar la visita en la cola cifrada y encolar acciones (8.7, 17.3).
import { evaluarRegistro } from "../core/calidad";
import { mascaraCorreo, nombreVisible } from "../core/enmascarado";
import { nuevoId } from "../core/ids";
import { estadoViviendaPorResultado, iso } from "../core/reglas";
import { edad } from "../core/validadores";
import { borradorDesdeRechazo } from "../core/envio";
import { posturaValida } from "../core/postura";
import { construirPayload, rutaFoto, type Borrador } from "../core/visita";
import type { Almacen } from "../datos/tipos";

/** 0025: datos de una casa que solo se marca en el mapa (sondeo de una vereda), sin visita. */
export interface CasaMarcada {
  usuarioId: string; lat: number; lng: number; precision_m?: number | null; altitud_m?: number | null; manual: boolean;
  barrio_vereda?: string | null; zona_urbana_rural?: "urbana" | "rural" | null; referencia?: string | null;
  foto?: { id: string; archivo: string; tam_bytes?: number; tomada_en?: string; con_personas?: boolean } | null;
  dispositivo?: { lat?: number | null; lng?: number | null };
}

/**
 * 0025: «Solo marcar la casa». Queda como punto gris en el mapa de todo el equipo para que otra persona la visite
 * después. Va por rpc_registrar_reconocimiento (sin personas ni datos del hogar); sin señal, sale sola cuando haya.
 */
export async function guardarCasaMarcada(almacen: Almacen, c: CasaMarcada): Promise<string> {
  const id = nuevoId();
  const ahora = iso();
  const referencia = String(c.referencia ?? "").trim().slice(0, 300) || null;
  const vivienda = {
    id, lat: c.lat, lng: c.lng, precision_m: c.manual ? null : c.precision_m ?? null, altitud_m: c.altitud_m ?? null,
    fuente_ubicacion: c.manual ? "manual" : "gps", barrio_vereda: c.barrio_vereda || null, zona_urbana_rural: c.zona_urbana_rural || null, referencia,
  };
  const fotos = c.foto ? [{ id: c.foto.id, tipo: "fachada", lat: c.dispositivo?.lat ?? c.lat, lng: c.dispositivo?.lng ?? c.lng,
    tomada_en: c.foto.tomada_en ?? ahora, tam_bytes: c.foto.tam_bytes, con_personas: Boolean(c.foto.con_personas) }] : [];
  const itemId = nuevoId();
  await almacen.encolar({ id: itemId, tipo: "registrar_reconocimiento", payload: { vivienda, fotos }, usuario_id: c.usuarioId, depende_de: null });
  if (c.foto) await almacen.encolarSubida({ id: c.foto.id, outbox_id: itemId, archivo: c.foto.archivo, ruta: rutaFoto(id, c.foto.id), usuario_id: c.usuarioId });
  await almacen.guardar("viviendas", { ...vivienda, estado: "por_visitar", es_reconocimiento: true, postura: null, creado_por: c.usuarioId,
    calidad: c.foto ? "verde" : "amarillo", foto_local: c.foto?.archivo ?? null, creado_en: ahora, actualizado_en: ahora }, true);
  return id;
}

export async function guardarBorrador(almacen: Almacen, b: Borrador) {
  await almacen.guardar("borradores", b as unknown as Record<string, unknown> & { id: string }, true);
}
export async function listarBorradores(almacen: Almacen, usuarioId: string): Promise<Borrador[]> {
  return ((await almacen.listar("borradores")) as unknown as Borrador[]).filter((b) => b.usuario_id === usuarioId);
}
export async function borrarBorrador(almacen: Almacen, id: string) {
  await almacen.borrar("borradores", id);
}

/** Guarda la visita: entra a la cola cifrada, se encolan sus fotos y queda una copia local (solo enmascarada) para el mapa. */
export async function guardarVisita(almacen: Almacen, b: Borrador): Promise<{ color: string; motivos: string[] }> {
  const { payload, subidas } = construirPayload(b);
  const { color, motivos } = evaluarRegistro(b);
  // Una visita a una casa que todavía no llega al servidor espera a que se envíe la que la crea (24.4); si no, el
  // servidor la rechazaría con «la vivienda no existe».
  let dependeDe: string | null = null;
  if (b.vivienda_existente && (await almacen.estaPendiente("viviendas", b.vivienda.id))) {
    // La que crea la casa puede ser una visita o una casa solo marcada (0025) que todavía no salió.
    const creadora = (await almacen.listarCola(b.usuario_id)).find((i) => (i.tipo === "registrar_visita" || i.tipo === "registrar_reconocimiento")
      && i.estado !== "enviado"
      && (i.payload as { vivienda?: { id?: string; solo_visita?: boolean } } | null)?.vivienda?.id === b.vivienda.id
      && !(i.payload as { vivienda?: { solo_visita?: boolean } }).vivienda?.solo_visita);
    dependeDe = creadora?.id ?? null;
  }
  await almacen.encolar({ id: b.id, tipo: "registrar_visita", payload, usuario_id: b.usuario_id, depende_de: dependeDe });
  for (const s of subidas) {
    await almacen.encolarSubida({ id: s.foto_id, outbox_id: b.id, archivo: s.archivo_local, ruta: s.storage_path, usuario_id: b.usuario_id });
  }
  const ahora = iso();
  const estado = estadoViviendaPorResultado(b.visita.resultado);
  const previa = b.vivienda_existente ? await almacen.obtener("viviendas", b.vivienda.id) : null;
  // 0025: con la postura la casa cambia de color en el mapa al instante (sin postura conserva la que tenía).
  const postura = posturaValida(b.visita.postura);
  await almacen.guardar("viviendas", { ...(previa ?? {}), ...b.vivienda, estado, calidad: color, actualizado_en: ahora,
    postura: postura ?? previa?.postura ?? null,
    foto_local: b.fotos.find((f) => f.tipo === "fachada")?.archivo_local ?? previa?.foto_local ?? null }, true);
  await almacen.guardar("visitas", { id: b.id, vivienda_id: b.vivienda.id, usuario_id: b.usuario_id, fecha: (b.visita.fecha as string) ?? b.creado_en,
    resultado: b.visita.resultado, postura, calidad: color, notas: b.visita.notas ?? null, actualizado_en: ahora }, true);
  if (b.hogar) await almacen.guardar("hogares", { ...b.hogar, vivienda_id: b.vivienda.id }, true);
  for (const p of b.personas) {
    // En la copia local solo queda la versión enmascarada (7.4); lo sensible viaja en la cola cifrada.
    await almacen.guardar("personas", {
      id: p.id, vivienda_id: b.vivienda.id, hogar_id: b.hogar?.id ?? null, nombre_visible: nombreVisible(p.primer_nombre, p.primer_apellido),
      edad_anios: edad(p.fecha_nacimiento), cedula_ult3: String(p.cedula ?? "").replace(/\D/g, "").slice(-3) || null,
      telefono_ult4: String(p.telefono ?? "").replace(/\D/g, "").slice(-4) || null, correo_parcial: mascaraCorreo(p.correo) || null,
      estado: b.visita.resultado === "pidio_no_ser_visitado" ? "no_contactar" : "activa", creado_por: b.usuario_id, actualizado_en: ahora,
      // Para «Cumpleañeros de hoy» sin señal: solo el día y el mes, y si autorizó que lo contacten.
      cumple_mes: p.cumple_mes ?? null, cumple_dia: p.cumple_dia ?? null,
      tiene_contacto_autorizado: b.consentimientos.some((c) => c.persona_id === p.id && c.proposito.startsWith("contacto_")),
    }, true);
  }
  for (const n of b.necesidades) await almacen.guardar("necesidades", { ...n, vivienda_id: b.vivienda.id }, true);
  await borrarBorrador(almacen, b.id);
  return { color, motivos };
}

/** Reabre como borrador una visita que el servidor rechazó (cuarentena), con sus fotos, para corregirla y enviarla
 *  de nuevo. Primero se guarda el borrador y solo después se quita el envío rechazado: nunca se pierde nada. */
export async function reabrirRechazada(almacen: Almacen, itemId: string): Promise<string | null> {
  const item = await almacen.obtenerItem(itemId);
  if (!item || item.tipo !== "registrar_visita" || item.estado !== "cuarentena" || !item.payload) return null;
  const fotos = (await almacen.subidasDe(item.id)).map((s) => ({ id: s.id, archivo: s.archivo }));
  const b = borradorDesdeRechazo(item.payload, item.usuario_id, fotos);
  await guardarBorrador(almacen, b);
  // Las visitas que esperaban a esta ahora esperan a la corregida (que tendrá el id del borrador).
  for (const i of await almacen.listarCola(item.usuario_id)) if (i.depende_de === item.id) await almacen.marcarItem(i.id, { depende_de: b.id });
  await almacen.quitarDeCola(item.id);
  return b.id;
}

/** Encola una acción sencilla (solicitud de un titular, «No contactar», estado de una tarea, anuncio leído…). */
export async function encolarAccion(almacen: Almacen, usuarioId: string, tipo: string, payload: Record<string, unknown>, dependeDe: string | null = null) {
  await almacen.encolar({ id: nuevoId(), tipo, payload, usuario_id: usuarioId, depende_de: dependeDe });
}
