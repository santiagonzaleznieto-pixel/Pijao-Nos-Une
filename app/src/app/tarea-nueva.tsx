// Asignar una tarea a una persona del equipo desde la app (pedido del dueño, 4 de diciembre de 2026): el Director, el
// Administrador o quien tenga O-09. Funciona sin señal (la lista del equipo es la última guardada). A la persona le
// aparece en «Tareas» en su próxima sincronización.
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { opciones } from "@/core/catalogos";
import { diaColombia, leerDia, type DiaEvento } from "@/core/eventos";
import { crearTarea, equipoParaTareas, type PersonaEquipo } from "@/servicios/comunicaciones";
import { cliente, useApp } from "@/servicios/contexto";
import { Aviso, Boton, Campo, Cargando, Opciones, Pantalla, SinPermiso, Vacio } from "@/ui/componentes";

const ROL: Record<string, string> = { admin: "Administrador", director: "Director", colaborador: "Colaborador" };
const dos = (n: number) => String(n).padStart(2, "0");

export default function TareaNueva() {
  const app = useApp();
  const router = useRouter();
  const [equipo, setEquipo] = useState<PersonaEquipo[] | null>(null);
  const [persona, setPersona] = useState<string | null>(null);
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipo, setTipo] = useState("visitar");
  const [prioridad, setPrioridad] = useState<"normal" | "alta">("normal");
  const [cuando, setCuando] = useState<"sin" | "hoy" | "manana" | "otro">("sin");
  const [otroDia, setOtroDia] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState<string | null>(null);
  const puede = Boolean(app.perfil?.tiene("O-09"));

  useEffect(() => {
    if (!puede) return;
    equipoParaTareas(cliente, app.almacen, app.conectado).then(setEquipo).catch(() => setEquipo([]));
  }, [puede, app.almacen, app.conectado]);

  if (!puede) return <Pantalla><SinPermiso texto="Asignar tareas es del Director, el Administrador o quien tenga el permiso O-09." /></Pantalla>;
  if (!equipo) return <Pantalla><Cargando texto="Cargando el equipo…" /></Pantalla>;

  const dia: DiaEvento | null = cuando === "hoy" ? diaColombia(0) : cuando === "manana" ? diaColombia(1) : cuando === "otro" ? leerDia(otroDia) : null;

  async function guardar() {
    if (!persona) { setError("Elija a quién le asigna la tarea."); return; }
    if (titulo.trim().length < 3) { setError("Escriba qué hay que hacer."); return; }
    if (cuando === "otro" && !dia) { setError("Escriba la fecha límite como día/mes/año."); return; }
    if (!app.usuarioId) return;
    setGuardando(true);
    setError(null);
    try {
      await crearTarea(app.almacen, app.usuarioId, { titulo, descripcion, tipo, prioridad, asignado_a: persona,
        fecha_limite: dia ? `${dia.anio}-${dos(dia.mes)}-${dos(dia.dia)}T23:59:00-05:00` : null });
      app.avisarCambio();
      app.sincronizar();
      setListo(equipo?.find((p) => p.id === persona)?.nombre ?? "la persona");
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message}`);
    } finally { setGuardando(false); }
  }

  if (listo) {
    return (
      <Pantalla pie={<>
        <Boton texto="Asignar otra tarea" icono="mas" onPress={() => { setListo(null); setTitulo(""); setDescripcion(""); setPersona(null); }} />
        <Boton texto="Volver a Tareas" variante="suave" onPress={() => router.back()} />
      </>}>
        <Vacio icono="check" tono="verde" titulo="Tarea asignada"
          texto={`${listo} la verá en «Tareas» ${app.conectado ? "en su próxima sincronización" : "cuando este teléfono tenga señal y el suyo sincronice"}.`} />
      </Pantalla>
    );
  }

  return (
    <Pantalla titulo="Asignar tarea" pie={<>
      {error ? <Aviso tipo="error" texto={error} /> : null}
      <Boton texto="Asignar tarea" icono="tareas" onPress={guardar} cargando={guardando} />
    </>}>
      {!equipo.length ? (
        <Aviso tipo="alerta" texto={app.conectado ? "No se pudo leer la lista del equipo. Solo la ven el Director, el Administrador o quien tenga el permiso O-08." : "Sin señal y sin una lista guardada del equipo. Ábrala con señal una vez."} />
      ) : (
        <Opciones etiqueta="¿A quién?" lista opciones={equipo.map((p) => [p.id, `${p.nombre} · ${ROL[p.rol] ?? p.rol}`] as [string, string])}
          valor={persona} onCambio={(v) => setPersona(String(v))} />
      )}
      <Campo etiqueta="Qué hay que hacer" value={titulo} onChangeText={setTitulo} placeholder="Ej.: Visitar las casas marcadas de La Mina" />
      <Campo etiqueta="Detalles (opcional)" value={descripcion} onChangeText={setDescripcion} multiline />
      <Opciones etiqueta="Tipo de tarea" opciones={opciones("C-13")} valor={tipo} onCambio={(v) => setTipo(String(v))} />
      <Opciones etiqueta="Prioridad" opciones={[["normal", "Normal"], ["alta", "Alta"]]} valor={prioridad} onCambio={(v) => setPrioridad(v as "normal" | "alta")} />
      <Opciones etiqueta="Fecha límite" opciones={[["sin", "Sin fecha"], ["hoy", "Hoy"], ["manana", "Mañana"], ["otro", "Otro día"]]} valor={cuando}
        onCambio={(v) => setCuando(v as "sin" | "hoy" | "manana" | "otro")} />
      {cuando === "otro" ? <Campo etiqueta="Fecha límite (día/mes/año)" value={otroDia} onChangeText={setOtroDia} placeholder="20/12/2026" keyboardType="numbers-and-punctuation"
        error={otroDia.length >= 8 && !dia ? "Esa fecha no existe. Escríbala como día/mes/año." : null} /> : null}
    </Pantalla>
  );
}
