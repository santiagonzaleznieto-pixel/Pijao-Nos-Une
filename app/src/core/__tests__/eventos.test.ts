import { diaColombia, inicioFin, leerDia, problemaEvento, rutaImagenAnuncio, textoHora } from "../eventos";

const AHORA = new Date("2026-12-03T23:30:00Z");   // 6:30 p. m. del 3 de diciembre en Colombia

describe("eventos y anuncios desde la app (3 de diciembre de 2026)", () => {
  test("el día en hora de Colombia, aunque en UTC ya sea mañana", () => {
    expect(diaColombia(0, new Date("2026-12-04T03:00:00Z"))).toEqual({ anio: 2026, mes: 12, dia: 3 });
    expect(diaColombia(1, AHORA)).toEqual({ anio: 2026, mes: 12, dia: 4 });
  });
  test("leer el día escrito y rechazar fechas que no existen", () => {
    expect(leerDia("20/12/2026")).toEqual({ anio: 2026, mes: 12, dia: 20 });
    expect(leerDia("31/02/2026")).toBeNull();
    expect(leerDia("mañana")).toBeNull();
  });
  test("inicio y fin en hora de Colombia, también si termina al día siguiente", () => {
    expect(inicioFin({ anio: 2026, mes: 12, dia: 20 }, 15, 30, 2)).toEqual({ inicio: "2026-12-20T15:30:00-05:00", fin: "2026-12-20T17:30:00-05:00" });
    expect(inicioFin({ anio: 2026, mes: 12, dia: 31 }, 22, 0, 3).fin).toBe("2027-01-01T01:00:00-05:00");
  });
  test("lo que falta para guardar el evento", () => {
    expect(problemaEvento({ titulo: "a", dia: null, hora: null }, AHORA)).toMatch(/nombre/);
    expect(problemaEvento({ titulo: "Reunión", dia: null, hora: 9 }, AHORA)).toMatch(/día/);
    expect(problemaEvento({ titulo: "Reunión", dia: { anio: 2026, mes: 12, dia: 2 }, hora: 9 }, AHORA)).toMatch(/anuncio/);
    expect(problemaEvento({ titulo: "Reunión", dia: { anio: 2026, mes: 12, dia: 3 }, hora: 19 }, AHORA)).toBeNull();
  });
  test("textos de la hora y ruta de la imagen", () => {
    expect([textoHora(9), textoHora(12), textoHora(15)]).toEqual(["9 a. m.", "12 m.", "3 p. m."]);
    expect(rutaImagenAnuncio("abc")).toBe("anuncios/abc.jpg");
  });
});
