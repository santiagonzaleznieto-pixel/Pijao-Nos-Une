// P-20 Anuncios: leer y confirmar la lectura. Diseño de la Fase 2: el fijado arriba como sección destacada y los demás en
// lista. Desde el 3 de diciembre de 2026 el Director, el Administrador (o quien tenga O-11) también publican desde la app,
// con una foto opcional que todos ven.
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { urlImagenAnuncio } from "@/servicios/comunicaciones";
import { encolarAccion } from "@/servicios/campo";
import { cliente, useApp } from "@/servicios/contexto";
import { Boton, Ficha, Insignia, ItemLista, Pantalla, Seccion, Vacio, Cargando } from "@/ui/componentes";
import { Icono } from "@/ui/Icono";
import { color, fuente, tl } from "@/ui/tema";
import { fechaLarga } from "@/core/formato";

type F = Record<string, any>;

/** La foto del anuncio: la que se acaba de publicar desde este teléfono, o un enlace temporal del servidor (con señal). */
function FotoAnuncio({ a }: { a: F }) {
  const { conectado } = useApp();
  const [url, setUrl] = useState<string | null>(a.imagen_local ?? null);
  useEffect(() => {
    let vivo = true;
    if (!a.imagen_local && a.imagen_path && conectado) urlImagenAnuncio(cliente, a.imagen_path).then((u) => { if (vivo) setUrl(u); });
    return () => { vivo = false; };
  }, [a.imagen_local, a.imagen_path, conectado]);
  if (!a.imagen_path && !a.imagen_local) return null;
  if (!url) return <Text style={{ fontFamily: fuente.textoMedio, fontSize: tl(13), color: color.textoSuave }}>{conectado ? "Cargando la foto…" : "La foto se ve con señal."}</Text>;
  return <Image source={{ uri: url }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 16 }} resizeMode="cover" accessibilityLabel={`Foto del anuncio ${a.titulo}`} />;
}

export default function Anuncios() {
  const app = useApp();
  const router = useRouter();
  const puedePublicar = Boolean(app.perfil?.tiene("O-11")) && !app.practica;
  const publicar = puedePublicar ? <Boton texto="Publicar anuncio" icono="mas" onPress={() => router.push("/anuncio-nuevo")} /> : undefined;
  const [anuncios, setAnuncios] = useState<F[] | null>(null);
  const [leidos, setLeidos] = useState<string[]>([]);
  const [abierto, setAbierto] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const lista = ((await app.almacen.listar("anuncios")) as F[]).filter((a) => !a.caduca_en || new Date(a.caduca_en) > new Date());
      setAnuncios(lista.sort((a, b) => Number(Boolean(b.fijado)) - Number(Boolean(a.fijado)) || String(b.creado_en ?? "").localeCompare(String(a.creado_en ?? ""))));
      setLeidos((await app.almacen.getMeta<string[]>("anuncios_leidos")) ?? []);
    })();
  }, [app.almacen, app.version]);

  async function leido(id: string) {
    if (!app.usuarioId) return;
    await encolarAccion(app.almacen, app.usuarioId, "anuncio_leido", { id });
    const n = [...leidos, id];
    setLeidos(n);
    await app.almacen.setMeta("anuncios_leidos", n);
    app.sincronizar();
  }

  if (!anuncios) return <Pantalla><Cargando lista texto="Cargando los anuncios…" /></Pantalla>;
  if (!anuncios.length) return <Pantalla pie={publicar}><Vacio icono="megafono" titulo="No hay anuncios" texto={puedePublicar ? "Toque «Publicar anuncio» para contarle algo a todo el equipo, con foto si quiere." : "Cuando el Director publique uno, aparece aquí."} /></Pantalla>;
  const destacado: F | null = anuncios[0]?.fijado ? anuncios[0] : null;
  const resto: F[] = destacado ? anuncios.slice(1) : anuncios;

  return (
    <Pantalla pie={publicar}>
      {destacado ? (
        <Seccion estilo={{ borderColor: color.textoNaranja, borderWidth: 1.5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icono nombre="bandera" tam={16} color={color.textoNaranja} />
            <Text style={{ fontFamily: fuente.tituloFuerte, fontSize: tl(12), letterSpacing: 1.5, color: color.textoNaranja }}>FIJADO</Text>
          </View>
          <Text accessibilityRole="header" style={{ fontFamily: fuente.titulo, fontSize: tl(20), lineHeight: tl(26), color: color.texto }}>{destacado.titulo}</Text>
          <Text style={{ fontFamily: fuente.texto, fontSize: tl(16), lineHeight: tl(24), color: color.textoSuave }}>{destacado.texto}</Text>
          <FotoAnuncio a={destacado} />
          {leidos.includes(destacado.id) ? <Insignia texto="Leído" tono="verde" icono="check" /> : <Boton texto="Entendido" icono="check" onPress={() => leido(destacado.id)} />}
        </Seccion>
      ) : null}
      <View>
        {resto.map((a: F, i: number) => {
          const urgente = a.prioridad && a.prioridad !== "normal";
          const ver = abierto === a.id;
          return (
            <View key={a.id}>
              <ItemLista titulo={a.titulo} detalle={ver ? a.texto : `${fechaLarga(a.creado_en)}${urgente ? ` · ${a.prioridad}` : ""}${leidos.includes(a.id) ? " · leído" : ""}`}
                izquierda={<Ficha icono="megafono" tono={urgente ? "naranja" : leidos.includes(a.id) ? "gris" : "azul"} />}
                onPress={() => setAbierto(ver ? null : a.id)} ultimo={i === resto.length - 1 && !ver} derecha={<Icono nombre={ver ? "arriba" : "abajo"} tam={20} color={color.textoSuave} />} />
              {ver ? <View style={{ paddingLeft: 56, paddingBottom: 8 }}><FotoAnuncio a={a} /></View> : null}
              {ver && !leidos.includes(a.id) ? <View style={{ paddingLeft: 56, paddingBottom: 12 }}><Boton texto="Confirmar lectura" variante="contorno" onPress={() => leido(a.id)} /></View> : null}
            </View>
          );
        })}
      </View>
    </Pantalla>
  );
}
