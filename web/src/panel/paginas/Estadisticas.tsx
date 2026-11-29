// Estadísticas (0023): la misma pestaña «Cifras» de la app, para el Director y el Administrador. Tocar una barra abre la
// página Personas con esa lista; «Exportar» abre el documento para imprimir o guardar como PDF (queda en la auditoría).
import { useState } from "react";
import { armarTemas, rangoPeriodo, type Destino } from "@nucleo/cifras";
import { htmlDocumento } from "@nucleo/documentoCifras";
import { Aviso, Encabezado, Estado, useCarga, usePanel } from "../ui";

type Periodo = "todo" | "mes" | "semana";
type Lugar = "" | "urbana" | "rural" | "fuera";
const TONO: Record<string, [string, string]> = {
  azul: ["var(--tinte-azul, #edf3fb)", "var(--texto-azul, #1f4e8c)"], turquesa: ["var(--tinte-turquesa, #e8f6f8)", "var(--texto-turquesa, #0e5f69)"],
  verde: ["var(--tinte-verde, #eef6e8)", "var(--texto-verde, #2f6b1e)"], naranja: ["var(--tinte-naranja, #fdf2e4)", "var(--texto-naranja, #8a4a05)"],
};

export function Estadisticas() {
  const { fuente, perfil } = usePanel();
  const [periodo, setPeriodo] = useState<Periodo>("todo");
  const [lugar, setLugar] = useState<Lugar>("");
  const [tema, setTema] = useState("resumen");
  const [error, setError] = useState<string | null>(null);
  const filtros = { ...rangoPeriodo(periodo), ...(lugar ? { lugar } : {}) };
  const datos = useCarga(() => fuente.estadisticas(filtros), [fuente, periodo, lugar]);

  const enlace = (d: Destino) => `#/personas/${encodeURIComponent(JSON.stringify({
    ...(d.clase ? { clase: d.clase } : {}), ...(d.vclase ? { vclase: d.vclase } : {}), ...(d.puesto ? { puesto: d.puesto } : {}),
    ...(d.vereda ? { vereda: d.vereda } : {}), ...filtros,
  }))}`;

  function exportar(temas: ReturnType<typeof armarTemas>) {
    setError(null);
    const hoy = new Date();
    const html = htmlDocumento(temas, {
      generadoPor: perfil?.nombre ?? "Dirección de la campaña", fecha: `${hoy.getDate()}/${hoy.getMonth() + 1}/${hoy.getFullYear()}`,
      filtros: `${{ todo: "Todo el tiempo", mes: "Este mes", semana: "Esta semana" }[periodo]} · ${{ "": "Todo Pijao", urbana: "Casco urbano", rural: "Zona rural", fuera: "Fuera de Pijao" }[lugar]}`,
      alcance: "Toda la campaña",
    });
    const w = window.open("", "_blank");
    if (!w) { setError("El navegador bloqueó la ventana del documento. Permita las ventanas emergentes de esta página."); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400);
    void fuente.estadisticasExportadas(filtros).catch(() => undefined);
  }

  return (
    <>
      <Encabezado titulo="Estadísticas" />
      <p className="suave">Cifras de todo lo que guarda la app. Toque una barra para ver la lista de esas personas. Solo cifras agregadas: nadie aparece por su nombre.</p>
      <div className="tarjeta rejilla-filtros" style={{ marginBottom: 12 }}>
        <div><label htmlFor="e-periodo">Periodo</label>
          <select id="e-periodo" value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}>
            <option value="todo">Todo el tiempo</option><option value="mes">Este mes</option><option value="semana">Esta semana</option>
          </select></div>
        <div><label htmlFor="e-lugar">Lugar</label>
          <select id="e-lugar" value={lugar} onChange={(e) => setLugar(e.target.value as Lugar)}>
            <option value="">Todo Pijao</option><option value="urbana">Casco urbano</option><option value="rural">Zona rural</option><option value="fuera">Fuera de Pijao</option>
          </select></div>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Estado carga={datos}>
        {(d) => {
          const temas = armarTemas(d, { predios: 2134 });
          const actual = temas.find((t) => t.id === tema) ?? temas[0];
          return (
            <>
              <div className="acciones" style={{ flexWrap: "wrap", marginBottom: 12 }}>
                {temas.map((t) => (
                  <button key={t.id} type="button" className={t.id === actual.id ? "boton" : "boton secundario"} aria-pressed={t.id === actual.id} onClick={() => setTema(t.id)}>{t.titulo}</button>
                ))}
                <button type="button" className="boton secundario" onClick={() => exportar(temas)}>Exportar documento (PDF)</button>
              </div>
              {actual.cifras.length > 0 && (
                <div className="cuadricula" style={{ marginBottom: 12 }}>
                  {actual.cifras.map((c) => {
                    const [fondo, tinta] = TONO[c.tono];
                    const cuerpo = <><div style={{ fontWeight: 600 }}>{c.etiqueta}</div><div className="cifra" style={{ color: tinta }}>{c.valor}</div>{c.nota && <div className="pequeno">{c.nota}</div>}</>;
                    return c.destino
                      ? <a key={c.etiqueta} href={enlace(c.destino)} className="tarjeta" style={{ background: fondo, color: tinta, textDecoration: "none" }}>{cuerpo}</a>
                      : <div key={c.etiqueta} className="tarjeta" style={{ background: fondo, color: tinta }}>{cuerpo}</div>;
                  })}
                </div>
              )}
              {actual.semanas && actual.semanas.length > 0 && (
                <div className="tarjeta" style={{ marginBottom: 12 }}>
                  <h2>Visitas por semana</h2>
                  <div role="img" aria-label={`Visitas por semana: ${actual.semanas.map((s) => `${s.etiqueta}, ${s.n}`).join("; ")}`} style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 140 }}>
                    {actual.semanas.map((s) => {
                      const max = Math.max(1, ...actual.semanas!.map((x) => x.n));
                      return (
                        <div key={s.etiqueta} style={{ flex: 1, textAlign: "center", fontSize: 12 }}>
                          <div style={{ fontWeight: 600 }}>{s.n}</div>
                          <div style={{ height: Math.max(3, Math.round((90 * s.n) / max)), background: "var(--grafico-1, #1d4e9e)", borderRadius: 4, margin: "4px auto", width: "70%" }} />
                          <div className="suave">{s.etiqueta}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="cuadricula">
                {actual.secciones.map((s) => (
                  <div key={s.titulo} className="tarjeta">
                    <h2 style={{ marginTop: 0 }}>{s.titulo}</h2>
                    {s.filas.map((f) => {
                      const fila = (
                        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1fr) auto", gap: 8, alignItems: "center", padding: "6px 0" }}>
                          <span>{f.etiqueta}</span>
                          <span style={{ display: "block", height: 10, borderRadius: 5, background: "var(--superficie-panel, #eef3f9)" }}>
                            <span style={{ display: "block", height: 10, borderRadius: 5, background: "var(--grafico-1, #1d4e9e)", width: f.ancho }} />
                          </span>
                          <strong style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{f.texto}</strong>
                        </div>
                      );
                      return f.destino
                        ? <a key={f.etiqueta} href={enlace(f.destino)} style={{ color: "inherit", textDecoration: "none", display: "block" }} title="Ver la lista de esas personas">{fila}</a>
                        : <div key={f.etiqueta}>{fila}</div>;
                    })}
                    {s.nota && <p className="suave pequeno">{s.nota}</p>}
                  </div>
                ))}
              </div>
            </>
          );
        }}
      </Estado>
    </>
  );
}
