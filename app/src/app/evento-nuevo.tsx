// Programar un evento desde la app (pedido del dueño, 3 de diciembre de 2026): el Director, el Administrador o quien tenga
// O-10. Funciona sin señal: se guarda en el teléfono y sale sola. Aparece en «Eventos» para todo el equipo.
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useState } from "react";
import { opciones } from "@/core/catalogos";
import { diaColombia, inicioFin, leerDia, problemaEvento, textoHora, type DiaEvento } from "@/core/eventos";
import { guardarEvento } from "@/servicios/comunicaciones";
import { useApp } from "@/servicios/contexto";
import { Aviso, Boton, Campo, Casilla, Contador, Opciones, Pantalla, SinPermiso, Texto, Vacio } from "@/ui/componentes";

const HORAS: [string, string][] = Array.from({ length: 17 }, (_, i) => i + 6).map((h) => [String(h), textoHora(h)]);
const MINUTOS: [string, string][] = [["0", ":00"], ["15", ":15"], ["30", ":30"], ["45", ":45"]];
const DURACION: [string, string][] = [["1", "1 hora"], ["2", "2 horas"], ["3", "3 horas"], ["4", "4 horas"], ["8", "Todo el día"]];

export default function EventoNuevo() {
  const app = useApp();
  const router = useRouter();
  const [titulo, setTitulo] = useState("");
  const [tipo, setTipo] = useState("reunion_vereda");
  const [cuando, setCuando] = useState<"hoy" | "manana" | "otro" | null>(null);
  const [otroDia, setOtroDia] = useState("");
  const [hora, setHora] = useState<number | null>(null);
  const [minuto, setMinuto] = useState(0);
  const [duracion, setDuracion] = useState(2);
  const [lugar, setLugar] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [asistentes, setAsistentes] = useState(0);
  const [conUbicacion, setConUbicacion] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false);

  if (!app.perfil?.tiene("O-10")) return <Pantalla><SinPermiso texto="Programar eventos es del Director, el Administrador o quien tenga el permiso O-10." /></Pantalla>;

  const dia: DiaEvento | null = cuando === "hoy" ? diaColombia(0) : cuando === "manana" ? diaColombia(1) : cuando === "otro" ? leerDia(otroDia) : null;

  async function guardar() {
    const p = problemaEvento({ titulo, dia, hora });
    if (p) { setError(p); return; }
    if (!app.usuarioId || !dia || hora === null) return;
    setGuardando(true);
    setError(null);
    try {
      let lat: number | null = null, lng: number | null = null;
      if (conUbicacion) {
        const permiso = await Location.requestForegroundPermissionsAsync();
        const l = permiso.granted ? (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({}).catch(() => null)) : null;
        if (l) { lat = l.coords.latitude; lng = l.coords.longitude; }
      }
      await guardarEvento(app.almacen, app.usuarioId, { titulo, tipo, descripcion, lugar, ...inicioFin(dia, hora, minuto, duracion), lat, lng,
        asistentes_estimados: asistentes || null });
      app.avisarCambio();
      app.sincronizar();
      setListo(true);
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message}`);
    } finally { setGuardando(false); }
  }

  if (listo) {
    return (
      <Pantalla pie={<Boton texto="Ver los eventos" icono="calendario" onPress={() => router.replace("/eventos")} />}>
        <Vacio icono="check" tono="verde" titulo="Evento programado" texto={app.conectado ? "Ya lo ve todo el equipo en «Eventos»." : "Quedó en el teléfono y se publicará solo cuando haya señal."} />
      </Pantalla>
    );
  }

  return (
    <Pantalla titulo="Programar evento" pie={<>
      {error ? <Aviso tipo="error" texto={error} /> : null}
      <Boton texto="Programar evento" icono="calendario" onPress={guardar} cargando={guardando} />
    </>}>
      <Campo etiqueta="Nombre del evento" value={titulo} onChangeText={setTitulo} placeholder="Ej.: Reunión con la vereda La Mina" />
      <Opciones etiqueta="Tipo de evento" opciones={opciones("C-12")} valor={tipo} onCambio={(v) => setTipo(String(v))} />
      <Opciones etiqueta="Día" opciones={[["hoy", "Hoy"], ["manana", "Mañana"], ["otro", "Otro día"]]} valor={cuando} onCambio={(v) => setCuando(v as "hoy" | "manana" | "otro")} />
      {cuando === "otro" ? <Campo etiqueta="Fecha (día/mes/año)" value={otroDia} onChangeText={setOtroDia} placeholder="20/12/2026" keyboardType="numbers-and-punctuation"
        error={otroDia.length >= 8 && !dia ? "Esa fecha no existe. Escríbala como día/mes/año." : null} /> : null}
      <Opciones etiqueta="Hora de inicio" opciones={HORAS} valor={hora === null ? null : String(hora)} onCambio={(v) => setHora(Number(v))} />
      <Opciones etiqueta="Minutos" opciones={MINUTOS} valor={String(minuto)} onCambio={(v) => setMinuto(Number(v))} />
      <Opciones etiqueta="Duración" opciones={DURACION} valor={String(duracion)} onCambio={(v) => setDuracion(Number(v))} />
      <Campo etiqueta="Lugar" value={lugar} onChangeText={setLugar} placeholder="Ej.: Escuela de la vereda La Mina" />
      <Casilla texto="Guardar mi ubicación actual para el botón «Cómo llegar»" valor={conUbicacion} onCambio={setConUbicacion} />
      <Campo etiqueta="Descripción (opcional)" value={descripcion} onChangeText={setDescripcion} multiline />
      <Contador etiqueta="Asistentes que se esperan (opcional)" valor={asistentes} onCambio={setAsistentes} />
      <Texto suave>En los eventos no se entregan obsequios, mercados ni dinero, ni se prometen favores.</Texto>
    </Pantalla>
  );
}
