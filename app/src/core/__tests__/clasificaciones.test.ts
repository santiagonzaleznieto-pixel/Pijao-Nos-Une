// Clasificaciones de las personas (0022): las clases «campo:valor», sus etiquetas y el conteo sin señal.
import { clasesLocal, conteoLocal, esClaseSensible, etiquetaClase, gruposConConteo, partesClase } from "../clasificaciones";

describe("clasificaciones", () => {
  it("separa el campo y el valor, y reconoce las sensibles", () => {
    expect(partesClase("vive:fuera")).toEqual({ campo: "vive", valor: "fuera" });
    expect(esClaseSensible("discapacidad:visual")).toBe(true);
    expect(esClaseSensible("simpatia:apoya")).toBe(true);
    expect(esClaseSensible("sexo:mujer")).toBe(false);
    expect(esClaseSensible(undefined)).toBe(false);
  });

  it("pone nombres claros", () => {
    expect(etiquetaClase("vive:fuera")).toBe("Dónde vive · Fuera de Pijao");
    expect(etiquetaClase("discapacidad:fisica")).toBe("Discapacidad · Física o de movilidad");
    expect(etiquetaClase("edad:65+")).toBe("Edad · 65 años o más");
    expect(etiquetaClase("edad:25-34")).toBe("Edad · 25 a 34 años");
  });

  it("arma los grupos con su conteo y esconde los sensibles a quien no los puede ver", () => {
    const conteos = { "sexo:mujer": 3, "sexo:hombre": 0, "discapacidad:visual": 1, "ocupacion:pescador": 2, "vive:fuera": 4 };
    const sin = gruposConConteo(conteos, false);
    expect(sin.map((g) => g.campo)).toEqual(["vive", "sexo", "ocupacion"]);
    expect(sin.find((g) => g.campo === "sexo")?.opciones).toEqual([{ clase: "sexo:mujer", texto: "Mujer", n: 3 }]);
    expect(sin.find((g) => g.campo === "ocupacion")?.opciones[0]).toEqual({ clase: "ocupacion:pescador", texto: "pescador", n: 2 });
    const con = gruposConConteo(conteos, true);
    expect(con.find((g) => g.campo === "discapacidad")?.sensible).toBe(true);
  });

  it("arma sin señal las mismas clases que el servidor (sin las sensibles)", () => {
    const c = clasesLocal({ id: "p1", vivienda_id: "v1", sexo: "mujer", edad_anios: 40, ocupacion: "caficultor", voluntario: "si",
      interes_info: true, canales_preferidos: ["whatsapp", "ninguno"], temas_interes: ["salud", "salud"], tiene_contacto_autorizado: true, estado: "activa" },
      { zona_urbana_rural: "rural" }, new Set(["p1"]));
    expect(c).toEqual(expect.arrayContaining(["vive:rural", "sexo:mujer", "edad:35-44", "ocupacion:caficultor", "voluntario:si",
      "interes:si", "canal:whatsapp", "tema:salud", "contacto:si", "sosten:si", "vota:sin_dato", "puesto:sin_puesto"]));
    expect(c).not.toContain("canal:ninguno");
    expect(c.filter((x) => x === "tema:salud")).toHaveLength(1);
    expect(c.some((x) => /^(simpatia|discapacidad|victima|etnia):/.test(x))).toBe(false);
    expect(clasesLocal({ id: "p2", vivienda_id: null, vive_en_otra_ciudad: "Cali" }, undefined)).toEqual(expect.arrayContaining(["vive:fuera", "anios:fuera"]));
  });

  it("cuenta sin señal sin incluir a quien pidió que la borraran", () => {
    const r = conteoLocal([
      { id: "a", nombre_visible: "A", vivienda_id: null, vive_en_otra_ciudad: "Cali" },
      { id: "b", nombre_visible: "B", vivienda_id: null, vive_en_otra_ciudad: "Bogotá" },
      { id: "c", nombre_visible: "C", vivienda_id: null, vive_en_otra_ciudad: "Pereira", estado: "solicito_eliminacion" },
    ], []);
    expect(r["vive:fuera"]).toBe(2);
  });
});
