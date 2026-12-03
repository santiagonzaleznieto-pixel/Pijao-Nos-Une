// 0025: «Solo marcar la casa» y la visita que la completa después, sin teléfono ni servidor.
import { borradorVacio } from "../../core/visita";
import { AlmacenMemoria } from "../../datos/almacen-memoria";
import { guardarCasaMarcada, guardarVisita } from "../campo";

describe("casas solo marcadas (0025)", () => {
  test("marcar una casa: sale por el reconocimiento y aparece gris en el mapa al instante", async () => {
    const a = new AlmacenMemoria();
    const id = await guardarCasaMarcada(a, { usuarioId: "u1", lat: 4.31, lng: -75.73, precision_m: 7, manual: false,
      barrio_vereda: "Los Juanes", zona_urbana_rural: "rural", referencia: "  Casa de tejas  " });
    const [item] = await a.listarCola("u1");
    expect(item.tipo).toBe("registrar_reconocimiento");
    expect(item.payload).toMatchObject({ vivienda: { id, lat: 4.31, lng: -75.73, precision_m: 7, fuente_ubicacion: "gps", barrio_vereda: "Los Juanes", referencia: "Casa de tejas" }, fotos: [] });
    expect(await a.obtener("viviendas", id)).toMatchObject({ estado: "por_visitar", es_reconocimiento: true, postura: null, creado_por: "u1" });
    expect(await a.estaPendiente("viviendas", id)).toBe(true);
  });

  test("con foto de fachada: la foto sube después del registro, a la ruta de esa casa", async () => {
    const a = new AlmacenMemoria();
    const id = await guardarCasaMarcada(a, { usuarioId: "u1", lat: 4.31, lng: -75.73, manual: true,
      foto: { id: "f1", archivo: "file:///foto.jpg", tam_bytes: 1000 } });
    const [item] = await a.listarCola("u1");
    expect(item.payload).toMatchObject({ vivienda: { fuente_ubicacion: "manual", precision_m: null }, fotos: [{ id: "f1", tipo: "fachada" }] });
    expect(await a.subidasDe(item.id)).toEqual([expect.objectContaining({ id: "f1", ruta: `viviendas/${id}/f1.jpg` })]);
  });

  test("visitarla antes de que salga: la visita espera a la casa marcada y la casa toma su postura", async () => {
    const a = new AlmacenMemoria();
    const id = await guardarCasaMarcada(a, { usuarioId: "u1", lat: 4.31, lng: -75.73, manual: false });
    const marcada = await a.obtener("viviendas", id);
    const b = borradorVacio("u1", { existente: marcada as { id: string } });
    b.vivienda = { ...b.vivienda, direccion: "Vereda Los Juanes", tipo_vivienda: "finca_rural", zona_urbana_rural: "rural", estado_ocupacion: "habitada" };
    b.visita = { ...b.visita, resultado: "conversacion_completa", autorizacion_verbal: true, no_autorizo_foto: true, postura: "apoya" };
    await guardarVisita(a, b);
    const cola = await a.listarCola("u1");
    const reconocimiento = cola.find((i) => i.tipo === "registrar_reconocimiento")!;
    expect(cola.find((i) => i.tipo === "registrar_visita")?.depende_de).toBe(reconocimiento.id);
    expect(await a.obtener("viviendas", id)).toMatchObject({ postura: "apoya", estado: "visitada_conversacion", direccion: "Vereda Los Juanes" });
    expect((await a.listar("visitas"))[0]).toMatchObject({ vivienda_id: id, postura: "apoya" });
  });

  test("una visita sin conversación no le quita la postura que ya tenía la casa", async () => {
    const a = new AlmacenMemoria();
    await a.guardar("viviendas", { id: "v9", estado: "visitada_conversacion", postura: "otro_candidato", tipo_vivienda: "casa_urbana" });
    const b = borradorVacio("u1", { existente: (await a.obtener("viviendas", "v9")) as { id: string } });
    b.visita = { ...b.visita, resultado: "nadie_en_casa" };
    await guardarVisita(a, b);
    expect(await a.obtener("viviendas", "v9")).toMatchObject({ postura: "otro_candidato", estado: "visitada_sin_contacto" });
  });
});
