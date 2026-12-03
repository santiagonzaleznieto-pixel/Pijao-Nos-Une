// 0026 (pedido del dueño, 3 de diciembre de 2026): entrar al panel web sin aplicación autenticadora. Cuando el Director o
// el Administrador escribe su correo y contraseña en el panel, a su app le aparece un código de 6 números (como GitHub):
// una notificación y esta ventana con el número grande. «No fui yo» lo anula. Revisa cada 10 segundos con la app abierta.
import * as Notifications from "expo-notifications";
import { useEffect, useRef, useState } from "react";
import { AppState, Modal, Text, View } from "react-native";
import { useApp } from "@/servicios/contexto";
import type { CodigoPanel } from "@/servicios/sesion";
import { Boton } from "./componentes";
import { color, espacio, fuente, radio, tl } from "./tema";

const CADA_MS = 10_000;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });

export function CodigoPanelVigia() {
  const app = useApp();
  const [actual, setActual] = useState<CodigoPanel | null>(null);
  const [cerrado, setCerrado] = useState<string | null>(null);
  const avisados = useRef(new Set<string>());
  const vigila = Boolean(app.perfil?.esStaff) && !app.practica && app.conectado;

  useEffect(() => {
    if (!vigila) return;
    let vivo = true;
    const revisar = async () => {
      if (AppState.currentState !== "active") return;
      const c = await app.sesion.codigoPanel().catch(() => null);
      if (!vivo) return;
      setActual(c);
      if (c?.codigo && !avisados.current.has(c.id)) {
        avisados.current.add(c.id);
        try {
          const permiso = await Notifications.requestPermissionsAsync();
          if (permiso.granted) {
            await Notifications.scheduleNotificationAsync({
              identifier: `panel-${c.id}`,
              content: { title: "Código para entrar al panel", body: `${c.codigo.slice(0, 3)} ${c.codigo.slice(3)} · vence a las ${hora(c.expira_en)}. Si no fue usted, toque «No fui yo» en la app.`, sound: true, priority: Notifications.AndroidNotificationPriority.MAX },
              trigger: null,
            });
          }
        } catch { /* sin notificaciones igual se ve la ventana */ }
      }
    };
    void revisar();
    const t = setInterval(() => { void revisar(); }, CADA_MS);
    const sub = AppState.addEventListener("change", (e) => { if (e === "active") void revisar(); });
    return () => { vivo = false; clearInterval(t); sub.remove(); };
  }, [vigila, app.sesion]);

  if (!actual || cerrado === actual.id) return null;
  const quitar = () => { void Notifications.dismissNotificationAsync(`panel-${actual.id}`).catch(() => undefined); setCerrado(actual.id); };
  return (
    <Modal transparent animationType="fade" onRequestClose={quitar}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", padding: espacio.pantalla }}>
        <View accessibilityViewIsModal style={{ backgroundColor: color.tarjeta, borderRadius: radio.l, padding: 24, gap: 14 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fuente.titulo, fontSize: tl(20), color: color.texto }}>Código para entrar al panel web</Text>
          {actual.codigo ? (
            <>
              <Text accessibilityLabel={`Código ${actual.codigo.split("").join(" ")}`} selectable
                style={{ fontFamily: fuente.marca, fontSize: tl(44), letterSpacing: 8, color: color.texto, textAlign: "center" }}>
                {actual.codigo.slice(0, 3)} {actual.codigo.slice(3)}
              </Text>
              <Text style={{ fontFamily: fuente.texto, fontSize: tl(15), lineHeight: tl(22), color: color.textoSuave }}>
                Alguien entró a su cuenta en el panel web y pide este código. Escríbalo en el panel solo si es usted. Vence a las {hora(actual.expira_en)}.
              </Text>
            </>
          ) : (
            <Text style={{ fontFamily: fuente.texto, fontSize: tl(15), lineHeight: tl(22), color: color.textoSuave }}>
              El panel web pide un código para entrar a su cuenta. {actual.mensaje ?? ""}
            </Text>
          )}
          <Boton texto="No fui yo: anular" variante="peligro" onPress={() => { void app.sesion.rechazarCodigoPanel(actual.id).catch(() => undefined); quitar(); }} />
          <Boton texto="Cerrar" variante="suave" onPress={quitar} />
          <Text style={{ fontFamily: fuente.textoMedio, fontSize: tl(13), color: color.textoSuave }}>Si no fue usted, toque «No fui yo» y cambie su contraseña.</Text>
        </View>
      </View>
    </Modal>
  );
}
