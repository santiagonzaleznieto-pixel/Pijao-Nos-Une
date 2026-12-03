// Pestaña «Cifras» (0023, diseño aprobado por el dueño el 28 de noviembre de 2026): estadísticas de todo lo que guarda la
// app, por temas, con filtros de periodo y lugar y un documento PDF para exportar. Tocar cualquier barra o cifra abre la
// lista de esas personas («Mujeres», «Discapacidad · Física», «Sin internet»…). El Director y el Administrador ven toda
// la campaña; cada colaborador, lo que él registró. Los datos sensibles, solo con O-02.
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { armarTemas, rangoPeriodo, type Cifra, type Destino, type Fila, type Tema } from "@/core/cifras";
import { useApp } from "@/servicios/contexto";
import { cargarCifras, exportarCifras, type FiltrosCifras } from "@/servicios/cifras";
import { Aviso, Boton, Cargando, Chip, Pantalla, Seccion, Vacio } from "@/ui/componentes";
import { Icono } from "@/ui/Icono";
import { color, fuente, radio, tl } from "@/ui/tema";

const INFO_PREDIOS = require("../../../assets/predios.json") as { predios?: number };   // eslint-disable-line @typescript-eslint/no-require-imports
type Periodo = "todo" | "mes" | "semana";
type Lugar = "todo" | "urbana" | "rural" | "fuera";
const PERIODOS: [Periodo, string][] = [["todo", "Todo el tiempo"], ["mes", "Este mes"], ["semana", "Esta semana"]];
const LUGARES: [Lugar, string][] = [["todo", "Todo Pijao"], ["urbana", "Casco urbano"], ["rural", "Zona rural"], ["fuera", "Fuera de Pijao"]];
const TONO: Record<Cifra["tono"], [string, string]> = {
  azul: [color.tinteAzul, color.textoAzul], turquesa: [color.tinteTurquesa, color.textoTurquesa], verde: [color.tinteVerde, color.textoVerde], naranja: [color.tinteNaranja, color.textoNaranja],
};

export default function Cifras() {
  const app = useApp();
  const router = useRouter();
  const [periodo, setPeriodo] = useState<Periodo>("todo");
  const [lugar, setLugar] = useState<Lugar>("todo");
  const [temaId, setTemaId] = useState("resumen");
  const [temas, setTemas] = useState<Tema[] | null>(null);
  const [alcance, setAlcance] = useState<"campana" | "propio">("propio");
  const [aviso, setAviso] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entorno = { almacen: app.almacen, conectado: app.conectado, practica: app.practica, usuarioId: app.usuarioId };
  const filtros: FiltrosCifras = { ...rangoPeriodo(periodo), ...(lugar !== "todo" ? { lugar } : {}) };
  const clave = JSON.stringify(filtros);

  // «Cargando…» solo al cambiar de periodo o de lugar. Cuando llegan datos nuevos se actualiza encima de lo que se ve
  // (antes la pantalla parpadeaba con cada sincronización). Una respuesta vieja que llega tarde no pisa a la nueva.
  const ultimaClave = useRef<string | null>(null);
  const pedido = useRef(0);
  const cargar = useCallback(async () => {
    if (ultimaClave.current !== clave) { ultimaClave.current = clave; setTemas(null); }
    const n = ++pedido.current;
    const r = await cargarCifras(entorno, JSON.parse(clave) as FiltrosCifras);
    if (n !== pedido.current) return;
    setAlcance(r.datos.alcance);
    setAviso(r.aviso ?? null);
    setTemas(armarTemas(r.datos, { predios: INFO_PREDIOS.predios }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, app.conectado, app.practica, app.almacen]);

  useEffect(() => { cargar(); }, [cargar, app.version]);

  function abrir(d: Destino) {
    router.push({ pathname: "/lista-personas", params: {
      titulo: d.titulo, ...(d.clase ? { clase: d.clase } : {}), ...(d.vclase ? { vclase: d.vclase } : {}), ...(d.puesto ? { puesto: d.puesto } : {}),
      ...(d.vereda ? { vereda: d.vereda } : {}), ...(filtros.fecha_desde ? { fecha_desde: filtros.fecha_desde } : {}),
      ...(filtros.lugar ? { lugar: filtros.lugar } : {}), ...(alcance === "propio" ? { mias: "1" } : {}),
    } });
  }

  async function exportar() {
    if (!temas) return;
    setError(null);
    setExportando(true);
    try {
      const ahora = new Date();
      await exportarCifras(entorno, temas, {
        generadoPor: app.perfil?.d.nombre ?? "Equipo de la campaña",
        fecha: `${ahora.getDate()}/${ahora.getMonth() + 1}/${ahora.getFullYear()}`,
        filtros: `${PERIODOS.find(([k]) => k === periodo)?.[1]} · ${LUGARES.find(([k]) => k === lugar)?.[1]}`,
        alcance: alcance === "campana" ? "Toda la campaña" : "Lo que usted registró",
      }, filtros);
    } catch (e) {
      setError(e instanceof Error && e.message ? `No se pudo crear el documento: ${e.message}` : "No se pudo crear el documento.");
    }
    setExportando(false);
  }

  const tema = temas?.find((t) => t.id === temaId) ?? temas?.[0];
  return (
    <Pantalla titulo="Estadísticas" subtitulo={alcance === "campana" ? "Toda la campaña" : "Lo que usted registró"}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {PERIODOS.map(([k, t]) => <Chip key={k} texto={t} activo={periodo === k} onPress={() => setPeriodo(k)} />)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {LUGARES.map(([k, t]) => <Chip key={k} texto={t} activo={lugar === k} onPress={() => setLugar(k)} />)}
      </View>
      <Boton texto="Exportar documento (PDF)" variante="contorno" icono="documento" cargando={exportando} onPress={exportar} />
      {error ? <Aviso tipo="error" texto={error} /> : null}
      {aviso ? <Aviso tipo="alerta" icono="sinsenal" texto={aviso} /> : null}

      {temas === null ? <Cargando lista texto="Contando…" /> : !tema ? (
        <Vacio icono="barras" titulo="Todavía no hay cifras" texto="Cuando el equipo registre visitas y personas, aquí aparecen sus estadísticas." />
      ) : (
        <>
          <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {temas.map((t) => <Chip key={t.id} texto={t.titulo} activo={tema.id === t.id} onPress={() => setTemaId(t.id)} />)}
          </View>
          {tema.cifras.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {tema.cifras.map((c) => <TarjetaCifra key={c.etiqueta} c={c} alTocar={c.destino ? () => abrir(c.destino!) : undefined} />)}
            </View>
          ) : null}
          {tema.semanas?.length ? <Semanas semanas={tema.semanas} /> : null}
          {tema.secciones.map((s) => (
            <Seccion key={s.titulo} titulo={s.titulo}>
              {s.sensible ? <Text style={e.nota}>Dato sensible: cada consulta queda registrada.</Text> : null}
              {s.filas.map((f) => <FilaBarra key={`${s.titulo}-${f.etiqueta}`} f={f} alTocar={f.destino ? () => abrir(f.destino!) : undefined} />)}
              {s.nota ? <Text style={e.nota}>{s.nota}</Text> : null}
            </Seccion>
          ))}
          {!tema.secciones.length && !tema.cifras.length ? <Vacio icono="barras" titulo="Sin datos en este tema" texto="Pruebe con otro periodo o lugar." /> : null}
          <Text style={[e.nota, { textAlign: "center" }]}>Toque una barra para ver la lista de esas personas.</Text>
        </>
      )}
    </Pantalla>
  );
}

function TarjetaCifra({ c, alTocar }: { c: Cifra; alTocar?: () => void }) {
  const [fondo, tinta] = TONO[c.tono];
  const contenido = (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fuente.textoFuerte, fontSize: tl(14), color: tinta }}>{c.etiqueta}</Text>
      <Text style={{ fontFamily: fuente.titulo, fontSize: tl(30), color: tinta }}>{c.valor}</Text>
      {c.nota ? <Text style={{ fontFamily: fuente.textoMedio, fontSize: tl(13), color: tinta }}>{c.nota}</Text> : null}
    </View>
  );
  const estilo = { flexBasis: "46%" as const, flexGrow: 1, backgroundColor: fondo, borderRadius: radio.l, padding: 14, minHeight: 48 };
  return alTocar ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${c.etiqueta}: ${c.valor}. Ver la lista`} onPress={alTocar}
      style={({ pressed }) => [estilo, { opacity: pressed ? 0.7 : 1 }]}>{contenido}</Pressable>
  ) : <View style={estilo}>{contenido}</View>;
}

function FilaBarra({ f, alTocar }: { f: Fila; alTocar?: () => void }) {
  const contenido = (
    <View style={{ gap: 6, paddingVertical: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <Text style={{ flex: 1, fontFamily: fuente.textoMedio, fontSize: tl(15), color: color.texto }}>{f.etiqueta}</Text>
        <Text style={{ fontFamily: fuente.textoFuerte, fontSize: tl(14), color: color.texto }}>{f.texto}</Text>
        {alTocar ? <Icono nombre="derecha" tam={16} color={color.textoSuave} /> : null}
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: color.superficiePanel }}>
        <View style={{ height: 10, borderRadius: 5, backgroundColor: color.grafico1, width: f.ancho as `${number}%` }} />
      </View>
    </View>
  );
  return alTocar ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${f.etiqueta}: ${f.texto}. Ver la lista de esas personas`} onPress={alTocar}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, minHeight: 48 })}>{contenido}</Pressable>
  ) : contenido;
}

function Semanas({ semanas }: { semanas: { etiqueta: string; n: number }[] }) {
  const max = Math.max(1, ...semanas.map((s) => s.n));
  return (
    <Seccion titulo="Visitas por semana">
      <View accessible accessibilityLabel={`Visitas por semana: ${semanas.map((s) => `${s.etiqueta}, ${s.n}`).join("; ")}`}
        style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, height: 140, paddingTop: 8 }}>
        {semanas.map((s) => (
          <View key={s.etiqueta} style={{ flex: 1, alignItems: "center", gap: 4 }}>
            <Text style={{ fontFamily: fuente.textoFuerte, fontSize: tl(12), color: color.texto }}>{s.n}</Text>
            <View style={{ width: "70%", height: Math.max(3, Math.round((90 * s.n) / max)), borderRadius: 4, backgroundColor: color.grafico1 }} />
            <Text numberOfLines={1} style={{ fontFamily: fuente.texto, fontSize: tl(11), color: color.textoSuave }}>{s.etiqueta}</Text>
          </View>
        ))}
      </View>
    </Seccion>
  );
}

const e = { nota: { fontFamily: fuente.texto, fontSize: tl(13), lineHeight: tl(18), color: color.textoSuave } } as const;
