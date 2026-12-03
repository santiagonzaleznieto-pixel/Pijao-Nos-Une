// Publicar un anuncio desde la app (pedido del dueño, 3 de diciembre de 2026): el Director, el Administrador o quien
// tenga O-11. Con título, descripción y una foto opcional (de la galería o tomada en el momento), para contarle a todo el
// equipo lo que se hizo («realizamos el evento y contamos con esta participación»). Lo ven todos los colaboradores.
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Image } from "react-native";
import { cliente, useApp } from "@/servicios/contexto";
import { publicarAnuncio } from "@/servicios/comunicaciones";
import { Aviso, Boton, Campo, Casilla, Fila, Opciones, Pantalla, SinPermiso, Texto, Vacio } from "@/ui/componentes";
import { radio } from "@/ui/tema";

export default function AnuncioNuevo() {
  const app = useApp();
  const router = useRouter();
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [fijado, setFijado] = useState(false);
  const [prioridad, setPrioridad] = useState<"normal" | "importante">("normal");
  const [error, setError] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [listo, setListo] = useState<{ enCola: boolean } | null>(null);

  if (!app.perfil?.tiene("O-11")) return <Pantalla><SinPermiso texto="Publicar anuncios es del Director, el Administrador o quien tenga el permiso O-11." /></Pantalla>;

  async function elegirDeGaleria() {
    setError(null);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9, allowsEditing: false });
    if (!r.canceled && r.assets?.[0]?.uri) setFoto(r.assets[0].uri);
  }

  async function tomarFoto() {
    setError(null);
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) { setError("Active el permiso de la cámara para tomar la foto."); return; }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.9 });
    if (!r.canceled && r.assets?.[0]?.uri) setFoto(r.assets[0].uri);
  }

  async function publicar() {
    if (titulo.trim().length < 3) { setError("Escriba el título del anuncio."); return; }
    if (!app.usuarioId) return;
    setPublicando(true);
    setError(null);
    try {
      const r = await publicarAnuncio({ cliente, almacen: app.almacen, usuarioId: app.usuarioId, conectado: app.conectado },
        { titulo, texto, fijado, prioridad }, foto);
      app.avisarCambio();
      app.sincronizar();
      setListo(r);
    } catch (e) {
      setError((e as Error).message);
    } finally { setPublicando(false); }
  }

  if (listo) {
    return (
      <Pantalla pie={<Boton texto="Ver los anuncios" icono="megafono" onPress={() => router.replace("/anuncios")} />}>
        <Vacio icono="check" tono="verde" titulo="Anuncio publicado" texto={listo.enCola ? "Quedó en el teléfono y se publicará solo cuando haya señal." : "Ya lo ve todo el equipo en «Anuncios»."} />
      </Pantalla>
    );
  }

  return (
    <Pantalla titulo="Publicar anuncio" pie={<>
      {error ? <Aviso tipo="error" texto={error} /> : null}
      <Boton texto="Publicar para todo el equipo" icono="megafono" onPress={publicar} cargando={publicando} />
    </>}>
      <Campo etiqueta="Título" value={titulo} onChangeText={setTitulo} placeholder="Ej.: Así fue la reunión en La Mina" />
      <Campo etiqueta="Descripción" value={texto} onChangeText={setTexto} multiline placeholder="Qué se hizo, cuántas personas participaron, qué sigue…" />
      {foto ? <Image source={{ uri: foto }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radio.l }} resizeMode="cover" accessibilityLabel="Foto del anuncio" /> : null}
      <Fila>
        <Boton texto={foto ? "Otra de la galería" : "Foto de la galería"} variante="suave" icono="camara" onPress={elegirDeGaleria} estilo={{ flex: 1 }} />
        <Boton texto="Tomar foto" variante="suave" icono="camara" onPress={tomarFoto} estilo={{ flex: 1 }} />
      </Fila>
      {foto ? <Boton texto="Quitar la foto" variante="suave" onPress={() => setFoto(null)} /> : null}
      <Texto suave>La foto es opcional. Que no se vean niños ni personas que no autorizaron salir en ella. Con foto se necesita señal para publicar.</Texto>
      <Opciones etiqueta="Prioridad" opciones={[["normal", "Normal"], ["importante", "Importante"]]} valor={prioridad} onCambio={(v) => setPrioridad(v as "normal" | "importante")} />
      <Casilla texto="Fijarlo arriba de todos los anuncios" valor={fijado} onCambio={setFijado} />
    </Pantalla>
  );
}
