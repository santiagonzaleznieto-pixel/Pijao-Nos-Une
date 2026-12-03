// P-09 Mapa (5.1-5.9, 5.13, 5.16) y P-10 Ficha rápida, con el diseño de la Fase 2. Mapa de Pijao sin conexión (PMTiles de
// OpenStreetMap) con la paleta de la marca; cada punto con color Y forma (5.6); lo guardado sin enviar con anillo punteado
// (5.13); los grupos con el número y el color del estado dominante; su ubicación con el círculo de precisión. Nunca
// nombres en el mapa. Mantener presionado ofrece la ubicación manual (5.5).
// 0024: el Director y el Administrador ven además al equipo en jornada (un punto por persona, sin nombres en el mapa):
// tocarlo abre su ficha (llamar, cómo llegar, recorrido de hoy) y «Equipo» abre la lista de todos. Se actualiza cada minuto.
import { Asset } from "expo-asset";
import { Directory, File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Camera, GeoJSONSource, Images, Layer, Map, UserLocation, type CameraRef, type MapRef } from "@maplibre/maplibre-react-native";
import { resumenCasa, type DatosCasa } from "@/core/ficha";
import { hora } from "@/core/formato";
import { detalleMiembro, estadoMiembro, haceTexto, ordenarEquipo, TEXTO_ALERTA, TEXTO_ESTADO, tieneUbicacion, type EstadoMiembro, type MiembroTerreno } from "@/core/terreno";
import { cargarCasa } from "@/servicios/casa";
import { cliente, useApp } from "@/servicios/contexto";
import { equipoEnTerreno, recorridoJornada, type PuntoRecorrido } from "@/servicios/equipo";
import { pedirPermiso } from "@/servicios/gps";
import { FotoCasa } from "@/ui/FotoCasa";
import { Icono, iconoEje } from "@/ui/Icono";
import { Avatar, Aviso, Boton, BotonIcono, Chip, Enlace, ErrorReintentar, Fila, Insignia, ItemLista, Semaforo, TituloMedio, type Tono } from "@/ui/componentes";
import { CAPA_PREDIOS, CENTRO_PIJAO, LETRA_MAPA, estiloPijao } from "@/ui/estiloMapa";

// Predios del IGAC (CC BY-SA 4.0): GitHub los arma en cada versión; si el IGAC no respondió, `disponible` es false.
const INFO_PREDIOS = require("../../../assets/predios.json") as { disponible: boolean; numeros?: boolean; fecha?: string };
interface Predio { codigo: string; zona: string; area_m2: number | null; numero: string; manzana: string }

/**
 * MapLibre lee las letras de una carpeta con la forma `{fontstack}/{range}.pbf`: se copian una vez del paquete de la app
 * a los documentos del teléfono. Solo trae cifras y letras latinas (0-255), que es lo que tiene un número de predio.
 */
async function prepararLetras(): Promise<string> {
  const [a] = await Asset.loadAsync(require("../../../assets/letras.pbf"));
  const carpeta = new Directory(Paths.document, "letras", LETRA_MAPA);
  carpeta.create({ intermediates: true, idempotent: true });
  const destino = new File(carpeta, "0-255.pbf");
  // await: así cualquier falla (también la del simulador de pruebas, que copia en segundo plano) queda dentro de la promesa.
  if (!destino.exists) await Promise.resolve(new File(a.localUri ?? a.uri).copy(destino) as unknown);
  return `${new Directory(Paths.document, "letras").uri.replace(/\/?$/, "/")}{fontstack}/{range}.pbf`;
}
import { claseCasa, COLOR_CLASE, ICONO_CLASE, type ClaseCasa } from "@/core/postura";
import { COLOR_GRUPO, ESCALA_IMAGEN, IMAGENES_MAPA, LEYENDA, NUMERO_GRUPO, PROPIEDADES_GRUPO, colorDominante } from "@/ui/marcadoresMapa";
import { curvaSuave, useMovimientoReducido } from "@/ui/movimiento";
import { color, espacio, fuente, modoSol, radio, sombra, tl } from "@/ui/tema";

type V = Record<string, unknown> & { id: string; lat: number; lng: number; estado?: string; postura?: string | null };
// 0025: «Falta visitar» son las casas grises (solo marcadas o sin conversación todavía).
const FILTROS: [string, string][] = [["todas", "Todas"], ["mias", "Solo lo mío"], ["pendientes", "Falta visitar"], ["seguimiento", "Seguimientos"], ["por_enviar", "Por enviar"]];
// Tono de la insignia de la ficha según la postura de la casa (0025).
const TONO_CLASE: Record<ClaseCasa, Tono> = { apoya: "verde", duda: "naranja", otro: "rojo", marcada: "gris", no_contactar: "rojo", sin_uso: "gris" };
// Equipo en jornada (0024): color del punto y tono de la ficha según cómo está cada persona.
const COLOR_MIEMBRO: Record<EstadoMiembro, string> = {
  sos: color.rojo, alerta: color.naranja, sin_ubicacion: "#8A8A8A", desactualizado: "#8A8A8A", al_dia: color.azul,
};
const TONO_MIEMBRO: Record<EstadoMiembro, Tono> = { sos: "rojo", alerta: "naranja", sin_ubicacion: "gris", desactualizado: "gris", al_dia: "azul" };

export default function Mapa() {
  const app = useApp();
  const router = useRouter();
  const camara = useRef<CameraRef>(null);
  const [ruta, setRuta] = useState<string | null>(null);
  const [viviendas, setViviendas] = useState<V[]>([]);
  const [pendientes, setPendientes] = useState<Set<string>>(new Set());
  const [zonas, setZonas] = useState<Record<string, unknown>[]>([]);
  const [filtro, setFiltro] = useState("todas");
  const [leyenda, setLeyenda] = useState(false);
  const [sel, setSel] = useState<V | null>(null);
  const [predio, setPredio] = useState<Predio | null>(null);
  const [rutaPredios, setRutaPredios] = useState<string | null>(null);
  const [rutaLetras, setRutaLetras] = useState<string | null>(null);
  const mapa = useRef<MapRef>(null);
  const [casa, setCasa] = useState<DatosCasa | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  // 0024: equipo en jornada, solo para el Director y el Administrador.
  const veEquipo = Boolean(app.perfil?.esStaff) && !app.practica;
  const [verEquipo, setVerEquipo] = useState(true);
  const [equipo, setEquipo] = useState<MiembroTerreno[]>([]);
  const [equipoError, setEquipoError] = useState(false);
  const [miembro, setMiembro] = useState<MiembroTerreno | null>(null);
  const [recorrido, setRecorrido] = useState<PuntoRecorrido[] | null>(null);
  const [listaEquipo, setListaEquipo] = useState(false);

  useEffect(() => {
    if (!veEquipo || !verEquipo || !app.conectado) return;
    let vivo = true;
    const cargar = () => equipoEnTerreno(cliente)
      .then((l) => { if (!vivo) return; setEquipo(ordenarEquipo(l)); setEquipoError(false); setMiembro((m) => (m ? l.find((x) => x.jornada_id === m.jornada_id) ?? m : m)); })
      .catch(() => { if (vivo) setEquipoError(true); });
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => { vivo = false; clearInterval(t); };
  }, [veEquipo, verEquipo, app.conectado]);

  useEffect(() => {
    setError(null);
    Asset.loadAsync(require("../../../assets/pijao.pmtiles"))
      .then(([a]) => setRuta(a.localUri ?? a.uri))
      .catch(() => setError("No se pudo abrir el mapa de Pijao guardado en el teléfono."));
    if (INFO_PREDIOS.disponible) {
      Asset.loadAsync(require("../../../assets/predios.pmtiles")).then(([a]) => setRutaPredios(a.localUri ?? a.uri)).catch(() => setRutaPredios(null));
      // Si las letras no cargan, los predios se ven igual, solo que sin su número escrito.
      if (INFO_PREDIOS.numeros) prepararLetras().then(setRutaLetras).catch(() => setRutaLetras(null));
    }
  }, [intento]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const vs = (await app.almacen.listar("viviendas")) as V[];
      const marcas = await Promise.all(vs.map(async (v) => [v.id, await app.almacen.estaPendiente("viviendas", v.id)] as const));
      if (!vivo) return;
      setViviendas(vs);
      setPendientes(new Set(marcas.filter(([, p]) => p).map(([id]) => id)));
      setZonas(await app.almacen.listar("zonas"));
    })();
    return () => { vivo = false; };
  }, [app.almacen, app.version]);

  // P-10: al tocar una casa se carga lo que se recogió de ella (desde el teléfono, funciona sin señal). Al llegar datos
  // nuevos se recarga SIN volver a «Cargando…»: antes la ficha parpadeaba con cada sincronización.
  const selId = sel?.id ?? null;
  useEffect(() => { setCasa(null); }, [selId]);
  useEffect(() => {
    let vivo = true;
    if (selId) cargarCasa(app.almacen, selId).then((d) => { if (vivo) setCasa(d); });
    return () => { vivo = false; };
  }, [selId, app.almacen, app.version]);
  const resumen = useMemo(() => (casa ? resumenCasa(casa) : null), [casa]);

  const visibles = useMemo(() => viviendas.filter((v) => {
    if (filtro === "mias") return v.creado_por === app.usuarioId;
    if (filtro === "pendientes") return claseCasa(v) === "marcada";
    if (filtro === "seguimiento") return v.estado === "requiere_seguimiento";
    if (filtro === "por_enviar") return pendientes.has(v.id);
    return true;
  }), [viviendas, filtro, app.usuarioId, pendientes]);

  const puntos = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: visibles.filter((v) => typeof v.lat === "number").map((v) => {
      const clase = claseCasa(v);   // 0025: el color de la casa es su postura (gris, verde, amarillo, rojo con candado)
      return {
        type: "Feature" as const, id: v.id,
        properties: { id: v.id, estado: v.estado ?? "por_visitar", clase, icono: ICONO_CLASE[clase], pendiente: pendientes.has(v.id) },
        geometry: { type: "Point" as const, coordinates: [v.lng, v.lat] },
      };
    }),
  }), [visibles, pendientes]);

  const poligonos = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: zonas.filter((z) => z.poligono).map((z) => ({ type: "Feature" as const, properties: { nombre: z.nombre }, geometry: z.poligono as GeoJSON.Geometry })),
  }), [zonas]);

  const puntosEquipo = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: (veEquipo && verEquipo ? equipo : []).filter(tieneUbicacion).map((m) => {
      const est = estadoMiembro(m);
      return {
        type: "Feature" as const, id: m.jornada_id,
        properties: { id: m.jornada_id, color: COLOR_MIEMBRO[est], urgente: est === "sos" || est === "alerta", elegido: miembro?.jornada_id === m.jornada_id },
        geometry: { type: "Point" as const, coordinates: [m.lng as number, m.lat as number] },
      };
    }),
  }), [veEquipo, verEquipo, equipo, miembro]);

  const lineaRecorrido = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: recorrido && recorrido.length > 1 ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: recorrido.map((p) => [p.lng, p.lat]) } }] : [],
  }), [recorrido]);

  function elegirMiembro(m: MiembroTerreno) {
    setSel(null); setPredio(null); setListaEquipo(false); setRecorrido(null); setMiembro(m);
    if (tieneUbicacion(m)) camara.current?.flyTo({ center: [m.lng, m.lat], zoom: 16, duration: 700 });
  }

  async function alternarRecorrido(m: MiembroTerreno) {
    if (recorrido) { setRecorrido(null); return; }
    const pts = await recorridoJornada(cliente, m.jornada_id);
    if (!pts.length) { setAviso("Todavía no hay recorrido de esta jornada."); return; }
    setRecorrido(pts);
    if (pts.length > 1) {
      const lngs = pts.map((p) => p.lng); const lats = pts.map((p) => p.lat);
      camara.current?.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)], { padding: { top: 140, right: 40, bottom: 360, left: 40 }, duration: 700 });
    }
  }

  const seleccion = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: sel && typeof sel.lat === "number" ? [{ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: [sel.lng, sel.lat] } }] : [],
  }), [sel]);

  async function irAMiUbicacion() {
    setAviso(null);
    if (!(await pedirPermiso())) { setAviso("Active la ubicación del teléfono para verse en el mapa."); return; }
    const l = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null));
    if (!l) { setAviso("Todavía no hay señal del GPS. Párese en un lugar abierto."); return; }
    camara.current?.flyTo({ center: [l.coords.longitude, l.coords.latitude], zoom: 17, duration: 900 });
  }

  if (error) return <View style={{ flex: 1, backgroundColor: color.fondo, justifyContent: "center" }}><ErrorReintentar texto={error} onReintentar={() => setIntento(intento + 1)} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: color.fondo }}>
      {ruta ? (
        <Map ref={mapa} style={{ flex: 1 }} mapStyle={estiloPijao(ruta, undefined, rutaPredios, rutaLetras)} logo={false} compass={false} scaleBar={false} attribution={false}
          accessibilityLabel={`Mapa de Pijao con ${visibles.length} viviendas`}
          onPress={(e) => {
            // El toque en una casa también llega aquí (MapLibre lo emite en el mapa y en la fuente): solo se cierra la
            // ficha cuando se toca el mapa vacío. Antes la ficha se abría y se cerraba en el mismo toque.
            const ev = e.nativeEvent as { features?: unknown[]; point?: [number, number] };
            if (ev.features?.length) return;
            setSel(null);
            setMiembro(null);
            setRecorrido(null);
            // Predios del IGAC: tocar un lote o una finca muestra su código catastral y permite registrar ahí.
            if (!rutaPredios || !ev.point) { setPredio(null); return; }
            mapa.current?.queryRenderedFeatures(ev.point, { layers: [CAPA_PREDIOS] }).then((fs) => {
              const pr = fs[0]?.properties as Record<string, unknown> | undefined;
              setPredio(pr?.codigo ? {
                codigo: String(pr.codigo), zona: String(pr.zona ?? ""), area_m2: typeof pr.area_m2 === "number" ? pr.area_m2 : null,
                numero: String(pr.numero ?? ""), manzana: String(pr.manzana ?? ""),
              } : null);
            }).catch(() => setPredio(null));
          }}
          onLongPress={(e) => {
            const [lng, lat] = e.nativeEvent.lngLat ?? [];
            if (lat !== undefined) router.push({ pathname: "/registrar", params: { manualLat: String(lat), manualLng: String(lng) } });
          }}>
          <Camera ref={camara} initialViewState={{ center: CENTRO_PIJAO, zoom: 15 }} />
          <Images images={IMAGENES_MAPA} />
          <GeoJSONSource id="zonas" data={poligonos}>
            <Layer id="zonas-sombra" type="fill" style={{ fillColor: color.azulOceano, fillOpacity: 0.06 }} />
            <Layer id="zonas-borde" type="line" style={{ lineColor: color.azulOceano, lineWidth: 2.5, lineDasharray: [3, 2], lineOpacity: 0.85 }} />
          </GeoJSONSource>
          <GeoJSONSource id="seleccion" data={seleccion}>
            <Layer id="seleccion-halo" type="circle" style={{ circleColor: color.turquesa, circleOpacity: 0.22, circleRadius: 26 }} />
          </GeoJSONSource>
          <GeoJSONSource id="viviendas" data={puntos} cluster clusterRadius={42} clusterMaxZoom={16} clusterProperties={PROPIEDADES_GRUPO as never}
            onPress={(e) => {
              e.stopPropagation();   // que el mapa no reciba este toque y cierre la ficha
              const f = e.nativeEvent.features?.[0];
              const id = f?.properties?.id as string | undefined;
              if (f?.properties?.cluster) {
                const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates;
                camara.current?.easeTo({ center: [lng, lat], zoom: 17, duration: 600 });
                return;
              }
              const v = viviendas.find((x) => x.id === id);
              if (v) { setPredio(null); setMiembro(null); setRecorrido(null); setSel(v); }
            }}>
            <Layer id="grupos" type="circle" filter={["has", "point_count"]} style={{
              circleColor: colorDominante(COLOR_GRUPO, COLOR_CLASE.sin_uso) as never,
              circleRadius: ["step", ["get", "point_count"], 18, 10, 22, 50, 27] as never,
              circleStrokeColor: modoSol ? color.negro : color.blanco, circleStrokeWidth: 3,
            }} />
            <Layer id="grupos-n" type="symbol" filter={["has", "point_count"]} style={{
              iconImage: NUMERO_GRUPO as never, iconSize: ESCALA_IMAGEN, iconAllowOverlap: true, iconIgnorePlacement: true,
            }} />
            <Layer id="por-enviar" type="symbol" filter={["all", ["!", ["has", "point_count"]], ["==", ["get", "pendiente"], true]]} style={{
              iconImage: "m-pendiente", iconSize: ESCALA_IMAGEN, iconAllowOverlap: true, iconIgnorePlacement: true,
            }} />
            <Layer id="puntos" type="symbol" filter={["!", ["has", "point_count"]]} style={{
              iconImage: ["get", "icono"] as never, iconSize: ESCALA_IMAGEN, iconAllowOverlap: true, iconIgnorePlacement: true,
            }} />
          </GeoJSONSource>
          <GeoJSONSource id="recorrido" data={lineaRecorrido}>
            <Layer id="recorrido-linea" type="line" style={{ lineColor: color.turquesa, lineWidth: 4, lineOpacity: 0.9, lineCap: "round", lineJoin: "round" }} />
          </GeoJSONSource>
          <GeoJSONSource id="equipo" data={puntosEquipo}
            onPress={(e) => {
              e.stopPropagation();
              const id = e.nativeEvent.features?.[0]?.properties?.id as string | undefined;
              const m = equipo.find((x) => x.jornada_id === id);
              if (m) elegirMiembro(m);
            }}>
            <Layer id="equipo-halo" type="circle" style={{
              circleColor: ["get", "color"] as never, circleOpacity: 0.22,
              circleRadius: ["case", ["get", "urgente"], 30, ["get", "elegido"], 26, 20] as never,
            }} />
            <Layer id="equipo-punto" type="circle" style={{
              circleColor: ["get", "color"] as never, circleRadius: 11,
              circleStrokeColor: modoSol ? color.negro : color.blanco, circleStrokeWidth: 3,
            }} />
          </GeoJSONSource>
          <UserLocation accuracy animated />
        </Map>
      ) : <View style={{ flex: 1, backgroundColor: color.superficie }} />}

      {/* Arriba: buscador y filtros (P-09) */}
      <View pointerEvents="box-none" style={e.arriba}>
        <Pressable accessibilityRole="search" accessibilityLabel="Buscar dirección, vereda o persona" onPress={() => router.push("/buscar")}
          style={({ pressed }) => [e.buscador, pressed && { transform: [{ scale: 0.99 }] }]}>
          <Icono nombre="buscar" tam={20} color={color.textoSuave} />
          <Text style={e.buscadorTexto}>Buscar dirección o vereda</Text>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {veEquipo ? <Chip texto={`Equipo en jornada${verEquipo ? ` (${equipo.length})` : ""}`} activo={verEquipo} sombra onPress={() => { setVerEquipo(!verEquipo); setMiembro(null); setRecorrido(null); }} /> : null}
          {FILTROS.map(([k, t]) => <Chip key={k} texto={t} activo={filtro === k} sombra onPress={() => setFiltro(k)} />)}
        </ScrollView>
        {aviso ? <Aviso tipo="alerta" texto={aviso} /> : null}
      </View>

      {/* Derecha: mi ubicación y leyenda */}
      <View pointerEvents="box-none" style={e.derecha}>
        <BotonIcono icono="ubicacion" etiqueta="Ir a mi ubicación" onPress={irAMiUbicacion} estilo={e.botonMapa} />
        <BotonIcono icono="capas" etiqueta={leyenda ? "Ocultar la leyenda" : "Ver la leyenda del mapa"} onPress={() => setLeyenda(!leyenda)} estilo={e.botonMapa} />
        {veEquipo && verEquipo ? <BotonIcono icono="personas" etiqueta="Ver la lista del equipo en jornada" onPress={() => { setSel(null); setPredio(null); setMiembro(null); setListaEquipo(true); }} estilo={e.botonMapa} /> : null}
      </View>

      {leyenda ? (
        <View style={e.leyenda} accessible accessibilityLabel={`Leyenda: ${LEYENDA.map(([, t]) => t).join(", ")}`}>
          {LEYENDA.map(([img, t]) => (
            <View key={img} style={e.leyendaItem}>
              <Image source={IMAGENES_MAPA[img]} style={{ width: 18, height: 18 }} />
              <Text style={e.leyendaTexto}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {listaEquipo ? <HojaEquipo lista={equipo} error={equipoError || !app.conectado} onElegir={elegirMiembro} onCerrar={() => setListaEquipo(false)} /> : null}
      {miembro && !sel ? <FichaMiembro m={miembro} conRecorrido={Boolean(recorrido)} onRecorrido={() => alternarRecorrido(miembro)}
        onCerrar={() => { setMiembro(null); setRecorrido(null); }} /> : null}
      {predio && !sel ? <FichaPredio predio={predio} onCerrar={() => setPredio(null)}
        onRegistrar={() => { const codigo = predio.codigo; setPredio(null); router.push({ pathname: "/registrar", params: { predio: codigo } }); }} /> : null}
      {sel ? <FichaRapida v={sel} casa={casa} resumen={resumen} pendiente={pendientes.has(sel.id)} onCerrar={() => setSel(null)}
        onDetalle={() => { const id = sel.id; setSel(null); router.push(`/vivienda/${id}`); }}
        onVisita={() => { const id = sel.id; setSel(null); router.push({ pathname: "/visita", params: { vivienda: id } }); }} /> : null}
    </View>
  );
}

/** 0024: lista de quienes están en jornada (primero quien pidió ayuda o tiene una alerta). */
function HojaEquipo({ lista, error, onElegir, onCerrar }: { lista: MiembroTerreno[]; error: boolean; onElegir: (m: MiembroTerreno) => void; onCerrar: () => void }) {
  return (
    <View style={[e.hoja, { paddingBottom: 110 }]} accessibilityViewIsModal>
      <View style={e.asa} />
      <ScrollView contentContainerStyle={{ gap: 6 }} showsVerticalScrollIndicator={false}>
        <TituloMedio>{lista.length ? `En jornada ahora: ${lista.length}` : "Nadie tiene la jornada abierta"}</TituloMedio>
        <Text style={e.apoyo}>Solo lo ven el Director y el Administrador. Se actualiza cada minuto.</Text>
        {error ? <Aviso tipo="alerta" texto="Sin señal no se puede ver al equipo en vivo. Se muestra lo último que llegó." /> : null}
        {lista.map((m, i) => {
          const est = estadoMiembro(m);
          return (
            <ItemLista key={m.jornada_id} titulo={m.nombre} ultimo={i === lista.length - 1}
              detalle={`${TEXTO_ESTADO[est]} · ${tieneUbicacion(m) ? haceTexto(m.visto_en) : "sin ubicación"}`}
              izquierda={<Avatar nombre={m.nombre} tono={TONO_MIEMBRO[est]} tam={40} />}
              etiquetaAccesible={`${m.nombre}. ${TEXTO_ESTADO[est]}. Toque para verlo en el mapa.`}
              onPress={() => onElegir(m)} />
          );
        })}
        <Boton texto="Cerrar" variante="suave" onPress={onCerrar} />
      </ScrollView>
    </View>
  );
}

/** 0024: ficha de una persona del equipo en jornada: hace cuánto se vio, con quién va, sus alertas y cómo contactarla. */
function FichaMiembro({ m, conRecorrido, onRecorrido, onCerrar }: { m: MiembroTerreno; conRecorrido: boolean; onRecorrido: () => void; onCerrar: () => void }) {
  const est = estadoMiembro(m);
  return (
    <View style={[e.hoja, { paddingBottom: 110 }]} accessibilityLabel={`${m.nombre}. ${TEXTO_ESTADO[est]}`}>
      <View style={e.asa} />
      <ScrollView contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar nombre={m.nombre} tono={TONO_MIEMBRO[est]} />
          <View style={{ flex: 1, gap: 2 }}>
            <TituloMedio>{m.nombre}</TituloMedio>
            <Text style={e.apoyo}>{tieneUbicacion(m) ? `Visto ${haceTexto(m.visto_en)}${m.precision_m ? ` · ±${Math.round(m.precision_m)} m` : ""}` : "Todavía no ha llegado su ubicación"}</Text>
          </View>
        </View>
        <Text style={e.fuerte}>{detalleMiembro(m, hora)}</Text>
        {m.sos ? <Aviso tipo="error" icono="alerta" texto="Pidió ayuda con el botón SOS. Llámelo ya." /> : null}
        {(m.alertas ?? []).map((t) => <Aviso key={t} tipo="alerta" texto={`${TEXTO_ALERTA[t]?.titulo ?? "Alerta"}: ${TEXTO_ALERTA[t]?.detalle ?? ""}`} />)}
        <Fila>
          {m.celular ? <Boton texto="Llamar" icono="llamar" onPress={() => Linking.openURL(`tel:${m.celular}`)} estilo={{ flex: 1 }} /> : null}
          {tieneUbicacion(m) ? <Boton texto="Cómo llegar" variante="contorno" icono="ruta" onPress={() => Linking.openURL(`geo:${m.lat},${m.lng}?q=${m.lat},${m.lng}`)} estilo={{ flex: 1 }} /> : null}
        </Fila>
        <Boton texto={conRecorrido ? "Ocultar el recorrido" : "Ver el recorrido de hoy"} variante="suave" icono="ruta" onPress={onRecorrido} />
        {m.emergencia_celular ? <Enlace centrado texto={`Contacto de emergencia${m.emergencia ? `: ${m.emergencia}` : ""}`} onPress={() => Linking.openURL(`tel:${m.emergencia_celular}`)} /> : null}
        <Boton texto="Cerrar" variante="suave" onPress={onCerrar} />
      </ScrollView>
    </View>
  );
}

/** Predio del IGAC tocado en el mapa: código catastral, urbano o rural y área. */
function FichaPredio({ predio, onCerrar, onRegistrar }: { predio: Predio; onCerrar: () => void; onRegistrar: () => void }) {
  const area = predio.area_m2 == null ? null : predio.area_m2 >= 10000 ? `${(predio.area_m2 / 10000).toFixed(1).replace(".", ",")} hectáreas` : `${predio.area_m2.toLocaleString("es-CO")} m²`;
  return (
    <View style={[e.hoja, { paddingBottom: 110 }]} accessibilityLabel={`Predio número ${predio.numero}, ${predio.zona}, código ${predio.codigo}`}>
      <View style={e.asa} />
      <View style={{ gap: 10 }}>
        <Text style={{ fontFamily: fuente.titulo, fontSize: tl(20), color: color.texto }}>{predio.numero ? `Predio n.º ${predio.numero}` : "Predio"}</Text>
        <Text style={{ fontFamily: fuente.textoMedio, fontSize: tl(15), color: color.texto }}>
          {predio.zona === "urbano" ? `Lote urbano${predio.manzana ? ` · manzana ${predio.manzana}` : ""}` : "Predio rural"}
        </Text>
        <Text selectable style={{ fontFamily: fuente.textoMedio, fontSize: tl(14), color: color.textoSuave }}>Código catastral: {predio.codigo}</Text>
        {area ? <Text style={{ fontFamily: fuente.texto, fontSize: tl(14), color: color.textoSuave }}>Área: {area}</Text> : null}
        <Boton texto="Registrar visita en este predio" icono="mas" onPress={onRegistrar} />
        <Boton texto="Cerrar" variante="suave" onPress={onCerrar} />
        <Text style={{ fontFamily: fuente.texto, fontSize: tl(12), color: color.textoSuave }}>Predios: IGAC, Base Catastral Pública (CC BY-SA 4.0){INFO_PREDIOS.fecha ? ` · ${INFO_PREDIOS.fecha}` : ""}. Puede no reflejar cambios recientes.</Text>
      </View>
    </View>
  );
}

/** P-10: hoja que sube desde abajo con lo principal de la casa. */
function FichaRapida({ v, casa, resumen, pendiente, onCerrar, onDetalle, onVisita }: {
  v: V; casa: DatosCasa | null; resumen: ReturnType<typeof resumenCasa> | null; pendiente: boolean;
  onCerrar: () => void; onDetalle: () => void; onVisita: () => void;
}) {
  const sube = useRef(new Animated.Value(0)).current;
  const reducido = useMovimientoReducido();
  useEffect(() => {
    sube.setValue(0);
    Animated.timing(sube, { toValue: 1, duration: reducido ? 120 : 420, easing: curvaSuave, useNativeDriver: true }).start();
  }, [v.id, sube, reducido]);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la ficha" onPress={onCerrar} style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.velo, opacity: sube.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }) }]} />
      </Pressable>
      <Animated.View accessibilityViewIsModal style={[e.hoja, { opacity: sube, transform: [{ translateY: sube.interpolate({ inputRange: [0, 1], outputRange: [reducido ? 0 : 60, 0] }) }] }]}>
        <View style={e.asa} />
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
          <FotoCasa vivienda={casa?.vivienda ?? v} foto={resumen?.fotoFachada ?? null} estilo={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 18 }} />
          <View style={{ gap: 4 }}>
            <TituloMedio>{resumen?.titulo ?? String(v.direccion ?? "Vivienda")}</TituloMedio>
            {resumen?.lugar ? <Text style={e.apoyo}>{resumen.lugar}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {resumen && !resumen.soloMarcada ? <Semaforo nivel={resumen.calidad} /> : null}
            {/* 0025: la postura de la casa (el color del mapa) y, si sigue gris, qué pasó en la última visita */}
            {resumen ? <Insignia texto={resumen.claseTexto} tono={TONO_CLASE[resumen.clase]} icono={resumen.clase === "otro" || resumen.clase === "no_contactar" ? "candado" : undefined} /> : null}
            {resumen && resumen.clase === "marcada" && resumen.estadoClave !== "por_visitar" ? <Insignia texto={resumen.estado} tono="azul" /> : null}
            {resumen?.estadoClave === "requiere_seguimiento" ? <Insignia texto="Seguimiento" tono="naranja" /> : null}
            {pendiente ? <Insignia texto="Por enviar" tono="naranja" icono="nube" /> : null}
          </View>
          {resumen?.noContactar ? <Aviso tipo="error" icono="candado" texto="No volver: la familia pidió no ser contactada." /> : null}
          {resumen?.clase === "otro" ? <Aviso tipo="info" icono="candado" texto="Ya está comprometida con otro candidato. Priorice las casas en duda y las que faltan por visitar." /> : null}
          {resumen?.soloMarcada ? (
            <Aviso tipo="info" icono="pin" texto={`Casa marcada para visitar después.${resumen.referencia ? ` Referencia: ${resumen.referencia}.` : ""} Toque «Registrar la visita» cuando esté frente a ella.`} />
          ) : null}
          {resumen?.soloMarcada ? null : resumen ? (
            <View style={e.tresColumnas}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={e.apoyo}>Última visita</Text>
                <Text style={e.fuerte}>{resumen.ultimaVisita?.split(" · ")[0] ?? "Ninguna"}</Text>
                {resumen.ultimaVisita?.includes(" · ") ? <Text style={e.apoyo}>{resumen.ultimaVisita.split(" · ").slice(1).join(" · ")}</Text> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={e.apoyo}>Hogar</Text>
                <Text style={e.fuerte}>{resumen.totalPersonas ? `${resumen.totalPersonas} ${resumen.totalPersonas === 1 ? "persona" : "personas"}` : "Sin registrar"}</Text>
                {resumen.cabeza ? <Text style={e.apoyo} numberOfLines={2}>{resumen.cabeza}</Text> : null}
              </View>
            </View>
          ) : <Text style={e.apoyo}>Cargando la información de la casa…</Text>}
          {resumen?.necesidades.length ? (
            <View style={{ gap: 8 }}>
              <Text style={e.apoyo}>Necesidades</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {resumen.necesidades.map((n) => <Insignia key={n} texto={n} tono="turquesa" icono={iconoEje(n)} />)}
              </View>
            </View>
          ) : null}
          {resumen?.soloMarcada ? (
            <>
              <Boton texto="Registrar la visita" icono="mas" onPress={onVisita} />
              <Boton texto="Ver detalles" variante="contorno" onPress={onDetalle} />
            </>
          ) : (
            <>
              <Boton texto="Ver detalles" onPress={onDetalle} />
              {(casa?.vivienda.estado ?? v.estado) !== "no_contactar" ? <Boton texto="Nueva visita" variante="contorno" onPress={onVisita} /> : null}
            </>
          )}
          <Enlace centrado texto="Cómo llegar" onPress={() => Linking.openURL(`geo:${v.lat},${v.lng}?q=${v.lat},${v.lng}`)} />
        </ScrollView>
      </Animated.View>
    </>
  );
}

const flotante = { borderWidth: 1, borderColor: color.borde, backgroundColor: color.tarjeta, ...sombra.flotante };
const e = StyleSheet.create({
  arriba: { position: "absolute", top: 10, left: 14, right: 14, gap: 10 },
  buscador: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 16, borderRadius: radio.pastilla, ...flotante },
  buscadorTexto: { flex: 1, fontFamily: fuente.textoMedio, fontSize: tl(16), color: color.textoSuave },
  derecha: { position: "absolute", right: 14, top: 132, gap: 10 },
  botonMapa: { borderRadius: 16, ...flotante },
  leyenda: { position: "absolute", left: 14, right: 70, bottom: 104, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  leyendaItem: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 5, paddingHorizontal: 10, borderRadius: radio.pastilla, borderWidth: 1, borderColor: color.borde, backgroundColor: color.tarjeta },
  leyendaTexto: { fontFamily: fuente.tituloMedio, fontSize: tl(12), color: color.texto },
  hoja: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "82%", backgroundColor: color.tarjeta, borderTopLeftRadius: radio.barra, borderTopRightRadius: radio.barra,
    borderTopWidth: 1, borderColor: color.borde, paddingTop: 10, paddingHorizontal: espacio.xl, ...sombra.flotante },
  asa: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.bordeControl, alignSelf: "center", marginBottom: 14 },
  tresColumnas: { flexDirection: "row", gap: 16, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.borde },
  apoyo: { fontFamily: fuente.textoMedio, fontSize: tl(14), lineHeight: tl(20), color: color.textoSuave },
  fuerte: { fontFamily: fuente.textoFuerte, fontSize: tl(16), lineHeight: tl(24), color: color.texto },
});
