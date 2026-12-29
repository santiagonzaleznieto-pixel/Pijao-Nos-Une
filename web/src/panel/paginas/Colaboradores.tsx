// P-36 Gestión de colaboradores (parte básica de la Fase 1): lista con filtros, invitar, aprobar o rechazar
// y entrar a la ficha de cada persona.
import { useMemo, useState, type FormEvent } from "react";
import { ESTADO_CUENTA, ESTADO_INVITACION, ROL } from "../../logica/textos";
import { URL_APK } from "../../logica/enlaces";
import { fecha, fechaHora, haceCuanto } from "../../logica/utiles";
import type { Colaborador, TelefonoPorAprobar } from "../datos/tipos";
import { Aviso, Chip, Confirmar, Encabezado, esAdmin, Estado, Pestanas, useAccion, useCarga, usePanel } from "../ui";

const FILTROS = [
  ["pendiente", "Por aprobar"], ["activo", "Activos"], ["aprobado", "Aprobados sin ingreso"],
  ["suspendido", "Suspendidos"], ["baja", "Bajas"], ["todos", "Todos"],
] as const;
type Filtro = (typeof FILTROS)[number][0];

export const nivelEstado = (e: string) =>
  e === "activo" ? "ok" : e === "pendiente" || e === "aprobado" ? "alerta" : e === "suspendido" ? "critico" : "neutro";

export function Colaboradores() {
  const { fuente } = usePanel();
  const gente = useCarga(() => fuente.colaboradores(), [fuente]);
  const [filtro, setFiltro] = useState<Filtro>("pendiente");
  const [buscar, setBuscar] = useState("");
  const [invitando, setInvitando] = useState(false);

  return (
    <>
      <Encabezado titulo="Colaboradores">
        <button type="button" className="boton" onClick={() => setInvitando((v) => !v)}>{invitando ? "Cerrar" : "Invitar a alguien"}</button>
      </Encabezado>
      {invitando && <Invitar />}
      <TelefonosPorAprobar />
      <Pestanas opciones={FILTROS} valor={filtro} cambiar={setFiltro} />
      <label htmlFor="buscar" className="visualmente-oculto">Buscar por nombre</label>
      <input id="buscar" type="text" placeholder="Buscar por nombre…" value={buscar} onChange={(e) => setBuscar(e.target.value)} style={{ maxWidth: 360, marginBottom: 12 }} />
      <Estado carga={gente}>
        {(lista) => <Lista lista={lista} filtro={filtro} buscar={buscar} recargar={gente.recargar} />}
      </Estado>
      <Invitaciones />
    </>
  );
}

/** 0028: un teléfono nuevo del Director o del Administrador solo muestra códigos del panel si la otra persona lo aprueba. */
function TelefonosPorAprobar() {
  const { fuente } = usePanel();
  const carga = useCarga(() => fuente.telefonosPorAprobar(), [fuente]);
  const accion = useAccion();
  const [elegido, setElegido] = useState<TelefonoPorAprobar | null>(null);
  if (carga.error) return <Aviso tipo="error">No se pudo ver si hay teléfonos por aprobar: {carga.error}</Aviso>;
  if (!carga.datos?.length) return null;
  return (
    <div className="tarjeta">
      <h2>Teléfonos por aprobar</h2>
      <p className="suave pequeno">Estos teléfonos todavía no muestran los códigos para entrar al panel. Antes de aprobar uno, llame a la persona y confirme que es suyo.</p>
      {accion.error && <Aviso tipo="error">{accion.error}</Aviso>}
      <div className="tabla-envoltura">
        <table>
          <thead><tr><th>Persona</th><th>Teléfono</th><th>Registrado</th><th></th></tr></thead>
          <tbody>
            {carga.datos.map((t) => (
              <tr key={t.id}>
                <td>{t.usuario} <span className="suave">({ROL[t.rol] ?? t.rol})</span></td>
                <td>{t.modelo ?? "Modelo desconocido"}</td>
                <td>{fechaHora(t.registrado_en)}</td>
                <td>
                  {t.propio
                    ? <Chip nivel="neutro">{t.estado === "en_espera" ? "Queda listo solo, a las pocas horas" : "Lo aprueba la otra persona"}</Chip>
                    : <button type="button" className="boton chico" onClick={() => setElegido(t)}>Aprobar</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Confirmar abierto={!!elegido} titulo={`Aprobar el teléfono de ${elegido?.usuario ?? ""}`} textoBoton="Sí, es de esa persona"
                 alConfirmar={() => accion.ejecutar(() => fuente.aprobarTelefono(elegido!.id), "Teléfono aprobado.").then((ok) => { if (ok) carga.recargar(); return ok; })}
                 alCerrar={() => setElegido(null)} />
    </div>
  );
}

function Lista({ lista, filtro, buscar, recargar }: { lista: Colaborador[]; filtro: Filtro; buscar: string; recargar: () => void }) {
  const { fuente } = usePanel();
  const accion = useAccion();
  const [rechazar, setRechazar] = useState<Colaborador | null>(null);
  const filas = useMemo(() => {
    const b = buscar.trim().toLowerCase();
    return lista.filter((c) => (filtro === "todos" || c.estado === filtro) && (!b || c.nombre_completo.toLowerCase().includes(b)));
  }, [lista, filtro, buscar]);

  if (!filas.length) return <p className="suave">No hay personas en esta lista.</p>;
  return (
    <>
      {accion.error && <Aviso tipo="error">{accion.error}</Aviso>}
      <div className="tabla-envoltura">
        <table>
          <thead><tr><th>Nombre</th><th>Rol</th><th>Estado</th><th>Último acceso</th><th>Curso</th><th></th></tr></thead>
          <tbody>
            {filas.map((c) => (
              <tr key={c.id} className="clic" onClick={() => (location.hash = `#/colaborador/${c.id}`)}>
                <td>
                  <a href={`#/colaborador/${c.id}`} onClick={(e) => e.stopPropagation()}>{c.nombre_completo}</a>
                  {(c.es_servidor_publico || c.es_contratista_estado) && <> <Chip nivel="alerta">Revisar con el abogado (R-07)</Chip></>}
                </td>
                <td>{ROL[c.rol] ?? c.rol}</td>
                <td><Chip nivel={nivelEstado(c.estado)}>{ESTADO_CUENTA[c.estado] ?? c.estado}</Chip></td>
                <td>{c.estado === "pendiente" ? `Pidió entrar ${haceCuanto(c.creado_en)}` : haceCuanto(c.ultimo_acceso)}</td>
                <td>{c.curso_aprobado_en ? `${c.curso_puntaje ?? "—"} %` : "—"}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  {c.estado === "pendiente" && (
                    <div className="acciones">
                      <button type="button" className="boton chico" disabled={accion.ocupado}
                              onClick={() => void accion.ejecutar(() => fuente.aprobar(c.id), `${c.nombre_completo} quedó aprobada. Ahora debe aceptar los acuerdos y aprobar el curso.`).then((ok) => ok && recargar())}>
                        Aprobar
                      </button>
                      <button type="button" className="boton secundario chico" onClick={() => setRechazar(c)}>Rechazar</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Confirmar abierto={!!rechazar} titulo={`Rechazar la solicitud de ${rechazar?.nombre_completo ?? ""}`}
                 pideMotivo="Motivo del rechazo (queda en la auditoría)" textoBoton="Rechazar" peligro
                 alConfirmar={(m) => accion.ejecutar(() => fuente.rechazar(rechazar!.id, m), "Solicitud rechazada.").then((ok) => { if (ok) recargar(); return ok; })}
                 alCerrar={() => setRechazar(null)} />
    </>
  );
}

function Invitar() {
  const { fuente, perfil } = usePanel();
  const accion = useAccion();
  const [nombre, setNombre] = useState("");
  const [celular, setCelular] = useState("");
  const [correo, setCorreo] = useState("");
  const [rol, setRol] = useState("colaborador");
  const [hecho, setHecho] = useState<{ codigo: string; expira_en: string; nombre: string; celular: string } | null>(null);

  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    void accion.ejecutar(async () => {
      const r = await fuente.invitar(nombre.trim(), celular.trim() || null, correo.trim() || null, rol);
      setHecho({ ...r, nombre: nombre.trim(), celular: celular.trim() });
      setNombre(""); setCelular(""); setCorreo("");
    });
  };
  const mensaje = hecho
    ? [`Hola ${hecho.nombre.split(" ")[0]}, le invitamos al equipo de Pijao Nos Une.`, "",
       `1. Descargue la app (teléfonos Android): ${URL_APK}`, "2. Ábrala y toque «Tengo un código de invitación».", `3. Escriba este código: ${hecho.codigo}`, "",
       `El código sirve una sola vez y vence el ${fechaHora(hecho.expira_en)}. Si el teléfono pregunta, permita instalar la app.`].join("\n")
    : "";
  const numero = hecho ? hecho.celular.replace(/\D/g, "").replace(/^(3\d{9})$/, "57$1") : "";
  const whatsapp = `https://wa.me/${/^573\d{9}$/.test(numero) ? numero : ""}?text=${encodeURIComponent(mensaje)}`;

  return (
    <div className="tarjeta">
      <h2>Invitar a una persona</h2>
      {hecho ? (
        <>
          <Aviso tipo="ok">Invitación creada. Código: <strong className="mono" style={{ fontSize: "1.3rem", letterSpacing: 2 }}>{hecho.codigo}</strong></Aviso>
          <p>Envíele este mensaje en privado (no lo publique en grupos):</p>
          <textarea readOnly value={mensaje} />
          <div className="acciones" style={{ marginTop: 8 }}>
            <a className="boton chico" href={whatsapp} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
            <button type="button" className="boton secundario chico" onClick={() => void navigator.clipboard?.writeText(mensaje)}>Copiar mensaje</button>
            <button type="button" className="boton secundario chico" onClick={() => setHecho(null)}>Invitar a otra persona</button>
          </div>
        </>
      ) : (
        <form onSubmit={enviar}>
          <p className="suave pequeno">La invitación vence a las 72 horas y sirve una sola vez. Si escribe el correo, solo esa persona podrá usarla.</p>
          <div className="fila-form">
            <div><label htmlFor="inv-nombre">Nombre completo</label><input id="inv-nombre" required value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} /></div>
            <div><label htmlFor="inv-celular">Celular (opcional)</label><input id="inv-celular" type="tel" value={celular} onChange={(e) => setCelular(e.target.value)} /></div>
            <div><label htmlFor="inv-correo">Correo (opcional)</label><input id="inv-correo" type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} /></div>
            {esAdmin(perfil) && (
              <div>
                <label htmlFor="inv-rol">Rol</label>
                <select id="inv-rol" value={rol} onChange={(e) => setRol(e.target.value)}>
                  <option value="colaborador">Colaborador</option>
                  <option value="director">Director (lo designa el Administrador después)</option>
                </select>
              </div>
            )}
            <button className="boton" disabled={accion.ocupado || nombre.trim().length < 3}>{accion.ocupado ? "Creando…" : "Crear invitación"}</button>
          </div>
          {accion.error && <Aviso tipo="error">{accion.error}</Aviso>}
        </form>
      )}
    </div>
  );
}

function Invitaciones() {
  const { fuente } = usePanel();
  const inv = useCarga(() => fuente.invitaciones(), [fuente]);
  return (
    <details className="tarjeta">
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>Invitaciones recientes</summary>
      <Estado carga={inv} vacio={(l) => l.length === 0}>
        {(lista) => (
          <div className="tabla-envoltura" style={{ marginTop: 12 }}>
            <table>
              <thead><tr><th>Nombre</th><th>Rol</th><th>Estado</th><th>Creada</th><th>Vence</th></tr></thead>
              <tbody>
                {lista.map((i) => {
                  const vencida = i.estado === "pendiente" && i.expira_en < new Date().toISOString();
                  return (
                    <tr key={i.id}>
                      <td>{i.nombre}</td>
                      <td>{ROL[i.rol_destino] ?? i.rol_destino}</td>
                      <td><Chip nivel={i.estado === "usada" ? "ok" : vencida ? "neutro" : "alerta"}>{vencida ? "Vencida" : ESTADO_INVITACION[i.estado] ?? i.estado}</Chip></td>
                      <td>{fecha(i.creado_en)}</td>
                      <td>{fechaHora(i.expira_en)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Estado>
    </details>
  );
}
