import {
  alertasDeOtros, alertasNuevas, avisoTerreno, cajaEquipo, deSeguridadPanel, detalleMiembro, estadoMiembro, haceTexto, iniciales, minutosDesde, ordenarEquipo,
  type MiembroTerreno,
} from "../terreno";

const AHORA = new Date("2026-11-29T15:00:00Z").getTime();
const hace = (min: number) => new Date(AHORA - min * 60_000).toISOString();
const base = (o: Partial<MiembroTerreno>): MiembroTerreno => ({
  jornada_id: "j", usuario_id: "u", nombre: "Ana Pérez", celular: "3000000000", inicio: hace(120), lat: 4.33, lng: -75.7, visto_en: hace(2), ...o,
});

describe("equipo en terreno (0024)", () => {
  test("hace cuánto se vio, en palabras", () => {
    expect(haceTexto(hace(0), AHORA)).toBe("ahora");
    expect(haceTexto(hace(7), AHORA)).toBe("hace 7 min");
    expect(haceTexto(hace(60), AHORA)).toBe("hace 1 h");
    expect(haceTexto(hace(135), AHORA)).toBe("hace 2 h 15 min");
    expect(haceTexto(null, AHORA)).toBe("sin datos");
    expect(minutosDesde("no es fecha", AHORA)).toBeNull();
  });

  test("el estado de cada persona: SOS, alerta, sin ubicación, vieja o al día", () => {
    expect(estadoMiembro(base({ sos: true, alertas: ["no_regreso"] }), AHORA)).toBe("sos");
    expect(estadoMiembro(base({ alertas: ["sin_senales"] }), AHORA)).toBe("alerta");
    expect(estadoMiembro(base({ lat: null, lng: null, visto_en: null }), AHORA)).toBe("sin_ubicacion");
    expect(estadoMiembro(base({ visto_en: hace(40) }), AHORA)).toBe("desactualizado");
    expect(estadoMiembro(base({}), AHORA)).toBe("al_dia");
  });

  test("primero quien pidió ayuda y quien tiene alertas; luego por nombre", () => {
    const lista = ordenarEquipo([
      base({ jornada_id: "1", nombre: "Zoe" }),
      base({ jornada_id: "2", nombre: "Beto", alertas: ["nocturna"] }),
      base({ jornada_id: "3", nombre: "Carla", sos: true }),
      base({ jornada_id: "4", nombre: "Ana" }),
    ], AHORA);
    expect(lista.map((m) => m.nombre)).toEqual(["Carla", "Beto", "Ana", "Zoe"]);
  });

  test("detalle corto con la hora de regreso, la pareja y las visitas", () => {
    const h = (iso: string) => iso.slice(11, 16);
    expect(detalleMiembro(base({ inicio: "2026-11-29T13:00:00Z", fin_previsto: "2026-11-29T19:00:00Z", en_pareja: true, companero: "Beto", visitas: 6 }), h))
      .toBe("Desde las 13:00 · regresa a las 19:00 · en pareja con Beto · 6 visitas");
    expect(detalleMiembro(base({ inicio: "2026-11-29T13:00:00Z", en_pareja: false, visitas: 1 }), h)).toBe("Desde las 13:00 · sin pareja · 1 visita");
  });

  test("sin la 0024 en el servidor, el mapa usa las jornadas del panel de seguridad", () => {
    const l = deSeguridadPanel([{ id: "j1", usuario_id: "u1", nombre: null, celular: null, inicio: hace(30), lat: 4.3, lng: -75.7, visto_en: hace(1) }]);
    expect(l[0]).toMatchObject({ jornada_id: "j1", nombre: "Sin nombre", alertas: [], sos: false });
    expect(estadoMiembro(l[0], AHORA)).toBe("al_dia");
  });

  test("la caja del mapa encierra solo a quienes tienen ubicación", () => {
    expect(cajaEquipo([base({ lat: 4.3, lng: -75.8 }), base({ lat: 4.4, lng: -75.6 }), base({ lat: null, lng: null })]))
      .toEqual([[-75.8, 4.3], [-75.6, 4.4]]);
    expect(cajaEquipo([base({ lat: null, lng: null })])).toBeNull();
  });

  test("iniciales y alertas que todavía no se notificaron", () => {
    expect(iniciales("ana maría pérez")).toBe("AP");
    expect(iniciales("")).toBe("?");
    expect(alertasNuevas([{ id: "a" }, { id: "b" }], ["a"])).toEqual(["b"]);
  });

  test("notificaciones (3 de diciembre): una sola vez, nunca la propia y con el texto de lo que pasó", () => {
    const a = [{ id: "a1", tipo: "nocturna" as const, usuario_id: "yo" }, { id: "a2", tipo: "sin_senales" as const, usuario_id: "otro" }];
    expect(alertasDeOtros(a, "yo").map((x) => x.id)).toEqual(["a2"]);
    expect(avisoTerreno(a, [], "yo")).toEqual({ nuevas: ["a2"], titulo: "Sin señales",
      cuerpo: "Una persona del equipo lleva más de 2 horas sin dar señales. Abra la app para ver quién." });
    expect(avisoTerreno(a, ["a2"], "yo")).toBeNull();                     // ya se avisó: no se repite
    expect(avisoTerreno([a[0]], [], "yo")).toBeNull();                    // la propia jornada no se avisa
    expect(avisoTerreno(a, [], null)?.titulo).toBe("Alertas de seguridad en terreno");
  });
});
