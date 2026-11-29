// Pestaña «Cifras» (0023): trae las estadísticas del servidor (que decide qué ve cada quien) y, sin señal o en práctica,
// arma lo que puede con lo guardado en el teléfono. Exporta el documento PDF con expo-print y lo comparte con
// expo-sharing (gratuitos, sin servicios externos); la descarga queda en la auditoría.
import type { Almacen } from "@/datos/tipos";
import { conteoLocal, type PersonaLocal } from "@/core/clasificaciones";
import type { Estadisticas, Tema } from "@/core/cifras";
import { htmlDocumento, type MetaDocumento } from "@/core/documentoCifras";
import { cliente } from "./contexto";

interface Entorno { almacen: Almacen; conectado: boolean; practica: boolean; usuarioId: string | null }
export interface FiltrosCifras { fecha_desde?: string; fecha_hasta?: string; lugar?: "urbana" | "rural" | "fuera" }

async function locales(app: Entorno): Promise<Estadisticas> {
  const personas = ((await app.almacen.listar("personas")) as PersonaLocal[]).filter((p) => !p.eliminado_en && p.estado !== "solicito_eliminacion" && p.nombre_visible);
  const viviendas = (await app.almacen.listar("viviendas")) as Record<string, unknown>[];
  const hogares = (await app.almacen.listar("hogares")) as Record<string, unknown>[];
  return { alcance: "propio", sensibles: false, personas: personas.length, clases: conteoLocal(personas, viviendas, hogares), viviendas: viviendas.length, local: true };
}

/** null si no hubo forma de traerlas (el servidor falló y el teléfono no tiene nada). */
export async function cargarCifras(app: Entorno, f: FiltrosCifras): Promise<{ datos: Estadisticas; aviso?: string }> {
  if (app.practica) return { datos: await locales(app), aviso: "Modo práctica: cifras con los datos de ejemplo del teléfono." };
  if (!app.conectado) return { datos: await locales(app), aviso: "Sin señal: se cuentan las personas guardadas en este teléfono. Con señal se ven todas las estadísticas." };
  const { data, error } = await cliente.rpc("rpc_estadisticas", { p: f });
  if (error || !data) {
    const sinFuncion = /PGRST202|Could not find the function/i.test(`${error?.message ?? ""} ${(error as { code?: string } | null)?.code ?? ""}`);
    return { datos: await locales(app), aviso: sinFuncion ? "Las estadísticas completas se activan cuando se actualice el servidor (migración 0023)."
      : "No se pudieron traer las estadísticas del servidor: se ven las del teléfono." };
  }
  return { datos: data as Estadisticas };
}

/** Arma el PDF y abre «Compartir» (WhatsApp, guardar en el teléfono…). */
export async function exportarCifras(app: Entorno, temas: Tema[], meta: MetaDocumento, filtros: FiltrosCifras): Promise<void> {
  const Print = await import("expo-print");
  const Sharing = await import("expo-sharing");
  const { uri } = await Print.printToFileAsync({ html: htmlDocumento(temas, meta) });
  if (app.conectado && !app.practica) {
    cliente.rpc("rpc_estadisticas_exportadas", { p: filtros }).then(() => undefined, () => undefined);
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Estadísticas de Pijao Nos Une", UTI: "com.adobe.pdf" });
  } else {
    await Print.printAsync({ uri });
  }
}
