# PIJAO NOS UNE
## Lo que solo puede hacer el equipo de la campaña

Esta es la lista de tareas que **no puede hacer Claude**: necesitan una contraseña o una credencial, una firma, un abogado, una decisión de la campaña o un teléfono en la mano. Todo lo demás de la Fase 1 ya está construido y probado.

Se hacen a su ritmo, pero las marcadas con ⏰ tienen fecha. Cuando termine una, márquela con `[x]` o avísele a Claude para que la marque y siga con lo que dependa de ella.

*Actualizada el 28 de noviembre de 2026.*

---

### 1. Credenciales y cuentas (solo usted puede escribir contraseñas)

- [ ] **Correo para recuperar contraseñas (P-07).** Sin esto, el código de «Olvidé mi contraseña» no le llega a los colaboradores.
  1. En el Gmail de la campaña, active la verificación en dos pasos.
  2. Cree una **contraseña de aplicación** en Cuenta de Google → Seguridad → Contraseñas de aplicaciones.
  3. En Supabase, vaya a **Authentication → Emails → SMTP Settings** y active *Custom SMTP* con estos datos:
     - host `smtp.gmail.com`, puerto `465`;
     - usuario: el correo de la campaña;
     - contraseña: la contraseña de aplicación;
     - remitente: «Pijao Nos Une».
  4. Avísele a Claude: él ajusta la plantilla del correo para que muestre el código.
- [x] ~~Verificación en dos pasos~~: se quitó por decisión del dueño (18 de noviembre de 2026, migración 0020). Se entra al panel y a la app solo con correo y contraseña.
- [ ] **Llaves de firma del APK** (`docs/Entrega-y-Firma.md` §1). Hay que crear las dos llaves en el computador del Administrador y cargarlas como secretos en GitHub (Settings → Secrets → Actions). Sin ellas, cada versión de la app sale firmada con una llave de prueba, y cambiar de llave después obliga a desinstalar la app. Desinstalar borra las visitas que no se han enviado.
- [ ] **Segundo custodio de las llaves: el Director** (decisión 23.1-19). Guarda una copia fuera de línea de las llaves y sus contraseñas: una USB cifrada y las contraseñas en papel, en sobre sellado.
- [ ] **Respaldos nocturnos** (`docs/Entrega-y-Firma.md` §4). El plan gratuito de Supabase no los incluye.
  1. Una vez, en el computador del Administrador: `powershell -ExecutionPolicy Bypass -File tools/respaldo.ps1 -Configurar`. Pide la cadena de conexión y la clave `service_role`, que nunca se suben a GitHub.
  2. Déjelo programado cada noche con `powershell -ExecutionPolicy Bypass -File tools/respaldo.ps1 -Programar` (11 p. m.; necesita `pg_dump` de PostgreSQL 17 o Docker Desktop, gratuitos).
  3. Cada semana, copie la carpeta a una USB guardada aparte.

### 2. Abogado (antes del piloto del 1 de febrero de 2027)

- [ ] ⏰ **Contratar al abogado** electoral y de protección de datos.
- [ ] **Textos legales definitivos:**
  - política de tratamiento y aviso de privacidad (P-53);
  - texto de autorización (16.4);
  - acuerdo de confidencialidad;
  - código de conducta.

  Hoy hay borradores. Cuando estén aprobados, el Administrador los publica en el panel web (Configuración → Textos legales) con la casilla «aprobado por el abogado». La app los toma sola.
- [ ] **Revisar el guion de visita y las preguntas frecuentes.** Los borradores ya están en el panel y en la app, con el aviso «Borrador: el abogado todavía no lo ha revisado». La revisión importa sobre todo por el periodo antes de la campaña oficial: no pedir el voto ni prometer nada.
- [ ] **Revisar el curso de ingreso:** las 7 lecciones y las 15 preguntas que ya trae la app.
- [ ] **Puntos legales de la sección 23.2** que se resuelven en esta fase. Abrir los puntos 23.2-9 (financiación) y 23.2-11 (inhabilidades).
- [ ] **Designar al oficial de protección de datos** (16.2) y escribir el **manual interno** con el abogado.
- [ ] **Plan de incidentes de seguridad** (16.7) y **plan de cierre** (16.9). El plan de cierre se firma.
- [ ] **Calendario legal:** el abogado confirma las fechas y el Administrador las marca como «confirmadas» en Configuración → Calendario legal.
- [ ] **Revisión trimestral con el abogado** de los cambios en la ley. Se repite en todas las fases.

### 3. Decisiones de la campaña

- [x] **Decisiones de la sección 23.1** (28 de noviembre de 2026):
  - 3 · equipo: voluntarios **y** contratados;
  - 4 · tamaño: unas 30 personas en la prueba y antes de empezar la campaña; después, muchas más (sin cifra todavía); solo Android;
  - 9 · datos sensibles: **sí** se guardan (discapacidad, víctima del conflicto, pertenencia étnica), con su autorización aparte, cifrados y solo para la dirección;
  - 13 · suplente del Administrador: **el Director**;
  - 14 · inicio de las visitas: **ya empezaron**; la frase es «Pijao nos une»;
  - 15 · pijaenses que viven en otra ciudad y votan en Pijao: **sí** se registran, solo en Personas (no en el mapa), con su propia clasificación;
  - 19 · segundo custodio de las llaves: **el Director**;
  - ya tomadas en la práctica: 1 (partido o coalición), 5, 16 y 18 (mapa propio sin conexión con calles y predios del IGAC), 8 (qué ve cada quien, 23 de noviembre), 11 (sin dominio propio), 12 (cero pesos al mes) y 17 (la app actual).
- [ ] ⏰ **Decisión 23.1-2, gerente de campaña:** a más tardar el 31 de enero de 2027.
- [ ] **Con el Director:**
  - revisar los catálogos C-01 a C-20 y la lista de ejes del programa (11.3);
  - validar el modelo de datos (sección 8) y la tabla de protección (7.4).

  Los cambios de catálogos se hacen en el panel, sin programar.

### 4. Insumos que hay que conseguir

- [ ] **Logos en vector y guía de marca.** Son la base de la Fase 2 de diseño.
- [ ] **Lista oficial de barrios y veredas** con sus límites (IGAC, DANE u OpenStreetMap), validada por el Director. Con esa lista, Claude carga los polígonos de las zonas.

### 5. Pruebas con un teléfono real (antes del piloto)

- [ ] **Instalar la app en un Android de 2 GB** y hacer la prueba técnica de `docs/Prueba-Tecnica.md`. El enlace de la última versión está en GitHub → Releases.
- [ ] **Tres días sin señal en una vereda real** y sincronización completa al volver.
- [ ] **Teléfono perdido:** reportarlo desde el panel y comprobar que se borra.
- [ ] **Restaurar un respaldo** en el Supabase local, para probar que el respaldo sirve.

### 6. Piloto (1 al 28 de febrero de 2027)

- [ ] Elegir de 5 a 10 colaboradores, en el casco urbano y en una vereda.
- [ ] Invitarlos desde el panel y que hagan el curso y el modo práctica.
- [ ] Seguridad: en las veredas siempre en parejas y con hora de regreso. La jornada y el SOS llegan en la Fase 3.
- [ ] Revisar cada semana el tablero **Métricas del piloto** del panel web.

### 7. Para cerrar la Fase 2 (diseño) y empezar la Fase 3

Claude dejó hecho todo lo que podía hacer sin usted (lista al final). Esto es lo que solo usted o el equipo pueden hacer:

- [ ] **Probar la app 0.17.0 en un teléfono real** (el enlace está en GitHub → Releases, la más reciente). Revisar en especial:
  - el **mapa**: que cargue Pijao, que se vean los marcadores con su forma y que «Ir a mi ubicación» funcione;
  - el **modo oscuro**, el **modo sol** y la **letra grande** (Más → Perfil y ajustes): la app se recarga sola al cambiarlos;
  - el **ícono nuevo** (grano de café) en la pantalla del teléfono y la **entrada** con el logo.
- [ ] **Logos en vector** (el mismo punto 4): con ellos Claude saca los colores exactos con cuentagotas, hace la versión horizontal, la de un solo color y la marca de agua, y reemplaza el logo de los materiales.
- [x] **Mensaje de entrada:** el dueño decidió que la frase es «Pijao nos une» (28 de noviembre de 2026). Como el nombre grande ya lo dice, la entrada no repite otra línea.
- [ ] **Aprobar el ícono de la app** (grano de café con el degradado de la marca sobre azul marino) con el Director y el candidato.
- [ ] **Fotografías reales de Pijao** tomadas por el equipo (café, montaña, río, pueblo y veredas), con permiso escrito de quien aparezca. Con ellas se arma el tablero de inspiración y las ilustraciones.
- [ ] **Abogado:** revisar el texto del **volante de privacidad** (`diseno/materiales/volante-privacidad.html`) y el uso de la marca, el logo y el nombre del candidato en el carnet y los materiales (23.2-18).
- [ ] **Piloto (febrero de 2027):** la prueba de uso con 5 colaboradores, incluidos adultos mayores, y la **prueba bajo el sol real** en una vereda. Anotar dónde se confunden, qué tarda y qué no se lee bien; Claude ajusta el diseño con eso.
- [ ] **Aprobación final del diseño** por el Director y el candidato (criterio de salida de la Fase 2).
- [ ] **Decidir si se publica la versión a main.** Todo el diseño está en la rama `fase-2/diseno`; pasar a `main` necesita su aprobación.
- [ ] **Más adelante:** la página de la campaña y el kit para redes y piezas públicas (13.2), cuando haya mensaje definitivo. Las páginas públicas actuales (Mis datos y política) siguen funcionando; el carnet se retiró (18 de noviembre de 2026).

### 8. Fase 3 (solo para el equipo)

- [x] **Autorizar que Claude aplique en el servidor las migraciones 0018 y 0019.** Hecho el 10 de noviembre de 2026: aplicadas y verificadas. El sistema de permisos le pide a Claude la autorización expresa de usted para cambiar la base de datos de producción. Basta con escribirle «sí, aplica las migraciones». Sin ellas: el servidor no guarda el cumpleaños ni los canales extra, «Seguridad en terreno» no carga en el panel y los eventos no existen (la app sigue funcionando y guardando visitas).
- [ ] **Instalar la app 0.18.0 encima de la anterior** (nunca desinstalar) y probar: una visita completa con persona, el SOS (manteniendo 3 segundos, en modo práctica para no alarmar a nadie), iniciar y terminar una jornada.
- [ ] **Mapa de Pijao por zonas:** cuando lo consiga, enviárselo a Claude. Por ahora el mapa queda sin zonas, como usted pidió.
- [ ] **Definir quién atiende los SOS** y a qué teléfono llamar primero (Director, Administrador, contacto de emergencia).
- [ ] **Abogado:** revisar el uso de las ubicaciones durante la jornada (se borran a los 7 días) y el saludo de cumpleaños (solo a quien autorizó el contacto).
- [ ] **Pasar a `main`** cuando apruebe el diseño y la Fase 3: así el panel publicado muestra las secciones nuevas.

---

### 9. Invitar al equipo y empezar las pruebas (app 0.19.0)

- [x] **Migración 0020 y función «restablecer-con-codigo»:** aplicadas y publicadas el 22 de noviembre de 2026.
- [ ] **Instalar la 0.19.0 encima de la anterior** desde el enlace fijo: https://github.com/santiagonzaleznieto-pixel/Pijao-Nos-Une/releases/download/app-ultima/pijao-nos-une.apk
- [ ] **Invitar:** en la app, Más → «Invitar y aprobar» → nombre y celular → «Enviar por WhatsApp». La persona descarga la app desde el enlace del mensaje, toca «Tengo un código de invitación» y crea su cuenta. Usted la aprueba en la misma pantalla y ella hace el curso corto (3 lecciones y 5 preguntas).
- [ ] **Si alguien olvida la contraseña:** en «Invitar y aprobar» → «Recuperar el acceso de alguien» → «Código» → «Enviar por WhatsApp». La persona toca «Olvidé mi contraseña» y escribe su correo, el código y su contraseña nueva.
- [ ] **Antes de invitar a gente real, crear las llaves de firma definitivas** (`docs/Entrega-y-Firma.md` §1): cambiar de llave después obliga a desinstalar la app, y eso borra lo que no se haya enviado.
- [ ] **Solo Android:** quienes tengan iPhone todavía no pueden usar la app.
- [ ] **Abogado:** confirmar que, mientras no exista la página de la campaña, basta la página pública «Mis datos» como canal para los derechos de los titulares (Ley 1581). En el panel solo aparece un aviso cuando llega una solicitud.

- [x] **Migración 0021** (Personas, dónde vota, repetidos, verificación por llamada e informe semanal): aplicada y verificada en producción el 28 de noviembre de 2026. El primer sorteo y el primer informe semanal llegan solos el lunes 30 de noviembre a las 7 a. m.
- [ ] **Llenar los puestos de votación de Pijao** en el panel: Configuración → Catálogos → «C-21 · Puestos de votación de Pijao». Copiarlos de la Divipole de la Registraduría (nombre del puesto como aparece allí). Así el equipo los elige de una lista en vez de escribirlos.
- [x] **Instalar la 0.20.0** y probarla: el dueño confirmó el 28 de noviembre que «todo quedó perfecto».

### 10. Personas fuera de Pijao, datos sensibles y clasificaciones (app 0.21.0)

- [x] **Migraciones 0022 y 0023 aplicadas y verificadas en producción el 29 de noviembre de 2026** (personas fuera de Pijao, datos sensibles, clasificaciones y estadísticas). Están probadas en GitHub. Hasta que se apliquen, la app esconde lo nuevo y la pestaña Cifras solo cuenta lo guardado en el teléfono.
- [ ] **Instalar la 0.22.0** y probar la pestaña **Cifras**: tocar «Mujeres» o cualquier barra debe abrir la lista de esas personas, y «Exportar documento (PDF)» debe abrir la opción de compartir.
- [ ] **Instalar la 0.21.0 encima de la anterior** desde el enlace fijo y probar: Personas → «Clasificar», «Fuera de Pijao» → «Registrar persona que vive fuera de Pijao», y en una visita el paso «Datos sensibles» con la autorización (f).
- [ ] **Abogado:** revisar el texto de la autorización de datos sensibles (discapacidad, víctima del conflicto y pertenencia étnica) y el registro por llamada de quienes viven fuera de Pijao.

### 11. Mapa del equipo en terreno y alertas de seguridad (app 0.23.0)

- [x] **Migración 0024 aplicada y verificada en producción el 29 de noviembre de 2026** (mapa del equipo en jornada, recorrido de hoy y alertas de terreno). La vigilancia de alertas corre sola cada 5 minutos.
- [ ] **Instalar la 0.23.0** en dos teléfonos: en uno (colaborador) iniciar la jornada, decir si va en pareja, bloquear el teléfono y caminar unos minutos; en el otro (Director o Administrador) abrir **Mapa → Equipo en jornada** y ver el punto moverse. Al iniciar la jornada, el teléfono del colaborador muestra el aviso fijo «Jornada activa»: si no aparece, revisar que la app tenga permiso de ubicación y de notificaciones.
- [ ] **Definir quién atiende las alertas de terreno** («No ha regresado», «Sin señales», «En terreno de noche»): llegan al Director y al Administrador en la app (con la app abierta) y en el panel (franja naranja). Los tiempos se pueden cambiar: 20 minutos después de la hora de regreso, 2 h 15 min sin señales y de 9 p. m. a 5 a. m.
- [ ] **Abogado:** revisar que el equipo sepa (en los acuerdos de ingreso) que durante la jornada su ubicación la ven el Director y el Administrador, también con el teléfono bloqueado, y que fuera de la jornada nadie la ve.

### 12. Empezar con datos reales: colores del mapa y casas marcadas (app 0.24.1)

- [x] **Migración 0025 aplicada y datos de prueba borrados el 3 de diciembre de 2026** (`tools/reiniciar_datos.sql`). La 0025 arregla que una cuenta nueva se saliera sola al aceptar los acuerdos y guarda la postura de cada casa. El borrado deja el servidor en cero: se conservan las cuentas, las invitaciones, la configuración y la auditoría.
- [ ] **Instalar la 0.24.1 en TODOS los teléfonos** encima de la anterior (sin desinstalar). Después del borrado, las versiones viejas quedan bloqueadas con «Actualización obligatoria». Al abrirla con señal, cada teléfono borra lo de prueba que tenía guardado y baja todo de nuevo.
- [ ] **Probar en un teléfono**: (1) la cuenta invitada acepta los acuerdos, hace el curso y entra; (2) Cifras y la ficha de una casa en el Mapa ya no parpadean; (3) «Registrar aquí» → «Solo marcar la casa» deja un punto gris; (4) otra persona lo toca → «Registrar la visita» → elige la postura y la casa cambia a verde, amarillo o rojo con candado; (5) una alerta de terreno llega UNA sola vez al Director y al Administrador, y nunca a quien tiene la jornada.
- [ ] **Borrar las 3 fotos de prueba** del almacenamiento si el borrado no pudo (Supabase → Storage → «fotos»): las filas se borran con el script, pero los archivos solo se pueden quitar desde el tablero o la API de almacenamiento.
- [ ] **Abogado:** la postura de cada casa («apoya», «en duda», «otro candidato») es dato de opinión política (sensible según la Ley 1581). La ve todo el equipo en el mapa, porque así lo pidió el dueño. Revisar si basta con la autorización verbal de la visita o si hace falta una autorización aparte, y si conviene que solo la vea la dirección.

### 13. Panel sin aplicación autenticadora y borrado por el Administrador (app 0.25.0)

- [x] **Migración 0026 aplicada y verificada en producción el 3 de diciembre de 2026.**

- [x] **Panel nuevo publicado el 20 de diciembre de 2026** (cambios pasados a `main` con aprobación del dueño): ya no pide aplicación autenticadora, sino el código que aparece en la app.
- [ ] **Instalar la 0.25.0** en los teléfonos del Director y del Administrador. Para entrar al panel: correo y contraseña, y luego el código que aparece en la app (con la app abierta). Un teléfono recién registrado muestra códigos 6 horas después de registrarse.
- [ ] **Respaldos** (`tools/respaldo.ps1 -Configurar` y `-Programar`): ahora el Administrador puede borrar datos desde el panel, y sin respaldo no hay vuelta atrás.
- [ ] Leer `docs/Analisis-Seguridad-Diciembre-2026.md` y decidir qué se hace de la seguridad (huella en cada apertura, aprobación de teléfonos, llave de acceso con huella).

### 14. Eventos y anuncios con foto desde la app (app 0.26.0)

- [x] **Migración 0027 aplicada el 4 de diciembre de 2026** (anuncios con foto).
- [ ] **Instalar la 0.27.0** y probar «Tareas» → «Asignar tarea» a un colaborador, y que a él le aparezca.
- [ ] **Instalar la 0.26.0** y probar: Más → Eventos → «Programar evento»; Más → Anuncios → «Publicar anuncio» con una foto, y verlo desde la cuenta de un colaborador.

### Lo que Claude ya dejó hecho o hace sin usted

- Toda la construcción de la Fase 1: app, servidor, panel web y páginas públicas, con pruebas automáticas en cada cambio.
- Aplicar las migraciones en producción (la 0016 y la 0017 quedaron aplicadas el 7 de noviembre de 2026) y publicar cada versión de la app en GitHub Releases.
- Mantener al día `docs/Plan-de-Construccion.md`, `docs/Entrega-y-Firma.md` y la bitácora `docs/Bitacora-del-Proyecto.md`.
- **Fase 2 (9 de noviembre de 2026, app 0.17.0):** mapa con marcadores de color y forma, grupos, «por enviar» punteado y ficha rápida; ícono de la app, ícono adaptable, notificaciones y arranque; modos claro, oscuro, sol y letra grande; todas las pantallas de la app con el diseño del lienzo y sus estados (cargando, vacío, sin señal, error, sin permiso); íconos de los 14 ejes; formatos de fecha, hora y pesos; auditoría de accesibilidad (`docs/Accesibilidad-Fase2.md`); panel web interno con el diseño; volante, certificado y carnet para imprimir (`diseno/materiales/`).
- **Fase 3 (10 de noviembre de 2026, app 0.18.0):** arreglos del registro de visitas pedidos por el dueño, retomar la visita sin terminar, cumpleañeros de hoy, jornada y SOS, incidentes, ayuda y eventos en la app; en el panel, seguridad en terreno, tareas, eventos, informe imprimible, necesidades, calidad, incidentes y cumpleañeros. Migraciones 0018 y 0019 listas y probadas, esperando su autorización.

