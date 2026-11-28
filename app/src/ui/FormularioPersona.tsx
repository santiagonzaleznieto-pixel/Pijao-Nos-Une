// Formulario de una persona: lo usan la visita (paso Personas) y el registro de quien vive fuera de Pijao (0022).
// Las validaciones son las mismas del servidor (R-16 mayor de edad, R-17 cédula, teléfono y correo).
import { useState } from "react";
import { opciones } from "@/core/catalogos";
import { normalizarTelefono, validarCedula, validarCorreo, validarFechaNacimiento, validarNombre } from "@/core/validadores";
import type { PersonaBorrador } from "@/core/visita";
import { Aviso, Boton, Campo, Casilla, Etiqueta, Fila, Opciones, Pantalla } from "@/ui/componentes";
import { SelectorCumpleanos, SelectorFechaNacimiento } from "@/ui/SelectorFecha";

const SI_NO: [string, string][] = [["si", "Sí"], ["no", "No"], ["no_sabe", "No sabe"]];
const SEXO: [string, string][] = [["mujer", "Mujer"], ["hombre", "Hombre"], ["prefiere_no_decir", "Prefiere no decir"]];

export function FormularioPersona({ inicial, alGuardar, alCancelar, sostenEnHogar = false, fuera = false, etiqueta = "Nueva visita", textoGuardar = "Guardar persona" }: {
  inicial: PersonaBorrador; alGuardar: (p: PersonaBorrador) => void; alCancelar: () => void; sostenEnHogar?: boolean;
  /** Vive fuera de Pijao: pide la ciudad y no pregunta los años en Pijao ni el sostén del hogar. */
  fuera?: boolean; etiqueta?: string; textoGuardar?: string;
}) {
  const [p, setP] = useState<PersonaBorrador>({ tipo_documento: "CC", ...inicial });
  const [error, setError] = useState<string | null>(null);
  const poner = (k: string) => (v: unknown) => setP({ ...p, [k]: v });
  const txt = (k: string) => String(p[k] ?? "");

  function guardar() {
    const n1 = validarNombre(p.primer_nombre, "El primer nombre"); if (!n1.ok) return setError(n1.mensaje);
    const a1 = validarNombre(p.primer_apellido, "El primer apellido"); if (!a1.ok) return setError(a1.mensaje);
    if (fuera) {
      const ciudad = txt("vive_en_otra_ciudad").trim();
      if (!ciudad) return setError("Escriba la ciudad o el municipio donde vive.");
      if (ciudad.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase() === "pijao") return setError("Si vive en Pijao, regístrela en la visita a su casa.");
    }
    if (p.cedula) { const c = validarCedula(p.cedula); if (!c.ok) return setError(c.mensaje); }
    if (p.fecha_nacimiento) { const f = validarFechaNacimiento(p.fecha_nacimiento); if (!f.ok) return setError(f.mensaje); }
    else if (!p.mayor_edad_confirmada) return setError("Confirme que la persona es mayor de 18 años (R-16).");
    if (p.telefono && !normalizarTelefono(p.telefono)) return setError("El teléfono no parece válido.");
    if (p.correo) { const c = validarCorreo(p.correo); if (!c.ok) return setError(c.mensaje); }
    const canales = ((p.canales_preferidos as string[] | undefined) ?? []).filter((c) => c !== "ninguno");
    if (p.interes_info && !canales.length) return setError("Elija al menos un canal para recibir información.");
    alGuardar({ ...p, telefono: p.telefono ? normalizarTelefono(p.telefono) : null,
      ...(fuera ? { vive_en_otra_ciudad: txt("vive_en_otra_ciudad").trim().replace(/\s+/g, " "), anios_en_pijao: null, es_sosten: false } : {}) });
  }

  return (
    <Pantalla etiqueta={etiqueta} titulo="Persona" pie={<>{error ? <Aviso tipo="error" texto={error} /> : null}<Fila><Boton texto="Cancelar" variante="suave" onPress={alCancelar} estilo={{ flex: 1 }} /><Boton texto={textoGuardar} onPress={guardar} estilo={{ flex: 1 }} /></Fila></>}>
      <Etiqueta>Nombre</Etiqueta>
      <Campo etiqueta="Primer nombre" value={txt("primer_nombre")} onChangeText={poner("primer_nombre")} />
      <Campo etiqueta="Segundo nombre" value={txt("segundo_nombre")} onChangeText={poner("segundo_nombre")} />
      <Campo etiqueta="Primer apellido" value={txt("primer_apellido")} onChangeText={poner("primer_apellido")} />
      <Campo etiqueta="Segundo apellido" value={txt("segundo_apellido")} onChangeText={poner("segundo_apellido")} />
      <Campo etiqueta="Cómo le gusta que le llamen" value={txt("apodo")} onChangeText={poner("apodo")} />
      {fuera ? (
        <>
          <Etiqueta>Dónde vive</Etiqueta>
          <Campo etiqueta="Ciudad o municipio donde vive" value={txt("vive_en_otra_ciudad")} onChangeText={poner("vive_en_otra_ciudad")}
            autoCapitalize="words" maxLength={80} ayuda="No tiene casa en Pijao: queda solo en Personas, no en el mapa." />
        </>
      ) : null}
      <Etiqueta>Documento y edad</Etiqueta>
      <Opciones etiqueta="Tipo de documento" opciones={[["CC", "Cédula de ciudadanía"], ["CE", "Cédula de extranjería de residente"]]} valor={txt("tipo_documento")} onCambio={poner("tipo_documento")} />
      <Campo etiqueta="Número de documento (solo con su autorización)" value={txt("cedula")} onChangeText={poner("cedula")} keyboardType="number-pad" />
      <SelectorFechaNacimiento etiqueta="Fecha de nacimiento" valor={p.fecha_nacimiento as string | undefined}
        onCambio={(iso, partes) => setP((x) => ({ ...x, fecha_nacimiento: iso,
          // El cumpleaños sale de la fecha de nacimiento si todavía no se ha escogido.
          cumple_mes: x.cumple_mes ?? (iso ? partes.mes : null), cumple_dia: x.cumple_dia ?? (iso ? partes.dia : null) }))} />
      <SelectorCumpleanos etiqueta="Fecha de cumpleaños" mes={p.cumple_mes as number | null | undefined} dia={p.cumple_dia as number | null | undefined}
        onCambio={(m, d) => setP((x) => ({ ...x, cumple_mes: m, cumple_dia: d }))} />
      {!p.fecha_nacimiento ? <Casilla texto="Confirmo que es mayor de 18 años" valor={Boolean(p.mayor_edad_confirmada)} onCambio={poner("mayor_edad_confirmada")} /> : null}
      <Opciones etiqueta="Sexo" opciones={SEXO} valor={txt("sexo")} onCambio={poner("sexo")} />
      <Opciones etiqueta="Ocupación" opciones={opciones("C-07")} valor={txt("ocupacion")} onCambio={poner("ocupacion")} />
      <Etiqueta>Contacto</Etiqueta>
      <Campo etiqueta="Teléfono" value={txt("telefono")} onChangeText={poner("telefono")} keyboardType="phone-pad" />
      <Casilla texto="El teléfono es WhatsApp" valor={Boolean(p.telefono_es_whatsapp)} onCambio={poner("telefono_es_whatsapp")} />
      <Campo etiqueta="Correo" value={txt("correo")} onChangeText={poner("correo")} autoCapitalize="none" keyboardType="email-address" />
      <Etiqueta>Participación</Etiqueta>
      <Opciones etiqueta="¿Vota en Pijao?" opciones={SI_NO} valor={txt("vota_en_pijao")} onCambio={poner("vota_en_pijao")} />
      {!fuera ? (
        <>
          <Opciones etiqueta="Años viviendo en Pijao" opciones={[["menos_1", "Menos de 1"], ["1_5", "1 a 5"], ["5_mas", "Más de 5"]]} valor={txt("anios_en_pijao")} onCambio={poner("anios_en_pijao")} />
          {p.vota_en_pijao === "si" && p.anios_en_pijao === "menos_1" ? <Aviso tipo="alerta" texto="La inscripción de cédula solo corresponde donde la persona vive realmente (14.8). La app nunca promueve inscripciones." /> : null}
        </>
      ) : p.vota_en_pijao === "si" ? (
        <Aviso tipo="info" texto="Si vota en Pijao, después puede guardar su puesto y su mesa desde su ficha («Dónde vota»)." />
      ) : null}
      <Casilla texto="Quiere recibir información" valor={Boolean(p.interes_info)} onCambio={poner("interes_info")} />
      {p.interes_info ? <Opciones etiqueta="¿Por dónde quiere recibirla? (puede elegir varios)" multiple opciones={opciones("C-10").filter(([k]) => k !== "ninguno")}
        valor={(p.canales_preferidos as string[] | undefined) ?? (p.canal_preferido ? [String(p.canal_preferido)] : [])}
        onCambio={(v) => setP((x) => ({ ...x, canales_preferidos: v as string[], canal_preferido: (v as string[])[0] ?? null }))} /> : null}
      <Campo etiqueta="Mejor horario para contactarle" value={txt("mejor_horario")} onChangeText={poner("mejor_horario")} />
      <Opciones etiqueta="¿Quiere ser voluntario o voluntaria?" opciones={[["si", "Sí"], ["no", "No"], ["tal_vez", "Tal vez"]]} valor={txt("voluntario")} onCambio={poner("voluntario")} />
      {!fuera ? <Casilla texto="Podría ser anfitrión de una reunión en su casa" valor={Boolean(p.anfitrion)} onCambio={poner("anfitrion")} /> : null}
      <Opciones etiqueta="Temas de interés" multiple opciones={opciones("C-08")} valor={(p.temas_interes as string[]) ?? []} onCambio={poner("temas_interes")} />
      {!fuera && (!sostenEnHogar || p.es_sosten) ? <Casilla texto="Es el principal sostén del hogar" valor={Boolean(p.es_sosten)} onCambio={poner("es_sosten")} /> : null}
    </Pantalla>
  );
}
