// Lista de personas de una cifra (0023): lo que se abre al tocar una barra de la pestaña «Cifras» («Mujeres»,
// «Discapacidad · Física», «Sin internet», «Votan en [puesto]»…). Usa los mismos filtros que el servidor contó, así que
// muestra exactamente esas personas. Cada una lleva a su ficha.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { lugarPersona, textoDondeVota, type FiltrosPersonas, type PersonaLista } from "@/core/personas";
import { useApp } from "@/servicios/contexto";
import { listarPersonas, POR_PAGINA } from "@/servicios/personas";
import { Aviso, Avatar, Boton, Cargando, ItemLista, Pantalla, Vacio } from "@/ui/componentes";

export default function ListaPersonas() {
  const q = useLocalSearchParams<{ titulo?: string; clase?: string; vclase?: string; puesto?: string; vereda?: string; lugar?: string; fecha_desde?: string; mias?: string }>();
  const app = useApp();
  const router = useRouter();
  const [filas, setFilas] = useState<PersonaLista[] | null>(null);
  const [total, setTotal] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const entorno = { almacen: app.almacen, conectado: app.conectado, practica: app.practica, usuarioId: app.usuarioId };
  const filtros: FiltrosPersonas = {
    clase: q.clase || undefined, vclase: q.vclase || undefined, puesto: q.puesto || undefined, vereda: q.vereda || undefined,
    lugar: (q.lugar as FiltrosPersonas["lugar"]) || undefined, fecha_desde: q.fecha_desde || undefined, mias: q.mias === "1" || undefined,
  };

  async function cargar(desde: number) {
    setCargando(true);
    const r = await listarPersonas(entorno, filtros, desde);
    setFilas((prev) => (desde === 0 ? r.filas : [...(prev ?? []), ...r.filas]));
    setTotal(r.total);
    setAviso(r.aviso ?? (r.local && filtros.vclase ? "Esta lista necesita señal: se arma con los datos de las viviendas en el servidor." : null));
    setCargando(false);
  }

  useEffect(() => { cargar(0); }, [app.conectado, app.version]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Pantalla titulo={q.titulo || "Personas"} subtitulo={filas === null ? undefined : `${total.toLocaleString("es-CO")} ${total === 1 ? "persona" : "personas"}`}>
      {aviso ? <Aviso tipo="alerta" icono="sinsenal" texto={aviso} /> : null}
      {filas === null ? <Cargando lista texto="Cargando la lista…" /> : !filas.length ? (
        <Vacio icono="personas" titulo="Nadie en esta lista" texto="Pruebe con otro periodo o lugar en la pestaña Cifras." />
      ) : filas.map((p, i) => (
        <ItemLista key={p.id} titulo={p.nombre || "Persona"} ultimo={i === filas.length - 1}
          detalle={[lugarPersona(p), p.completo || p.local ? textoDondeVota(p) : null].filter(Boolean).join("\n")}
          izquierda={<Avatar nombre={p.nombre} tam={42} tono={p.estado === "no_contactar" ? "rojo" : "azul"} />}
          onPress={() => router.push(`/persona/${p.id}`)} />
      ))}
      {filas && filas.length < total ? (
        <Boton texto={`Ver más (${(total - filas.length).toLocaleString("es-CO")} más)`} variante="contorno" cargando={cargando}
          onPress={() => cargar(filas.length)} />
      ) : null}
      {filas && filas.length >= POR_PAGINA && filas.length >= total ? <Aviso tipo="info" texto="Esas son todas." /> : null}
    </Pantalla>
  );
}
