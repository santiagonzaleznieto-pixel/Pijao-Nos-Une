// Estadísticas (0023, pestaña «Cifras»): convierte lo que entrega el servidor (rpc_estadisticas) en temas, cifras y filas
// de barras, para la pantalla y para el documento PDF. Cada fila sabe a qué lista de personas lleva al tocarla (pedido del
// dueño: «al hundirle Mujeres, que aparezcan las mujeres»). Los datos sensibles con menos de 5 personas no se cuentan
// uno a uno. Aquí no hay pantallas (se prueba en __tests__/cifras.test.ts).
import { etiqueta, opciones, type CodigoCatalogo } from "./catalogos";
import { etiquetaClase, GRUPOS } from "./clasificaciones";
import { PROPOSITOS } from "./consentimiento";
import { POSTURAS_CIFRAS } from "./postura";

type Mapa = Record<string, number>;

export interface Estadisticas {
  alcance: "campana" | "propio";
  sensibles: boolean;
  personas: number;
  clases: Mapa;
  viviendas: number;
  viviendas_con_predio?: number;
  vclases?: Mapa;
  hogares?: {
    total: number; personas: number; menores: Mapa; jefatura_femenina: number; con_mascotas: number; familiares_fuera: number;
    votantes_pijao: number; votantes_otro: number; votantes_no_sabe: number; primeros_votantes: number; sosten_ocupacion: Mapa; sosten_laboral: Mapa;
  };
  votacion?: { puestos: { puesto: string; personas: number; mesas: { mesa: string; personas: number }[] }[]; por_vereda: { vereda: string; personas: number; vota_si: number; con_puesto: number }[] };
  necesidades?: { total: number; desea_respuesta: number; tema: Mapa; alcance: Mapa; prioridad: Mapa; estado: Mapa; por_mes: { mes: string; n: number }[]; por_vereda: { vereda: string; n: number; tema: string | null }[] };
  visitas?: { total: number; con_conversacion: number; volantes: number; semanas: { desde: string; n: number }[]; resultado: Mapa; calidad: Mapa; horario: Mapa; por_vereda: Mapa };
  seguimientos?: { pendientes: number; vencidos: number };
  autorizaciones?: { proposito: Mapa; metodo: Mapa };
  equipo?: {
    activos_semana: number; colaboradores: { nombre: string; visitas: number; conversaciones: number; completas: number }[];
    jornadas: { nombre: string; jornadas: number; horas: number }[]; verificaciones: Mapa; alertas: Mapa; fusiones: number; sos: number;
    incidentes: Mapa; tareas: Mapa; eventos: number;
  } | null;
  /** Armadas con lo guardado en el teléfono (sin señal): solo personas y viviendas. */
  local?: boolean;
}

/** A qué lista de personas lleva una cifra o una barra. */
export interface Destino { titulo: string; clase?: string; vclase?: string; puesto?: string; vereda?: string; todas?: boolean }
export interface Fila { etiqueta: string; n: number; texto: string; ancho: string; destino?: Destino }
export interface Seccion { titulo: string; nota?: string; filas: Fila[]; sensible?: boolean }
export type TonoCifra = "azul" | "turquesa" | "verde" | "naranja";
export interface Cifra { etiqueta: string; valor: string; nota?: string; tono: TonoCifra; destino?: Destino }
export interface Tema { id: string; titulo: string; cifras: Cifra[]; secciones: Seccion[]; semanas?: { etiqueta: string; n: number }[] }

export const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const pct = (n: number, t: number) => (t > 0 ? Math.round((100 * n) / t) : 0);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Filas de barras: «662 · 52 %», el ancho relativo al mayor y, si es sensible, «menos de 5» para los grupos pequeños. */
export function filas(pares: [string, number, Destino?][], o: { total?: number; sensible?: boolean; sinPct?: boolean } = {}): Fila[] {
  const vivos = pares.filter(([, n]) => n > 0);
  const total = o.total ?? vivos.reduce((s, [, n]) => s + n, 0);
  const max = Math.max(1, ...vivos.map(([, n]) => n));
  return vivos.map(([etq, n, destino]) => {
    const pequeno = o.sensible && n < 5;
    return {
      etiqueta: etq, n, destino,
      texto: pequeno ? "menos de 5" : o.sinPct ? fmt(n) : `${fmt(n)} · ${pct(n, total)} %`,
      ancho: `${pequeno ? 2 : Math.max(2, Math.round((100 * n) / max))}%`,
    };
  });
}

/** Filas de una clase de persona (sexo, edad, discapacidad…) en el orden de su lista, cada una con su destino. */
function deClases(campo: string, conteos: Mapa, sensible = false): Fila[] {
  const g = GRUPOS.find((x) => x.campo === campo);
  if (!g) return [];
  const conocidas = new Set(g.opciones.map(([k]) => k));
  const pares: [string, number, Destino][] = g.opciones.map(([k, t]) => [t, conteos[`${campo}:${k}`] ?? 0, { titulo: etiquetaClase(`${campo}:${k}`), clase: `${campo}:${k}` }]);
  for (const [c, n] of Object.entries(conteos)) {
    const v = c.slice(campo.length + 1);
    if (c.startsWith(`${campo}:`) && !conocidas.has(v)) pares.push([v.replace(/_/g, " "), n, { titulo: `${g.titulo} · ${v.replace(/_/g, " ")}`, clase: c }]);
  }
  return filas(pares, { sensible });
}

/** Filas de una clase de vivienda («vsin:internet», «ntema:salud»…) con sus etiquetas. */
function deVivienda(prefijo: string, conteos: Mapa, lista: readonly (readonly [string, string])[], tituloGrupo: string, formato = (t: string) => t): Fila[] {
  const conocidas = new Set(lista.map(([k]) => k));
  const pares: [string, number, Destino][] = lista.map(([k, t]) => [formato(t), conteos[`${prefijo}:${k}`] ?? 0, { titulo: `${tituloGrupo} · ${formato(t)}`, vclase: `${prefijo}:${k}` }]);
  for (const [c, n] of Object.entries(conteos)) {
    const v = c.slice(prefijo.length + 1);
    if (c.startsWith(`${prefijo}:`) && !conocidas.has(v)) pares.push([v.replace(/_/g, " "), n, { titulo: `${tituloGrupo} · ${v.replace(/_/g, " ")}`, vclase: c }]);
  }
  return filas(pares);
}

/** Filas de un conteo simple con etiquetas (sin lista de personas detrás). */
function deMapa(m: Mapa | undefined, lista: readonly (readonly [string, string])[] = [], sinPct = false): Fila[] {
  const datos = m ?? {};
  const conocidas = new Set(lista.map(([k]) => k));
  const pares: [string, number][] = [...lista.map(([k, t]) => [t, datos[k] ?? 0] as [string, number]),
    ...Object.entries(datos).filter(([k]) => !conocidas.has(k)).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k.replace(/_/g, " "), n] as [string, number])];
  return filas(pares, { sinPct });
}

const cat = (c: CodigoCatalogo) => opciones(c);
const OCUPACION_VIV = [["habitada", "Habitada"], ["deshabitada", "Deshabitada"], ["construccion", "En construcción"], ["temporal", "Uso temporal o turístico"]] as const;
const RIESGOS = [["derrumbe", "Derrumbe"], ["inundacion", "Inundación"], ["quebrada", "Cerca de quebrada"]] as const;
const ACTIVIDAD = [["negocio", "Negocio"], ["finca_cafetera", "Finca cafetera"], ["alojamiento", "Alojamiento turístico"], ["otra", "Otra"]] as const;
const LABORAL = [["formal", "Empleo formal"], ["informal", "Informal"], ["independiente", "Independiente"], ["sin_empleo", "Sin empleo"], ["pensionado", "Pensionado"]] as const;
const SERVICIOS = [["internet", "Internet"], ["alcantarillado", "Alcantarillado"], ["gas", "Gas"], ["senal_celular", "Señal de celular"],
  ["agua_acueducto", "Agua del acueducto"], ["basura", "Recolección de basura"], ["energia", "Energía eléctrica"]] as const;
const sinDato = [["sin_dato", "Sin dato"]] as const;

/** Arma los temas de la pestaña. `predios`: cuántos predios del IGAC tiene Pijao (para la cobertura). */
export function armarTemas(d: Estadisticas, o: { predios?: number } = {}): Tema[] {
  const c = d.clases ?? {};
  const v = d.vclases ?? {};
  const h = d.hogares;
  const nec = d.necesidades;
  const vis = d.visitas;
  const conPuesto = c["puesto:con_puesto"] ?? 0;
  const votaSi = c["vota:si"] ?? 0;
  const temas: Tema[] = [];

  temas.push({
    id: "resumen", titulo: "Resumen",
    cifras: [
      { etiqueta: "Personas", valor: fmt(d.personas), tono: "azul", destino: { titulo: "Todas las personas", todas: true } },
      { etiqueta: "Viviendas", valor: fmt(d.viviendas), tono: "turquesa",
        nota: o.predios && d.viviendas_con_predio != null ? `${pct(d.viviendas_con_predio, o.predios)} % de los ${fmt(o.predios)} predios` : undefined },
      { etiqueta: "Visitas", valor: vis ? fmt(vis.total) : "—", tono: "verde", nota: vis && vis.total ? `${pct(vis.con_conversacion, vis.total)} % con conversación` : undefined },
      { etiqueta: "Saben dónde votan", valor: fmt(conPuesto), tono: "naranja", nota: `${pct(conPuesto, d.personas)} % de las personas`,
        destino: { titulo: "Con puesto de votación", clase: "puesto:con_puesto" } },
    ],
    secciones: [
      // 0025: la postura de las casas (los 4 colores del mapa); tocar una barra abre la lista de las personas de esas casas.
      ...(Object.keys(v).some((k) => k.startsWith("vpostura:")) ? [{ titulo: "Postura de las casas", nota: "Según la última visita con conversación.",
        filas: deVivienda("vpostura", v, POSTURAS_CIFRAS, "Casas") }] : []),
      { titulo: "¿Vota en Pijao?", filas: deClases("vota", c) },
      ...(nec ? [{ titulo: "Lo más pedido", filas: deVivienda("ntema", v, cat("C-08"), "Necesidad").slice().sort((a, b) => b.n - a.n).slice(0, 5) }] : []),
    ],
  });

  temas.push({
    id: "personas", titulo: "Personas", cifras: [],
    secciones: (["sexo", "edad", "vive", "ocupacion", "anios", "interes", "canal", "contacto", "voluntario", "anfitrion", "tema", "sosten", "estado"] as const)
      .map((campo) => ({ titulo: GRUPOS.find((g) => g.campo === campo)?.titulo ?? campo, filas: deClases(campo, c) }))
      .filter((s) => s.filas.length),
  });

  temas.push({
    id: "votacion", titulo: "Votación",
    cifras: [
      { etiqueta: "Votan en Pijao", valor: fmt(votaSi), tono: "azul", nota: `${pct(votaSi, d.personas)} % de las personas`, destino: { titulo: "Votan en Pijao", clase: "vota:si" } },
      { etiqueta: "Falta su puesto", valor: fmt(c["puesto:sin_puesto"] ?? 0), tono: "naranja", nota: "toque para ver a quién consultar",
        destino: { titulo: "Sin puesto de votación", clase: "puesto:sin_puesto" } },
      ...(h ? [
        { etiqueta: "Primeros votantes", valor: fmt(h.primeros_votantes), tono: "verde" as const, nota: "contados en los hogares" },
        { etiqueta: "Electores en los hogares", valor: fmt(h.votantes_pijao), tono: "turquesa" as const, nota: `${fmt(h.votantes_otro)} en otro municipio · ${fmt(h.votantes_no_sabe)} no saben` },
      ] : []),
    ],
    secciones: [
      { titulo: "¿Vota en Pijao?", filas: deClases("vota", c) },
      { titulo: "Puesto de votación", filas: deClases("puesto", c) },
      ...(d.votacion?.puestos.length ? [{ titulo: "Por puesto", nota: "Toque un puesto para ver quiénes votan allí.",
        filas: filas(d.votacion.puestos.map((p) => [`${p.puesto}${p.mesas.length ? ` (${p.mesas.length} ${p.mesas.length === 1 ? "mesa" : "mesas"})` : ""}`, p.personas,
          { titulo: `Votan en ${p.puesto}`, puesto: p.puesto }] as [string, number, Destino])) }] : []),
      ...(d.votacion?.por_vereda.length ? [{ titulo: "Por vereda o barrio", nota: "Cuántas personas hay y cuántas votan en Pijao.",
        filas: filas(d.votacion.por_vereda.map((x) => [x.vereda, x.personas, { titulo: x.vereda, vereda: x.vereda }] as [string, number, Destino]), { sinPct: true })
          .map((f, i) => ({ ...f, texto: `${f.texto} · ${fmt(d.votacion!.por_vereda[i].vota_si)} votan aquí` })) }] : []),
    ],
  });

  if (d.vclases || h) {
    const prom = h && h.total ? (h.personas / h.total).toFixed(1).replace(".", ",") : "—";
    const menores = h ? Object.values(h.menores).reduce((s, n) => s + n, 0) : 0;
    temas.push({
      id: "hogares", titulo: "Hogares",
      cifras: h ? [
        { etiqueta: "Hogares", valor: fmt(h.total), tono: "azul", nota: `${fmt(d.viviendas)} viviendas` },
        { etiqueta: "Personas por hogar", valor: prom, tono: "turquesa", nota: "en promedio" },
        { etiqueta: "Menores de edad", valor: fmt(menores), tono: "verde", nota: "solo contados" },
        { etiqueta: "Jefatura femenina", valor: fmt(h.jefatura_femenina), tono: "naranja", nota: `${pct(h.jefatura_femenina, h.total)} % de los hogares`,
          destino: { titulo: "Hogares con jefatura femenina", vclase: "vjefatura:si" } },
      ] : [],
      secciones: [
        { titulo: "Estado de las viviendas", filas: deVivienda("vestado", v, cat("C-01"), "Vivienda") },
        { titulo: "Viviendas sin cada servicio", nota: "Solo cuentan las viviendas donde se preguntó por los servicios.", filas: deVivienda("vsin", v, SERVICIOS, "Sin servicio", (t) => `Sin ${t.charAt(0).toLowerCase()}${t.slice(1)}`) },
        { titulo: "Tipo de vivienda", filas: deVivienda("vtipo", v, [...cat("C-03"), ...sinDato], "Tipo de vivienda") },
        { titulo: "Ocupación de la vivienda", filas: deVivienda("vocupacion", v, [...OCUPACION_VIV, ...sinDato], "Vivienda") },
        { titulo: "Tenencia", filas: deVivienda("vtenencia", v, [...cat("C-04"), ...sinDato], "Tenencia") },
        { titulo: "Vía de acceso", filas: deVivienda("vvia", v, [...cat("C-06"), ...sinDato], "Vía de acceso") },
        { titulo: "Riesgos", filas: deVivienda("vriesgo", v, RIESGOS, "Riesgo") },
        { titulo: "Negocio o actividad en la vivienda", filas: deVivienda("vactividad", v, ACTIVIDAD, "Actividad") },
        { titulo: "Casco urbano y zona rural", filas: deVivienda("vzona", v, [["urbana", "Casco urbano"], ["rural", "Zona rural"], ...sinDato], "Zona") },
        { titulo: "Predio del IGAC", filas: deVivienda("vpredio", v, [["si", "Con predio del IGAC"], ["no", "Sin predio asociado"]], "Predio") },
        { titulo: "Más de un hogar en la vivienda", filas: deVivienda("vhogares", v, [["varios", "Viviendas con varios hogares"]], "Vivienda") },
        ...(h ? [
          { titulo: "Niños y jóvenes en los hogares", nota: "Solo se cuentan; los menores nunca se registran como persona.", filas: deMapa(h.menores, [["0-5", "0 a 5 años"], ["6-12", "6 a 12 años"], ["13-17", "13 a 17 años"]]) },
          { titulo: "Ocupación del sostén del hogar", filas: deMapa(h.sosten_ocupacion, [...cat("C-07"), ...sinDato]) },
          { titulo: "Situación laboral del sostén", filas: deMapa(h.sosten_laboral, [...LABORAL, ...sinDato]) },
          { titulo: "Otros datos de los hogares", filas: filas([["Con mascotas", h.con_mascotas], ["Con familiares fuera que votan aquí", h.familiares_fuera]], { total: h.total }) },
        ] : []),
      ].filter((s) => s.filas.length),
    });
  }

  if (nec) {
    temas.push({
      id: "necesidades", titulo: "Necesidades",
      cifras: [
        { etiqueta: "Necesidades", valor: fmt(nec.total), tono: "azul" },
        { etiqueta: "Quieren saber cómo va", valor: fmt(nec.desea_respuesta), tono: "turquesa", nota: `${pct(nec.desea_respuesta, nec.total)} %` },
      ],
      secciones: [
        { titulo: "Por tema", nota: "Toque un tema para ver las personas de los hogares que lo pidieron.",
          filas: filas(cat("C-08").map(([k, t]) => [t, nec.tema[k] ?? 0, { titulo: `Pidieron: ${t}`, vclase: `ntema:${k}` }] as [string, number, Destino]), { total: nec.total }) },
        { titulo: "Del hogar o de la vereda", filas: deMapa(nec.alcance, [["hogar", "Del hogar"], ["colectiva", "De la vereda o el barrio"]]) },
        { titulo: "Prioridad", filas: deMapa(nec.prioridad, [["1", "Prioridad 1"], ["2", "Prioridad 2"], ["3", "Prioridad 3"], ...sinDato]) },
        { titulo: "En qué va cada una", filas: deMapa(nec.estado, cat("C-19")) },
        { titulo: "Por mes", filas: filas(nec.por_mes.map((m) => [`${MESES[Number(m.mes.slice(5, 7)) - 1]} ${m.mes.slice(0, 4)}`, m.n] as [string, number]), { sinPct: true }) },
        { titulo: "Lo más pedido en cada lugar", filas: filas(nec.por_vereda.map((x) => [x.vereda, x.n, { titulo: x.vereda, vereda: x.vereda }] as [string, number, Destino]), { sinPct: true })
          .map((f, i) => ({ ...f, texto: `${f.texto} · ${etiqueta("C-08", nec.por_vereda[i].tema, "—")}` })) },
      ].filter((s) => s.filas.length),
    });
  }

  if (vis) {
    const e = d.equipo;
    temas.push({
      id: "campo", titulo: "Campo",
      cifras: [
        { etiqueta: "Visitas", valor: fmt(vis.total), tono: "azul", nota: `${fmt(vis.volantes)} volantes entregados` },
        { etiqueta: "Con conversación", valor: `${pct(vis.con_conversacion, vis.total)} %`, tono: "turquesa", nota: `${fmt(vis.con_conversacion)} de ${fmt(vis.total)}` },
        { etiqueta: "Seguimientos vencidos", valor: fmt(d.seguimientos?.vencidos ?? 0), tono: "naranja", nota: `de ${fmt(d.seguimientos?.pendientes ?? 0)} pendientes` },
        ...(e ? [{ etiqueta: "Colaboradores activos", valor: fmt(e.activos_semana), tono: "verde" as const, nota: "en los últimos 7 días" }] : []),
      ],
      semanas: vis.semanas.map((s) => ({ etiqueta: `${Number(s.desde.slice(8, 10))} ${MESES[Number(s.desde.slice(5, 7)) - 1]}`, n: s.n })),
      secciones: [
        { titulo: "Resultado de las visitas", filas: deMapa(vis.resultado, cat("C-02")) },
        { titulo: "Calidad de los registros", filas: deMapa(vis.calidad, [["verde", "Completo"], ["amarillo", "Por revisar"], ["rojo", "Incompleto"]]) },
        { titulo: "Horario de las visitas", filas: deMapa(vis.horario, [["manana", "Mañana"], ["tarde", "Tarde"], ["noche", "Noche"]]) },
        { titulo: "Visitas por vereda o barrio", filas: deMapa(vis.por_vereda) },
        { titulo: "Autorizaciones por tipo", filas: deMapa(d.autorizaciones?.proposito, PROPOSITOS.map((x) => [x.clave, x.etiqueta.replace(/^Recibir información de la campaña por /, "Contacto por ")] as const)) },
        { titulo: "Autorizaciones por método", filas: deMapa(d.autorizaciones?.metodo, [["firma_pantalla", "Firma en pantalla"], ["verbal", "Verbal"], ["papel", "Formulario en papel"]]) },
        ...(e ? [
          { titulo: "Por colaborador", nota: "Solo la dirección. Se mide la calidad, nunca se paga por cantidad de registros.",
            filas: filas(e.colaboradores.map((x) => [x.nombre, x.visitas] as [string, number]), { sinPct: true })
              .map((f, i) => ({ ...f, texto: `${f.texto} · ${pct(e.colaboradores[i].completas, e.colaboradores[i].visitas)} % completas` })) },
          { titulo: "Horas en terreno", filas: filas(e.jornadas.map((x) => [x.nombre, x.horas] as [string, number]), { sinPct: true }).map((f) => ({ ...f, texto: `${f.texto} h` })) },
          { titulo: "Verificación por llamada", filas: deMapa(e.verificaciones, [["confirmada", "Confirmadas"], ["no_confirmada", "No confirmadas"], ["no_contesto", "No contestó"], ["numero_errado", "Número errado"], ["no_quiso", "No quiso"], ["pendiente", "Pendientes"]]) },
          { titulo: "Alertas de calidad abiertas", filas: deMapa(e.alertas) },
          { titulo: "Incidentes", filas: deMapa(e.incidentes, cat("C-17")) },
          { titulo: "Tareas", filas: deMapa(e.tareas) },
          { titulo: "Otros datos del equipo", filas: filas([["Alertas SOS", e.sos], ["Eventos", e.eventos], ["Repetidos unidos", e.fusiones]], { sinPct: true }) },
        ] : []),
      ].filter((s) => s.filas.length),
    });
  }

  if (d.sensibles) {
    temas.push({
      id: "sensibles", titulo: "Sensibles", cifras: [],
      secciones: (["simpatia", "discapacidad", "victima", "etnia"] as const)
        .map((campo) => ({ titulo: GRUPOS.find((g) => g.campo === campo)?.titulo ?? campo, filas: deClases(campo, c, true), sensible: true,
          nota: "Solo quienes lo autorizaron. Los grupos de menos de 5 no se cuentan uno a uno." }))
        .filter((s) => s.filas.length),
    });
  }
  return temas;
}

/** Fechas del filtro de periodo (hora del teléfono, que en Pijao es la de Colombia). */
export function rangoPeriodo(periodo: "todo" | "mes" | "semana", hoy: Date = new Date()): { fecha_desde?: string } {
  const f = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  if (periodo === "mes") return { fecha_desde: f(new Date(hoy.getFullYear(), hoy.getMonth(), 1)) };
  if (periodo === "semana") {
    const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - ((hoy.getDay() + 6) % 7));
    return { fecha_desde: f(lunes) };
  }
  return {};
}
