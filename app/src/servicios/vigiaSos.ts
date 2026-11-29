// R-32: que un SOS llegue de verdad al Director y al Administrador, sin servicios de pago. Mientras la app de alguno de
// ellos esté abierta, cada minuto (y en cada sincronización) revisa las alertas sin atender y, si hay una nueva, muestra
// una notificación local. La notificación no lleva el nombre ni la ubicación (3.5): esos datos se ven dentro de la app.
// Límite conocido: con la app cerrada no llega nada (eso necesita notificaciones push, que se evalúan para la Fase 4);
// por eso el panel también suena y la persona en peligro siempre ve «llame al 123».
import * as Notifications from "expo-notifications";
import type { SupabaseClient } from "@supabase/supabase-js";
import { alertasNuevas, type AlertaTerreno } from "../core/terreno";
import type { Almacen } from "../datos/tipos";
import { alertasTerrenoAbiertas } from "./equipo";

export interface SosAbierto { id: string; nombre: string; celular: string | null; emergencia: string | null; emergencia_celular: string | null; lat: number | null; lng: number | null; creada_en: string }

const CLAVE_VISTOS = "sos_notificados";
const CLAVE_TERRENO = "terreno_notificadas";

/** Las alertas SOS sin atender (solo el Director o el Administrador pueden leerlas). */
export async function sosAbiertos(cliente: SupabaseClient): Promise<SosAbierto[]> {
  const { data, error } = await cliente.rpc("rpc_seguridad_panel");
  if (error || !data) return [];
  return ((data as { sos?: (SosAbierto & { atendida_en: string | null })[] }).sos ?? []).filter((s) => !s.atendida_en);
}

/** Notifica las alertas nuevas (una sola vez cada una). Devuelve las abiertas para mostrarlas en Inicio. */
export async function vigilarSos(cliente: SupabaseClient, almacen: Almacen): Promise<SosAbierto[]> {
  const abiertas = await sosAbiertos(cliente);
  const vistos = new Set((await almacen.getMeta<string[]>(CLAVE_VISTOS)) ?? []);
  const nuevas = abiertas.filter((s) => !vistos.has(s.id));
  if (nuevas.length) {
    try {
      const permiso = await Notifications.requestPermissionsAsync();
      if (permiso.granted) {
        await Notifications.scheduleNotificationAsync({
          content: { title: "SOS en el equipo", body: nuevas.length === 1 ? "Una persona del equipo pidió ayuda. Abra la app para ver quién y dónde." : `${nuevas.length} personas del equipo pidieron ayuda. Abra la app.`, sound: true, priority: Notifications.AndroidNotificationPriority.MAX },
          trigger: null,
        });
      }
    } catch { /* sin notificaciones igual queda la tarjeta roja en Inicio */ }
    await almacen.setMeta(CLAVE_VISTOS, [...vistos, ...nuevas.map((s) => s.id)].slice(-200));
  }
  return abiertas;
}

/**
 * 0024: alertas de terreno (no regresó, sin señales, de noche). Notifica una sola vez cada una, sin nombres (3.5), y
 * devuelve las abiertas para la tarjeta naranja de Inicio.
 */
export async function vigilarTerreno(cliente: SupabaseClient, almacen: Almacen, notificar: boolean): Promise<AlertaTerreno[]> {
  const abiertas = await alertasTerrenoAbiertas(cliente);
  if (!notificar) return abiertas;
  const vistas = (await almacen.getMeta<string[]>(CLAVE_TERRENO)) ?? [];
  const nuevas = alertasNuevas(abiertas, vistas);
  if (nuevas.length) {
    try {
      const permiso = await Notifications.requestPermissionsAsync();
      if (permiso.granted) {
        await Notifications.scheduleNotificationAsync({
          content: { title: "Alerta de seguridad en terreno", body: nuevas.length === 1 ? "Alguien del equipo necesita una llamada. Abra la app para ver quién." : `${nuevas.length} alertas del equipo en terreno. Abra la app.`, sound: true, priority: Notifications.AndroidNotificationPriority.HIGH },
          trigger: null,
        });
      }
    } catch { /* sin notificaciones igual queda la tarjeta en Inicio */ }
    await almacen.setMeta(CLAVE_TERRENO, [...vistas, ...nuevas].slice(-300));
  }
  return abiertas;
}

/** Con la app abierta las notificaciones también se muestran (por defecto Android las calla en primer plano). */
export function mostrarNotificacionesEnPrimerPlano() {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
  } catch { /* en pruebas no hay módulo nativo */ }
}
