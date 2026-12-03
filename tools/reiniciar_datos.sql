-- Pijao Nos Une · Borrado de los datos de prueba para empezar la campaña desde cero (pedido del dueño, 3 de diciembre de
-- 2026: «eliminar todos los datos que hay hasta este momento, todas las visitas que hemos hecho, todas las personas
-- registradas, que todo quede desde cero»). Se ejecuta UNA vez, a mano, con la confirmación expresa del dueño.
--
-- SE BORRA (no se puede deshacer): casas, hogares, visitas, personas, autorizaciones, fotos (las filas), necesidades,
-- alertas de calidad, verificaciones, fusiones, repetidos descartados, solicitudes de titulares, tareas, anuncios,
-- eventos, exportaciones, jornadas, ubicaciones, alertas de terreno, SOS, incidentes, métricas del piloto, errores de la
-- app, avisos de cuenta y la lista de teléfonos (se vuelve a armar sola con la próxima señal de cada teléfono).
-- SE CONSERVA: las cuentas (perfiles) y sus permisos, las invitaciones, la configuración, los catálogos, los textos
-- legales, las zonas y la auditoría (es de solo agregar y queda como constancia del borrado).
--
-- Después: la marca «datos_reinicio» hace que cada teléfono con la app 0.24.0 o más nueva borre lo que tiene guardado y
-- baje todo de nuevo (sin reenviar registros de prueba), y la versión mínima 0.24.0 bloquea las apps viejas.
-- Todo en una sola transacción: si algo falla, no se borra nada.

begin;

truncate table
  public.alertas_terreno, public.ubicaciones_jornada, public.sos_alertas, public.jornadas, public.incidentes,
  public.verificaciones, public.fusiones, public.duplicados_descartados, public.solicitudes_titulares, public.alertas_calidad,
  public.tareas, public.anuncios_lecturas, public.anuncios, public.eventos, public.exportaciones,
  public.necesidades, public.consentimientos, public.fotos, public.personas, public.hogares, public.visitas, public.viviendas,
  public.metricas_piloto, public.errores_app, public.avisos_cuenta, public.dispositivos;

insert into public.configuracion (clave, valor, descripcion)
values ('datos_reinicio', to_jsonb(to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
        'Marca del borrado de los datos de prueba: al cambiar, cada teléfono borra lo que tiene guardado y baja todo de nuevo.')
on conflict (clave) do update set valor = excluded.valor, descripcion = excluded.descripcion, actualizado_en = now();

insert into public.configuracion (clave, valor, descripcion)
values ('version_minima_app', '"0.24.0"', 'Versión mínima de la app: las anteriores muestran «Actualización obligatoria».')
on conflict (clave) do update set valor = excluded.valor, actualizado_en = now();

commit;

-- Verificación (debe dar 0 en todo y la marca puesta):
-- select (select count(*) from public.viviendas) viviendas, (select count(*) from public.visitas) visitas,
--        (select count(*) from public.personas) personas, (select count(*) from public.perfiles) cuentas,
--        (select valor from public.configuracion where clave = 'datos_reinicio') marca,
--        (select valor from public.configuracion where clave = 'version_minima_app') version_minima;
