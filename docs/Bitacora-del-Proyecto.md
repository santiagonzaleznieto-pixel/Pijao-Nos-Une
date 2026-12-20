# PIJAO NOS UNE
## Bitácora del proyecto: contexto, decisiones y conversaciones con Claude

Este archivo guarda el contexto de las conversaciones con Claude Code, para que no se pierda nada cuando una conversación se comprime o se empieza otra. Cualquier sesión nueva debe leerlo primero, junto con:
- `docs/Plan-de-Construccion.md`, el plan y su avance;
- `docs/Pendientes-del-Equipo.md`, lo que solo puede hacer el equipo.

**Lo que no se guarda aquí, a propósito:** contraseñas, claves (la `service_role`, llaves de firma, contraseñas de aplicación), respaldos ni datos de personas. El repositorio es **público**.

*Última actualización: 7 de noviembre de 2026.*

---

## 1. El proyecto

- **Qué es:** la app de campaña de **Jaime González a la Alcaldía de Pijao** (Quindío). Las elecciones son el **31 de octubre de 2027**.
  - Los colaboradores recorren el municipio casa por casa y registran viviendas, hogares, personas y necesidades, con autorización válida y con o sin señal.
  - El Director y el Administrador aprueban cuentas, dan permisos, configuran y vigilan el sistema desde un panel web.
- **Repositorio:** https://github.com/santiagonzaleznieto-pixel/Pijao-Nos-Une. La rama de trabajo es `fase-1/cimientos-seguridad` y la de publicación es `main`.
- **Carpeta local:** `C:\Users\Usuario\Desktop\CLAUDE PIJO NOS UNE\Pijao-Nos-Une`
- **Supabase de producción:** proyecto `pijao-nos-une`, id `hxodqzorvvlkzensrsjr`, en el plan gratuito.
- **Panel web público:** https://santiagonzaleznieto-pixel.github.io/Pijao-Nos-Une/panel.html, publicado desde `main` con GitHub Pages.
- **Documento maestro:** `docs/Pijao-Nos-Une_Documento-Maestro_Fase1.md`. Las secciones citadas en el código (4.9, 16.4, R-33, P-07…) vienen de ahí.

## 2. Reglas permanentes del dueño del proyecto

1. **Costo cero:** cita del dueño: «Quiero que toda la aplicación se desarrolle utilizando exclusivamente tecnologías gratuitas y de código abierto, sin depender de suscripciones adicionales, servicios de pago ni APIs que requieran facturación». Ver `docs/Analisis-Costo-Cero.md`.
2. **Nunca subir a GitHub** respaldos ni la clave `service_role`. La app y la web usan solo la clave pública (anon).
3. **No ejecutar programas descargados** en el computador local.
4. **Claude no escribe contraseñas ni credenciales**: ni el ingreso a Supabase ni la contraseña de aplicación de Gmail. Eso lo hace el dueño.
5. **Subir a `main` pide aprobación en cada ocasión**, porque publica el sitio. A la rama de trabajo se sube libremente.
6. Los commits terminan con la línea de coautoría que indica Claude Code, hoy `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
7. **Idioma:** español sencillo, de usted en la app. El dueño no es programador: explicar sin jerga.
8. Instrucción del 7 de noviembre de 2026: «Las cosas que TENGO, POR OBLIGACIÓN que hacer yo, déjalas en una lista y en mi tiempo las iré haciendo. Lo que puedas hacer tú, HAZLO». Esa lista es `docs/Pendientes-del-Equipo.md`.
9. **Meta:** antes de empezar 2027, las fases deben estar listas para usar la app con datos y textos reales.

## 3. Las fases

| Fase | Contenido | Fechas del plan |
|---|---|---|
| 1 · Cimientos, seguridad y núcleo de campo | App segura con y sin señal, servidor endurecido, panel web y páginas públicas | 5 nov 2026 – 31 ene 2027. **Construcción terminada el 7 nov 2026** |
| 2 · Diseño visual | Sistema de diseño, 53 pantallas e imagen aplicada (con Claude Design) | 1 feb – 15 mar 2027, en paralelo con el piloto. El dueño quiere adelantarla |
| 3 y 4 | Ver `docs/Plan-de-Construccion.md` | — |

## 4. Cronología

| Fecha | Qué pasó |
|---|---|
| 16 – 27 oct 2026 | Primera versión en Python y Kivy subida como archivo comprimido. Flujo `apk.yml` y migraciones 0001 a 0012 en Supabase |
| 4 nov 2026 | Se descomprime el proyecto y se corrigen errores y seguridad. Documento maestro v1.1 y plan en 4 fases. Análisis de costo cero. Migración 0013 (seguridad del servidor), pruebas SQL e integración continua |
| 5 nov 2026 | Revisión de la 0013 (14 observaciones corregidas). Prueba técnica de React Native + Expo. **App nueva en `app/`**: reglas en TypeScript, capa de datos, sesión y todas las pantallas de campo. APK en GitHub Actions |
| 6 nov 2026 | Panel web, páginas públicas y migración 0014, con su revisión de seguridad |
| 7 nov 2026 (mañana) | Ficha rápida y detalle de la casa en el mapa. **Producción:** pg_cron activado; 0013 aplicada en tres partes, 0014 en dos, y 0015; función `registrar-con-codigo` v2. Ajustes de Auth: registro cerrado, contraseña de 12, TOTP. Canales de atención vacíos por decisión del dueño |
| 7 nov 2026 (tarde) | Bloque de cuentas y sesiones: migración 0016 y app 0.14.0 (APK `app-fase1-8`, Android 8 o superior) |
| 7 nov 2026 (noche) | **Cierre de la Fase 1:** migración 0017 (guion de visita, preguntas frecuentes, métricas del piloto y revisión mensual de permisos), app 0.15.0 con «Ocultar pantalla», panel con el tablero del piloto. Lista de tareas del equipo y esta bitácora |

## 5. Decisiones tomadas

- **Tecnología:** React Native + Expo (SDK 58) para la app, solo Android. iOS cuesta US$ 99 al año. El servidor es Supabase gratuito: Postgres, RLS, funciones `rpc_*`, pg_cron, Vault y Storage. El panel web usa Vite + React. El código Python queda como referencia de las reglas.
- **APK sin EAS:** se construye en GitHub Actions con `expo prebuild` y Gradle, y se publica en GitHub Releases. Las pre-versiones `app-fase1-N` salen de la rama.
- **Decisión 23.1-1:** la candidatura va por **partido o coalición**, así que no se construye el módulo de firmas (1.14).
- **Prueba en teléfono:** a falta de un teléfono, el dueño decidió seguir construyendo y validar antes del piloto.
- **Seguridad:**
  - El público solo entra por funciones, nunca leyendo tablas con la clave pública.
  - La auditoría usa huellas encadenadas.
  - La IP se toma de cabeceras que el cliente no puede falsificar.
  - El Director y el Administrador usan verificación en dos pasos (TOTP).
  - La base del teléfono va cifrada con SQLCipher.
- **Sesiones (R-33):** 14 días para el colaborador, 7 para el Director y 12 horas para el Administrador, cerradas cada hora con pg_cron porque el plan gratuito no las limita. «Limit duration of AAL1 sessions» queda apagado a propósito: cerraría la sesión de los colaboradores.
- **Suspensión:**
  - La automática (30 días sin actividad, solo colaboradores) **no borra el teléfono**, para no perder visitas sin enviar.
  - La manual sí lo borra.
- **R-45:** los acuerdos se vuelven a aceptar si cambian o cada 6 meses. Solo se exige con señal.
- **Recuperar la contraseña (P-07):** con un código por correo, sin enlaces. Necesita el SMTP de Gmail de la campaña porque el correo gratuito de Supabase solo llega al equipo del proyecto.
- **Límite conocido:** el bloqueo por cuenta tras 5 intentos necesita un gancho de Auth de pago. Queda el límite por dirección de Supabase.
- **Canales de atención (correo y WhatsApp):** vacíos por ahora; las páginas ofrecen el formulario «Mis datos» y la atención en persona.
- **Guion y preguntas frecuentes:** son textos con versiones que publica el Administrador en P-42. Van como borrador hasta que el abogado los apruebe. No piden el voto ni prometen nada, porque se usan antes del periodo oficial de campaña.
- **Métricas del piloto:** sin datos personales. Solo un tipo, un número y una categoría de una lista cerrada, y el tablero muestra totales sin decir quién envió cada dato.

## 6. Estado de producción (7 de noviembre de 2026)

| Pieza | Estado |
|---|---|
| Migraciones 0001 a 0015 y función `registrar-con-codigo` v2 | ✅ Aplicadas |
| Auth: registro cerrado, contraseña de 12, TOTP | ✅ |
| Migraciones 0016 y 0017 | ✅ Aplicadas el 7 nov 2026 con la autorización del dueño, y verificadas (tareas `pijao_cuentas`, `pijao_purgar_ubicaciones` y `pijao_revision_permisos`) |
| Panel y páginas en GitHub Pages | ✅ La rama se unió a `main` el 7 nov 2026 con la aprobación del dueño; Pages publica desde `main` |
| Cuentas en producción | Solo el Administrador y el Director, sin colaboradores todavía |

## 7. Notas técnicas para la próxima sesión

- **Pruebas:**
  - La integración continua (`.github/workflows/pruebas.yml`) corre Python, la app (jest y tsc con `tsconfig.nucleo.json`), el sitio (vitest y build) y la base de datos: `tools/probar_migraciones.sh` aplica las migraciones en Docker, en orden alfabético con `LC_ALL=C`, y corre `supabase/tests/*.sql`.
  - Docker no responde en el computador local, así que las pruebas SQL se confían a la integración continua.
- **Al escribir funciones en la base:** Supabase da permisos por defecto a las funciones nuevas, así que cada función interna lleva `revoke all … from public, anon, authenticated`. En las pruebas SQL, las tablas temporales que lee el rol `authenticated` necesitan `grant select`.
- **Comportamiento de Supabase:**
  - Borrar filas de `auth.sessions` invalida el token de renovación, y la app recibe `SIGNED_OUT`.
  - La API de administración (`createUser`) no se ve afectada por el registro cerrado.
- **Herramientas en este equipo:**
  - `gh` no está instalado; para GitHub se usa la API con `curl`.
  - Para el panel de Supabase se usa Claude in Chrome con la sesión del dueño.
  - El panel web tiene un modo demostración con roles de Administrador y Director para probar sin servidor (`.claude/launch.json` → `web-pijao`).
  - `npx expo lint` instala ESLint por su cuenta: no ejecutarlo, o deshacer ese cambio.

## 8. Mensajes del dueño en estas conversaciones (textuales)

**Hasta el 7 de noviembre (tarde):**
- «despues hago lo que tengo que hacer yo. pero, si puedes hacerlas por mi, mejor»
- «usa chrome. y no tenemos por el momento canales de atencion»
- «Ya está conectada» · «Ya, intenta otra vez» · «Lo hago a mano» · «No, hazlo tu, ya esta conectado»
- «ya esta la ultima version de la app en run workflow?»
- «continuemos con lo que sigue para dejar terminada la fase 1»

**7 de noviembre (noche):**
- «Terminamos con la fase 1?»
- «Quiero que dejes dentro de lo que se puede ya, esta primera fase para empezar ya la segunda. Mejor dicho, antes de iniciar el próximo año, ya deben de estar las fases terminadas para el próximo año usar la app con datos y textos reales. Las cosas que TENGO, POR OBLIGACIÓN que hacer yo, déjalas en una lista y en mi tiempo las iré haciendo. Lo que puedas hacer tú, HAZLO. Yo solo hago lo que si o si por obligación me corresponde a mí. También, todo el contexto y conversaciones comprimidas de este chat, déjalo en un archivo en el mismo repositorio de GitHub para no perder registros de ningún dato. Ahora si, termina toda esta fase uno, para que empecemos ya con la fase dos del diseño»


**8 de noviembre:**
- «Ya están en la app? Si no, hazla y corre el runworkflow para instalar la app»
- «Sí, sigue» (seguir llevando las demás pantallas al detalle del lienzo)
- «Espera, antes de que continúes. La versión que me diste a descargar, tiene un error. Cuando ingreso a las funciones de abajo como mapa y las demás; se me queda la pantalla así en blando, solucióname para ya para descargarla y mostrarla. Hazle un chequeo a qué nada esté fallando»
- «Primero que todo, háblame en español. Segundo: que falta para terminar esta segunda fase?»
- «Primero: el panel web déjalo solo para nosotros, el director y administrador. No quiero algo para el público como lo estás haciendo, ya que después, más adelante, crearemos una página de la campaña. Por ahora, todo lo que sea parte del equipo, déjalo en espera, pero todo lo que puedas hacer tú de esta fase dos, adelántalo. Empieza por los mapas, y continúa con todo lo demás hasta terminar toda la fase dos. Yo me iré a dormir, y cuando me levante, quiero que todo lo que tú puedes hacer de la fase dos esté hecho, subido a GitHub y corriendo su runworkflow para instalarlo apenas despierte. Trabaja duro esta noche, y haz todo lo que te hace falta de la fase dos, súbelo a GitHub, y déjame una lista de lo que tengo que hacer de mi parte para terminar toda esta fase dos y quedar listos para empezar la tercera.»
- «Otra cosa. Si acabas el límite, Vuelve a retomar apenas se restablezca. Ahora si, empieza a trabajar»

---

## 9. Resúmenes comprimidos de las conversaciones

Claude Code comprime la conversación cuando se alarga. Estos son esos resúmenes, traducidos al español y sin datos sensibles, en orden.

### Resumen 1 (5 de noviembre de 2026): la app nueva

- Se construyó la app nueva en `app/` (React Native + Expo) y se tradujeron las reglas de Python:
  - validación de cédula;
  - edades;
  - suma de los integrantes del hogar;
  - enmascarado de datos;
  - permisos que piden verificación.
- Pantallas: P-02 Entrar, P-04 Crear cuenta con código, estado de la cuenta, P-05 y P-06 acuerdos y curso, P-03 dos pasos, P-08 Inicio, P-09 Mapa con la ficha P-10, P-11 Registrar aquí y P-12, la visita de 12 pasos con un borrador en cada paso.
- Se agregaron tres librerías gratuitas: firma en SVG, QR del carnet y captura de la vista para sellar las fotos. Copia de seguridad del sistema desactivada.
- Ajustes del APK en GitHub Actions:
  - los errores de Gradle salen como anotaciones públicas;
  - la construcción se reintenta si falla una descarga de Maven.
- Pendiente en ese momento: confirmar el APK y probar en un teléfono.

### Resumen 2 (7 de noviembre de 2026, madrugada): mapa y producción

- **Mapa:** al tocar una casa se abre una ficha rápida con la foto de la fachada, el estado, el jefe de hogar, las personas, la última visita, las necesidades y el botón «Ver detalles de la casa». El detalle completo muestra la vivienda, el hogar, las personas con datos enmascarados, las necesidades, las visitas y las fotos. Probado en la demostración del panel. Se unió a `main` y quedó publicado.
- **Producción:**
  - pg_cron activado y borrado nocturno de ubicaciones programado;
  - 0013 aplicada en tres partes (18 funciones, cadena de auditoría y políticas de fotos);
  - 0014 (panel y páginas) y 0015 (permisos de los disparadores);
  - función `registrar-con-codigo` v2.

  Se comprobó desde afuera que las funciones públicas responden y que la clave pública no lee tablas.
- **Decisiones:**
  - seguir con la Fase 1 antes de la 2, porque el diseño necesita lo que enseñe el piloto y los logos;
  - Pages publica solo desde `main`;
  - el mapa tiene dos niveles de detalle, la ficha rápida y el detalle completo.

### Resumen 3 (7 de noviembre de 2026, tarde): cuentas y sesiones

- Migración 0016:
  - sesiones por rol;
  - suspensión automática;
  - volver a aceptar los acuerdos;
  - avisos de la cuenta.
- En la app: recuperar el acceso con un código por correo, la pantalla R-45 y el guardián de rutas, el inicio con avisos y un lector de acuerdos compartido.
- Android 8 como mínimo (API 26) con el complemento oficial de Expo. Pruebas jest de las reglas de cuentas y frases nuevas de auditoría en el panel.
- Guía de entrega actualizada con los pasos del correo. Todas las pruebas pasaron en GitHub, incluidas las SQL de la 0016, y se publicó el APK `app-fase1-8` (v0.14.0).
- Ajustes de Supabase hechos por Claude desde Chrome:
  - registro abierto desactivado (un registro de prueba responde `signup_disabled`);
  - contraseña mínima de 12;
  - TOTP activo y SMS apagado.

### Resumen 4 (7 de noviembre de 2026, noche): cierre de la Fase 1

- El dueño preguntó si la Fase 1 estaba terminada. La respuesta fue que no: faltaban cuatro piezas de la app, dejar listo producción y las tareas del equipo.
- Después pidió terminar todo lo posible, dejar sus obligaciones en una lista y guardar este registro. Se construyó:
  - **Migración 0017:**
    - el guion de visita y las preguntas frecuentes como textos con versiones (P-42), con borradores iniciales;
    - la tabla `metricas_piloto`, con `rpc_metricas` para que el teléfono envíe en lotes, una lista cerrada y un límite de 2.000 por persona y día;
    - `rpc_metricas_piloto`, el tablero para el Director y el Administrador;
    - el aviso mensual de revisión de permisos con pg_cron (`pijao_revision_permisos`, el día 1 de cada mes a las 8:00).
  - **App 0.15.0:**
    - la pantalla «Guion y preguntas», que funciona sin señal y tiene buscador;
    - un botón en el paso «Antes de empezar»;
    - las métricas: tiempo por registro, calidad, registros sin señal, GPS, errores de envío y cola atrasada;
    - el botón **«Ocultar pantalla»**, en la franja superior, en cada pantalla y en «Más»;
    - el aviso de revisión mensual en Inicio.
  - **Panel:** la página «Métricas del piloto» y los avisos en Inicio.
  - **Pruebas:** `supabase/tests/fase1_zz_cierre.sql`, `app/src/core/__tests__/cierre.test.ts` (81 pruebas de jest en total) y 26 pruebas del sitio. Todas pasaron en GitHub.
  - **Documentos:** `docs/Pendientes-del-Equipo.md`, esta bitácora y la tabla de avance del plan.
- El dueño aprobó el rumbo de la opción C animada («el mensaje después se editará») y autorizó poner la Fase 1 en producción: «quiero que la fase 1 salgamos ya de eso y nos dediquemos netamente a la fase 2». Se aplicaron la 0016 y la 0017 y la rama se unió a `main`.

### Resumen 5 (7 de noviembre de 2026, noche): arranque de la Fase 2

- Tres propuestas de la pantalla Inicio en un lienzo de Claude Design: A Institucional, B Territorio y C Pulso, todas claras y con los dos logos (el de texto con degradado y el circular ilustrado).
- El dueño eligió la **C** y pidió perfeccionarla: que no parezca diseño genérico de IA, elegante, con presencia y organización, con animaciones fluidas en todo y una animación de entrada limpia con un mensaje corto, inspirada en un video de referencia (una app de domicilios cuya ilustración entra desde un lado, revela el nombre y da paso a un panel que baja).
- Se hizo el prototipo «C refinada»:
  - entrada de unos 4 segundos: anillo de cuatro colores, el logo circular que llega desde la izquierda, «PIJAO NOS UNE» revelado por líneas con brillo y el mensaje provisional «Juntos, casa por casa.»;
  - el Inicio entra en cascada, con cifras que cuentan, barras que se llenan, botón con destello, pestaña con indicador deslizante y velo de «Ocultar pantalla»;
  - ritmo común: 0,18 s al tocar, 0,35 a 0,6 s para los elementos y una curva suave igual en toda la pantalla, con modo calmado si el teléfono tiene las animaciones apagadas.
- Enlace del lienzo (privado): https://claude.ai/artifact/ReqX728bukSmmqzNM7wUct
- El dueño dijo que la entrada y el Inicio animados van por buen camino («el mensaje después se editará») y pidió empezar ya con el sistema de diseño: «Si, empieza ya con eso».
- **Sistema de diseño, primera versión** (Claude Design · Design System, privado: https://claude.ai/artifact/QRhRen1fKqyW9bvE4i7pMy), en la rama `fase-2/diseno`, con copia en `diseno/sistema/`:
  - colores en tres modos: claro, oscuro y modo sol de alto contraste, con todo texto a 7:1 o más;
  - tipos Montserrat (títulos, cifras, botones) e Inter (lectura, 16 px de mínimo) y un grupo de letra grande ×1,25;
  - espacios, radios por función, sombras solo para lo que flota, y tiempos y curvas de animación;
  - 19 componentes con guía y muestra viva, el manual de marca (voz «usted», sin emojis, nada solo por color, una sola acción naranja por pantalla) y la portada;
  - faltan el lienzo de firma, el visor de cámara, las notificaciones y los gráficos.
- El dueño pidió: «Diseña primero las pantallas, y después hacemos los 4 componentes».
- **Pantallas, primera tanda** (lienzo privado https://claude.ai/artifact/4oCPiyRjau7oc9vx4JMpua, copia en `diseno/pantallas/`), con el sistema de diseño instalado en el lienzo:
  - acceso: P-01 Bienvenida, P-02 Entrar (con huella o rostro), P-03 Dos pasos, P-04 Crear cuenta con código, P-05 Acuerdos (leer hasta el final), P-06 Curso (lección 3 de 7) y P-07 Recuperar;
  - campo: P-08 Inicio, P-09 Mapa (marcadores con color y forma, leyenda, sin señal), P-10 Ficha rápida, P-11 Registrar aquí (precisión y casas cercanas), P-12 pasos 4 (resultado) y 10 (autorización por propósito y firma), P-13 Vivienda, P-14 Persona (datos enmascarados y autorizaciones), P-15 Buscar y P-16 Pendientes;
  - el Inicio en modo oscuro y modo sol;
  - pendientes de la fase: los 4 componentes, el resto de pantallas, los cuatro modos por pantalla y los estados.
- El dueño pidió: «Más pantallas. Termina todas las pantallas, y lo último son los 4 componentes».
- **Las 53 pantallas quedaron diseñadas** en el mismo lienzo, organizadas en 9 páginas. Se agregaron:
  - un juego de 60 íconos de línea y dos piezas reutilizables, la barra inferior y el menú del panel;
  - los pasos que faltaban de la visita y el registro rápido;
  - P-17 a P-35, incluidos SOS sin margen de error (mantener 3 segundos), día de elecciones, finanzas con el tope legal por confirmar y propaganda con su fecha legal;
  - el panel web de escritorio (P-36 a P-43);
  - P-44 a P-48;
  - las páginas públicas P-49 a P-53.
- **Los 4 componentes** entraron al sistema de diseño:
  - firma en pantalla (se puede firmar en la muestra);
  - cámara con sello;
  - notificaciones sin datos personales;
  - gráficos.

  La paleta de gráficos se validó con el script de `dataviz`: el verde y el naranja de la marca no se distinguen con daltonismo rojo-verde si van juntos, así que el orden fijo es azul, naranja, turquesa, verde, con tonos propios para el modo oscuro.
- El dueño preguntó si el diseño ya estaba en la app y pidió hacerlo y correr el flujo que construye el APK. **App 0.16.0:**
  - tema central con las medidas del sistema;
  - letras Montserrat e Inter (paquetes gratuitos de Google Fonts para Expo);
  - íconos de línea;
  - componentes base rediseñados con respuesta al toque;
  - barra inferior flotante con pastilla animada y franja de conexión con «Ocultar»;
  - animación de entrada (anillo, logo, nombre con degradado y «Juntos, casa por casa.»);
  - Inicio de la opción C con animaciones y pantalla de bloqueo con el logo.

  La lógica no se tocó: pasan las 81 pruebas y la revisión de tipos. Se subió a `fase-2/diseno` para que GitHub construya el APK.
- **Error de la 0.16.0 en el teléfono del dueño:** al tocar Mapa, Tareas o Más la app quedaba en blanco.
  - Causa: la barra inferior propia llamaba a `navigation.navigate`, y expo-router 58 no le entrega `navigation` (solo `state`, `descriptors`, `emitter`, `navigateToTab` e `insets`). El toque lanzaba `Cannot read properties of undefined (reading 'navigate')` y la app se caía. Una conversión forzada de tipos (`as unknown as`) escondía el error a TypeScript y las pruebas eran solo de lógica.
  - Arreglo (app 0.16.1): la barra usa el tipo real `BottomTabBarProps` de `expo-router/tabs`, sin conversión, y cambia de pestaña con `emitter.emit("tabPress")` y `navigateToTab(route.key)`, como la barra estándar.
  - La entrada animada ahora se quita sola aunque el teléfono no avise el final de la animación, y deja tocar mientras se desvanece.
  - Pruebas nuevas con `@testing-library/react-native` (solo desarrollo): `src/ui/__tests__/barra.test.tsx` toca cada pestaña y el botón naranja (se comprobó que falla con la barra de la 0.16.0), y `src/ui/__tests__/pantallas.test.tsx` abre todas las pantallas con los datos del modo práctica.

  - Resultado del chequeo: las 22 pantallas se abren sin errores con los datos de ejemplo y pasan las 106 pruebas. En las pruebas, el mapa `.pmtiles` se reemplaza por un recurso falso (`app/jest/archivo.js`) y `@/assets` apunta a `app/assets`, como en la app.
  - GitHub ahora revisa los tipos también de las pantallas y los componentes (`app/tsconfig.nucleo.json`), no solo de la lógica.

### Resumen 6 (9 de noviembre de 2026, madrugada): la Fase 2 de Claude, terminada

- Decisiones del dueño: **responder siempre en español**; el **panel web es solo para el Director y el Administrador**; **no se hacen páginas públicas** (la campaña hará su propia página después; las actuales siguen como están); lo que le toca al equipo queda en espera. Avance de la noche en `docs/Avance-Fase2-Noche.md`.
- **Mapa (2.4, 2.5):** marcadores PNG generados con el sistema de diseño (`app/assets/mapa`, a 3x y dibujados con `icon-size` 1/3) para los 13 tipos de 5.6, con color y forma; los números de los grupos también son imágenes porque el mapa sin conexión no lleva fuentes; grupos con el color del estado dominante (`clusterProperties`); «por enviar» con anillo punteado; ubicación propia con círculo de precisión (`UserLocation`); estilo con la paleta de la marca en claro, oscuro y sol; ficha rápida P-10 como hoja que sube; leyenda y «Ir a mi ubicación».
- **Generador de imágenes:** sin Pillow ni binarios descargados. Una página local dibuja los SVG en el navegador integrado y un servidor propio de 20 líneas (en el scratchpad, no en el repositorio) guarda los PNG en `app/assets`. Así salieron también el **ícono de la app** (la app todavía tenía el ícono por defecto de Expo), el ícono adaptable, el de notificaciones y el arranque con el logo.
- **Tema (2.3):** `app/src/ui/tema.ts` tiene las tres paletas del sistema y la letra ×1,25. La apariencia se lee al arrancar de forma sincrónica (`SecureStore.getItem`) para que todos los estilos salgan con la paleta correcta; al cambiarla en Perfil se guarda y la app se recarga con `expo-updates`. Nuevo color `invertida` para el texto sobre el botón sólido (en oscuro el botón es claro).
- **Componentes:** botón con ícono, botón de ícono, enlace, fila de enlace, buscador, chips, segmentos, interruptor, barra de pasos con el degradado, sección, dato, ficha, insignia, semáforo con palabra, avatar, fila de lista, cifra pequeña, separador y los **estados comunes** (esqueleto, vacío, sin señal, error con «Reintentar», sin permiso). Campo de contraseña con «mostrar». ~70 íconos, incluidos los 14 ejes del programa.
- **Pantallas (2.11):** todas al detalle del lienzo: Entrar, Crear cuenta en 3 pasos, Recuperar con medidor de fuerza, Dos pasos con 6 casillas, Cuenta, Acuerdos con barra de lectura, Curso, Registrar aquí con ondas y precisión, Nueva visita con barra de pasos y resumen, Vivienda con línea de tiempo, Persona, Buscar, Pendientes con segmentos, Tareas, Más, Perfil con modos, Anuncios, Titulares, Carnet y Guion.
- **Movimiento y textos (2.7, 2.8):** bienvenida de 1,9 s (el plan pide menos de 2); transición entre pasos de la visita; formatos comunes en `app/src/core/formato.ts` (día/mes/año, 12 horas con «a. m.»/«p. m.», hora de Bogotá, puntos de mil) sin depender de Intl, con pruebas.
- **Accesibilidad (2.9):** `app/scripts/contraste.js` calcula el contraste desde `tema.ts`: las 51 combinaciones pasan AA. Filtros y segmentos con margen de toque hasta 48. Informe en `docs/Accesibilidad-Fase2.md`.
- **Panel web:** solo `web/src/estilo/panel.css` y el menú de `App.tsx` (íconos, nombre con el degradado, avatar). Letras con `@fontsource` (OFL) servidas desde el mismo sitio, sin pedirlas a Google. Las páginas públicas siguen con `base.css` y no cambiaron.
- **Materiales (2.10):** volante con aviso de privacidad y QR a «Mis datos», certificado del curso y carnet para imprimir en `diseno/materiales/`.
- **Pruebas:** la prueba de humo abre las 22 pantallas con los datos de práctica; se agregaron las de formatos. Notas técnicas: `renderRouter` de expo-router usa relojes simulados (no esperar con `setTimeout`), `render` de Testing Library 14 es asíncrono, y la sesión falsa no debe responder a `then`.
- **Queda para el equipo:** la lista «7. Para cerrar la Fase 2» en `docs/Pendientes-del-Equipo.md`.

### Resumen 7 (10 de noviembre de 2026): las visitas no llegaban al servidor

- El dueño: «ya estoy empezando a registrar casas, y muchas veces me ha fallado el guardado de registros. cuando vuelvo a ingresar se me borra. necesito que me dejes esa parte de registrar casas al 100%». También: la parte pública se hace después; las pruebas serán solo con el equipo más cercano; él consigue un mapa de Pijao por zonas.
- **Diagnóstico en producción (solo lectura):** el servidor tenía **cero** viviendas, visitas y personas. Las métricas del piloto mostraban cada visita del dueño en **cuarentena** (5 entre la 0.16.0 y la 0.16.1). El teléfono aparece 3 veces en `dispositivos` (0.13.0, 0.16.0 y 0.16.1): cada versión entró como teléfono nuevo, señal de que entre versiones se borraron los datos de la app (desinstalar borra lo no enviado; la llave de firma es la fija de la plantilla de Expo, así que se puede instalar encima).
- **Causa 1 (la principal):** en el asistente, al pasar del paso 10 se guardaban las autorizaciones y enseguida el cambio de paso guardaba encima una copia vieja del borrador: las autorizaciones se perdían y el servidor rechazaba la visita con «R-15: falta la autorización de datos personales». Se reprodujo contra producción dentro de una transacción que se deshace: sin autorizaciones, rechazada; con ellas, aceptada.
- **Causa 2:** la fecha de nacimiento viajaba como día/mes/año y el servidor (DateStyle ISO, MDY) la lee como mes/día: «05/12/1990» quedaba como 12 de mayo y «25/12/1990» tumbaba la visita.
- **Arreglos (app 0.17.1):** `core/envio.ts` con `aplicarAutorizacion` (las autorizaciones viajan en el mismo guardado que cambia de paso), `problemasDeEnvio` (revisa antes de guardar las mismas reglas con que el servidor rechaza: R-15, R-16, R-17, rangos de edad, firma, papel, fechas, máximo de fotos) y `borradorDesdeRechazo`; fecha de nacimiento enviada como AAAA-MM-DD; «Corregir y enviar de nuevo» en Pendientes → Revisar (reabre la visita rechazada en el paso de autorización con sus datos y fotos, y la quita de la cola solo después de guardar el borrador); una visita nueva a una casa aún no enviada espera a la que la crea (`depende_de`). La visita completa armada por la app se probó contra producción en una transacción que se deshace: aceptada, verde, con 3 autorizaciones y la fecha correcta.
- Pruebas nuevas en `app/src/core/__tests__/envio.test.ts` (123 en total).

### Resumen 8 (10 de noviembre de 2026): pedidos de la visita y Fase 3 para el equipo

- El dueño pidió: retomar la visita si se sale por error; botón para añadir más necesidades y una sola pregunta («¿Qué le gustaría que mejorara o cambiara en Pijao?»); nombre de finca solo en rural; quitar «Relación» del sostén y no repetir la pregunta del sostén; fecha de nacimiento con listas y la edad calculada; fecha de cumpleaños aparte y una pantalla «Cumpleañeros de hoy»; varios canales a la vez; quitar «Dirección errónea»; ocupación «Contratista del Estado»; el mapa sin zonas; y construir la Fase 3 solo para el equipo (lo público después; las pruebas serán con el equipo cercano).
- **App 0.18.0:** todos esos cambios (`ui/SelectorFecha.tsx`, `core/cumpleanos.ts`, `app/cumpleanos.tsx`, tarjeta «Tiene una visita sin terminar» en Inicio), y de la Fase 3: `app/jornada.tsx` (jornada y SOS de 3 segundos, sin señal con 123 y mensaje de texto), `servicios/jornada.ts` y `ui/SeguimientoJornada.tsx` (ubicación por lotes solo durante la jornada), `app/incidente.tsx`, `app/ayuda.tsx`, `app/eventos.tsx`. La descarga ya no se frena si el servidor todavía no tiene una tabla nueva.
- **Panel:** `paginas/Fase3.tsx` (seguridad en terreno, incidentes, necesidades por eje, calidad, cumpleañeros), `paginas/TareasInforme.tsx` (crear tareas e informe imprimible) y `paginas/Eventos.tsx`.
- **Servidor:** `0018_fase3_equipo.sql` (cumpleaños y canales en personas con disparador desde la fecha de nacimiento, rpc_registrar_visita acepta esos campos y el sostén sin «Relación» modificando la definición vigente en dos puntos exactos, personas_v con el cumpleaños, rpc_seguridad_panel, rpc_incidente_estado y rpc_necesidad_estado) y `0019_eventos.sql`, con pruebas `supabase/tests/fase3_0018.sql` y `fase3_0019.sql`. Se probaron en GitHub y en seco contra producción (transacciones que se deshacen). **El clasificador de permisos bloqueó aplicarlas en producción: esperan la autorización expresa del dueño.**
- Nota: la columna del nombre en `perfiles` es `nombre_completo` (la primera versión de 0018 usaba `nombre` y GitHub la rechazó). Una falla con código 125 en «base-de-datos» es de Docker en GitHub, no del código.
- El dueño escribió «si, aplica las migraciones»: **0018 y 0019 aplicadas en producción** y verificadas (estructura y una prueba funcional que se deshizo). En ese momento el servidor ya tenía **las primeras 2 visitas reales** del dueño, enviadas con la 0.17.1 (una con persona, en verde): el arreglo del guardado funcionó en su teléfono.


### Resumen 9 (17 de noviembre de 2026): ficha de la casa en el mapa y SOS que avisa de verdad

- El dueño: «no me esta mostrando en el mapa de la app la vista previa y la vista de los detalles de la casa. corrige eso», y aprobó empezar por el SOS.
- **Mapa (app 0.18.1):** MapLibre manda el toque a la casa y también al mapa; el mapa cerraba la ficha en el mismo toque. Ahora la fuente detiene el toque (`stopPropagation`) y el mapa solo cierra la ficha si el toque no cayó sobre una casa.
- **SOS en la app:** `servicios/vigiaSos.ts` y `ui/AlertasSos.tsx`. Con la app abierta, el Director y el Administrador revisan cada minuto las alertas sin atender; una alerta nueva genera una notificación local (sin nombre ni ubicación) y una tarjeta roja en Inicio con «Llamar», «Ver dónde», contacto de emergencia y «Ya la atendí». Quien pide ayuda ve un mensaje honesto: la alerta quedó registrada y aparece si alguien tiene la app o el panel abiertos; que no espere y llame al 123. Límite: con la app cerrada no llega nada (eso requiere notificaciones push).
- **SOS en el panel:** `panel/FranjaSos.tsx`, una franja roja arriba de cualquier página, que revisa cada 30 s y al volver a la pestaña; pita con WebAudio cuando llega una alerta nueva y el título de la pestaña parpadea. La página Seguridad se actualiza sola, y «Ya la atendí» quita la franja al instante.
- **Panel con permisos reales:** cada lectura se probó en producción como el administrador (`role authenticated`, en un bloque que se deshace). Todas responden, salvo el Informe, que contaba en `personas` (sin permiso de lectura) y fallaba entero. Ahora cuenta en `personas_v`.
- En producción había un SOS sin atender del 10 de noviembre (10:33 p. m., probablemente una prueba). Se dejó para que el dueño lo marque desde el panel o la app.

### Resumen 10 (21 de noviembre de 2026): una app más sencilla, invitaciones por WhatsApp y predios del IGAC

- El dueño: el carnet, la verificación en dos pasos y los derechos de los titulares «me parecen extremadamente innecesarios para nosotros»; el curso, «hazlo simplemente más corto»; dejar listas las invitaciones; y usar el mapa de predios del geoportal del IGAC. Lo de AppElecto queda para después.
- **App 0.19.0:** sin carnet ni verificación en dos pasos ni pantalla de titulares (la ficha de la persona conserva «No contactar»). Curso de 3 lecciones y 5 preguntas (el mínimo sigue en 80 %, 4 de 5, que es lo que valida el servidor). Pantalla nueva **«Invitar y aprobar»** (Más): crea la invitación y la manda por WhatsApp con el enlace de la app y los pasos; aprueba o rechaza cuentas; y da un **código de un solo uso (24 horas) para recuperar el acceso**, porque el correo de recuperación no está configurado. «Olvidé mi contraseña» ahora pide ese código.
- **Enlace fijo de la app:** el flujo «App Expo» publica cada versión también en `releases/download/app-ultima/pijao-nos-une.apk`, que es el enlace de las invitaciones.
- **Panel:** se entra solo con correo y contraseña; «Derechos de titulares» sale del menú y solo aparece un aviso en Inicio si llega una solicitud desde «Mis datos»; botón «Enviar por WhatsApp» en la invitación; la página pública del carnet se retiró.
- **Servidor (0020, sin aplicar todavía):** `_aal2()` siempre verdadero (un solo punto, para no tocar las funciones que lo llaman); la consulta pública del carnet se apaga; tabla `codigos_acceso` (solo el resumen sha256 del código), `rpc_codigo_acceso` y `rpc_consumir_codigo_acceso` (solo para la clave de servicio), y la función `restablecer-con-codigo`. Probada en seco contra producción con los permisos reales del administrador: el código se genera, sirve una sola vez y una cuenta común no lo puede leer ni gastar.
- **Predios del IGAC:** `tools/predios_igac.sh` y `tools/predios_igac.py` descargan en GitHub la Base Catastral Pública del Quindío (93 MB, CC BY-SA 4.0), recortan Pijao (código 63548) y arman `predios.pmtiles` para la app y el panel. Solo forma, código catastral, urbano o rural y área: nunca propietarios. En la app, al tocar un lote o una finca aparece su código y «Registrar visita en este predio» (el código queda como punto de referencia de la vivienda). Si el IGAC no responde, el mapa sale sin esa capa.
- **22 de noviembre:** el dueño autorizó («Si, aplícalas, y termina el mapa»). **0020 aplicada en producción** y función `restablecer-con-codigo` publicada; verificado: sin dos pasos, carnet público apagado, solo el servidor gasta códigos y un código falso se rechaza con el mensaje genérico. **Predios del IGAC listos:** la base trae `R_TERRENO` y `U_TERRENO` (también los informales) con el campo `CODIGO`; los bordes curvos (MultiSurface) se pasan a líneas rectas. Resultado: 2.134 predios de Pijao en 1 MB. App 0.19.1 los trae.

### Resumen 11 (23 de noviembre de 2026): pestaña Personas, dónde vota, repetidos, verificación por llamada e informe semanal

- El dueño pidió un apartado «solo de Personas» en la barra de abajo con todas las personas y todos sus datos, buscar con filtros y «saber en qué mesa votan y dónde», y preguntó si se podía consultar la Registraduría de forma automática. Respuesta: no, porque la consulta pide marcar «No soy un robot» y saltarlo va contra sus condiciones; se deja a un toque. Aprobó que el Director y el Administrador vean todo y que un colaborador vea completas las personas que él registró y, de las demás, solo el nombre y la vereda. También pidió el número del predio en el mapa.
- **Número del predio en el mapa:** el proceso del IGAC saca, además de las formas, un punto dentro de cada predio con su número de terreno (capa `numeros`) y baja unas letras libres (Noto Sans, OFL, de Protomaps) que viajan dentro de la app. Los rurales se ven desde el zoom 14 y los urbanos desde el 16. La ficha del predio dice «Predio n.º 15 · manzana 10». Probado en GitHub: 2.134 predios, todos con número.
- **Servidor (0021, sin aplicar todavía):** `rpc_personas_lista` con filtros (nombre sin tildes, cédula exacta, vereda, puesto, mesa, sin puesto, dónde vota, predio, quién registró) y la regla de qué ve cada quien; la búsqueda por cédula solo encuentra a quien uno puede ver completo, para que nadie averigüe de quién es una cédula. `rpc_personas_resumen` (conteos por puesto y mesa), `rpc_persona_votacion` (lo guarda quien registró, el Director o quien tiene O-06; queda en la auditoría), puesto y mesa en la vista del teléfono. Catálogo **C-21 «Puestos de votación de Pijao»**, vacío a propósito: la lista oficial (Divipole) no se pudo bajar de forma automática y no se inventan nombres; el Director la llena desde Configuración. Repetidos: `rpc_duplicados` (mismo predio del IGAC o casas a pocos metros con la misma dirección; personas con el mismo nombre y además la misma casa, fecha de nacimiento o final de teléfono, nunca con cédulas distintas), `rpc_fusionar_viviendas` y `rpc_fusionar_personas` (todo lo que apuntaba al repetido pasa al que queda) y «No son la misma». Historia completa (`rpc_persona_historia`). Sorteo semanal del 5 % (R-27) sobre la tabla `verificaciones` que existía sin usar desde 0004, con alerta de calidad si la persona no confirma y revisión del colaborador con dos o más en 90 días. Informe semanal (`rpc_informe_semana`) y cada lunes a las 7 a. m. pg_cron sortea y deja el informe como aviso al Director y al Administrador. 18 pruebas SQL nuevas (fase4_0021.sql), todas pasan en GitHub.
- **App 0.20.0:** pestaña **Personas** (Inicio · Mapa · Registrar · Personas · Tareas · Más) con búsqueda, filtros rápidos (las que registré, sin puesto, votan en Pijao) y filtros completos, conteos por puesto, y la ficha con todos los datos que cada quien puede ver, dónde vota, la vivienda, el predio y la historia. Pantalla **«Dónde vota»**: muestra la cédula grande para copiarla, abre la consulta de la Registraduría y guarda puesto (de la lista o escrito) y mesa; sin señal se guarda en el teléfono y sale después. Sin señal la lista usa lo guardado en el teléfono, con los datos en parte.
- **Panel:** página **Personas** (tabla con filtros, detalle con historia y editar dónde vota, conteos por puesto y mesa); **Calidad** con pestañas Alertas, Repetidos (unir o descartar) y Verificación por llamada (sortear, llamar, anotar el resultado); **Informe semanal**. Arreglo: con un SOS abierto el título de la pestaña quedaba pegado en la primera página.
- Las pruebas SQL ahora dejan el error como anotación visible en GitHub y reintentan bajar la imagen de la base.

### Resumen 12 (28 de noviembre de 2026): 0021 en producción y lo que falta

- El dueño: «Aplica la migración. Dime todo lo que falta para completar esta app».
- **0021 aplicada en producción** (versión 20261128195144). Verificado: las 25 funciones quedaron idénticas al archivo probado (se comparó la huella de cada una); la vista del teléfono termina en `puesto_votacion` y `mesa_votacion`; `verificaciones` tiene las columnas nuevas; `duplicados_descartados` y `fusiones` con RLS y sin acceso directo; trabajo `pijao_semanal` activo los lunes a las 12:00 UTC (7 a. m. en Colombia); las funciones nuevas no las puede llamar quien no ha iniciado sesión y las internas no las puede llamar nadie desde la app.
- Prueba como Director, solo de lectura: resumen de personas (3 personas, 3 con datos completos), repetidos (ninguno) e informe semanal responden bien. El asesor de seguridad de Supabase no mostró nada nuevo fuera de lo esperado (tablas que solo se usan por las funciones).
- El primer sorteo del 5 % y el primer informe semanal salen solos el lunes 30 de noviembre de 2026 a las 7 a. m.

### Resumen 13 (28 de noviembre de 2026): decisiones de la campaña, fuera de Pijao, datos sensibles y clasificaciones

- El dueño respondió las decisiones de la sección 23.1: equipo de voluntarios y contratados; unas 30 personas en la prueba; el Director es el suplente del Administrador y el segundo custodio de las llaves; las visitas ya empezaron y la frase es «Pijao nos une»; los pijaenses que viven fuera y votan en Pijao sí se registran, solo en Personas; y los datos sensibles sí se guardan. Pidió una «lista de clasificación» para encontrar a las personas por todo lo que se registra en la visita (por ejemplo, solo las personas con discapacidad), y que ningún dato se pierda con versiones nuevas ni al instalar o desinstalar. Confirmó que la 0.20.0 «quedó perfecta».
- **Servidor (0022, sin aplicar todavía):** `personas.sensibles_enc` cifrado; autorización nueva `datos_sensibles`; la visita guarda los sensibles solo con esa autorización; `rpc_persona_sensibles` (Director, Administrador u O-02, con auditoría) y `rpc_guardar_sensibles` (con la autorización en el momento; cambia solo lo que se envía); `rpc_registrar_persona` para quien vive fuera de Pijao (sin casa, verbal o con firma, sin duplicar desde la cola); `_clases_persona` y `rpc_personas_clasificaciones` (las sensibles solo con O-02) y el filtro «clase» en `rpc_personas_lista`; si alguien pide que borren sus datos, los sensibles se borran; al unir repetidos se conservan los sensibles, la ciudad, los años en Pijao y el cumpleaños. `configuracion.esquema_version = 22`: la app activa lo nuevo solo cuando el servidor ya lo tiene.
- **App 0.21.0:** Personas → «Clasificar» (elige el tema y ve cuántas personas hay en cada opción; sin señal cuenta lo del teléfono, sin sensibles) y «Fuera de Pijao» con «Registrar persona que vive fuera de Pijao»; en la visita, el paso «Datos sensibles» (simpatía, discapacidad, víctima del conflicto, pertenencia étnica) y la autorización (f); en la ficha, «Ver los datos sensibles» y «Agregar o corregir datos sensibles». El formulario de persona pasó a `ui/FormularioPersona.tsx`. La entrada ya no dice «Juntos, casa por casa»: la frase es el propio nombre, «Pijao nos une».
- **Panel:** en Personas, «Clasificar a las personas» (también por datos sensibles) y la ciudad de quien vive fuera; en el detalle, «Datos sensibles» con auditoría. Los catálogos C-22 a C-24 no admiten opciones nuevas.
- **Datos que no se pierden:** lo que llega al servidor no se borra con versiones nuevas ni al reinstalar (al entrar de nuevo se descarga). Solo se puede perder lo que está en el teléfono sin enviar, y la app ya avisa en Pendientes, en Ayuda y al cerrar sesión que no se desinstale con registros pendientes. El cambio a la llave de firma definitiva es el único momento que obliga a desinstalar: se hace cuando todo esté enviado.

### Resumen 14 (28 de noviembre de 2026): pestaña «Cifras» con todas las estadísticas

- El dueño pidió una pestaña solo de estadísticas, «todo dato que esté en la app», con un documento exportable. Se diseñó primero en un lienzo (7 pantallas, 2 páginas del PDF y la lista de 76 estadísticas) y el dueño lo aprobó: «Así está bien todo». Pidió además que al tocar cualquier nombre de una estadística («Mujeres», una discapacidad) aparezca la lista de esas personas.
- **Servidor (0023, sin aplicar todavía):** `rpc_estadisticas` (personas por clase, viviendas por clase, hogares, votación por puesto y vereda, necesidades, visitas por semana, autorizaciones y, para la dirección, el equipo); `_clases_vivienda` (servicios que faltan, riesgos, temas de sus necesidades…) y `rpc_personas_lista` con los filtros `vclase`, `lugar` y periodo, para que cada cifra abra exactamente su lista; `rpc_estadisticas_exportadas` deja la descarga en la auditoría. La dirección ve toda la campaña; cada colaborador, lo que él registró; lo sensible, solo con O-02.
- **App 0.22.0:** pestaña **Cifras** en la barra (Inicio · Mapa · Personas · Registrar · Cifras · Tareas · Más), con filtros de periodo y lugar y siete temas; tocar una barra o cifra abre `lista-personas`; **Exportar documento (PDF)** con expo-print y expo-sharing (gratuitos): portada, resumen, una sección por tema, marca de agua con quién lo generó y nota de uso interno. Los datos sensibles con menos de 5 personas salen como «menos de 5».
- Pendiente: la misma página en el panel web.

- **29 de noviembre:** el dueño autorizó («Si, aplícalas»). **0022 y 0023 aplicadas en producción** y verificadas: las 15 funciones nuevas quedaron idénticas a las probadas en GitHub (se comparó la huella de cada una), los cambios a `rpc_registrar_visita` y `rpc_fusionar_personas` están puestos, `esquema_version` = 23, la columna `sensibles_enc` existe y sin sesión no se pueden pedir estadísticas. Prueba como Director, solo de lectura: `rpc_estadisticas` responde con los datos reales (3 personas, 4 viviendas, 5 visitas). La versión registrada de 0022 no repite su `rpc_personas_lista`, porque 0023 la reemplaza completa.

### Resumen 15 (29 de noviembre de 2026): mapa del equipo en terreno y alertas de seguridad

- El dueño pidió seguir con «seguridad en terreno. Con mapa. Y con panel web» y añadió: «el mapa en general para todos, con las ubicaciones de todos los que están en jornada. Por el momento, que la ubicación de todos la vea el director y el administrador… necesitamos todas las ubicaciones de todos en el mapa».
- **Servidor (0024):** `rpc_equipo_en_terreno` (cada persona en jornada con su última ubicación, hace cuánto, pareja, hora de regreso, visitas y alertas), `rpc_recorrido_jornada` (los puntos del día; queda en la auditoría quién lo miró), `rpc_jornada_iniciar_v2` (hora real de inicio aunque se haya iniciado sin señal, hora de regreso y pareja), `rpc_jornada_bienestar` («Estoy bien») y las **alertas de terreno**, que el servidor revisa cada 5 minutos con pg_cron: «No ha regresado» (20 min después de la hora de regreso), «Sin señales» (2 h 15 min sin ubicación ni «Estoy bien») y «En terreno de noche» (de 9 p. m. a 5 a. m.); se atienden con `rpc_atender_alerta_terreno`. Todo es solo para el Director y el Administrador; las lecturas directas de las tablas de ubicación también quedaron solo para ellos (antes las abría el permiso O-21).
- **App 0.23.0:** la ubicación de la jornada sigue llegando **con el teléfono bloqueado** (servicio en primer plano de Android con el aviso fijo «Jornada activa»; no necesita el permiso «Permitir todo el tiempo»), un punto por minuto y solo mientras dura la jornada. Al iniciar la jornada se pregunta «¿Va en pareja?» y con quién. La notificación «¿Todo bien?» trae el botón «Estoy bien». En **Mapa**, el Director y el Administrador ven «Equipo en jornada»: un punto por persona (azul al día, naranja con alerta, rojo con SOS, gris si la ubicación es de hace más de 15 min), la lista de todos, la ficha de cada uno (llamar, cómo llegar, contacto de emergencia) y su recorrido de hoy. En **Inicio**, tarjetas naranjas con las alertas de terreno y una notificación por cada alerta nueva.
- **Panel:** la página **Mapa y equipo** muestra al equipo en jornada encima de las casas (se actualiza cada 30 segundos), con su ficha, su recorrido y la tabla de todos. **Seguridad en terreno** tiene la sección «Alertas de terreno» con «Ya la atendí», y aparece una franja naranja arriba de cualquier página mientras haya alertas sin atender.
- Si la 0024 todavía no está aplicada, la app y el panel usan la lista de jornadas de la 0018 (última ubicación de cada persona) y la jornada se inicia con la función anterior.
- **29 de noviembre:** el dueño autorizó («Si, aplícala»). **0024 aplicada en producción** (versión 20261129221746) y verificada: las 8 funciones quedaron idénticas a las probadas en GitHub (se comparó la huella de cada una); `jornadas` tiene las 4 columnas nuevas; `alertas_terreno` con RLS y sin lectura directa para nadie; las lecturas de jornadas y ubicaciones quedaron solo para cada quien y la dirección (O-21 ya no las abre); `esquema_version` = 24; nadie sin sesión puede llamar las funciones nuevas y las internas no las puede llamar ninguna cuenta. La tarea `pijao_vigilar_terreno` corrió a las 5:20 p. m. sin errores y sin alertas (no había nadie en jornada). Prueba como Director, solo de lectura y deshecha al final: el mapa del equipo y las alertas responden (vacíos por ahora) y ve las 35 ubicaciones guardadas. Las 2 jornadas que seguían abiertas desde la noche del 28 (cuentas de Director) tienen más de 16 horas y no salen en el mapa ni dan alertas. El asesor de seguridad de Supabase no mostró nada nuevo fuera de lo esperado.

### Resumen 16 (3 de diciembre de 2026): errores de la app, colores del mapa, casas marcadas y borrado de los datos de prueba

- El dueño envió dos videos: la pestaña **Cifras** y la ficha de una casa en el **Mapa** parpadeaban sin parar (los datos aparecían y desaparecían varias veces por segundo), y una cuenta recién invitada, al tocar «Leí y acepto», volvía sola a «Entrar». Pidió corregirlos, revisar toda la app en busca de errores parecidos, borrar todos los datos de prueba porque ya empiezan los datos reales, 4 colores en el mapa y que un colaborador pueda solo marcar una casa para que otra persona la visite después.
- **Causa del parpadeo:** la sincronización de la app dependía de valores que ella misma cambiaba en cada vuelta (`ultimaSyncEn` y `params`). Cada vuelta creaba una sincronización nueva, sin fin. Cada vuelta avisaba a todas las pantallas que recargaran, y con conexión real el teléfono también le pedía datos al servidor una y otra vez. Arreglo en `servicios/contexto.tsx`: esos valores se leen de referencias, nunca corren dos sincronizaciones a la vez, los parámetros solo se actualizan si cambian, el perfil no se vuelve a crear en cada cambio y la sincronización por señal solo se dispara al recuperarla. Además Cifras, la ficha rápida del Mapa y la de la vivienda ya no vuelven a «Cargando…» cuando llegan datos nuevos.
- **Causa de la salida al aceptar los acuerdos:** el servidor (`rpc_latido`, la señal del teléfono) respondía «borrar los datos y cerrar la sesión» a toda cuenta que no estuviera «activa», también a la «aprobada» que está en los acuerdos y el curso, y a la «pendiente». La 0025 lo corrige (solo borran el teléfono perdido o cerrado, la baja y la suspensión a mano), y la app 0.24.0 no manda esa señal mientras la cuenta está entrando, así funciona aunque el servidor fuera el viejo.
- **Otros errores pequeños de la revisión:** la nueva visita a una casa ya registrada abría en «Foto de fachada» (un paso que se salta) y obligaba a tomar otra foto en cada visita; ahora empieza en «Antes de empezar». El detalle de la casa del panel repetía una insignia (corregido antes de publicar).
- **Servidor (0025, sin aplicar todavía):** `visitas.postura` y `viviendas.postura` («apoya», «duda», «otro_candidato»; un valor desconocido se descarta sin rechazar la visita); la casa toma la postura de su visita más reciente (una vieja que llega tarde no la cambia); `rpc_registrar_visita` acepta la postura y completa los datos vacíos de una casa solo marcada (`_completar_vivienda`, nunca reemplaza lo que ya estaba); Cifras cuenta «vpostura:…». `esquema_version = 25`. Probada en GitHub (`supabase/tests/fase4_0025.sql`).
- **App 0.24.0:** el **Mapa** pinta cada casa por su postura con íconos nuevos del mismo estilo (gris «falta visitarla», casita verde «apoya», amarilla con «?» «en duda», cuadro rojo con candado «otro candidato»); «No contactar» pasó a una señal de prohibido para no confundirse con el candado rojo. La ficha muestra la postura y, si la casa solo está marcada, su referencia y el botón «Registrar la visita». En la visita, si hubo conversación, se pregunta «¿Cómo está esta casa frente a la campaña?» (obligatorio). **«Registrar aquí» → «Solo marcar la casa (sin visita)»** con punto de referencia y foto de fachada opcionales, y «Marcar otra casa aquí» para el sondeo de una vereda; quien la visita después completa la foto y el cuestionario de la vivienda. **Cifras → Resumen** tiene «Postura de las casas» (cada barra abre su lista). Al detectar la marca `datos_reinicio` del servidor, el teléfono borra lo que tiene guardado ANTES de enviar nada y baja todo de nuevo.
- **Panel:** el mapa usa los mismos colores; de cerca, los mismos íconos de la app (`web/public/mapa/iconos`). Tarjetas «Apoyan» (con en duda y otro candidato) y «Falta visitar», y la postura en la ficha y el detalle de la casa.
- **Borrado de los datos de prueba:** script `tools/reiniciar_datos.sql` (una sola transacción). Se ejecuta solo con la confirmación del dueño.
- **Notificaciones repetidas (foto del dueño, 2 de diciembre, 11:56 p. m.):** muchas «Alerta de seguridad en terreno» sin que pasara nada. El servidor había creado UNA sola alerta, «En terreno de noche», de una jornada de prueba que el Administrador abrió a las 11:40 p. m. El teléfono la notificó muchas veces porque varias revisiones corrían al mismo tiempo (el mismo bucle de la sincronización) y cada una creía que era nueva. Arreglo (app 0.24.1): las revisiones van en fila, la alerta se marca como avisada antes de notificar, cada notificación tiene un identificador por alerta (si se repitiera, reemplaza a la anterior), nadie recibe la alerta de su propia jornada (la 0025 agrega «usuario_id» a `rpc_alertas_terreno`) y el texto dice qué pasó («En terreno de noche», «Sin señales», «No ha regresado») en lugar de «necesita una llamada». Lo mismo para el SOS. La app pasa a 0.24.1 para no confundirla con el APK 0.24.0 que ya se estaba armando sin este arreglo.
- **3 de diciembre, tarde:** el dueño autorizó («Y sí, aplica la migración 0025 y borra todos los datos de prueba»). **0025 aplicada** (versión 20261203183138; las 5 funciones con la misma huella del archivo, los cambios a `rpc_registrar_visita` y `_clases_vivienda` puestos, `esquema_version` = 25). **Datos de prueba borrados** con `tools/reiniciar_datos.sql`: casas, visitas, personas, jornadas, fotos y teléfonos en 0; se conservan las 3 cuentas y las 4 invitaciones; marca `datos_reinicio` puesta y versión mínima 0.24.1. Los 3 archivos de foto no se pueden borrar desde la base (Supabase lo impide): quedan para borrarlos en Storage.

### Resumen 17 (3 de diciembre de 2026): panel sin aplicación autenticadora, borrado por el Administrador y análisis de seguridad

- El panel publicado seguía pidiendo la aplicación autenticadora porque es la versión de `main` del 18 de noviembre (no se ha vuelto a publicar). El dueño pidió quitarla y entrar «como GitHub»: con un código que aparece en la app.
- **Servidor (0026, sin aplicar todavía):** `accesos_panel` y `rpc_panel_pedir_codigo` / `rpc_panel_codigo_para_app` / `rpc_panel_confirmar_codigo` / `rpc_panel_rechazar_codigo` / `rpc_panel_verificado`. El código solo lo ve la app de la misma persona en un teléfono registrado hace al menos 6 horas (`dispositivos.registrado_en`), solo lo confirma la sesión del panel que lo pidió, vence en 5 minutos, máximo 5 intentos. `rpc_admin_borrar` (casa con todo lo suyo, visita —la casa vuelve a su postura anterior—, persona —se borran sus datos cifrados—, necesidad, foto, evento) y `rpc_admin_borrar_todo` («BORRAR TODO»): solo el Administrador y solo desde un panel verificado.
- **Panel:** paso «Confirme que es usted» con el código de la app, «Enviar otro código»; en el detalle de una casa, «Borrar datos (solo el Administrador)»; en Configuración, pestaña «Borrar datos».
- **App 0.25.0:** con la app abierta, el Director y el Administrador ven la notificación y una ventana con el código y «No fui yo».
- **Análisis de seguridad** en `docs/Analisis-Seguridad-Diciembre-2026.md` (sin aplicar): huella en cada apertura (fácil), aprobación de cada teléfono nuevo por el Administrador, llave de acceso con huella; no se recomienda un lector de huellas propio (los teléfonos no comparan huellas de afuera y son datos biométricos sensibles). Lo más urgente: respaldos.
- **3 de diciembre, noche: 0026 aplicada en producción** (autorizada en el mismo pedido: «aplica lo que te dije antes y esto de poder borrar los datos»). Probada antes en GitHub (Pruebas #81). Las 12 funciones quedaron con la misma huella del archivo, sin acceso para quien no ha iniciado sesión, y la tabla de códigos sin lectura directa; esquema_version = 26. Falta publicar el panel (pasar a main) y la app 0.25.0.

### Resumen 18 (3 de diciembre de 2026): programar eventos y publicar anuncios con foto desde la app

- El dueño: «al programar eventos desde la app no me deja, simplemente no me aparece la función» y quiere que el Director y el Administrador publiquen anuncios con foto opcional y descripción, para contar lo que hacen («realicé el evento y contamos con esta participación»), visibles para todos.
- Causa: crear eventos y anuncios estaba pensado solo para el panel web; la app solo los mostraba. Las funciones del servidor ya existían (`rpc_evento_guardar`, `rpc_crear_anuncio`).
- **App 0.26.0:** «Eventos» → **Programar evento** (nombre, tipo, día —hoy, mañana u otro—, hora, duración, lugar, ubicación para «Cómo llegar», descripción y asistentes esperados; funciona sin señal). «Anuncios» → **Publicar anuncio** (título, descripción, foto opcional de la galería o de la cámara, prioridad y fijado; sin foto funciona sin señal, con foto necesita señal). Los anuncios muestran su foto a todo el equipo. Solo el Director, el Administrador o quien tenga O-10 (eventos) u O-11 (anuncios). Nuevo módulo gratuito de Expo `expo-image-picker` para elegir la foto.
- **Servidor (0027, sin aplicar todavía):** `anuncios.imagen_path`, espacio privado «anuncios» (lo ve cualquier cuenta activa con enlace temporal; solo sube la dirección o O-11) y `rpc_crear_anuncio` con la imagen y la auditoría.
- **4 de diciembre:** el dueño autorizó («Aplícala»). **0027 aplicada en producción** (la función con la misma huella del archivo, espacio privado «anuncios» con sus 2 reglas, `esquema_version` = 27): ya se publican anuncios con foto. Pidió además asignar tareas desde la app: **app 0.27.0** con «Tareas» → **Asignar tarea** (a quién, qué hay que hacer, detalles, tipo, prioridad y fecha límite; funciona sin señal con la última lista del equipo) y la vista **Asignadas por mí** para ver si ya las hicieron. Usa `rpc_crear_tarea` (ya existía; Director, Administrador u O-09); no necesitó migración.
- **20 de diciembre:** el dueño aprobó publicar («Sí, publícalo»). Los 41 commits de `fase-2/diseno` pasaron a `main` (avance directo, sin mezclas) y GitHub Pages publicó el panel (Panel web #6, correcto). Comprobado en línea: el panel pide el código que aparece en la app y los íconos del mapa cargan.
