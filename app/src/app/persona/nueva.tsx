// Persona que vive fuera de Pijao (0022, decisión 23.1-15 del dueño): los pijaenses que viven en otra ciudad y votan en
// Pijao se registran sin casa, así que no salen en el mapa; quedan solo en la pestaña «Personas», con su propia
// clasificación («Dónde vive · Fuera de Pijao»). La autorización es verbal (por ejemplo, en una llamada) o con firma.
// Se guarda sin señal (cola cifrada) y se envía apenas haya conexión.
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { opciones } from "@/core/catalogos";
import { autorizacionVigente, canalesAtencion, textoPara, TEXTO_SENSIBLE, TEXTO_SENSIBLES, VERSION_TEXTO_LOCAL, type Metodo, type TextoVigente } from "@/core/consentimiento";
import { tieneSensibles } from "@/core/envio";
import { nuevoId } from "@/core/ids";
import { esquemaServidor } from "@/core/personas";
import type { PersonaBorrador } from "@/core/visita";
import { useApp } from "@/servicios/contexto";
import { registrarPersonaFuera } from "@/servicios/personas";
import { Aviso, Boton, Cargando, Casilla, Fila, Opciones, Pantalla, Seccion, Texto, Vacio } from "@/ui/componentes";
import { Firma } from "@/ui/Firma";
import { FormularioPersona } from "@/ui/FormularioPersona";

export default function PersonaFuera() {
  const app = useApp();
  const router = useRouter();
  const [persona, setPersona] = useState<PersonaBorrador>(() => ({ id: nuevoId(), vota_en_pijao: "si" }));
  const [paso, setPaso] = useState<"datos" | "autorizacion">("datos");
  const [listo, setListo] = useState<boolean | null>(null);
  const [textoAut, setTextoAut] = useState<TextoVigente>({ version: VERSION_TEXTO_LOCAL, contenido: null });
  const [canales, setCanales] = useState({ correo: "", whatsapp: "" });
  const [aut, setAut] = useState({ metodo: null as Metodo | null, datos: false, contacto: false, simpatia: false, sensibles: false, firma: null as unknown });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    (async () => {
      const config = await app.almacen.listar("configuracion");
      setCanales(canalesAtencion(config));
      setTextoAut(autorizacionVigente(await app.almacen.listar("textos_legales")));
      setListo(esquemaServidor(config) >= 22);
    })();
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  if (listo === null) return <Cargando />;
  if (!listo) {
    return (
      <Pantalla titulo="Persona fuera de Pijao">
        <Vacio icono="nube" titulo="Se activa al actualizar el servidor"
          texto="Para registrar a quien vive fuera de Pijao hace falta la migración 0022 en el servidor. Cuando el Director la autorice, esta pantalla queda lista." />
      </Pantalla>
    );
  }

  if (paso === "datos") {
    return (
      <FormularioPersona inicial={persona} fuera etiqueta="Fuera de Pijao" textoGuardar="Siguiente" alCancelar={() => router.back()}
        alGuardar={(p) => { setPersona(p); setPaso("autorizacion"); }} />
    );
  }

  const poner = (k: string, v: unknown) => setPersona((x) => ({ ...x, [k]: v }));

  async function guardar() {
    setError(null);
    if (!aut.metodo) return setError("Elija cómo autoriza la persona.");
    if (!aut.datos) return setError("Sin la autorización de datos personales no se puede registrar a la persona.");
    if (aut.metodo === "firma_pantalla" && !aut.firma) return setError("Recoja la firma en pantalla.");
    if (persona.interes_info && !aut.contacto) return setError("Quiere recibir información: marque la autorización (b) o quite «Quiere recibir información».");
    setGuardando(true);
    try {
      await registrarPersonaFuera({ almacen: app.almacen, conectado: app.conectado, practica: app.practica, usuarioId: app.usuarioId }, persona,
        { metodo: aut.metodo, datos: aut.datos, contacto: aut.contacto, simpatia: aut.simpatia, sensibles: aut.sensibles, firma: aut.firma },
        textoAut.version);
      app.avisarCambio();
      app.sincronizar();
      router.back();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se pudo guardar. Inténtelo de nuevo.");
      setGuardando(false);
    }
  }

  const conSimpatia = Boolean(persona.simpatia && persona.simpatia !== "no_registrado");
  return (
    <Pantalla etiqueta="Fuera de Pijao" titulo="Datos sensibles y autorización"
      pie={<>{error ? <Aviso tipo="error" texto={error} /> : null}<Fila>
        <Boton texto="Atrás" variante="suave" onPress={() => setPaso("datos")} estilo={{ flex: 1 }} />
        <Boton texto="Guardar persona" icono="check" cargando={guardando} onPress={guardar} estilo={{ flex: 1 }} />
      </Fila></>}>
      <Seccion titulo="Datos sensibles (opcionales)">
        <Aviso tipo="alerta" texto="Registre lo que la persona dijo, no lo que usted supone. No está obligada a responder." />
        <Opciones etiqueta="Simpatía (solo si la expresó por iniciativa propia)" opciones={opciones("C-09")} valor={(persona.simpatia as string) ?? "no_registrado"}
          onCambio={(v) => poner("simpatia", v)} />
        <Opciones etiqueta="¿Tiene alguna discapacidad?" opciones={opciones("C-22")} valor={(persona.discapacidad as string) ?? null} onCambio={(v) => poner("discapacidad", v)} />
        <Opciones etiqueta="¿Es víctima del conflicto armado?" opciones={opciones("C-23")} valor={(persona.victima_conflicto as string) ?? null} onCambio={(v) => poner("victima_conflicto", v)} />
        <Opciones etiqueta="Pertenencia étnica" opciones={opciones("C-24")} valor={(persona.etnia as string) ?? null} onCambio={(v) => poner("etnia", v)} />
      </Seccion>
      <Seccion titulo="Léale este texto a la persona"><Texto>{textoPara(app.perfil?.d.nombre ?? "", canales.correo, canales.whatsapp, textoAut.contenido ?? undefined)}</Texto></Seccion>
      <Casilla texto="(a) Guardar sus datos personales" valor={aut.datos} onCambio={(v) => setAut({ ...aut, datos: v })} />
      {persona.interes_info ? <Casilla texto="(b) Recibir información de la campaña por el canal elegido" valor={aut.contacto} onCambio={(v) => setAut({ ...aut, contacto: v })} /> : null}
      {conSimpatia ? <Casilla texto="(c) [SENSIBLE] Registrar la simpatía" detalle={TEXTO_SENSIBLE} valor={aut.simpatia} onCambio={(v) => setAut({ ...aut, simpatia: v })} /> : null}
      {tieneSensibles(persona) ? (
        <Casilla texto="(d) [SENSIBLE] Registrar discapacidad, víctima del conflicto o pertenencia étnica" detalle={TEXTO_SENSIBLES}
          valor={aut.sensibles} onCambio={(v) => setAut({ ...aut, sensibles: v })} />
      ) : null}
      <Opciones etiqueta="¿Cómo autoriza?" opciones={[["verbal", "Verbal (en persona o por llamada)"], ["firma_pantalla", "Firma en pantalla"]]}
        valor={aut.metodo} onCambio={(v) => setAut({ ...aut, metodo: v as Metodo })} />
      {aut.metodo === "firma_pantalla" ? <Firma alCambiar={(t) => setAut((a) => ({ ...a, firma: t }))} /> : null}
      {!app.conectado ? <Aviso tipo="info" icono="nube" texto="Sin señal: se guarda cifrada en el teléfono y se envía apenas haya conexión." /> : null}
    </Pantalla>
  );
}
