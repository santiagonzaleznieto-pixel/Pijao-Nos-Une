// R-32: que un SOS llegue de verdad al Director y al Administrador, sin servicios de pago. Mientras la app de alguno de
// ellos esté abierta, cada minuto (y en cada sincronización) revisa las alertas sin atender y, si hay una nueva, muestra
// una notificación local. La notificación no lleva el nombre ni la ubicación (3.5): esos datos se ven dentro de la app.
// Límite conocido: con la app cerrada no llega nada (eso necesita notificaciones push, que se evalúan para la Fase 4);
// por eso el panel también suena y la persona en peligro siempre ve «llame al 123».
//
// 3 de diciembre de 2026 (llegaban muchas notificaciones iguales de una sola alerta): varias revisiones corrían al mismo
// tiempo y cada una creía que la alerta era nueva. Ahora las revisiones van en fila, la alerta queda marcada como avisada
// ANTES de mostrar la notificación, y cada notificación lleva un identificador por alerta (si se repitiera, reemplaza a la
// anterior en vez de apilarse). Nadie recibe la alerta de su propia jornada.
import * as Notifications from "expo-notifications";
import type { SupabaseClient } from "@supabase/supabase-js";
import { avisoTerreno, type AlertaTerreno } from "../core/terreno";
import type { Almacen } from "../datos/tipos";
import { alertasTerrenoAbiertas } from "./equipo";

export interface SosAbierto { id: string; nombre: string; celular: string | null; emergencia: string | null; emergencia_celular: string | null; lat: number | null; lng: number | null; creada_en: string }

const CLAVE_VISTOS = "sos_notificados";
const CLAVE_TERRENO = "terreno_notificadas";

/** Una revisión a la vez por tipo de alerta: la siguiente espera a que la anterior guarde lo que ya avisó. */
const filas = new Map<string, Promise<unknown>>();
function enFila<T>(clave: string, tarea: () => Promise<T>): Promise<T> {
  const anterior = filas.get(clave) ?? Promise.resolve();
  const esta = anterior.then(tarea, tarea);
  filas.set(clave, esta.catch(() => undefined));
  return esta;
}

/** Muestra una notificación local; con el mismo identificador reemplaza a la anterior (nunca se apilan copias). */
async function notificar(identificador: string, titulo: string, cuerpo: string, prioridad: Notifications.AndroidNotificationPriority) {
  try {
    const permiso = await Notifications.requestPermissionsAsync();
    if (!permiso.granted) return;
    await Notifications.scheduleNotificationAsync({ identifier: identificador, content: { title: titulo, body: cuerpo, sound: true, priority: prioridad }, trigger: null });
  } catch { /* sin notificaciones igual queda la tarjeta en Inicio */ }
}

/** Las alertas SOS sin atender (solo el Director o el Administrador pueden leerlas). */
export async function sosAbiertos(cliente: SupabaseClient): Promise<SosAbierto[]> {
  const { data, error } = await cliente.rpc("rpc_seguridad_panel");
  if (error || !data) return [];
  return ((data as { sos?: (SosAbierto & { atendida_en: string | null })[] }).sos ?? []).filter((s) => !s.atendida_en);
}

/** Notifica las alertas nuevas (una sola vez cada una). Devuelve las abiertas para mostrarlas en Inicio. */
export function vigilarSos(cliente: SupabaseClient, almacen: Almacen): Promise<SosAbierto[]> {
  return enFila(CLAVE_VISTOS, async () => {
    const abiertas = await sosAbiertos(cliente);
    const vistos = new Set((await almacen.getMeta<string[]>(CLAVE_VISTOS)) ?? []);
    const nuevas = abiertas.filter((s) => !vistos.has(s.id));
    if (nuevas.length) {
      await almacen.setMeta(CLAVE_VISTOS, [...vistos, ...nuevas.map((s) => s.id)].slice(-200));   // primero se marca
      await notificar(`sos-${nuevas[0].id}`, "SOS en el equipo",
        nuevas.length === 1 ? "Una persona del equipo pidió ayuda. Abra la app para ver quién y dónde." : `${nuevas.length} personas del equipo pidieron ayuda. Abra la app.`,
        Notifications.AndroidNotificationPriority.MAX);
    }
    return abiertas;
  });
}

/**
 * 0024: alertas de terreno (no regresó, sin señales, de noche). Notifica una sola vez cada una, sin nombres (3.5), nunca
 * la de la propia persona, y devuelve las abiertas para la tarjeta naranja de Inicio.
 */
export function vigilarTerreno(cliente: SupabaseClient, almacen: Almacen, avisar: boolean, miId: string | null = null): Promise<AlertaTerreno[]> {
  if (!avisar) return alertasTerrenoAbiertas(cliente);
  return enFila(CLAVE_TERRENO, async () => {
    const abiertas = await alertasTerrenoAbiertas(cliente);
    const vistas = (await almacen.getMeta<string[]>(CLAVE_TERRENO)) ?? [];
    const aviso = avisoTerreno(abiertas, vistas, miId);
    if (aviso) {
      await almacen.setMeta(CLAVE_TERRENO, [...vistas, ...aviso.nuevas].slice(-300));            // primero se marca
      await notificar(`terreno-${aviso.nuevas[0]}`, aviso.titulo, aviso.cuerpo, Notifications.AndroidNotificationPriority.HIGH);
    }
    return abiertas;
  });
}

/** Con la app abierta las notificaciones también se muestran (por defecto Android las calla en primer plano). */
export function mostrarNotificacionesEnPrimerPlano() {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
  } catch { /* en pruebas no hay módulo nativo */ }
}
