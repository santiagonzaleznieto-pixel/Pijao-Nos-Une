// Mapa con el avance del trabajo (bloque 1.13): las viviendas por estado sobre el mapa de Pijao (OpenStreetMap ·
// Protomaps, el mismo recorte de la app, servido desde el propio sitio: sin claves ni cobros). Solo puntos y estados;
// nunca nombres ni datos de las personas visitadas.
// 0024: también el equipo en jornada (un punto por persona, se actualiza cada 30 segundos), con su ficha, su recorrido de
// hoy y la lista de todos debajo del mapa. Solo lo ven el Director y el Administrador (el panel es solo para ellos).
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSourceSpecification, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import urlTrabajador from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Protocol } from "pmtiles";
import { useEffect, useMemo, useRef, useState } from "react";
import { claseCasa, COLOR_CLASE, contarClases, ICONO_CLASE, ORDEN_CLASES, TEXTO_CLASE } from "@nucleo/postura";
import { detalleMiembro, estadoMiembro, haceTexto, ordenarEquipo, TEXTO_ALERTA, TEXTO_ESTADO, tieneUbicacion, type EstadoMiembro, type MiembroTerreno } from "@nucleo/terreno";
import type { PuntoMapa, PuntoRecorrido } from "../datos/tipos";
import { Aviso, Chip, Encabezado, Estado, useCarga, usePanel } from "../ui";
import { FichaRapida } from "./Vivienda";

maplibregl.setWorkerUrl(urlTrabajador);
let protocoloListo = false;

// 0025: el color de cada casa es su postura (los mismos íconos y colores de la app: @nucleo/postura y public/mapa/iconos).
const CENTRO: [number, number] = [-75.7045, 4.3335];

function estilo(conMapaBase: boolean, conPredios = false, conNumeros = false): StyleSpecification {
  const base: StyleSpecification = { version: 8, sources: {}, layers: [{ id: "fondo", type: "background", paint: { "background-color": "#F5F3EF" } }] };
  if (!conMapaBase) return base;
  const url = new URL("./mapa/pijao.pmtiles", location.href).href;
  base.sources.pijao = { type: "vector", url: `pmtiles://${url}`, attribution: "© OpenStreetMap" };
  const capa = (id: string, capaFuente: string, tipo: "fill" | "line", paint: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    ({ id, type: tipo, source: "pijao", "source-layer": capaFuente, paint, ...extra }) as StyleSpecification["layers"][number];
  base.layers.push(
    capa("tierra", "earth", "fill", { "fill-color": "#EFEAE0" }),
    capa("vegetacion", "landcover", "fill", { "fill-color": "#CFE3B4", "fill-opacity": 0.6 }),
    capa("agua", "water", "fill", { "fill-color": "#A9CBE8" }),
    capa("edificios", "buildings", "fill", { "fill-color": "#D9D2C5" }, { minzoom: 14 }),
    capa("vias", "roads", "line", { "line-color": "#FFFFFF", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 17, 5] }),
    capa("limites", "boundaries", "line", { "line-color": "#8A7FA8", "line-dasharray": [2, 2], "line-width": 1 }),
  );
  if (conPredios) {
    // Predios del IGAC (Base Catastral Pública del Quindío, CC BY-SA 4.0): lotes urbanos y fincas desde el zoom 14.
    base.sources.predios = { type: "vector", url: `pmtiles://${new URL("./mapa/predios.pmtiles", location.href).href}`, attribution: "Predios: IGAC (CC BY-SA 4.0)" };
    base.layers.push(
      { id: "predios-relleno", type: "fill", source: "predios", "source-layer": "predios", minzoom: 14, paint: { "fill-color": "#FFFFFF", "fill-opacity": 0.01 } },
      { id: "predios-borde", type: "line", source: "predios", "source-layer": "predios", minzoom: 14,
        paint: { "line-color": "#6E7F64", "line-opacity": 0.7, "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.4, 18, 1.4] } },
    );
    if (conNumeros) {
      // Número de cada predio (rurales desde el zoom 14, urbanos desde el 16), con letras servidas por el propio sitio.
      base.glyphs = `${location.origin}${location.pathname.replace(/[^/]*$/, "")}mapa/letras/{fontstack}/{range}.pbf`;
      base.layers.push({
        id: "predios-numero", type: "symbol", source: "predios", "source-layer": "numeros", minzoom: 14,
        layout: {
          "text-field": ["step", ["zoom"], ["case", ["==", ["get", "zona"], "rural"], ["get", "numero"], ""], 16, ["get", "numero"]],
          "text-font": ["Letra"], "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10, 18, 14], "text-padding": 1,
        },
        paint: { "text-color": "#3F4D38", "text-halo-color": "#F5F3EF", "text-halo-width": 1.4 },
      } as StyleSpecification["layers"][number]);
    }
  }
  return base;
}

export default function Mapa() {
  const { fuente } = usePanel();
  const datos = useCarga(async () => {
    // El archivo del mapa base lo genera GitHub Actions al publicar; en desarrollo puede no estar.
    const hayBase = await fetch("./mapa/pijao.pmtiles", { method: "HEAD" }).then((r) => r.ok && Number(r.headers.get("content-length") ?? 1) > 1000, () => false);
    const info = hayBase ? await fetch("./mapa/predios.json").then((r) => (r.ok ? r.json() : null), () => null) : null;
    const hayPredios = info?.disponible === true;
    const hayNumeros = hayPredios && info?.numeros === true;
    return { puntos: await fuente.puntosMapa(), hayBase, hayPredios, hayNumeros };
  }, [fuente]);
  return (
    <>
      <Encabezado titulo="Mapa del avance y del equipo" />
      <Estado carga={datos}>{(d) => <VistaMapa puntos={d.puntos} hayBase={d.hayBase} hayPredios={d.hayPredios} hayNumeros={d.hayNumeros} />}</Estado>
    </>
  );
}

// Equipo en jornada (0024): color de cada persona según cómo está (los mismos de la app).
const COLOR_MIEMBRO: Record<EstadoMiembro, string> = { sos: "#B42318", alerta: "#F39A1E", sin_ubicacion: "#8A8A8A", desactualizado: "#8A8A8A", al_dia: "#122B52" };
const NIVEL_MIEMBRO: Record<EstadoMiembro, "ok" | "alerta" | "critico" | "neutro"> = { sos: "critico", alerta: "alerta", sin_ubicacion: "neutro", desactualizado: "neutro", al_dia: "ok" };
const horaCorta = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });
type Coleccion = Exclude<GeoJSONSourceSpecification["data"], string>;
const VACIO: Coleccion = { type: "FeatureCollection", features: [] };

function geoEquipo(lista: MiembroTerreno[], elegido: string | null): Coleccion {
  return {
    type: "FeatureCollection",
    features: lista.filter(tieneUbicacion).map((m) => {
      const est = estadoMiembro(m);
      return { type: "Feature", properties: { id: m.jornada_id, color: COLOR_MIEMBRO[est], urgente: est === "sos" || est === "alerta", elegido: m.jornada_id === elegido },
        geometry: { type: "Point", coordinates: [m.lng as number, m.lat as number] } };
    }),
  };
}

function VistaMapa({ puntos, hayBase, hayPredios, hayNumeros }: { puntos: PuntoMapa[]; hayBase: boolean; hayPredios: boolean; hayNumeros: boolean }) {
  const { fuente } = usePanel();
  const caja = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<maplibregl.Map | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  // 0024: equipo en jornada (solo la dirección usa el panel). Se actualiza cada 30 segundos.
  const [verEquipo, setVerEquipo] = useState(true);
  const [equipo, setEquipo] = useState<MiembroTerreno[]>([]);
  const [equipoError, setEquipoError] = useState<string | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [recorrido, setRecorrido] = useState<{ jornada: string; puntos: PuntoRecorrido[] } | null>(null);
  const conteo = useMemo(() => contarClases(puntos), [puntos]);
  const visitadas = puntos.length - conteo.marcada;

  useEffect(() => {
    if (!verEquipo) return;
    let vivo = true;
    const cargar = () => fuente.equipoEnTerreno().then((l) => { if (vivo) { setEquipo(ordenarEquipo(l)); setEquipoError(null); } },
      (e: unknown) => { if (vivo) setEquipoError(e instanceof Error ? e.message : "No se pudo cargar al equipo en jornada."); });
    cargar();
    const t = window.setInterval(cargar, 30_000);
    return () => { vivo = false; window.clearInterval(t); };
  }, [fuente, verEquipo]);

  const datosEquipo = useMemo(() => geoEquipo(verEquipo ? equipo : [], elegido), [verEquipo, equipo, elegido]);
  const datosRecorrido = useMemo<Coleccion>(() => (recorrido && recorrido.puntos.length > 1 ? {
    type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: recorrido.puntos.map((p) => [p.lng, p.lat]) } }],
  } : VACIO), [recorrido]);
  const ultimos = useRef({ equipo: datosEquipo, recorrido: datosRecorrido });
  ultimos.current = { equipo: datosEquipo, recorrido: datosRecorrido };

  useEffect(() => {
    if (!caja.current) return;
    if (hayBase && !protocoloListo) {
      maplibregl.addProtocol("pmtiles", new Protocol().tile);
      protocoloListo = true;
    }
    let mapa: maplibregl.Map;
    try {
      mapa = new maplibregl.Map({ container: caja.current, style: estilo(hayBase, hayPredios, hayNumeros), center: CENTRO, zoom: 14, maxZoom: 18, attributionControl: { compact: true } });
    } catch {
      setError("Este navegador no puede dibujar el mapa (necesita WebGL). Pruebe con Chrome, Edge o Firefox actualizados.");
      return;
    }
    mapaRef.current = mapa;
    mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    mapa.on("load", () => {
      mapa.addSource("viviendas", {
        type: "geojson",
        data: { type: "FeatureCollection", features: puntos.map((p) => {
          const clase = claseCasa(p);
          return { type: "Feature", properties: { id: p.id, clase, color: COLOR_CLASE[clase], icono: ICONO_CLASE[clase] }, geometry: { type: "Point", coordinates: [p.lng, p.lat] } };
        }) },
      });
      mapa.addLayer({
        id: "viviendas", type: "circle", source: "viviendas",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 2.5, 17, 7],
          "circle-color": ["get", "color"] as unknown as string,
          "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 1,
        },
      });
      // De cerca, los mismos íconos de la app (casita verde, amarilla con «?», gris y candado rojo). Si alguno no carga,
      // se quedan los puntos de color en todos los acercamientos.
      void Promise.all(ORDEN_CLASES.map(async (c) => {
        const n = ICONO_CLASE[c];
        const r = await mapa.loadImage(new URL(`./mapa/iconos/${n}.png`, location.href).href);
        if (!mapa.hasImage(n)) mapa.addImage(n, r.data, { pixelRatio: 3 });
      })).then(() => {
        if (mapaRef.current !== mapa) return;
        mapa.addLayer({ id: "viviendas-icono", type: "symbol", source: "viviendas", minzoom: 15,
          layout: { "icon-image": ["get", "icono"], "icon-allow-overlap": true, "icon-size": ["interpolate", ["linear"], ["zoom"], 15, 0.7, 18, 1] } as never }, "recorrido");
        mapa.setLayerZoomRange("viviendas", 0, 15);
        mapa.on("click", "viviendas-icono", (e) => {
          if (mapa.queryRenderedFeatures(e.point, { layers: ["equipo-punto"] }).length) return;
          const id = e.features?.[0]?.properties?.id;
          if (id) { setElegido(null); setSel(String(id)); }
        });
        mapa.on("mouseenter", "viviendas-icono", () => { mapa.getCanvas().style.cursor = "pointer"; });
        mapa.on("mouseleave", "viviendas-icono", () => { mapa.getCanvas().style.cursor = ""; });
      }, () => undefined);
      // 0024: recorrido de la persona elegida y el equipo en jornada encima de las casas.
      mapa.addSource("recorrido", { type: "geojson", data: ultimos.current.recorrido });
      mapa.addLayer({ id: "recorrido", type: "line", source: "recorrido", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#1AA0C8", "line-width": 4, "line-opacity": 0.9 } });
      mapa.addSource("equipo", { type: "geojson", data: ultimos.current.equipo });
      mapa.addLayer({ id: "equipo-halo", type: "circle", source: "equipo",
        paint: { "circle-color": ["get", "color"], "circle-opacity": 0.22, "circle-radius": ["case", ["get", "urgente"], 26, ["get", "elegido"], 22, 17] } as never });
      mapa.addLayer({ id: "equipo-punto", type: "circle", source: "equipo",
        paint: { "circle-color": ["get", "color"], "circle-radius": 9, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 3 } as never });
      mapa.on("click", "equipo-punto", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) { setSel(null); setElegido(String(id)); }
      });
      // P-10: clic en una casa → ficha rápida con foto, cabeza de familia, personas y última visita.
      mapa.on("click", "viviendas", (e) => {
        if (mapa.queryRenderedFeatures(e.point, { layers: ["equipo-punto"] }).length) return;
        const id = e.features?.[0]?.properties?.id;
        if (id) { setElegido(null); setSel(String(id)); }
      });
      if (hayPredios) {
        // Clic en un predio vacío (sin casa encima): muestra su código catastral, urbano o rural y su área.
        mapa.on("click", "predios-relleno", (e) => {
          if (mapa.queryRenderedFeatures(e.point, { layers: ["viviendas", "equipo-punto", ...(mapa.getLayer("viviendas-icono") ? ["viviendas-icono"] : [])] }).length) return;
          const p = e.features?.[0]?.properties as Record<string, unknown> | undefined;
          if (!p?.codigo) return;
          const area = typeof p.area_m2 === "number" ? (p.area_m2 >= 10000 ? `${(p.area_m2 / 10000).toFixed(1)} ha` : `${p.area_m2} m²`) : "";
          new maplibregl.Popup({ closeButton: true }).setLngLat(e.lngLat)
            .setText(`${p.numero ? `Predio n.º ${String(p.numero)} · ` : ""}${p.zona === "urbano" ? `Lote urbano${p.manzana ? ` (manzana ${String(p.manzana)})` : ""}` : "Predio rural"} · código ${String(p.codigo)}${area ? ` · ${area}` : ""}`).addTo(mapa);
        });
      }
      for (const capa of ["viviendas", "equipo-punto"]) {
        mapa.on("mouseenter", capa, () => { mapa.getCanvas().style.cursor = "pointer"; });
        mapa.on("mouseleave", capa, () => { mapa.getCanvas().style.cursor = ""; });
      }
      if (puntos.length) {
        const b = new maplibregl.LngLatBounds();
        puntos.forEach((p) => b.extend([p.lng, p.lat]));
        mapa.fitBounds(b, { padding: 40, maxZoom: 16, duration: 0 });
      }
    });
    return () => { mapaRef.current = null; mapa.remove(); };
  }, [puntos, hayBase, hayPredios, hayNumeros]);

  // Datos nuevos del equipo y del recorrido sin volver a dibujar el mapa.
  useEffect(() => { (mapaRef.current?.getSource("equipo") as maplibregl.GeoJSONSource | undefined)?.setData(datosEquipo); }, [datosEquipo]);
  useEffect(() => { (mapaRef.current?.getSource("recorrido") as maplibregl.GeoJSONSource | undefined)?.setData(datosRecorrido); }, [datosRecorrido]);

  const miembro = equipo.find((m) => m.jornada_id === elegido) ?? null;

  function irA(m: MiembroTerreno) {
    setSel(null);
    setElegido(m.jornada_id);
    if (tieneUbicacion(m)) mapaRef.current?.flyTo({ center: [m.lng, m.lat], zoom: 16, duration: 700 });
    caja.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function verRecorrido(m: MiembroTerreno) {
    if (recorrido?.jornada === m.jornada_id) { setRecorrido(null); return; }
    try {
      const pts = await fuente.recorridoJornada(m.jornada_id);
      if (!pts.length) { setEquipoError("Todavía no hay recorrido de esta jornada."); return; }
      setRecorrido({ jornada: m.jornada_id, puntos: pts });
      setElegido(m.jornada_id);
      if (pts.length > 1) {
        const b = new maplibregl.LngLatBounds();
        pts.forEach((p) => b.extend([p.lng, p.lat]));
        mapaRef.current?.fitBounds(b, { padding: 60, maxZoom: 17, duration: 700 });
      }
    } catch (e) {
      setEquipoError(e instanceof Error ? e.message : "No se pudo cargar el recorrido.");
    }
  }

  return (
    <>
      <div className="cuadricula" style={{ marginBottom: 12 }}>
        <div className="tarjeta"><div className="suave">Viviendas conocidas</div><div className="cifra">{puntos.length}</div>
          <div className="suave pequeno">{puntos.length ? Math.round((100 * visitadas) / puntos.length) : 0} % ya visitadas</div></div>
        <div className="tarjeta"><div className="suave">Apoyan</div><div className="cifra" style={{ color: COLOR_CLASE.apoya }}>{conteo.apoya}</div>
          <div className="suave pequeno">{conteo.duda} en duda · {conteo.otro} con otro candidato</div></div>
        <div className="tarjeta"><div className="suave">Falta visitar</div><div className="cifra">{conteo.marcada}</div>
          <div className="suave pequeno">marcadas o sin conversación</div></div>
        <div className="tarjeta"><div className="suave">Equipo en jornada ahora</div><div className="cifra">{equipo.length}</div>
          <div className="suave pequeno">{equipo.filter((m) => estadoMiembro(m) === "sos" || estadoMiembro(m) === "alerta").length} con alerta</div></div>
      </div>
      {!hayBase && <Aviso tipo="alerta">El mapa base de Pijao se agrega al publicar el sitio. Por ahora solo se ven los puntos.</Aviso>}
      <label className="acciones" style={{ gap: 8, marginBottom: 8 }}>
        <input type="checkbox" checked={verEquipo} onChange={(e) => { setVerEquipo(e.target.checked); if (!e.target.checked) { setElegido(null); setRecorrido(null); } }} />
        Ver al equipo en jornada (solo lo ven el Director y el Administrador)
      </label>
      {error ? <Aviso tipo="error">{error}</Aviso> : (
        <div className="mapa-envoltura">
          <div ref={caja} className="mapa" role="region" aria-label="Mapa de viviendas por estado y del equipo en jornada. Haga clic en una casa o en una persona para ver su ficha." />
          {sel && <FichaRapida key={sel} id={sel} cerrar={() => setSel(null)} />}
          {miembro && !sel && <FichaMiembro m={miembro} conRecorrido={recorrido?.jornada === miembro.jornada_id} verRecorrido={() => void verRecorrido(miembro)}
            cerrar={() => { setElegido(null); setRecorrido(null); }} />}
        </div>
      )}
      <p className="suave pequeno">Haga clic en una casa para ver lo que se recogió de ella, o en un punto azul para ver a esa persona del equipo.</p>
      <div className="leyenda" aria-label="Leyenda">
        {ORDEN_CLASES.filter((k) => conteo[k]).map((k) => (
          <span key={k} title={TEXTO_CLASE[k].detalle}><i style={{ background: COLOR_CLASE[k] }} />{TEXTO_CLASE[k].titulo}: {conteo[k]}</span>
        ))}
        {verEquipo && <>
          <span><i style={{ background: COLOR_MIEMBRO.al_dia }} />Persona en jornada</span>
          <span><i style={{ background: COLOR_MIEMBRO.alerta }} />Con alerta</span>
          <span><i style={{ background: COLOR_MIEMBRO.sos }} />SOS</span>
          <span><i style={{ background: COLOR_MIEMBRO.desactualizado }} />Ubicación de hace más de 15 min</span>
        </>}
      </div>
      {verEquipo && (
        <div className="tarjeta" style={{ marginTop: 12 }}>
          <h2 style={{ marginTop: 0 }}>Equipo en jornada ahora</h2>
          {equipoError && <Aviso tipo="alerta">{equipoError}</Aviso>}
          {!equipo.length ? <p className="suave">Nadie tiene la jornada abierta en este momento.</p> : (
            <div className="tabla-envoltura">
              <table>
                <thead><tr><th>Persona</th><th>Cómo está</th><th>Última ubicación</th><th>Jornada</th><th></th></tr></thead>
                <tbody>
                  {equipo.map((m) => {
                    const est = estadoMiembro(m);
                    return (
                      <tr key={m.jornada_id} aria-selected={m.jornada_id === elegido}>
                        <td><strong>{m.nombre}</strong>{m.celular ? <div><a href={`tel:${m.celular}`}>{m.celular}</a></div> : null}</td>
                        <td><Chip nivel={NIVEL_MIEMBRO[est]}>{TEXTO_ESTADO[est]}</Chip>
                          {(m.alertas ?? []).map((t) => <div key={t} className="pequeno">{TEXTO_ALERTA[t]?.titulo}</div>)}</td>
                        <td>{tieneUbicacion(m) ? haceTexto(m.visto_en) : <span className="suave">Sin ubicación todavía</span>}</td>
                        <td className="pequeno">{detalleMiembro(m, horaCorta)}</td>
                        <td>
                          <div className="acciones">
                            {tieneUbicacion(m) && <button type="button" className="boton secundario chico" onClick={() => irA(m)}>Ver en el mapa</button>}
                            <button type="button" className="boton secundario chico" onClick={() => void verRecorrido(m)}>{recorrido?.jornada === m.jornada_id ? "Ocultar recorrido" : "Recorrido"}</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** 0024: ficha de una persona del equipo en jornada, sobre el mapa. */
function FichaMiembro({ m, conRecorrido, verRecorrido, cerrar }: { m: MiembroTerreno; conRecorrido: boolean; verRecorrido: () => void; cerrar: () => void }) {
  const est = estadoMiembro(m);
  return (
    <div className="tarjeta ficha-rapida" role="dialog" aria-label={`Ficha de ${m.nombre}`}>
      <button type="button" className="cerrar-ficha" aria-label="Cerrar" onClick={cerrar}>×</button>
      <h2 style={{ marginTop: 0 }}>{m.nombre}</h2>
      <p style={{ margin: "8px 0" }}><Chip nivel={NIVEL_MIEMBRO[est]}>{TEXTO_ESTADO[est]}</Chip> {tieneUbicacion(m) ? `Visto ${haceTexto(m.visto_en)}${m.precision_m ? ` · ±${Math.round(m.precision_m)} m` : ""}` : "Sin ubicación todavía"}</p>
      <p className="pequeno">{detalleMiembro(m, horaCorta)}</p>
      {m.sos && <Aviso tipo="error">Pidió ayuda con el botón SOS. Llámelo ya.</Aviso>}
      {(m.alertas ?? []).map((t) => <Aviso key={t} tipo="alerta">{TEXTO_ALERTA[t]?.titulo}: {TEXTO_ALERTA[t]?.detalle}</Aviso>)}
      <dl className="dato">
        <dt>Celular</dt><dd>{m.celular ? <a href={`tel:${m.celular}`}>{m.celular}</a> : "—"}</dd>
        {m.emergencia_celular ? <><dt>Contacto de emergencia</dt><dd>{m.emergencia ?? ""} <a href={`tel:${m.emergencia_celular}`}>{m.emergencia_celular}</a></dd></> : null}
      </dl>
      <div className="acciones" style={{ marginTop: 10 }}>
        <button type="button" className="boton secundario chico" onClick={verRecorrido}>{conRecorrido ? "Ocultar el recorrido" : "Ver el recorrido de hoy"}</button>
        {tieneUbicacion(m) && <a className="boton secundario chico" href={`https://www.openstreetmap.org/directions?to=${m.lat}%2C${m.lng}`} target="_blank" rel="noreferrer">Cómo llegar</a>}
      </div>
    </div>
  );
}
