// 0025: los 4 colores del mapa (postura de cada casa), la casa solo marcada y la visita que la completa.
import { armarTemas, type Estadisticas } from "../cifras";
import { fichaCompleta, resumenCasa, tituloCasa } from "../ficha";
import { claseCasa, contarClases, ICONO_CLASE, posturaValida } from "../postura";
import { borradorVacio, construirPayload, esCasaMarcada } from "../visita";

describe("postura de cada casa (0025)", () => {
  test("los 4 colores: gris, verde, amarillo y rojo con candado", () => {
    expect(claseCasa({ estado: "por_visitar" })).toBe("marcada");
    expect(claseCasa({ estado: "visitada_sin_contacto" })).toBe("marcada");          // nadie abrió: sigue gris
    expect(claseCasa({ estado: "visitada_conversacion", postura: "apoya" })).toBe("apoya");
    expect(claseCasa({ estado: "requiere_seguimiento", postura: "duda" })).toBe("duda");
    expect(claseCasa({ estado: "visitada_conversacion", postura: "otro_candidato" })).toBe("otro");
    expect(ICONO_CLASE.otro).toBe("m-otro");
  });

  test("«No contactar» y las casas sin uso mandan sobre la postura (no se confunden con ella)", () => {
    expect(claseCasa({ estado: "no_contactar", postura: "apoya" })).toBe("no_contactar");
    expect(claseCasa({ estado: "deshabitada" })).toBe("sin_uso");
    expect(claseCasa({ estado: "visitada_conversacion", postura: "quien_sabe" })).toBe("marcada");
    expect(posturaValida("duda")).toBe("duda");
    expect(posturaValida("x")).toBeNull();
  });

  test("conteo por color para la leyenda y el panel", () => {
    const c = contarClases([{ postura: "apoya" }, { postura: "apoya" }, { postura: "duda" }, { estado: "por_visitar" }, { estado: "no_contactar" }]);
    expect(c).toMatchObject({ apoya: 2, duda: 1, otro: 0, marcada: 1, no_contactar: 1, sin_uso: 0 });
  });

  test("la ficha de una casa solo marcada: gris, con su referencia y sin visitas", () => {
    const casa = { id: "v1", estado: "por_visitar", es_reconocimiento: true, referencia: "Junto a la quebrada" };
    const r = resumenCasa({ vivienda: casa, hogares: [], personas: [], visitas: [], necesidades: [], fotos: [] });
    expect(r).toMatchObject({ clase: "marcada", claseTexto: "Falta visitarla", soloMarcada: true, referencia: "Junto a la quebrada" });
    expect(tituloCasa(casa)).toBe("Casa marcada, falta visitarla");
  });

  test("la ficha de una casa visitada muestra su postura", () => {
    const d = { vivienda: { id: "v2", estado: "visitada_conversacion", postura: "apoya", tipo_vivienda: "casa_urbana", direccion: "Calle 1" },
      hogares: [], personas: [], visitas: [{ id: "x", fecha: "2026-12-03T15:00:00Z", resultado: "conversacion_completa" }], necesidades: [], fotos: [] };
    expect(resumenCasa(d)).toMatchObject({ clase: "apoya", soloMarcada: false });
    expect(fichaCompleta(d)[0].datos).toContainEqual({ etiqueta: "Postura", valor: "Se visitó y apoya nuestra campaña." });
  });

  test("la visita a una casa marcada la completa (sin tocar su ubicación) y lleva la postura", () => {
    const marcada = { id: "v1", lat: 4.31, lng: -75.73, estado: "por_visitar", es_reconocimiento: true, referencia: "Junto a la quebrada" };
    expect(esCasaMarcada(marcada)).toBe(true);
    expect(esCasaMarcada({ ...marcada, tipo_vivienda: "finca_rural" })).toBe(false);
    expect(esCasaMarcada({ id: "v3", estado: "no_contactar" })).toBe(false);
    const b = borradorVacio("u1", { existente: marcada });
    expect(b).toMatchObject({ vivienda_existente: true, completar: true, paso: 0 });
    expect(b.vivienda.referencia).toBe("Junto a la quebrada");
    b.vivienda = { ...b.vivienda, direccion: "Vereda Los Juanes", tipo_vivienda: "finca_rural", estado_ocupacion: "habitada" };
    b.visita = { ...b.visita, resultado: "conversacion_completa", autorizacion_verbal: true, postura: "duda" };
    const { payload } = construirPayload(b);
    expect(payload.vivienda).toMatchObject({ id: "v1", solo_visita: true, direccion: "Vereda Los Juanes", tipo_vivienda: "finca_rural" });
    expect(payload.vivienda).not.toHaveProperty("lat");
    expect(payload.visita).toMatchObject({ postura: "duda" });
  });

  test("una visita a una casa ya registrada solo manda la visita (no la vuelve a llenar)", () => {
    const b = borradorVacio("u1", { existente: { id: "v4", estado: "visitada_conversacion", tipo_vivienda: "casa_urbana" } });
    expect(b.completar).toBeUndefined();
    expect(construirPayload(b).payload.vivienda).toEqual({ id: "v4", solo_visita: true });
  });

  test("Cifras muestra la postura de las casas, con su lista al tocar", () => {
    const d: Estadisticas = { alcance: "campana", sensibles: false, personas: 0, clases: {}, viviendas: 6,
      vclases: { "vpostura:apoya": 3, "vpostura:duda": 1, "vpostura:otro_candidato": 1, "vpostura:sin_dato": 1 } };
    const s = armarTemas(d).find((t) => t.id === "resumen")!.secciones.find((x) => x.titulo === "Postura de las casas")!;
    expect(s.filas.map((f) => [f.etiqueta, f.n])).toEqual([["Apoyan", 3], ["En duda", 1], ["Con otro candidato", 1], ["Falta visitarlas", 1]]);
    expect(s.filas[0].destino).toEqual({ titulo: "Casas · Apoyan", vclase: "vpostura:apoya" });
  });
});
