# Análisis de seguridad (3 de diciembre de 2026)

Pedido del dueño: «siento que el panel web tiene una seguridad muy baja, que cualquier persona puede ingresar y dañarnos
todo… Me gustaría que al iniciar sesión tuviera huella… registrar la huella de esa persona y que cuando vaya a iniciar
sesión sí o sí se la pida a ella… siempre que se vaya a abrir la aplicación, pida huella. No lo apliques todavía,
analízalo nada más.» Aquí está el análisis; nada de esto (salvo el código de entrada al panel y el borrado por el
Administrador, que sí se pidió aplicar) está hecho todavía.

## 1. Cómo está hoy

| Parte | Qué protege hoy | Qué falta |
|---|---|---|
| Entrar a la app | Correo y contraseña (sin segundo paso desde el 18 de noviembre, decisión del dueño). Invitación con código para crear la cuenta. Bloqueo con huella o rostro después de unos minutos fuera de la app. | Con solo la contraseña se entra desde cualquier teléfono. |
| Entrar al panel (publicado) | La versión publicada es del 18 de noviembre: todavía pide la aplicación autenticadora. | Publicar la versión nueva (necesita su permiso para pasar a `main`). |
| Entrar al panel (versión nueva, 0026) | Contraseña **y** el código de 6 números que aparece en la app de **un teléfono de la persona registrado desde antes** (6 horas). Vence en 5 minutos, máximo 5 intentos, «No fui yo» lo anula, todo queda en la auditoría. La sesión vive solo en esa pestaña y se cierra por inactividad (15 min). | El código protege la **entrada al panel** y el **borrado**; las demás funciones de la dirección (ver personas, invitar…) todavía se pueden usar con solo la contraseña desde la app. |
| Borrar datos | Solo el Administrador, solo desde un panel verificado con el código, con motivo, y queda en la auditoría. | **No hay respaldos automáticos configurados**: un borrado (o un daño) no se puede recuperar. Es el riesgo más grande hoy. |
| Datos en el servidor | Reglas por fila: cada quien ve lo que le toca; la cédula, el teléfono, el correo y los datos sensibles van cifrados; auditoría encadenada que no se puede editar. | La protección de contraseñas filtradas de Supabase está apagada (es del plan de pago). |
| Datos en el teléfono | Base cifrada con llave en el almacén seguro de Android; sin capturas de pantalla; borrado a distancia de un teléfono perdido. | — |

## 2. Lo que pidió y si se puede

### «Que siempre que se abra la app pida huella» — **sí, fácil y gratis**
La app ya usa la huella o el rostro del teléfono para desbloquearse. Basta con pedirla en **cada** apertura (y al volver
de otra app), no solo después de unos minutos. Si el teléfono no tiene huella registrada, se pide el PIN o el patrón del
teléfono. Riesgo: si la persona no tiene ningún bloqueo en su teléfono, no hay qué pedir; la app puede exigir que el
teléfono tenga bloqueo para funcionar.

### «Iniciar sesión con huella» — **sí, con una «llave de acceso» (passkey)**
El teléfono puede guardar una llave de acceso que solo se usa con la huella o el rostro de ese teléfono. Así se entra
sin contraseña, o se usa como segundo paso. Es gratis y de estándar abierto (WebAuthn). Hay que confirmar que el plan
gratuito de Supabase ya lo ofrece; si no, se hace con la función de servidor propia (como el código del panel).

### «Registrar yo la huella de la persona con un lector y que solo ella pueda entrar» — **no se puede así, y no conviene**
- **Los teléfonos nunca entregan ni comparan huellas de afuera.** Android y iPhone guardan la huella dentro de un chip y
  solo responden «sí, es una huella registrada en este teléfono». Ninguna app puede leerla ni compararla con una huella
  tomada en otro lector. Por eso un lector en su casa no puede «enseñarle» al teléfono de otra persona cuál huella aceptar.
- Hacerlo con un servidor (guardar las huellas y compararlas) exige lectores en cada punto de entrada y programas de pago.
  Además, las huellas son **datos biométricos: sensibles por ley (Ley 1581)**. Exigen autorización expresa, protección
  muy alta y, si se filtran, no se pueden cambiar como una contraseña. Para una campaña es un riesgo legal grande.
- Además, la huella del teléfono acepta a **cualquiera** cuya huella esté registrada en ese teléfono (por ejemplo, un
  familiar). No identifica a la persona, identifica que tiene acceso a ese teléfono.

**Lo que sí logra el objetivo** («que solo esa persona entre, y desde su teléfono»):
1. **Aprobar cada teléfono.** La primera vez que alguien entra en un teléfono, la cuenta queda «esperando aprobación» y
   usted la aprueba desde el panel (o con un código que usted le da). Así, aunque alguien tenga la contraseña, no puede
   entrar desde otro teléfono sin que usted lo apruebe. Ya existe la lista de teléfonos de cada cuenta; falta el paso de
   aprobación.
2. **Huella en cada apertura** en ese teléfono aprobado (punto anterior).
3. **Llave de acceso con huella** para entrar (en vez de solo la contraseña).

Con esos tres pasos, para entrar hace falta el teléfono aprobado y desbloquear la huella o el rostro de ese teléfono. Es
lo mismo que hacen los bancos, sin guardar huellas en ningún servidor.

## 3. Recomendaciones, en orden

1. **Respaldos ya** (es lo más urgente ahora que empiezan los datos reales): configurar `tools/respaldo.ps1 -Configurar` y
   `-Programar` en el computador del Administrador. Sin respaldo, un borrado por error o un ataque no tiene vuelta atrás.
2. **Publicar el panel nuevo** (pasar los cambios a `main`): quita la aplicación autenticadora y pone el código de la app.
3. **Huella en cada apertura de la app** (cambio pequeño).
4. **Aprobación de cada teléfono nuevo por el Administrador** (cambio mediano: servidor, app y panel).
5. **Exigir el código o el teléfono aprobado en el servidor para todo lo de la dirección**, no solo para borrar (cambio
   mediano: cada función de la dirección revisa que la sesión esté verificada).
6. **Llave de acceso con huella** para entrar a la app y al panel (cambio grande; primero confirmar lo de Supabase).
7. Contraseñas: exigir mínimo 12 caracteres para el Director y el Administrador, y cambiarlas si alguna se compartió
   (por ejemplo, la de las llaves de firma que quedó escrita en el chat).

No se recomienda: lectores de huellas propios ni guardar huellas de las personas.
