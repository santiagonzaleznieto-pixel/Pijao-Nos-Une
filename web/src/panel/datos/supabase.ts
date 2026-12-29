// Fuente real: Supabase con la clave pública. Lo que el panel puede ver y hacer lo deciden las reglas por fila
// y las funciones rpc_* del servidor (0005, 0007, 0013, 0014); aquí no hay ninguna regla de seguridad propia.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../config";
import { mensajeDeError } from "../../logica/utiles";
import { diaMas } from "../../logica/utiles";
import { limpiarFiltros } from "@nucleo/personas";
import { deSeguridadPanel, type AlertaTerreno, type MiembroTerreno } from "@nucleo/terreno";
import type {
  ClasificacionesPanel, Duplicados, EventoHistoria, FiltrosPersonas, InformeSemanal, PersonaLista, ResumenPersonas, SensiblesPanel, Verificaciones,
} from "./tipos";
import type { AlertaCalidadPanel, CumpleaneroPanel, EventoPanel, IncidentePanel, InformePanel, NecesidadPanel, NuevaTarea, NuevoEvento, PuntoRecorrido, Seguridad, TareaPanel } from "./tipos";
import type {
  AvisoPanel, MetricasPiloto, CasaPanel, Colaborador, DefPermiso, Dispositivo, TelefonoPorAprobar, FilaAuditoria, FiltrosAuditoria, Fuente, Invitacion, OpcionCatalogo, PerfilPanel,
  PermisoOtorgado, Plantilla, PuntoMapa, Resumen, Salud, Sesion, Solicitud, TextoLegal, ValorConfig, Zona,
} from "./tipos";

export class ErrorPanel extends Error {}

const POR_PAGINA = 50;

export class FuenteSupabase implements Fuente {
  readonly modo = "real" as const;
  private sb: SupabaseClient;

  constructor() {
    this.sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        // La sesión del panel vive solo en esta pestaña: al cerrarla, hay que volver a entrar (computadores compartidos).
        storage: window.sessionStorage,
        storageKey: "pijao-panel",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }

  // ------------------------------------------------------------------------------------------- utilidades

  private async rpc<T>(funcion: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await this.sb.rpc(funcion, args);
    if (error) throw new ErrorPanel(mensajeDeError(error));
    return data as T;
  }

  private async leer<T>(consulta: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
    const { data, error } = await consulta;
    if (error) throw new ErrorPanel(mensajeDeError(error));
    return (data ?? []) as T;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async contar(tabla: string, filtro: (q: any) => PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
    const { count, error } = await filtro(this.sb.from(tabla).select("*", { count: "exact", head: true }));
    if (error) throw new ErrorPanel(mensajeDeError(error));
    return count ?? 0;
  }

  // ------------------------------------------------------------------------------------------- sesión

  async estado(): Promise<Sesion> {
    const { data: s } = await this.sb.auth.getSession();
    if (!s.session) return { fase: "fuera" };
    // 0020: sin verificación en dos pasos (decisión del dueño): con la contraseña se entra directo.
    const p = await this.rpc<Record<string, unknown>>("rpc_mi_perfil");
    const perfil: PerfilPanel = { id: String(p.id), nombre: String(p.nombre ?? ""), rol: p.rol as PerfilPanel["rol"], estado: String(p.estado) };
    if (!p.existe || (perfil.rol !== "admin" && perfil.rol !== "director") || perfil.estado !== "activo") {
      await this.sb.auth.signOut();
      return { fase: "sin_permiso", mensaje: "Este panel es solo para el Director y el Administrador. Los colaboradores usan la app del teléfono." };
    }
    // 0026: sin aplicación autenticadora; falta el código que le aparece en la app de su teléfono.
    const verificado = await this.sb.rpc("rpc_panel_verificado");
    if (verificado.error && verificado.error.code !== "PGRST202") throw new ErrorPanel(mensajeDeError(verificado.error));
    if (!verificado.error && verificado.data !== true) return { fase: "codigo_app", expiraEn: null };
    let inactividadMin = 15;
    const { data: cfg } = await this.sb.from("configuracion").select("valor").eq("clave", "panel_inactividad_min").maybeSingle();
    if (cfg && typeof cfg.valor === "number" && cfg.valor > 0) inactividadMin = cfg.valor;
    return { fase: "dentro", perfil, inactividadMin };
  }

  async entrar(correo: string, clave: string): Promise<Sesion> {
    const { error } = await this.sb.auth.signInWithPassword({ email: correo.trim(), password: clave });
    if (error) throw new ErrorPanel(mensajeDeError(error));
    return this.estado();
  }

  async pedirCodigoApp(): Promise<{ expiraEn: string | null }> {
    const r = await this.rpc<{ expira_en?: string } | null>("rpc_panel_pedir_codigo");
    return { expiraEn: r?.expira_en ?? null };
  }

  async verificarCodigo(codigo: string): Promise<Sesion> {
    const r = await this.rpc<{ ok: boolean; mensaje?: string }>("rpc_panel_confirmar_codigo", { p_codigo: codigo.replace(/\s/g, "") });
    if (!r?.ok) throw new ErrorPanel(r?.mensaje ?? "El código no coincide. Revise el que le aparece en la app.");
    return this.estado();
  }

  async salir(): Promise<void> {
    await this.sb.auth.signOut();
  }

  async borrar(tabla: string, id: string, motivo: string) { await this.rpc("rpc_admin_borrar", { p_tabla: tabla, p_id: id, p_motivo: motivo }); }
  async borrarTodo(confirmacion: string) { await this.rpc("rpc_admin_borrar_todo", { p_confirmacion: confirmacion }); }

  // ------------------------------------------------------------------------------------------- inicio

  async resumen(): Promise<Resumen> {
    const hoy = new Date().toISOString().slice(0, 10);
    const [pendientes, activos, invitacionesVigentes, titularesPendientes, titularesVencidos, alertasAbiertas] = await Promise.all([
      this.contar("perfiles", (q) => q.eq("estado", "pendiente")),
      this.contar("perfiles", (q) => q.eq("estado", "activo")),
      this.contar("invitaciones", (q) => q.eq("estado", "pendiente").gt("expira_en", new Date().toISOString())),
      this.contar("solicitudes_titulares", (q) => q.in("estado", ["recibida", "en_proceso"])),
      this.contar("solicitudes_titulares", (q) => q.in("estado", ["recibida", "en_proceso"]).lt("plazo_interno", hoy)),
      this.contar("alertas_calidad", (q) => q.is("resuelta_en", null)),
    ]);
    return { pendientes, activos, invitacionesVigentes, titularesPendientes, titularesVencidos, alertasAbiertas };
  }
  avisos() { return this.rpc<AvisoPanel[]>("rpc_mis_avisos"); }
  async avisoLeido(id: string) { await this.rpc("rpc_aviso_leido", { p_id: id }); }
  metricasPiloto(desde: string | null, hasta: string | null) {
    return this.rpc<MetricasPiloto>("rpc_metricas_piloto", { p_desde: desde, p_hasta: hasta });
  }

  // ------------------------------------------------------------------------------------------- P-36

  colaboradores() {
    return this.leer<Colaborador[]>(this.sb.from("perfiles").select(
      "id,nombre_completo,celular,correo,rol,estado,tipo_vinculacion,es_servidor_publico,es_contratista_estado," +
      "contacto_emergencia_nombre,contacto_emergencia_celular,curso_aprobado_en,curso_puntaje,acuerdos_aceptados_en," +
      "acuerdos_version,motivo_estado,ultimo_acceso,creado_en").order("nombre_completo"));
  }
  invitaciones() {
    return this.leer<Invitacion[]>(this.sb.from("invitaciones")
      .select("id,codigo,nombre,celular,correo,rol_destino,creado_en,expira_en,estado,usada_en")
      .order("creado_en", { ascending: false }).limit(200));
  }
  async invitar(nombre: string, celular: string | null, correo: string | null, rol: string) {
    return this.rpc<{ codigo: string; expira_en: string }>("rpc_invitar", { p_nombre: nombre, p_celular: celular, p_correo: correo, p_rol: rol });
  }
  async aprobar(id: string) { await this.rpc("rpc_aprobar_usuario", { p_id: id }); }
  async rechazar(id: string, motivo: string) { await this.rpc("rpc_rechazar_usuario", { p_id: id, p_motivo: motivo }); }
  async suspender(id: string, motivo: string) { await this.rpc("rpc_suspender_usuario", { p_id: id, p_motivo: motivo }); }
  async reactivar(id: string) { await this.rpc("rpc_reactivar_usuario", { p_id: id }); }
  async darDeBaja(id: string, motivo: string) { await this.rpc("rpc_baja_usuario", { p_id: id, p_motivo: motivo }); }
  async designarDirector(id: string) { await this.rpc("rpc_designar_director", { p_id: id }); }
  dispositivosDe(id: string) {
    return this.leer<Dispositivo[]>(this.sb.from("dispositivos")
      .select("id,usuario_id,modelo,plataforma,version_app,ultimo_acceso,activo,reportado_perdido_en,cola_pendiente,ultima_sincronizacion,espacio_libre_mb,bateria_pct")
      .eq("usuario_id", id).order("ultimo_acceso", { ascending: false }));
  }
  async reportarPerdido(dispositivoId: string) { await this.rpc("rpc_reportar_perdido", { p_dispositivo: dispositivoId }); }
  codigoAcceso(id: string) { return this.rpc<{ codigo: string; expira_en: string }>("rpc_codigo_acceso", { p_usuario: id }); }
  telefonosPorAprobar() { return this.rpc<TelefonoPorAprobar[]>("rpc_dispositivos_por_aprobar"); }
  async aprobarTelefono(dispositivoId: string) { await this.rpc("rpc_dispositivo_aprobar", { p_dispositivo: dispositivoId }); }

  // ------------------------------------------------------------------------------------------- P-37

  catalogoPermisos() { return this.leer<DefPermiso[]>(this.sb.from("permisos_catalogo").select("*").order("codigo")); }
  permisosDe(id: string) {
    return this.leer<PermisoOtorgado[]>(this.sb.from("permisos_opcionales").select("*").eq("usuario_id", id).eq("activo", true));
  }
  plantillas() { return this.leer<Plantilla[]>(this.sb.from("plantillas_permisos").select("*").order("nombre")); }
  zonas() { return this.leer<Zona[]>(this.sb.from("zonas").select("id,nombre,tipo").eq("activo", true).order("nombre")); }
  async fijarPermiso(usuario: string, codigo: string, activo: boolean, vence: string | null, zonas: string[] | null, motivo: string | null) {
    await this.rpc("rpc_set_permiso", { p_usuario: usuario, p_codigo: codigo, p_activo: activo, p_vence: vence, p_zonas: zonas, p_motivo: motivo });
  }
  async aplicarPlantilla(usuario: string, nombre: string, vence: string | null, zonas: string[] | null) {
    await this.rpc("rpc_aplicar_plantilla", { p_usuario: usuario, p_nombre: nombre, p_vence: vence, p_zonas: zonas });
  }

  // ------------------------------------------------------------------------------------------- P-41

  async auditoria(f: FiltrosAuditoria, pagina: number, tecnica: boolean) {
    let q = this.sb.from("auditoria")
      .select(`id,seq,creado_en,usuario_id,actor_rol,accion,entidad,entidad_id,detalle${tecnica ? ",ip,hash" : ""}`)
      .order("id", { ascending: false })
      .range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA);   // uno de más para saber si hay otra página
    if (f.desde) q = q.gte("creado_en", `${f.desde}T00:00:00-05:00`);
    if (f.hasta) q = q.lte("creado_en", `${f.hasta}T23:59:59.999-05:00`);
    if (f.usuario) q = q.eq("usuario_id", f.usuario);
    if (f.accion) q = q.eq("accion", f.accion);
    if (f.registro) q = q.eq("entidad_id", f.registro.trim());
    const filas = await this.leer<FilaAuditoria[]>(q);
    return { filas: filas.slice(0, POR_PAGINA), hayMas: filas.length > POR_PAGINA };
  }
  async exportarAuditoria(f: FiltrosAuditoria, motivo: string) {
    const r = await this.rpc<{ filas: FilaAuditoria[] }>("rpc_auditoria_exportar", {
      p_motivo: motivo,
      p_desde: f.desde ? `${f.desde}T00:00:00-05:00` : null,
      p_hasta: f.hasta ? `${f.hasta}T23:59:59.999-05:00` : null,
      p_usuario: f.usuario || null, p_accion: f.accion || null, p_entidad_id: f.registro?.trim() || null,
    });
    return r.filas;
  }
  verificarCadena() { return this.rpc<{ integra: boolean; revisados: number; primer_id_roto?: number }>("rpc_verificar_auditoria"); }

  // ------------------------------------------------------------------------------------------- P-42

  configuracion() {
    return this.leer<ValorConfig[]>(this.sb.from("configuracion").select("clave,valor,descripcion,actualizado_en").order("clave"));
  }
  async guardarConfig(clave: string, valor: unknown) { await this.rpc("rpc_config_guardar", { p_clave: clave, p_valor: valor }); }
  catalogos() {
    return this.leer<OpcionCatalogo[]>(this.sb.from("catalogos").select("id,catalogo,clave,etiqueta,orden,activo")
      .order("catalogo").order("orden"));
  }
  async guardarOpcion(catalogo: string, clave: string, etiqueta: string, orden: number, activo: boolean) {
    await this.rpc("rpc_catalogo_guardar", { p_catalogo: catalogo, p_clave: clave, p_etiqueta: etiqueta, p_orden: orden, p_activo: activo });
  }
  textos() {
    return this.leer<TextoLegal[]>(this.sb.from("textos_legales").select("id,tipo,version,contenido,vigente,es_borrador,creado_en")
      .order("creado_en", { ascending: false }));
  }
  async publicarTexto(tipo: string, version: string, contenido: string, aprobado: boolean) {
    await this.rpc("rpc_texto_legal_publicar", { p_tipo: tipo, p_version: version, p_contenido: contenido, p_aprobado_abogado: aprobado });
  }
  async guardarPlantilla(nombre: string, codigos: string[], limitarAZona: boolean) {
    await this.rpc("rpc_plantilla_guardar", { p_nombre: nombre, p_codigos: codigos, p_limitar_a_zona: limitarAZona });
  }
  async eliminarPlantilla(nombre: string) { await this.rpc("rpc_plantilla_eliminar", { p_nombre: nombre }); }

  // ------------------------------------------------------------------------------------------- P-43

  salud() { return this.rpc<Salud>("rpc_salud_sistema"); }
  async latenciaMs() {
    const t0 = performance.now();
    await this.rpc("ping");
    return Math.round(performance.now() - t0);
  }

  // ------------------------------------------------------------------------------------------- P-35

  solicitudes() {
    return this.leer<Solicitud[]>(this.sb.from("solicitudes_titulares").select("*").order("recibido_en", { ascending: false }).limit(500));
  }
  async resolverSolicitud(id: string, estado: string, respuesta: string) {
    await this.rpc("rpc_resolver_titular", { p_id: id, p_estado: estado, p_respuesta: respuesta });
  }

  // ------------------------------------------------------------------------------------------- mapa

  async casa(id: string): Promise<CasaPanel | null> {
    const de = (tabla: string) => this.leer<Record<string, unknown>[]>(this.sb.from(tabla).select("*").eq("vivienda_id", id).is("eliminado_en", null));
    const [viv, hogares, personas, visitas, necesidades, fotos] = await Promise.all([
      this.leer<Record<string, unknown>[]>(this.sb.from("viviendas").select("*").eq("id", id).limit(1)),
      de("hogares"), de("personas_v"), de("visitas"), de("necesidades"), de("fotos"),
    ]);
    if (!viv.length) return null;
    // Solo fachada, entorno y problema: la foto de la autorización en papel tiene firma y datos personales.
    const visibles = fotos.filter((f) => ["fachada", "entorno", "problema"].includes(String(f.tipo)) && f.subida !== false);
    let urls: Record<string, string | null> = {};
    if (visibles.length) {
      const { data } = await this.sb.storage.from("fotos").createSignedUrls(visibles.map((f) => String(f.storage_path)), 600);
      urls = Object.fromEntries((data ?? []).map((u) => [u.path ?? "", u.error ? null : u.signedUrl]));
    }
    return {
      datos: { vivienda: viv[0], hogares, personas, visitas, necesidades, fotos },
      fotos: visibles.map((f) => ({ id: String(f.id), tipo: String(f.tipo), url: urls[String(f.storage_path)] ?? null })),
    };
  }

  private sinPostura = false;   // 0025: el servidor todavía no tiene la columna «postura»
  async puntosMapa(): Promise<PuntoMapa[]> {
    // Supabase entrega máximo 1.000 filas por consulta: se pide por tramos (Pijao tiene unas pocas miles de viviendas).
    const todos: PuntoMapa[] = [];
    const columnas = this.sinPostura ? "id,lat,lng,estado,zona_id" : "id,lat,lng,estado,zona_id,postura";
    try {
      for (let desde = 0; desde < 20000; desde += 1000) {
        const tramo = await this.leer<PuntoMapa[]>(this.sb.from("viviendas").select(columnas).order("id").range(desde, desde + 999));
        todos.push(...tramo);
        if (tramo.length < 1000) break;
      }
    } catch (e) {
      if (!this.sinPostura && /postura/i.test(e instanceof Error ? e.message : String(e))) { this.sinPostura = true; return this.puntosMapa(); }
      throw e;
    }
    return todos;
  }

  // ------------------------------------------------------------------------------------------- Fase 3

  seguridad() { return this.rpc<Seguridad>("rpc_seguridad_panel"); }
  async atenderSos(id: string) { await this.rpc("rpc_atender_sos", { p_id: id }); }
  // 0024. Si el servidor todavía no la tiene (la función no existe), el mapa usa las jornadas del panel de seguridad.
  async equipoEnTerreno(): Promise<MiembroTerreno[]> {
    const { data, error } = await this.sb.rpc("rpc_equipo_en_terreno");
    if (!error) return (data as MiembroTerreno[] | null) ?? [];
    if (error.code !== "PGRST202") throw new ErrorPanel(mensajeDeError(error));
    return deSeguridadPanel((await this.seguridad()).jornadas);
  }
  async recorridoJornada(jornadaId: string) { return (await this.rpc<PuntoRecorrido[] | null>("rpc_recorrido_jornada", { p_jornada: jornadaId })) ?? []; }
  async alertasTerreno(): Promise<AlertaTerreno[]> {
    const { data, error } = await this.sb.rpc("rpc_alertas_terreno");
    if (error) { if (error.code === "PGRST202") return []; throw new ErrorPanel(mensajeDeError(error)); }
    return (data as AlertaTerreno[] | null) ?? [];
  }
  async atenderAlertaTerreno(id: string) { await this.rpc("rpc_atender_alerta_terreno", { p_id: id }); }
  incidentes() {
    return this.leer<IncidentePanel[]>(this.sb.from("incidentes").select("id, tipo, descripcion, lat, lng, estado, resolucion, creado_en").order("creado_en", { ascending: false }).limit(300));
  }
  async estadoIncidente(id: string, estado: string, resolucion: string) { await this.rpc("rpc_incidente_estado", { p_id: id, p_estado: estado, p_resolucion: resolucion }); }
  necesidades() {
    return this.leer<NecesidadPanel[]>(this.sb.from("necesidades").select("id, tema, texto, alcance, estado, prioridad, desea_respuesta, creado_en")
      .is("eliminado_en", null).order("creado_en", { ascending: false }).limit(1000));
  }
  async estadoNecesidad(id: string, estado: string) { await this.rpc("rpc_necesidad_estado", { p_id: id, p_estado: estado }); }
  alertasCalidad() {
    return this.leer<AlertaCalidadPanel[]>(this.sb.from("alertas_calidad").select("id, tipo, severidad, detalle, creada_en, resuelta_en, resolucion").order("creada_en", { ascending: false }).limit(300));
  }
  async resolverAlerta(id: string, resolucion: string) { await this.rpc("rpc_resolver_alerta", { p_id: id, p_resolucion: resolucion }); }
  async cumpleanerosHoy(): Promise<CumpleaneroPanel[]> {
    const [, m, d] = diaMas(0).split("-").map(Number);
    const filas = await this.leer<Record<string, unknown>[]>(this.sb.from("personas_v").select("id, nombre_visible, edad_anios, tiene_contacto_autorizado, cumple_mes, cumple_dia, estado")
      .eq("estado", "activa").eq("cumple_mes", m).in("cumple_dia", m === 2 && d === 28 ? [28, 29] : [d]).limit(500));
    return filas.map((p) => ({ id: String(p.id), nombre: String(p.nombre_visible ?? "Persona"), edad: (p.edad_anios as number) ?? null, contactable: p.tiene_contacto_autorizado === true }));
  }

  tareasEquipo() {
    return this.leer<TareaPanel[]>(this.sb.from("tareas").select("id, titulo, descripcion, tipo, estado, prioridad, fecha_limite, asignado_a, creado_en")
      .order("creado_en", { ascending: false }).limit(500));
  }
  async crearTarea(t: NuevaTarea) {
    await this.rpc("rpc_crear_tarea", { p: { ...t, fecha_limite: t.fecha_limite ? `${t.fecha_limite}T23:59:00-05:00` : null } });
  }
  async informe(desde: string): Promise<InformePanel> {
    const d = `${desde}T00:00:00-05:00`;
    const hoy = new Date().toISOString();
    const [visitas, verdes, amarillas, rojas, viviendas_nuevas, personas_nuevas, alertas_abiertas, incidentes_abiertos, sos_sin_atender, tareas_vencidas, colaboradores_activos, nec] = await Promise.all([
      this.contar("visitas", (q) => q.is("eliminado_en", null).gte("fecha", d)),
      this.contar("visitas", (q) => q.is("eliminado_en", null).gte("fecha", d).eq("calidad", "verde")),
      this.contar("visitas", (q) => q.is("eliminado_en", null).gte("fecha", d).eq("calidad", "amarillo")),
      this.contar("visitas", (q) => q.is("eliminado_en", null).gte("fecha", d).eq("calidad", "rojo")),
      this.contar("viviendas", (q) => q.is("eliminado_en", null).gte("creado_en", d)),
      // `personas` no se puede leer directo (RLS sin lectura): se cuenta en la vista protegida, igual que en el resto del panel.
      this.contar("personas_v", (q) => q.is("eliminado_en", null).gte("creado_en", d)),
      this.contar("alertas_calidad", (q) => q.is("resuelta_en", null)),
      this.contar("incidentes", (q) => q.neq("estado", "resuelto")),
      this.contar("sos_alertas", (q) => q.is("atendida_en", null)),
      this.contar("tareas", (q) => q.in("estado", ["pendiente", "en_curso", "bloqueada"]).lt("fecha_limite", hoy)),
      this.contar("perfiles", (q) => q.eq("estado", "activo")),
      this.leer<{ tema: string | null }[]>(this.sb.from("necesidades").select("tema").is("eliminado_en", null).gte("creado_en", d).limit(5000)),
    ]);
    const m = new Map<string, number>();
    for (const n of nec) m.set(n.tema ?? "otro", (m.get(n.tema ?? "otro") ?? 0) + 1);
    return { desde, visitas, verdes, amarillas, rojas, viviendas_nuevas, personas_nuevas, alertas_abiertas, incidentes_abiertos, sos_sin_atender, tareas_vencidas,
      colaboradores_activos, necesidades_por_tema: [...m.entries()].map(([tema, n]) => ({ tema, n })).sort((a, b) => b.n - a.n).slice(0, 6) };
  }

  eventosEquipo() {
    return this.leer<EventoPanel[]>(this.sb.from("eventos").select("id, titulo, tipo, descripcion, lugar, inicio, fin").is("eliminado_en", null)
      .gte("inicio", new Date(Date.now() - 86400_000).toISOString()).order("inicio").limit(200));
  }
  async guardarEvento(e: NuevoEvento) { await this.rpc("rpc_evento_guardar", { p: e }); }
  async cancelarEvento(id: string) { await this.rpc("rpc_evento_cancelar", { p_id: id }); }

  // ------------------------------------------------------------------------------------------- 0021
  personas(f: FiltrosPersonas, desde: number) {
    return this.rpc<{ total: number; filas: PersonaLista[] }>("rpc_personas_lista", { p: { ...limpiarFiltros(f), desde, limite: 50 } });
  }
  resumenPersonas() { return this.rpc<ResumenPersonas>("rpc_personas_resumen"); }
  // 0022
  clasificaciones() { return this.rpc<ClasificacionesPanel>("rpc_personas_clasificaciones"); }
  estadisticas(f: { fecha_desde?: string; lugar?: string }) { return this.rpc<import("@nucleo/cifras").Estadisticas>("rpc_estadisticas", { p: f }); }
  async estadisticasExportadas(f: { fecha_desde?: string; lugar?: string }) { await this.rpc("rpc_estadisticas_exportadas", { p: f }); }
  sensibles(id: string) { return this.rpc<SensiblesPanel>("rpc_persona_sensibles", { p_id: id }); }
  historiaPersona(id: string) { return this.rpc<EventoHistoria[]>("rpc_persona_historia", { p_id: id }); }
  async guardarVotacion(id: string, vota: string | null, puesto: string | null, mesa: string | null) {
    await this.rpc("rpc_persona_votacion", { p_id: id, p_vota: vota, p_puesto: puesto, p_mesa: mesa });
  }
  duplicados() { return this.rpc<Duplicados>("rpc_duplicados"); }
  async descartarDuplicado(tipo: "vivienda" | "persona", a: string, b: string) { await this.rpc("rpc_duplicado_descartar", { p_tipo: tipo, p_a: a, p_b: b }); }
  async fusionar(tipo: "vivienda" | "persona", conservar: string, absorber: string, motivo: string) {
    await this.rpc(tipo === "vivienda" ? "rpc_fusionar_viviendas" : "rpc_fusionar_personas", { p_conservar: conservar, p_absorber: absorber, p_motivo: motivo || null });
  }
  verificaciones(semana: string | null) { return this.rpc<Verificaciones>("rpc_verificaciones", { p_semana: semana }); }
  sortearVerificaciones(semana: string | null) {
    return this.rpc<{ semana: string; total_visitas: number; sorteadas: number; ya_estaba: boolean }>("rpc_sortear_verificaciones", { p_semana: semana });
  }
  async resultadoVerificacion(id: string, estado: string, notas: string) {
    await this.rpc("rpc_verificacion_resultado", { p_id: id, p_estado: estado, p_notas: notas || null });
  }
  informeSemanal(semana: string | null) { return this.rpc<InformeSemanal>("rpc_informe_semana", { p_semana: semana }); }
}
