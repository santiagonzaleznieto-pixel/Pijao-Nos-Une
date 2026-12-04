// P-18 Tareas (10.3) con el diseño de la Fase 2: ver las asignadas, marcarlas hechas con nota o reportar un bloqueo.
// 4 de diciembre de 2026: la dirección (u O-09) también asigna tareas desde aquí y ve cómo van las que asignó.
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { etiqueta } from "@/core/catalogos";
import { encolarAccion } from "@/servicios/campo";
import { useApp } from "@/servicios/contexto";
import { Boton, Campo, Chip, Ficha, Fila, ItemLista, Pantalla, Vacio, Cargando, type Tono } from "@/ui/componentes";
import type { NombreIcono } from "@/ui/Icono";
import { espacio } from "@/ui/tema";
import { diaBogota, fechaConDia } from "@/core/formato";

type F = Record<string, any>;
const hoyClave = () => diaBogota();

function plazo(t: F): { texto: string; tono: Tono; icono: NombreIcono } {
  if (t.estado === "hecha") return { texto: "Hecha", tono: "verde", icono: "check" };
  if (t.estado === "bloqueada") return { texto: "Bloqueada", tono: "rojo", icono: "alerta" };
  if (!t.fecha_limite) return { texto: "Sin fecha", tono: "azul", icono: "tareas" };
  const f = diaBogota(t.fecha_limite);
  if (f < hoyClave()) return { texto: `Venció el ${fechaConDia(t.fecha_limite)}`, tono: "rojo", icono: "reloj" };
  if (f === hoyClave()) return { texto: "Vence hoy", tono: "naranja", icono: "reloj" };
  return { texto: `Vence el ${fechaConDia(t.fecha_limite)}`, tono: "azul", icono: "calendario" };
}

export default function Tareas() {
  const app = useApp();
  const router = useRouter();
  const [tareas, setTareas] = useState<F[] | null>(null);
  const [asignadas, setAsignadas] = useState<F[]>([]);
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [nota, setNota] = useState<Record<string, string>>({});
  const [filtro, setFiltro] = useState<"mias" | "vencidas" | "hechas" | "asignadas">("mias");
  const asigna = Boolean(app.perfil?.tiene("O-09")) && !app.practica;
  const [abierta, setAbierta] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const todas = (await app.almacen.listar("tareas")) as F[];
      const t = todas.filter((x) => x.asignado_a === app.usuarioId || app.practica);
      setTareas(t.sort((a, b) => String(a.fecha_limite ?? "9").localeCompare(String(b.fecha_limite ?? "9"))));
      // Las que esta persona asignó a otros (para ver si ya las hicieron).
      setAsignadas(todas.filter((x) => x.creado_por === app.usuarioId && x.asignado_a !== app.usuarioId)
        .sort((a, b) => String(b.creado_en ?? "").localeCompare(String(a.creado_en ?? ""))));
      const eq = (await app.almacen.getMeta<{ id: string; nombre: string }[]>("equipo_para_tareas")) ?? [];
      setNombres(Object.fromEntries(eq.map((p) => [p.id, p.nombre])));
    })();
  }, [app.almacen, app.usuarioId, app.version, app.practica]);

  async function cambiar(t: F, estado: string) {
    if (!app.usuarioId) return;
    await encolarAccion(app.almacen, app.usuarioId, "tarea_estado", { id: t.id, estado, nota: nota[t.id] ?? null });
    await app.almacen.guardar("tareas", { ...t, estado, id: t.id }, true);
    setAbierta(null);
    app.avisarCambio();
    app.sincronizar();
  }

  if (!tareas) return <Pantalla titulo="Tareas"><Cargando lista texto="Cargando sus tareas…" /></Pantalla>;
  const abiertas = tareas.filter((t) => ["pendiente", "en_curso", "bloqueada"].includes(t.estado));
  const vencidas = abiertas.filter((t) => t.fecha_limite && diaBogota(t.fecha_limite) < hoyClave());
  const hechas = tareas.filter((t) => t.estado === "hecha");
  const lista = filtro === "mias" ? abiertas : filtro === "vencidas" ? vencidas : filtro === "hechas" ? hechas : asignadas;

  return (
    <Pantalla titulo="Tareas" pie={asigna ? <Boton texto="Asignar tarea" icono="mas" onPress={() => router.push("/tarea-nueva")} /> : undefined}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip texto={`Mías · ${abiertas.length}`} activo={filtro === "mias"} onPress={() => setFiltro("mias")} />
        <Chip texto={`Vencidas · ${vencidas.length}`} activo={filtro === "vencidas"} onPress={() => setFiltro("vencidas")} />
        <Chip texto={`Hechas · ${hechas.length}`} activo={filtro === "hechas"} onPress={() => setFiltro("hechas")} />
        {asigna ? <Chip texto={`Asignadas por mí · ${asignadas.length}`} activo={filtro === "asignadas"} onPress={() => setFiltro("asignadas")} /> : null}
      </ScrollView>
      {!lista.length ? (
        <Vacio icono="tareas" titulo={filtro === "asignadas" ? "Todavía no ha asignado tareas" : filtro === "hechas" ? "Todavía no hay tareas hechas" : filtro === "vencidas" ? "Ninguna tarea vencida" : "No tiene tareas pendientes"}
          texto={filtro === "asignadas" ? "Toque «Asignar tarea» para darle una a alguien del equipo." : filtro === "mias" ? "Cuando el Director le asigne una, aparece aquí. Funciona sin señal." : undefined} tono={filtro === "vencidas" ? "verde" : "gris"} />
      ) : null}
      <View>
        {lista.map((t, i) => {
          const p = plazo(t);
          const abiertaEsta = abierta === t.id;
          return (
            <View key={t.id}>
              <ItemLista titulo={t.titulo} detalle={`${filtro === "asignadas" ? `Para ${nombres[t.asignado_a] ?? "una persona del equipo"} · ` : ""}${p.texto} · ${etiqueta("C-13", t.tipo)}${t.prioridad && t.prioridad !== "normal" ? ` · prioridad ${t.prioridad}` : ""}${filtro === "asignadas" && t.nota_cierre ? ` · nota: ${t.nota_cierre}` : ""}`}
                izquierda={<Ficha icono={p.icono} tono={p.tono} />} ultimo={i === lista.length - 1 && !abiertaEsta}
                onPress={t.estado === "hecha" || filtro === "asignadas" ? undefined : () => setAbierta(abiertaEsta ? null : t.id)} />
              {abiertaEsta ? (
                <View style={{ gap: espacio.m, paddingVertical: espacio.m, paddingLeft: 56 }}>
                  {t.descripcion ? <ItemLista titulo="Qué hay que hacer" detalle={t.descripcion} ultimo /> : null}
                  <Campo etiqueta="Nota (opcional)" value={nota[t.id] ?? ""} onChangeText={(v) => setNota({ ...nota, [t.id]: v })} multiline />
                  <Fila>
                    <Boton texto="Marcar hecha" icono="check" onPress={() => cambiar(t, "hecha")} estilo={{ flexGrow: 1 }} />
                    <Boton texto="Reportar bloqueo" variante="contorno" onPress={() => cambiar(t, "bloqueada")} estilo={{ flexGrow: 1 }} />
                  </Fila>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Pantalla>
  );
}
