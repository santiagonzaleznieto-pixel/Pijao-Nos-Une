// Eventos y anuncios desde la app (pedido del dueño, 3 de diciembre de 2026). El Director, el Administrador (y quien tenga
// O-10 para eventos u O-11 para anuncios) los crean desde el teléfono. Los eventos y los anuncios sin foto se guardan en la
// cola y salen solos cuando hay señal; un anuncio con foto necesita señal porque la imagen se sube en el momento.
import type { SupabaseClient } from "@supabase/supabase-js";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { rutaImagenAnuncio } from "../core/eventos";
import { nuevoId } from "../core/ids";
import { iso } from "../core/reglas";
import type { Almacen } from "../datos/tipos";

export interface EventoNuevo {
  titulo: string; tipo: string; descripcion: string | null; lugar: string | null; inicio: string; fin: string;
  lat: number | null; lng: number | null; asistentes_estimados: number | null;
}

/** Programa un evento: sale con la cola (también sin señal) y aparece de una vez en «Eventos» del teléfono. */
export async function guardarEvento(almacen: Almacen, usuarioId: string, e: EventoNuevo): Promise<string> {
  const id = nuevoId();
  const datos = { id, ...e, titulo: e.titulo.trim(), descripcion: e.descripcion?.trim() || null, lugar: e.lugar?.trim() || null };
  await almacen.encolar({ id: nuevoId(), tipo: "evento_guardar", payload: datos, usuario_id: usuarioId, depende_de: null });
  await almacen.guardar("eventos", { ...datos, creado_por: usuarioId, creado_en: iso(), actualizado_en: iso() }, true);
  return id;
}

export interface AnuncioNuevo { titulo: string; texto: string; fijado: boolean; prioridad: "normal" | "importante" }

/**
 * Publica un anuncio para todo el equipo. Con foto: la imagen se achica (1600 px, JPEG) y se sube al espacio privado
 * «anuncios» antes de crear el anuncio (necesita señal). Sin foto y sin señal: queda en la cola.
 */
export async function publicarAnuncio(
  ent: { cliente: SupabaseClient; almacen: Almacen; usuarioId: string; conectado: boolean },
  a: AnuncioNuevo, imagenUri: string | null,
): Promise<{ enCola: boolean }> {
  const id = nuevoId();
  const base = { id, titulo: a.titulo.trim(), texto: a.texto.trim(), fijado: a.fijado, prioridad: a.prioridad };
  if (imagenUri) {
    if (!ent.conectado) throw new Error("Para publicar con foto se necesita señal. Publíquelo sin foto o espere a tener señal.");
    const img = await (await ImageManipulator.manipulate(imagenUri).resize({ width: 1600 }).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.75 });
    const ruta = rutaImagenAnuncio(id);
    const subida = await ent.cliente.storage.from("anuncios").upload(ruta, await new File(img.uri).arrayBuffer(), { contentType: "image/jpeg", upsert: false });
    if (subida.error) throw new Error("No se pudo subir la foto. Revise la señal e inténtelo de nuevo.");
    const r = await ent.cliente.rpc("rpc_crear_anuncio", { p: { ...base, imagen_path: ruta } });
    if (r.error) throw new Error(r.error.message || "No se pudo publicar el anuncio.");
    await ent.almacen.guardar("anuncios", { ...base, imagen_path: ruta, imagen_local: img.uri, creado_por: ent.usuarioId, creado_en: iso(), actualizado_en: iso() });
    return { enCola: false };
  }
  if (ent.conectado) {
    const r = await ent.cliente.rpc("rpc_crear_anuncio", { p: base });
    if (!r.error) {
      await ent.almacen.guardar("anuncios", { ...base, creado_por: ent.usuarioId, creado_en: iso(), actualizado_en: iso() });
      return { enCola: false };
    }
    if (!/network|fetch/i.test(r.error.message ?? "")) throw new Error(r.error.message || "No se pudo publicar el anuncio.");
  }
  await ent.almacen.encolar({ id: nuevoId(), tipo: "crear_anuncio", payload: base, usuario_id: ent.usuarioId, depende_de: null });
  await ent.almacen.guardar("anuncios", { ...base, creado_por: ent.usuarioId, creado_en: iso(), actualizado_en: iso() }, true);
  return { enCola: true };
}

/** Enlace temporal (10 minutos) para ver la foto de un anuncio; null sin señal o sin permiso. */
export async function urlImagenAnuncio(cliente: SupabaseClient, ruta: string): Promise<string | null> {
  try {
    const r = await cliente.storage.from("anuncios").createSignedUrl(ruta, 600);
    return r.error ? null : r.data?.signedUrl ?? null;
  } catch { return null; }
}

// ------------------------------------------------------------------ tareas (4 de diciembre de 2026)
export interface PersonaEquipo { id: string; nombre: string; rol: string }

/** Las personas activas del equipo a quienes se puede asignar una tarea. Con señal se leen del servidor (el Director y el
 *  Administrador las ven todas); sin señal, la última lista guardada en el teléfono. */
export async function equipoParaTareas(cliente: SupabaseClient, almacen: Almacen, conectado: boolean): Promise<PersonaEquipo[]> {
  if (conectado) {
    const r = await cliente.from("perfiles").select("id,nombre_completo,rol").eq("estado", "activo").order("nombre_completo");
    if (!r.error && r.data) {
      const lista = (r.data as { id: string; nombre_completo: string | null; rol: string }[])
        .map((p) => ({ id: p.id, nombre: p.nombre_completo || "Sin nombre", rol: p.rol }));
      await almacen.setMeta("equipo_para_tareas", lista);
      return lista;
    }
  }
  return (await almacen.getMeta<PersonaEquipo[]>("equipo_para_tareas")) ?? [];
}

export interface TareaNueva {
  titulo: string; descripcion: string | null; tipo: string; prioridad: "normal" | "alta"; asignado_a: string; fecha_limite: string | null;
}

/** Asigna una tarea: sale con la cola (también sin señal); a la persona le aparece en «Tareas» en su próxima sincronización. */
export async function crearTarea(almacen: Almacen, usuarioId: string, t: TareaNueva): Promise<string> {
  const id = nuevoId();
  const datos = { id, ...t, titulo: t.titulo.trim(), descripcion: t.descripcion?.trim() || null };
  await almacen.encolar({ id: nuevoId(), tipo: "crear_tarea", payload: datos, usuario_id: usuarioId, depende_de: null });
  await almacen.guardar("tareas", { ...datos, estado: "pendiente", creado_por: usuarioId, creado_en: iso(), actualizado_en: iso() }, true);
  return id;
}
