// Ubicación de la jornada con el teléfono bloqueado o la app en segundo plano (0024, pedido del dueño: «necesitamos todas
// las ubicaciones de todos en el mapa»). Android lo permite con un servicio en primer plano: mientras dura la jornada se
// ve un aviso fijo «Jornada activa», y al terminarla se apaga. No necesita el permiso «Permitir todo el tiempo» ni
// servicios de pago (expo-location y expo-task-manager son libres).
// - Solo durante la jornada (R-31): se enciende al iniciarla y se apaga al terminarla.
// - Un punto por minuto. Con la app viva, los puntos salen directo al servidor y, sin señal, a la cola cifrada.
// - Si Android cerró la app pero dejó vivo el servicio, se envían directo; sin señal esos puntos se pierden.
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import type { Punto } from "./jornada";

export const TAREA_UBICACION = "pijao-jornada-ubicacion";
const CLAVE_PRACTICA = "pijao_modo_practica";

type Receptor = (puntos: Punto[]) => Promise<void>;
type EnvioDirecto = (puntos: Punto[]) => Promise<void>;
let receptor: Receptor | null = null;
let envioDirecto: EnvioDirecto | null = null;

/** La app abierta recibe los puntos (los manda o los deja en la cola). Con null, vuelve al envío directo. */
export function recibirPuntosDeFondo(r: Receptor | null): void { receptor = r; }
/** Envío directo al servidor para cuando la app no está viva (lo configura el contexto, que tiene la conexión). */
export function configurarEnvioDirecto(e: EnvioDirecto | null): void { envioDirecto = e; }

export function aPunto(l: Pick<Location.LocationObject, "coords" | "timestamp">): Punto {
  return {
    lat: Number(l.coords.latitude.toFixed(6)), lng: Number(l.coords.longitude.toFixed(6)),
    precision_m: l.coords.accuracy ?? null, tomada_en: new Date(l.timestamp).toISOString(),
  };
}

try {
  TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TAREA_UBICACION, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const puntos = data.locations.map(aPunto);
    try {
      if (receptor) { await receptor(puntos); return; }
      if ((await SecureStore.getItemAsync(CLAVE_PRACTICA)) === "1") return;   // modo práctica: nada sale del teléfono
      await envioDirecto?.(puntos);
    } catch { /* un punto perdido no frena la jornada */ }
  });
} catch { /* en las pruebas no hay módulo nativo */ }

const AVISO = {
  notificationTitle: "Jornada activa",
  notificationBody: "Pijao Nos Une comparte su ubicación con la dirección hasta que termine la jornada.",
  notificationColor: "#122B52",
  killServiceOnDestroy: false,
};

/** Enciende la ubicación en segundo plano. Devuelve false si el teléfono no lo permitió (queda la de app abierta). */
export async function encenderUbicacionFondo(): Promise<boolean> {
  try {
    const permiso = await Location.getForegroundPermissionsAsync();
    if (!permiso.granted && !(await Location.requestForegroundPermissionsAsync()).granted) return false;
    if (await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION)) return true;
    await Location.startLocationUpdatesAsync(TAREA_UBICACION, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 60_000,
      distanceInterval: 0,            // también si la persona está quieta (dentro de una casa): así no parece «sin señales»
      deferredUpdatesInterval: 60_000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: AVISO,
    });
    return true;
  } catch {
    return false;
  }
}

export async function apagarUbicacionFondo(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION)) await Location.stopLocationUpdatesAsync(TAREA_UBICACION);
  } catch { /* ya estaba apagada */ }
}

export async function ubicacionFondoEncendida(): Promise<boolean> {
  try { return await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION); } catch { return false; }
}
