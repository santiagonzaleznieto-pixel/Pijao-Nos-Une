// Durante la jornada (y solo entonces, R-31) comparte la ubicación. No dibuja nada.
// - 0024: lo normal es la ubicación en segundo plano (también con el teléfono bloqueado). Sus puntos llegan aquí mientras
//   la app está viva: salen directo al servidor y, sin señal, quedan en la cola cifrada.
// - Si el teléfono no permitió el segundo plano, toma un punto cada minuto mientras la app está abierta (como antes).
// - «Estoy bien» en la notificación «¿Todo bien?» llega a la dirección como señal de vida.
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { cliente, useApp } from "@/servicios/contexto";
import { ACCION_ESTOY_BIEN, anotarBienestar, anotarPunto, jornadaActiva, ubicacionActual } from "@/servicios/jornada";
import { encenderUbicacionFondo, recibirPuntosDeFondo, ubicacionFondoEncendida } from "@/servicios/ubicacionFondo";

export function SeguimientoJornada() {
  const app = useApp();
  const { almacen, usuarioId, practica } = app;

  useEffect(() => {
    if (!usuarioId) return;
    const uid = usuarioId;
    let vivo = true;
    recibirPuntosDeFondo(async (puntos) => {
      if (!practica) {
        const r = await cliente.rpc("rpc_ubicaciones", { p: puntos }).then((x) => x, () => null);
        if (r && !r.error && Number((r.data as { guardadas?: number } | null)?.guardadas ?? 0) > 0) return;
      }
      // Sin señal, o la jornada todavía no llegó al servidor: a la cola, que respeta el orden.
      for (const p of puntos) await anotarPunto(almacen, uid, p);
    });
    (async () => {
      // Si la jornada sigue abierta (por ejemplo, después de reiniciar el teléfono), se vuelve a encender el segundo plano.
      const j = await jornadaActiva(almacen);
      if (j && !practica && j.enFondo !== false && !(await ubicacionFondoEncendida())) await encenderUbicacionFondo();
    })();
    const tomar = async () => {
      if (!(await jornadaActiva(almacen)) || (await ubicacionFondoEncendida())) return;
      const p = await ubicacionActual();
      if (p && vivo) await anotarPunto(almacen, uid, p);
    };
    tomar();
    const t = setInterval(tomar, 60_000);
    return () => { vivo = false; clearInterval(t); recibirPuntosDeFondo(null); };
  }, [almacen, usuarioId, practica]);

  // «Estoy bien» (botón de la notificación) o tocar la notificación «¿Todo bien?».
  useEffect(() => {
    if (!usuarioId) return;
    const uid = usuarioId;
    const responder = async (r: Notifications.NotificationResponse | null) => {
      if (!r || (r.notification.request.content.data as { tipo?: string } | undefined)?.tipo !== "bienestar") return;
      if (r.actionIdentifier !== ACCION_ESTOY_BIEN && r.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      if (!practica) {
        const x = await cliente.rpc("rpc_jornada_bienestar").then((y) => y, () => null);
        if (x && !x.error) return;
      }
      await anotarBienestar(almacen, uid);
    };
    let sub: { remove: () => void } | null = null;
    try {
      sub = Notifications.addNotificationResponseReceivedListener((r) => { void responder(r); });
      Notifications.getLastNotificationResponseAsync().then(responder).catch(() => undefined);
    } catch { /* en las pruebas no hay módulo nativo */ }
    return () => sub?.remove();
  }, [almacen, usuarioId, practica]);

  return null;
}
