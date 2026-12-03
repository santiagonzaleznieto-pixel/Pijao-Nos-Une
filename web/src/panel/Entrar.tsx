// Ingreso al panel (17.5). 0026 (pedido del dueño, 3 de diciembre de 2026): sin aplicación autenticadora. Después del
// correo y la contraseña se escribe el código de 6 números que le aparece a la persona en la app Pijao Nos Une de su
// teléfono (como GitHub). El código vence en 5 minutos y solo vale para esta pestaña.
import { useEffect, useState, type FormEvent } from "react";
import type { Fuente, Rol, Sesion } from "./datos/tipos";
import { Aviso } from "./ui";

export function Entrar({ fuente, sesion, cambiar, usarDemo, aviso }: {
  fuente: Fuente; sesion: Sesion; cambiar: (s: Sesion) => void; usarDemo: (rol: Rol) => void; aviso?: string | null;
}) {
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const intentar = async (f: () => Promise<Sesion>) => {
    setOcupado(true);
    setError(null);
    try {
      cambiar(await f());
      setCodigo("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };
  const enviarClave = (ev: FormEvent) => { ev.preventDefault(); void intentar(() => fuente.entrar(correo, clave)); };
  const enviarCodigo = (ev: FormEvent) => { ev.preventDefault(); void intentar(() => fuente.verificarCodigo(codigo)); };
  const volver = async () => { await fuente.salir(); cambiar({ fase: "fuera" }); setClave(""); };

  const [expira, setExpira] = useState<string | null>(null);
  const [pedido, setPedido] = useState(false);
  const pedirCodigo = async () => {
    setError(null);
    try { setExpira((await fuente.pedirCodigoApp()).expiraEn); setPedido(true); } catch (e) { setError((e as Error).message); }
  };
  // Al llegar a este paso se pide el código una sola vez (si ya había uno vigente, el servidor no crea otro).
  useEffect(() => { if (sesion.fase === "codigo_app" && !pedido) void pedirCodigo(); }, [sesion.fase]);  // eslint-disable-line react-hooks/exhaustive-deps
  const hora = expira ? new Date(expira).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }) : null;

  return (
    <main className="entrar">
      <p className="marca" style={{ fontSize: "1.5rem", marginBottom: 4 }}>Pijao <span>Nos Une</span></p>
      <p className="suave">Panel del Director y del Administrador</p>
      {aviso && <Aviso tipo="alerta">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {sesion.fase === "fuera" && (
        <>
          <form className="tarjeta" onSubmit={enviarClave}>
            <h1 style={{ fontSize: "1.3rem" }}>Entrar</h1>
            <p className="suave pequeno">Use la misma cuenta de la app. Después le pediremos el código que le aparece en la app de su teléfono.</p>
            <label htmlFor="correo">Correo</label>
            <input id="correo" type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
            <label htmlFor="clave">Contraseña</label>
            <input id="clave" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
            <button className="boton bloque" style={{ marginTop: 16 }} disabled={ocupado}>{ocupado ? "Entrando…" : "Entrar"}</button>
          </form>
          <div className="tarjeta">
            <h2 style={{ fontSize: "1.05rem" }}>¿Quiere conocer el panel primero?</h2>
            <p className="suave pequeno">La demostración usa datos de ejemplo guardados solo en este navegador. No se conecta al servidor.</p>
            <div className="acciones">
              <button type="button" className="boton secundario chico" onClick={() => usarDemo("admin")}>Demostración: Administrador</button>
              <button type="button" className="boton secundario chico" onClick={() => usarDemo("director")}>Demostración: Director</button>
            </div>
          </div>
        </>
      )}

      {sesion.fase === "codigo_app" && (
        <form className="tarjeta" onSubmit={enviarCodigo}>
          <h1 style={{ fontSize: "1.3rem" }}>Confirme que es usted</h1>
          <p>Abra la app <strong>Pijao Nos Une</strong> en su teléfono: le aparece un código de 6 números. Escríbalo aquí.</p>
          <p className="suave pequeno">La app debe estar abierta y con señal. Por seguridad, un teléfono recién instalado puede mostrar códigos unas horas después.{hora ? ` Este código vence a las ${hora}.` : ""}</p>
          <label htmlFor="codigo">Código que le aparece en la app</label>
          <input id="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required autoFocus
                 value={codigo} onChange={(e) => setCodigo(e.target.value)} style={{ fontSize: "1.4rem", letterSpacing: 6 }} />
          <div className="acciones" style={{ marginTop: 16 }}>
            <button className="boton" disabled={ocupado}>{ocupado ? "Verificando…" : "Entrar"}</button>
            <button type="button" className="boton secundario" onClick={() => void pedirCodigo()}>Enviar otro código</button>
            <button type="button" className="boton secundario" onClick={volver}>Volver</button>
          </div>
        </form>
      )}

      {sesion.fase === "sin_permiso" && (
        <div className="tarjeta">
          <Aviso tipo="alerta">{sesion.mensaje}</Aviso>
          <button type="button" className="boton secundario" onClick={() => cambiar({ fase: "fuera" })}>Volver</button>
        </div>
      )}
    </main>
  );
}
