// Documento PDF de las estadísticas (0023): el mismo contenido de la pestaña «Cifras», presentado para imprimir o
// compartir. Portada con el resumen y el índice, una sección por tema, marca de agua con quién lo generó y la fecha, y la
// nota de uso interno (Ley 1581). Todo texto que viene de los datos (veredas, nombres de puestos) se escapa.
import type { Seccion, Tema } from "./cifras";

export interface MetaDocumento { generadoPor: string; fecha: string; filtros: string; alcance: string }

export const escapar = (t: string) =>
  String(t ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);

const TONOS: Record<string, [string, string]> = {
  azul: ["#edf3fb", "#1f4e8c"], turquesa: ["#e8f6f8", "#0e5f69"], verde: ["#eef6e8", "#2f6b1e"], naranja: ["#fdf2e4", "#8a4a05"],
};

function seccionHtml(s: Seccion): string {
  const filas = s.filas.map((f) => `
      <tr><td class="etq">${escapar(f.etiqueta)}</td>
        <td class="barra"><div class="pista"><div class="lleno" style="width:${escapar(f.ancho)}"></div></div></td>
        <td class="val">${escapar(f.texto)}</td></tr>`).join("");
  return `
    <section class="seccion">
      <h3>${escapar(s.titulo)}${s.sensible ? ' <span class="sens">Sensible</span>' : ""}</h3>
      <table class="barras">${filas}</table>
      ${s.nota ? `<p class="nota">${escapar(s.nota)}</p>` : ""}
    </section>`;
}

export function htmlDocumento(temas: Tema[], m: MetaDocumento): string {
  const resumen = temas.find((t) => t.id === "resumen");
  const marca = `CONFIDENCIAL · ${escapar(m.generadoPor)} · ${escapar(m.fecha)}`;
  const cifras = (t: Tema) => (t.cifras.length ? `<div class="cifras">${t.cifras.map((c) => {
    const [fondo, tinta] = TONOS[c.tono] ?? TONOS.azul;
    return `<div class="cifra" style="background:${fondo};color:${tinta}"><div class="cet">${escapar(c.etiqueta)}</div><div class="cval">${escapar(c.valor)}</div>${c.nota ? `<div class="cnota">${escapar(c.nota)}</div>` : ""}</div>`;
  }).join("")}</div>` : "");
  const semanas = (t: Tema) => (t.semanas?.length ? `
    <section class="seccion"><h3>Visitas por semana</h3><table class="barras">${t.semanas.map((s) => {
      const max = Math.max(1, ...t.semanas!.map((x) => x.n));
      return `<tr><td class="etq">Semana del ${escapar(s.etiqueta)}</td><td class="barra"><div class="pista"><div class="lleno" style="width:${Math.max(2, Math.round((100 * s.n) / max))}%"></div></div></td><td class="val">${s.n}</td></tr>`;
    }).join("")}</table></section>` : "");
  const cuerpo = temas.filter((t) => t.id !== "resumen").map((t, i) => `
    <div class="tema">
      <h2>${i + 2}. ${escapar(t.titulo)}</h2>
      ${cifras(t)}${semanas(t)}${t.secciones.map(seccionHtml).join("")}
    </div>`).join("");
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Estadísticas de la campaña</title>
<style>
  @page { size: A4; margin: 18mm 16mm 20mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; color: #122b52; font-family: Inter, "Segoe UI", Roboto, Arial, sans-serif; font-size: 12pt; line-height: 1.45; }
  .agua { position: fixed; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); white-space: nowrap; font-weight: 800; font-size: 30pt; letter-spacing: 2px; color: rgba(18, 43, 82, 0.07); z-index: 0; }
  .pie { position: fixed; bottom: -12mm; left: 0; right: 0; font-size: 8.5pt; color: #5a6b80; border-top: 1px solid #e3e9f1; padding-top: 4px; }
  .marca { font-weight: 900; font-size: 20pt; letter-spacing: 1px; background: linear-gradient(90deg, #1d4e9e, #1aa0c8, #6db33f, #f39a1e); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .conf { float: right; font-size: 9pt; font-weight: 600; color: #b42318; border: 1px solid #b42318; border-radius: 999px; padding: 2px 10px; }
  h1 { font-size: 26pt; line-height: 1.15; margin: 18px 0 6px; }
  h2 { font-size: 18pt; margin: 0 0 12px; padding-bottom: 6px; border-bottom: 1px solid #e3e9f1; }
  h3 { font-size: 12.5pt; margin: 0 0 6px; }
  .sub { color: #5a6b80; margin: 0 0 2px; }
  .cifras { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 12px; }
  .cifra { flex: 1 1 140px; border-radius: 12px; padding: 10px 12px; }
  .cet { font-size: 9.5pt; font-weight: 600; } .cval { font-size: 20pt; font-weight: 800; line-height: 1.1; } .cnota { font-size: 8.5pt; }
  .tema { page-break-before: always; position: relative; z-index: 1; }
  .seccion { margin: 0 0 14px; page-break-inside: avoid; }
  table.barras { width: 100%; border-collapse: collapse; }
  table.barras td { padding: 3px 0; vertical-align: middle; font-size: 10.5pt; }
  td.etq { width: 38%; padding-right: 8px; } td.barra { width: 40%; } td.val { width: 22%; text-align: right; font-weight: 600; white-space: nowrap; }
  .pista { height: 8px; border-radius: 4px; background: #eef3f9; } .lleno { height: 8px; border-radius: 4px; background: #1d4e9e; }
  .nota { font-size: 9pt; color: #5a6b80; margin: 4px 0 0; }
  .sens { font-size: 8pt; font-weight: 600; color: #b42318; border: 1px solid #b42318; border-radius: 999px; padding: 0 6px; vertical-align: middle; }
  .caja { background: #f5f8fc; border-radius: 12px; padding: 12px 14px; font-size: 10.5pt; margin-top: 14px; }
  ol.indice { margin: 8px 0 0; padding-left: 20px; }
</style></head>
<body>
  <div class="agua" aria-hidden="true">${marca}</div>
  <div class="pie">Uso interno de la campaña Pijao Nos Une. No se comparte fuera del equipo (Ley 1581 de 2012). Generado por ${escapar(m.generadoPor)} el ${escapar(m.fecha)}; la descarga queda registrada.</div>
  <div style="position:relative;z-index:1">
    <span class="conf">Documento interno · confidencial</span>
    <span class="marca">PIJAO NOS UNE</span>
    <h1>Estadísticas de la campaña</h1>
    <p class="sub">Corte: ${escapar(m.fecha)} · ${escapar(m.alcance)}</p>
    <p class="sub">Filtros: ${escapar(m.filtros)}</p>
    <p class="sub">Generado por ${escapar(m.generadoPor)}</p>
    ${resumen ? cifras(resumen) + resumen.secciones.map(seccionHtml).join("") : ""}
    <div class="caja">
      <strong>Contenido</strong>
      <ol class="indice"><li>Resumen</li>${temas.filter((t) => t.id !== "resumen").map((t) => `<li>${escapar(t.titulo)}</li>`).join("")}</ol>
      <p class="nota">Son cifras agregadas: ninguna persona aparece con su nombre, su cédula ni su casa. Los datos sensibles cuentan solo a quien los autorizó, y los grupos de menos de 5 personas aparecen como «menos de 5». Los porcentajes se redondean.</p>
    </div>
  </div>
  ${cuerpo}
</body></html>`;
}
