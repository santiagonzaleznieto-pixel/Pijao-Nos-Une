// Agregar o corregir los datos sensibles de una persona ya registrada (0022): simpatía, discapacidad, víctima del
// conflicto y pertenencia étnica. Siempre con la autorización de la persona en ese momento (verbal o con firma). Quien
// tiene O-02 (o es Director o Administrador) ve lo que ya está guardado; los demás pueden registrar, pero no leer.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { opciones } from "@/core/catalogos";
import { autorizacionVigente, evidenciaPara, nuevoConsentimiento, TEXTO_SENSIBLE, TEXTO_SENSIBLES, VERSION_TEXTO_LOCAL, type Consentimiento, type Metodo, type TextoVigente } from "@/core/consentimiento";
import type { PersonaLista } from "@/core/personas";
import { useApp } from "@/servicios/contexto";
import { guardarSensibles, obtenerPersona, verSensibles } from "@/servicios/personas";
import { Aviso, Boton, Cargando, Casilla, Opciones, Pantalla, Seccion, SinPermiso, Vacio } from "@/ui/componentes";
import { Firma } from "@/ui/Firma";

/** Opción para dejar un dato como estaba (cuando no se puede ver lo guardado). */
const IGUAL = "__igual__";

export default function DatosSensibles() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const app = useApp();
  const router = useRouter();
  const [p, setP] = useState<PersonaLista | null | undefined>(undefined);
  const [zona, setZona] = useState<string | null>(null);
  const [vista, setVista] = useState(false);
  const [v, setV] = useState({ simpatia: IGUAL, discapacidad: IGUAL, victima_conflicto: IGUAL, etnia: IGUAL });
  const [aut, setAut] = useState({ metodo: null as Metodo | null, simpatia: false, sensibles: false, firma: null as unknown });
  const [textoAut, setTextoAut] = useState<TextoVigente>({ version: VERSION_TEXTO_LOCAL, contenido: null });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const entorno = { almacen: app.almacen, conectado: app.conectado, practica: app.practica, usuarioId: app.usuarioId };

  useEffect(() => {
    let vivo = true;
    (async () => {
      setTextoAut(autorizacionVigente(await app.almacen.listar("textos_legales")));
      const x = await obtenerPersona(entorno, id);
      let z: string | null = null;
      if (x?.vivienda_id) z = ((await app.almacen.obtener("viviendas", String(x.vivienda_id)))?.zona_id as string) ?? null;
      if (!vivo) return;
      setZona(z);
      setP(x);
      // Quien puede ver los datos sensibles parte de lo guardado; los demás, de «Dejar como está».
      if (x && (app.perfil?.tiene("O-02", z) ?? false) && app.conectado && !app.practica) {
        try {
          const s = await verSensibles(entorno, id);
          if (!vivo) return;
          setV({ simpatia: s.simpatia ?? "no_registrado", discapacidad: s.discapacidad ?? "", victima_conflicto: s.victima_conflicto ?? "", etnia: s.etnia ?? "" });
          setVista(true);
        } catch { /* sin permiso o sin señal: se registra sin ver lo anterior */ }
      }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (p === undefined) return <Cargando texto="Cargando…" />;
  if (!p) return <Pantalla><Vacio icono="persona" titulo="Persona no disponible" texto="Vuelva a la lista e inténtelo de nuevo." /></Pantalla>;
  const puedeEditar = (app.perfil?.esStaff ?? false) || p.propia || (app.perfil?.tiene("O-06", zona) ?? false);
  if (!puedeEditar) return <Pantalla><SinPermiso texto="Los datos sensibles los registra quien registró a la persona o el Director." /></Pantalla>;

  const igual = vista ? [] : [[IGUAL, "Dejar como está"] as const];
  const cambiaSimpatia = v.simpatia !== IGUAL;
  const sensibles: Record<string, string | null> = {};
  for (const k of ["discapacidad", "victima_conflicto", "etnia"] as const) if (v[k] !== IGUAL) sensibles[k] = v[k] || null;
  const cambiaSensibles = Object.keys(sensibles).length > 0;
  const nuevaSimpatia = cambiaSimpatia && v.simpatia !== "no_registrado";
  const nuevosSensibles = Object.values(sensibles).some(Boolean);

  async function guardar() {
    setError(null);
    if (!cambiaSimpatia && !cambiaSensibles) return setError("No hay cambios para guardar.");
    if ((nuevaSimpatia && !aut.simpatia) || (nuevosSensibles && !aut.sensibles)) return setError("Marque la autorización de la persona para lo que va a registrar.");
    if ((nuevaSimpatia || nuevosSensibles) && !aut.metodo) return setError("Elija cómo autoriza la persona.");
    if (aut.metodo === "firma_pantalla" && !aut.firma) return setError("Recoja la firma en pantalla.");
    const cons: Consentimiento[] = [];
    if (aut.metodo) {
      const base = { versionTexto: textoAut.version, personaId: id, evidencia: evidenciaPara(aut.metodo, { firma: aut.firma }) };
      if (nuevaSimpatia) cons.push(nuevoConsentimiento("dato_sensible_simpatia", aut.metodo, base));
      if (nuevosSensibles) cons.push(nuevoConsentimiento("datos_sensibles", aut.metodo, base));
    }
    setGuardando(true);
    try {
      await guardarSensibles(entorno, id, { ...(cambiaSimpatia ? { simpatia: v.simpatia } : {}), ...(cambiaSensibles ? { sensibles } : {}) }, cons);
      app.sincronizar();
      router.back();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se pudo guardar. Inténtelo de nuevo.");
      setGuardando(false);
    }
  }

  return (
    <Pantalla titulo="Datos sensibles" subtitulo={p.nombre} pie={<>{error ? <Aviso tipo="error" texto={error} /> : null}<Boton texto="Guardar" icono="check" cargando={guardando} onPress={guardar} /></>}>
      <Aviso tipo="alerta" texto="Registre solo lo que la persona dijo y autorizó. No está obligada a responder. Se guardan cifrados y solo los ve la dirección de la campaña." />
      {!vista ? <Aviso tipo="info" icono="candado" texto="Por privacidad no se muestra lo que ya está guardado. Lo que deje en «Dejar como está» no cambia." /> : null}
      <Seccion titulo="Datos">
        <Opciones etiqueta="Simpatía (solo si la expresó por iniciativa propia)" opciones={[...igual, ...opciones("C-09")]} valor={v.simpatia} onCambio={(x) => setV({ ...v, simpatia: String(x) })} />
        <Opciones etiqueta="¿Tiene alguna discapacidad?" opciones={[...igual, ...opciones("C-22")]} valor={v.discapacidad || null} onCambio={(x) => setV({ ...v, discapacidad: String(x) })} />
        <Opciones etiqueta="¿Es víctima del conflicto armado?" opciones={[...igual, ...opciones("C-23")]} valor={v.victima_conflicto || null} onCambio={(x) => setV({ ...v, victima_conflicto: String(x) })} />
        <Opciones etiqueta="Pertenencia étnica" opciones={[...igual, ...opciones("C-24")]} valor={v.etnia || null} onCambio={(x) => setV({ ...v, etnia: String(x) })} />
      </Seccion>
      {nuevaSimpatia || nuevosSensibles ? (
        <Seccion titulo="Autorización de la persona">
          {nuevaSimpatia ? <Casilla texto="[SENSIBLE] Autoriza registrar su simpatía" detalle={TEXTO_SENSIBLE} valor={aut.simpatia} onCambio={(x) => setAut({ ...aut, simpatia: x })} /> : null}
          {nuevosSensibles ? <Casilla texto="[SENSIBLE] Autoriza registrar discapacidad, víctima del conflicto o pertenencia étnica" detalle={TEXTO_SENSIBLES} valor={aut.sensibles} onCambio={(x) => setAut({ ...aut, sensibles: x })} /> : null}
          <Opciones etiqueta="¿Cómo autoriza?" opciones={[["verbal", "Verbal (en persona o por llamada)"], ["firma_pantalla", "Firma en pantalla"]]}
            valor={aut.metodo} onCambio={(x) => setAut({ ...aut, metodo: x as Metodo })} />
          {aut.metodo === "firma_pantalla" ? <Firma alCambiar={(t) => setAut((a) => ({ ...a, firma: t }))} /> : null}
        </Seccion>
      ) : null}
      {!app.conectado ? <Aviso tipo="info" icono="nube" texto="Sin señal: se guarda cifrado en el teléfono y se envía apenas haya conexión." /> : null}
    </Pantalla>
  );
}
