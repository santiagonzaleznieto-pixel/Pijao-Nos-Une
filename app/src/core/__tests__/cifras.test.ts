// Pestaña «Cifras» (0023): temas, barras, a qué lista lleva cada barra y el documento PDF.
import { armarTemas, filas, rangoPeriodo, type Estadisticas } from "../cifras";
import { escapar, htmlDocumento } from "../documentoCifras";

const datos: Estadisticas = {
  alcance: "campana", sensibles: true, personas: 10, viviendas: 6, viviendas_con_predio: 3,
  clases: { "sexo:mujer": 6, "sexo:hombre": 4, "vota:si": 8, "puesto:con_puesto": 5, "puesto:sin_puesto": 5, "discapacidad:fisica": 3, "discapacidad:ninguna": 7 },
  vclases: { "vsin:internet": 4, "ntema:salud": 2, "vestado:visitada_conversacion": 6 },
  necesidades: { total: 2, desea_respuesta: 1, tema: { salud: 2 }, alcance: { hogar: 2 }, prioridad: { "1": 2 }, estado: { recibida: 2 }, por_mes: [{ mes: "2026-11", n: 2 }], por_vereda: [{ vereda: "La <Mina>", n: 2, tema: "salud" }] },
  visitas: { total: 8, con_conversacion: 6, volantes: 2, semanas: [{ desde: "2026-11-23", n: 8 }], resultado: { conversacion_completa: 6, nadie_en_casa: 2 }, calidad: { verde: 7, rojo: 1 }, horario: { manana: 8 }, por_vereda: { Centro: 8 } },
  equipo: null,
};

describe("cifras", () => {
  const temas = armarTemas(datos, { predios: 12 });
  const tema = (id: string) => temas.find((t) => t.id === id)!;

  it("tocar «Mujeres» lleva a la lista de las mujeres", () => {
    const sexo = tema("personas").secciones.find((s) => s.titulo === "Sexo")!;
    const mujeres = sexo.filas.find((f) => f.etiqueta === "Mujer")!;
    expect(mujeres.texto).toBe("6 · 60 %");
    expect(mujeres.destino).toEqual({ titulo: "Sexo · Mujer", clase: "sexo:mujer" });
  });

  it("tocar una discapacidad lleva a esas personas, y un grupo pequeño dice «menos de 5»", () => {
    const disc = tema("sensibles").secciones.find((s) => s.titulo === "Discapacidad")!;
    const fisica = disc.filas.find((f) => f.etiqueta === "Física o de movilidad")!;
    expect(fisica.destino?.clase).toBe("discapacidad:fisica");
    expect(fisica.texto).toBe("menos de 5");
  });

  it("los servicios que faltan y los temas de las necesidades llevan a las personas de esas viviendas", () => {
    const sin = tema("hogares").secciones.find((s) => s.titulo === "Viviendas sin cada servicio")!;
    expect(sin.filas[0]).toMatchObject({ etiqueta: "Sin internet", destino: { vclase: "vsin:internet" } });
    const salud = tema("necesidades").secciones[0].filas.find((f) => f.destino?.vclase === "ntema:salud");
    expect(salud?.etiqueta).toBe("Salud y bienestar");
  });

  it("calcula la cobertura y no muestra los datos sensibles a quien no puede verlos", () => {
    expect(tema("resumen").cifras.find((c) => c.etiqueta === "Viviendas")?.nota).toBe("25 % de los 12 predios");
    expect(armarTemas({ ...datos, sensibles: false }).some((t) => t.id === "sensibles")).toBe(false);
  });

  it("las barras se miden contra la mayor y quitan los ceros", () => {
    expect(filas([["A", 10], ["B", 5], ["C", 0]])).toEqual([
      { etiqueta: "A", n: 10, texto: "10 · 67 %", ancho: "100%", destino: undefined },
      { etiqueta: "B", n: 5, texto: "5 · 33 %", ancho: "50%", destino: undefined },
    ]);
  });

  it("el periodo «esta semana» empieza el lunes y «este mes» el día 1", () => {
    const sabado = new Date(2026, 10, 28);
    expect(rangoPeriodo("semana", sabado)).toEqual({ fecha_desde: "2026-11-23" });
    expect(rangoPeriodo("mes", sabado)).toEqual({ fecha_desde: "2026-11-01" });
    expect(rangoPeriodo("todo", sabado)).toEqual({});
  });

  it("el documento lleva el título, la marca de agua y escapa lo que viene de los datos", () => {
    const html = htmlDocumento(temas, { generadoPor: "Ana <Prueba>", fecha: "28/11/2026", filtros: "Todo", alcance: "Toda la campaña" });
    expect(html).toContain("Estadísticas de la campaña");
    expect(html).toContain("CONFIDENCIAL · Ana &lt;Prueba&gt; · 28/11/2026");
    expect(html).toContain("La &lt;Mina&gt;");
    expect(html).not.toContain("La <Mina>");
    expect(escapar(`"a" & 'b'`)).toBe("&quot;a&quot; &amp; &#39;b&#39;");
  });
});
