// Equipo en terreno para el Director y el Administrador (0024): quién está en jornada y dónde, su recorrido y las alertas
// de terreno. Necesita señal (son datos en vivo). Si el servidor todavía no tiene la 0024, usa el panel de seguridad (0018).
import type { SupabaseClient } from "@supabase/supabase-js";
import { deSeguridadPanel, type AlertaTerreno, type MiembroTerreno } from "../core/terreno";

const NO_EXISTE = new Set(["PGRST202", "42883"]);   // la función no existe en el servidor (todavía sin la 0024)

export interface PuntoRecorrido { lat: number; lng: number; precision_m: number | null; tomada_en: string }

export async function equipoEnTerreno(cliente: SupabaseClient): Promise<MiembroTerreno[]> {
  const r = await cliente.rpc("rpc_equipo_en_terreno");
  if (!r.error) return (r.data as MiembroTerreno[] | null) ?? [];
  if (!NO_EXISTE.has(r.error.code ?? "")) throw new Error(r.error.message);
  const s = await cliente.rpc("rpc_seguridad_panel");
  if (s.error) throw new Error(s.error.message);
  return deSeguridadPanel(((s.data as { jornadas?: Parameters<typeof deSeguridadPanel>[0] }) ?? {}).jornadas ?? []);
}

export async function recorridoJornada(cliente: SupabaseClient, jornadaId: string): Promise<PuntoRecorrido[]> {
  const r = await cliente.rpc("rpc_recorrido_jornada", { p_jornada: jornadaId });
  if (r.error) return [];
  return (r.data as PuntoRecorrido[] | null) ?? [];
}

/** Alertas de terreno sin atender (vacío si el servidor todavía no tiene la 0024). */
export async function alertasTerrenoAbiertas(cliente: SupabaseClient): Promise<AlertaTerreno[]> {
  const r = await cliente.rpc("rpc_alertas_terreno");
  if (r.error) return [];
  return ((r.data as AlertaTerreno[] | null) ?? []).filter((a) => !a.atendida_en);
}

export async function atenderAlertaTerreno(cliente: SupabaseClient, id: string): Promise<boolean> {
  const r = await cliente.rpc("rpc_atender_alerta_terreno", { p_id: id });
  return !r.error;
}
