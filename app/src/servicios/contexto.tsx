// Contexto de la app: une la base local, el servidor, la sincronización, la sesión y el perfil.
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as Device from "expo-device";
import * as LocalAuthentication from "expo-local-authentication";
import * as Network from "expo-network";
import * as ScreenCapture from "expo-screen-capture";
import * as SecureStore from "expo-secure-store";
import JailMonkey from "jail-monkey";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { avisosVisibles, type AvisoCuenta } from "../core/acceso";
import { colaAtrasada, type Metrica, type TipoMetrica } from "../core/metricas";
import { configurarGeneradorId } from "../core/ids";
import { Perfil, type PerfilDatos } from "../core/permisos";
import { param, type Params } from "../core/reglas";
import { AlmacenSqlite } from "../datos/almacen-sqlite";
import { crearCliente, RemotoSupabase } from "../datos/remoto-supabase";
import { MotorSync, type ResultadoSync } from "../datos/sync";
import type { Almacen } from "../datos/tipos";
import { anotarMetrica, enviarMetricas } from "./metricas";
import { RemotoPractica } from "./practica";
import { ServicioSesion } from "./sesion";
import { configurarEnvioDirecto } from "./ubicacionFondo";
import { VERSION_APP } from "./version";

configurarGeneradorId(() => Crypto.randomUUID());

const extra = (Constants.expoConfig?.extra ?? {}) as { supabaseUrl: string; supabaseAnonKey: string; paginaMisDatos?: string };
export const cliente = crearCliente(extra.supabaseUrl, extra.supabaseAnonKey);
export const PAGINAS = { misDatos: extra.paginaMisDatos ?? "" };

// 0024: si Android cerró la app pero el servicio de la jornada sigue vivo, sus puntos salen directo con esta conexión.
configurarEnvioDirecto(async (puntos) => { await cliente.rpc("rpc_ubicaciones", { p: puntos }); });

const CLAVE_PRACTICA = "pijao_modo_practica";
const CLAVE_DISPOSITIVO = "pijao_id_dispositivo";

async function idDispositivo(): Promise<string> {
  let id = await SecureStore.getItemAsync(CLAVE_DISPOSITIVO);
  if (!id) { id = Crypto.randomUUID(); await SecureStore.setItemAsync(CLAVE_DISPOSITIVO, id); }
  return id;
}

export interface EstadoCola { pendientes: number; cuarentena: number; masAntiguo: string | null }

interface ContextoApp {
  listo: boolean;
  practica: boolean;
  usuarioId: string | null;
  perfil: Perfil | null;
  params: Params;
  almacen: Almacen;
  sesion: ServicioSesion;
  conectado: boolean;
  bloqueado: boolean;
  telefonoModificado: boolean;
  actualizacionObligatoria: boolean;
  cola: EstadoCola;
  ultimaSync: ResultadoSync | null;
  ultimaSyncEn: string | null;
  version: number;                       // cambia cuando hay datos nuevos: las pantallas se refrescan
  sincronizar: () => Promise<ResultadoSync | null>;
  recargarPerfil: () => Promise<void>;
  cambiarPractica: (activar: boolean) => Promise<void>;
  desbloquear: () => Promise<void>;
  avisarCambio: () => void;
  /** Enlace temporal de una foto guardada en el servidor (P-10 y P-13). */
  urlFoto: (ruta: string) => Promise<string | null>;
  /** 4.10 y P-07: avisos de la cuenta (teléfono nuevo, contraseña cambiada) sin leer. */
  avisos: AvisoCuenta[];
  descartarAviso: (id: string) => Promise<void>;
  /** «No fui yo»: cierra el teléfono del aviso y lo marca como leído. */
  noFuiYo: (aviso: AvisoCuenta) => Promise<void>;
  /** 5.16: «Ocultar pantalla». Tapa todo al instante; para volver se confirma con huella o rostro. */
  oculto: boolean;
  ocultarPantalla: () => void;
  /** 22.3: anota una métrica del piloto sin datos personales (no hace nada en el modo práctica). */
  metrica: (tipo: TipoMetrica, valor?: number | null, detalle?: string | null) => void;
}

const Ctx = createContext<ContextoApp | null>(null);

export function useApp(): ContextoApp {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp fuera del ProveedorApp");
  return c;
}

export function ProveedorApp({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false);
  const [practica, setPractica] = useState(false);
  const [almacen, setAlmacen] = useState<Almacen | null>(null);
  const [usuarioId, setUsuarioId] = useState<string | null>(null);
  const [perfilDatos, setPerfilDatos] = useState<PerfilDatos | null>(null);
  const [params, setParams] = useState<Params>({});
  const [conectado, setConectado] = useState(true);
  const [bloqueado, setBloqueado] = useState(false);
  const [oculto, setOculto] = useState(false);
  const [cola, setCola] = useState<EstadoCola>({ pendientes: 0, cuarentena: 0, masAntiguo: null });
  const [ultimaSync, setUltimaSync] = useState<ResultadoSync | null>(null);
  const [ultimaSyncEn, setUltimaSyncEn] = useState<string | null>(null);
  const [actualizacionObligatoria, setActualizacionObligatoria] = useState(false);
  const [version, setVersion] = useState(0);
  const [avisos, setAvisos] = useState<AvisoCuenta[]>([]);
  const miDispositivo = useRef<string | null>(null);
  const enSegundoPlanDesde = useRef<number | null>(null);
  const uidRef = useRef<string | null>(null);
  uidRef.current = usuarioId;
  // 3 de diciembre de 2026: la sincronización dependía de `ultimaSyncEn` y de `params`, que cambian en CADA sincronización:
  // cada vuelta creaba una función nueva que volvía a sincronizar, sin parar. Las pantallas recargaban varias veces por
  // segundo (Cifras y la ficha del mapa parpadeaban) y el teléfono le pedía datos al servidor una y otra vez. Ahora esos
  // valores se leen de referencias y la sincronización solo cambia cuando cambia la base, la sesión o el modo práctica.
  const paramsRef = useRef<Params>({});
  paramsRef.current = params;
  const ultimaSyncEnRef = useRef<string | null>(null);
  ultimaSyncEnRef.current = ultimaSyncEn;
  const perfilRef = useRef<PerfilDatos | null>(null);
  perfilRef.current = perfilDatos;
  const sincronizando = useRef<Promise<ResultadoSync | null> | null>(null);
  const conectadoRef = useRef(true);
  /** Guarda los parámetros solo si cambió su contenido (leerlos de la base da un objeto nuevo cada vez). */
  const ponerParams = useCallback((p: Params) => setParams((prev) => (JSON.stringify(prev) === JSON.stringify(p) ? prev : p)), []);
  const telefonoModificado = useMemo(() => { try { return JailMonkey.isJailBroken(); } catch { return false; } }, []);

  // M6 / 5.16: sin capturas de pantalla en toda la app.
  useEffect(() => { ScreenCapture.preventScreenCaptureAsync().catch(() => undefined); }, []);

  // Abre la base (real o de práctica) y la sesión guardada.
  useEffect(() => {
    (async () => {
      const p = (await SecureStore.getItemAsync(CLAVE_PRACTICA)) === "1";
      setPractica(p);
      const a = await AlmacenSqlite.abrir(p ? "practica" : "pijao");
      setAlmacen(a);
      ponerParams(((await a.getMeta<Params>("params")) ?? {}) as Params);
      const { data } = await cliente.auth.getSession();
      setUsuarioId(data.session?.user.id ?? null);
      setListo(true);
    })();
    const { data: sub } = cliente.auth.onAuthStateChange((_e, s) => setUsuarioId(s?.user.id ?? null));
    return () => sub.subscription.unsubscribe();
  }, [ponerParams]);

  const remoto = useMemo(() => (practica ? new RemotoPractica(() => uidRef.current) : new RemotoSupabase(cliente)), [practica]);
  const sesion = useMemo(() => (almacen ? new ServicioSesion(cliente, almacen, VERSION_APP, idDispositivo) : null), [almacen]);
  const motor = useMemo(() => (almacen ? new MotorSync(almacen, remoto, () => uidRef.current, () => undefined, () => paramsRef.current) : null), [almacen, remoto]);

  const refrescarCola = useCallback(async () => {
    if (almacen && usuarioId) setCola(await almacen.contarCola(usuarioId));
  }, [almacen, usuarioId]);

  const recargarPerfil = useCallback(async () => {
    if (!sesion || !usuarioId) { setPerfilDatos(null); return; }
    if (practica) {
      setPerfilDatos({ id: usuarioId, nombre: "Modo práctica", rol: "colaborador", estado: "activo", permisos: {}, zonas: [], aal: "aal1", curso_aprobado: true, acuerdos_ok: true });
      return;
    }
    try {
      const d = await sesion.perfil();
      setPerfilDatos(d);
      await almacen?.setMeta("perfil", d);
    } catch {
      setPerfilDatos((await almacen?.getMeta<PerfilDatos>("perfil")) ?? null);   // sin conexión: el último conocido
    }
  }, [sesion, usuarioId, practica, almacen]);

  useEffect(() => { recargarPerfil(); }, [recargarPerfil]);

  const sincronizar = useCallback((): Promise<ResultadoSync | null> => {
    if (!motor || !almacen || !usuarioId) return Promise.resolve(null);
    if (sincronizando.current) return sincronizando.current;   // nunca dos a la vez: la que pide otra recibe la misma
    const tarea = (async () => {
    const r = await motor.sincronizar();
    setUltimaSync(r);
    if (!r.sinConexion && !r.error) setUltimaSyncEn(new Date().toISOString());
    ponerParams(((await almacen.getMeta<Params>("params")) ?? {}) as Params);
    await refrescarCola();
    // Las pantallas recargan solo si algo cambió (y al recargar ya no vuelven a «Cargando…»).
    if (r.enviados || r.descargados || r.fotos || r.cuarentena || r.reiniciado) setVersion((v) => v + 1);
    if (r.reiniciado) recargarPerfil().catch(() => undefined);   // se borró todo lo local: se vuelve a guardar el perfil
    // Una cuenta que está entrando (acuerdos y curso) o que espera al Director todavía no registra el teléfono: así el
    // servidor viejo, que a esas cuentas les ordenaba borrar y cerrar la sesión, no las saca de la app.
    const entrando = perfilRef.current?.estado === "aprobado" || perfilRef.current?.estado === "pendiente";
    if (sesion && !practica && !r.sinConexion && !entrando) {
      try {
        const c = await almacen.contarCola(usuarioId);
        const l = await sesion.latido({ colaPendiente: c.pendientes + c.cuarentena, ultimaSincronizacion: ultimaSyncEnRef.current, modelo: Device.modelName ?? undefined });
        setActualizacionObligatoria(sesion.necesitaActualizar(l.version_minima));
        if (l.borrar_datos) { setUsuarioId(null); setAvisos([]); setVersion((v) => v + 1); }
        else {
          if (l.dispositivo_id) miDispositivo.current = l.dispositivo_id;
          setAvisos(avisosVisibles(await sesion.avisos(), miDispositivo.current));
        }
      } catch { /* sin conexión: se intenta en la próxima */ }
    }
    if (!practica) {
      // 22.3: problemas de envío para las métricas del piloto (sin el texto del error, que podría traer datos).
      try {
        if (r.error) await anotarMetrica(almacen, VERSION_APP, "envio_error", null, motor.sesionExpirada ? "sesion" : "servidor");
        if (r.cuarentena) await anotarMetrica(almacen, VERSION_APP, "envio_cuarentena", r.cuarentena);
        const c = await almacen.contarCola(usuarioId);
        const hoy = new Date().toISOString().slice(0, 10);
        if (colaAtrasada(c.masAntiguo) && (await almacen.getMeta<string>("metrica_cola_atrasada_dia")) !== hoy) {
          await anotarMetrica(almacen, VERSION_APP, "cola_atrasada", null);
          await almacen.setMeta("metrica_cola_atrasada_dia", hoy);
        }
        if (!r.sinConexion) {
          await enviarMetricas(almacen, async (lote: Metrica[]) => {
            const { error } = await cliente.rpc("rpc_metricas", { p: lote });
            if (error) throw new Error(error.message);
          });
        }
      } catch { /* las métricas nunca frenan el trabajo de campo */ }
    }
    return r;
    })().finally(() => { sincronizando.current = null; });
    sincronizando.current = tarea;
    return tarea;
  }, [motor, almacen, usuarioId, sesion, practica, refrescarCola, recargarPerfil, ponerParams]);
  const sincronizarRef = useRef(sincronizar);
  sincronizarRef.current = sincronizar;

  // 17.3: sincronización automática al abrir, al RECUPERAR la señal (no cada vez que el teléfono repite que hay señal) y
  // cada 5 minutos con la app abierta. Usa la referencia: el efecto no se repite cuando cambia la función.
  useEffect(() => {
    if (!usuarioId || !motor) return;
    sincronizarRef.current();
    const sub = Network.addNetworkStateListener((s) => {
      const en = Boolean(s.isConnected && s.isInternetReachable !== false);
      const antes = conectadoRef.current;
      conectadoRef.current = en;
      setConectado(en);
      if (en && !antes) sincronizarRef.current();
    });
    const t = setInterval(() => { sincronizarRef.current(); }, 5 * 60_000);
    return () => { sub.remove(); clearInterval(t); };
  }, [usuarioId, motor]);

  // 5.16 / 4.10: bloqueo con huella o rostro tras 2 minutos fuera de la app.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (estado) => {
      if (estado !== "active") { enSegundoPlanDesde.current = Date.now(); return; }
      const desde = enSegundoPlanDesde.current;
      if (desde && usuarioId && Date.now() - desde > param(params, "bloqueo_inactividad_min") * 60_000) setBloqueado(true);
      enSegundoPlanDesde.current = null;
    });
    return () => sub.remove();
  }, [usuarioId, params]);

  const desbloquear = useCallback(async () => {
    const tiene = await LocalAuthentication.hasHardwareAsync() && await LocalAuthentication.isEnrolledAsync();
    if (!tiene) { setBloqueado(false); setOculto(false); return; }
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Confirme que es usted", cancelLabel: "Cancelar" });
    if (r.success) { setBloqueado(false); setOculto(false); }
  }, []);

  const ocultarPantalla = useCallback(() => { setOculto(true); setBloqueado(true); }, []);

  const metrica = useCallback((tipo: TipoMetrica, valor: number | null = null, detalle: string | null = null) => {
    if (practica || !almacen) return;
    anotarMetrica(almacen, VERSION_APP, tipo, valor, detalle).catch(() => undefined);
  }, [practica, almacen]);

  const cambiarPractica = useCallback(async (activar: boolean) => {
    await SecureStore.setItemAsync(CLAVE_PRACTICA, activar ? "1" : "0");
    setListo(false);
    setPractica(activar);
    const a = await AlmacenSqlite.abrir(activar ? "practica" : "pijao");
    setAlmacen(a);
    ponerParams(((await a.getMeta<Params>("params")) ?? {}) as Params);
    setVersion((v) => v + 1);
    setListo(true);
  }, [ponerParams]);

  const descartarAviso = useCallback(async (id: string) => {
    setAvisos((a) => a.filter((x) => x.id !== id));
    await sesion?.avisoLeido(id).catch(() => undefined);
  }, [sesion]);

  const noFuiYo = useCallback(async (aviso: AvisoCuenta) => {
    if (!sesion) return;
    if (aviso.datos?.dispositivo_id) await sesion.cerrarDispositivo(aviso.datos.dispositivo_id);
    await descartarAviso(aviso.id);
  }, [sesion, descartarAviso]);

  // El perfil y «avisarCambio» se crean una sola vez por cambio real (antes, uno nuevo con cada cambio del contexto).
  const perfil = useMemo(() => (perfilDatos ? new Perfil(perfilDatos) : null), [perfilDatos]);
  const avisarCambio = useCallback(() => { refrescarCola(); setVersion((v) => v + 1); }, [refrescarCola]);
  const urlFoto = useCallback(async (ruta: string) => (conectado && remoto.urlFoto ? remoto.urlFoto(ruta) : null), [conectado, remoto]);

  const valor = useMemo<ContextoApp | null>(() => (almacen && sesion ? {
    listo, practica, usuarioId, perfil, params, almacen, sesion, conectado, bloqueado,
    telefonoModificado, actualizacionObligatoria, cola, ultimaSync, ultimaSyncEn, version, sincronizar, recargarPerfil,
    cambiarPractica, desbloquear, avisarCambio, urlFoto,
    avisos: practica ? [] : avisos, descartarAviso, noFuiYo, oculto, ocultarPantalla, metrica,
  } : null), [listo, practica, usuarioId, perfil, params, almacen, sesion, conectado, bloqueado, telefonoModificado,
    actualizacionObligatoria, cola, ultimaSync, ultimaSyncEn, version, sincronizar, recargarPerfil, cambiarPractica, desbloquear, avisarCambio,
    urlFoto, avisos, descartarAviso, noFuiYo, oculto, ocultarPantalla, metrica]);

  if (!valor) return null;
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
