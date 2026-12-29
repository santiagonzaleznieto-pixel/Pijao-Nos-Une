-- Pruebas de la migración 0028: protección de las funciones administrativas. Todo con datos inventados.
-- Cuentas de fase1_seguridad.sql: Administrador ...0a, Directora ...d1, colaboradores ...c1 y ...c2. Aquí se crean ...c8
-- (suspendido) y ...c9 (tiene O-08). Corre de última.
--
-- A diferencia de las demás, esta prueba no se detiene en la primera falla: las junta todas y falla al final. Así, corrida
-- sin la 0028, muestra una por una las que la migración corrige.
\set ON_ERROR_STOP on
\o /dev/null
set client_min_messages = notice;
set app.pii_key = 'llave-de-prueba-solo-para-el-ambiente-local-0123456789';   -- la misma de fase1_seguridad.sql

\set admin '''00000000-0000-0000-0000-00000000000a'''
\set dir   '''00000000-0000-0000-0000-0000000000d1'''
\set c1    '''00000000-0000-0000-0000-0000000000c1'''
\set c2    '''00000000-0000-0000-0000-0000000000c2'''
\set c8    '''00000000-0000-0000-0000-0000000000c8'''
\set c9    '''00000000-0000-0000-0000-0000000000c9'''

-- Los contadores son secuencias: no se pierden cuando un bloque se deshace.
create temp sequence _bien;
create temp sequence _mal;
create or replace function pg_temp.prueba(p_ok boolean, p_que text, p_detalle text default null) returns void language plpgsql as $$
begin
  if coalesce(p_ok, false) then perform nextval('_bien'); raise notice 'ok · %', p_que;
  else perform nextval('_mal'); raise notice 'MAL · % [%]', p_que, left(coalesce(p_detalle, ''), 160); end if;
end $$;

-- Las sesiones de Supabase son UUID; aquí se nombran con un texto.
create or replace function pg_temp.ses(p text) returns text language sql immutable as $$ select md5(p)::uuid::text $$;
create or replace function pg_temp.abrir(p_uid uuid, p_ses text, p_confirmada boolean) returns void language plpgsql as $$
begin
  insert into auth.sessions (id, user_id) values (pg_temp.ses(p_ses)::uuid, p_uid) on conflict (id) do nothing;
  if p_confirmada then
    insert into public.accesos_panel (usuario_id, sesion_id, codigo, expira_en, confirmado_en)
    values (p_uid, pg_temp.ses(p_ses), '123456', now() + interval '5 minutes', now());
  end if;
end $$;

-- Corre una consulta como lo haría la app o el panel (rol «authenticated» y la sesión indicada). Devuelve «ok …» o el
-- código del error. Salvo con p_guardar, todo lo que haga se deshace.
create or replace function pg_temp.correr(p_uid uuid, p_ses text, p_sql text, p_guardar boolean default false) returns text
language plpgsql as $$
declare v text;
begin
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1', 'session_id', pg_temp.ses(p_ses))::text, false);
    perform set_config('request.jwt.claim.sub', p_uid::text, false);
    execute 'set local role authenticated';
    execute p_sql into v;
    execute 'reset role';
    if not p_guardar then raise exception using errcode = 'P9999', message = 'ok ' || coalesce(v, ''); end if;
    return 'ok ' || coalesce(v, '');
  exception
    when sqlstate 'P9999' then return sqlerrm;
    when others then return sqlstate || ' ' || sqlerrm;
  end;
end $$;

-- ======================================================================= datos inventados

update public.perfiles set estado = 'activo', suspendido_auto_en = null, ultimo_acceso = now()
 where id in (:admin, :dir, :c1, :c2);
update public.permisos_opcionales set activo = false where activo;
insert into public.invitaciones (codigo, nombre, rol_destino, creado_por, expira_en) values
  ('LOTE1PRUEBA8', 'Caro Suspendida', 'colaborador', :admin, now() + interval '1 day'),
  ('LOTE1PRUEBA9', 'Ciro Aprueba', 'colaborador', :admin, now() + interval '1 day');
insert into auth.users (id, email, raw_user_meta_data) values
  (:c8, 'caro@prueba.co', '{"codigo_invitacion":"LOTE1PRUEBA8","mayor_de_edad":true}'),
  (:c9, 'ciro@prueba.co', '{"codigo_invitacion":"LOTE1PRUEBA9","mayor_de_edad":true}');
update public.perfiles set estado = 'suspendido' where id = :c8;
update public.perfiles set estado = 'activo', curso_aprobado_en = now(), acuerdos_aceptados_en = now() where id = :c9;
insert into public.permisos_opcionales (usuario_id, codigo, otorgado_por) values (:c9, 'O-08', :dir);
insert into public.plantillas_permisos (nombre, codigos) values ('Plantilla del lote', array['O-09']) on conflict do nothing;

create temp table _x as select 'ffffffff-0028-4000-8000-0000000000a1'::uuid as casa1, 'ffffffff-0028-4000-8000-0000000000a2'::uuid as casa2,
  'ffffffff-0028-4000-8000-0000000000b1'::uuid as vis1, 'ffffffff-0028-4000-8000-0000000000b2'::uuid as vis2,
  'ffffffff-0028-4000-8000-0000000000e1'::uuid as per1, 'ffffffff-0028-4000-8000-0000000000e2'::uuid as per2,
  'ffffffff-0028-4000-8000-0000000000f1'::uuid as caso;
create or replace function pg_temp.visita(p_casa uuid, p_vis uuid, p_per uuid, p_cedula text) returns jsonb language sql as $$
  with t as (select coalesce((select version from public.textos_legales where tipo = 'autorizacion' and vigente and not es_borrador
                               order by creado_en desc limit 1), 'v1-borrador') as ver)
  select jsonb_build_object(
    'dispositivo', jsonb_build_object('lat', 4.3301, 'lng', -75.7001, 'precision_m', 8),
    'vivienda', jsonb_build_object('id', p_casa, 'solo_visita', true),
    'visita', jsonb_build_object('id', p_vis, 'resultado', 'conversacion_completa', 'autorizacion_verbal', true, 'no_autorizo_foto', true,
                                 'fecha', now() - interval '1 hour', 'postura', 'duda'),
    'personas', jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', p_per, 'primer_nombre', 'Zoraida', 'primer_apellido', 'Inventada',
                                                                       'mayor_edad_confirmada', true, 'cedula', p_cedula))),
    'consentimientos', jsonb_build_array(
      jsonb_build_object('id', gen_random_uuid(), 'proposito', 'registro_vivienda', 'metodo', 'verbal', 'version_texto', ver,
                         'otorgado_en', now(), 'evidencia', jsonb_build_object('verbal', true, 'hora', now())),
      jsonb_build_object('id', gen_random_uuid(), 'persona_id', p_per, 'proposito', 'datos_personales', 'metodo', 'verbal', 'version_texto', ver,
                         'otorgado_en', now(), 'evidencia', jsonb_build_object('verbal', true, 'hora', now()))))
    from t
$$;
select pg_temp.abrir(:c1, 'app-c1', false);
do $$
declare x record; r text; c1 constant uuid := '00000000-0000-0000-0000-0000000000c1';
begin
  select * into x from _x;
  r := pg_temp.correr(c1, 'app-c1', format('select public.rpc_registrar_reconocimiento(%L::jsonb)',
    jsonb_build_object('vivienda', jsonb_build_object('id', x.casa1, 'lat', 4.3301, 'lng', -75.7001, 'precision_m', 8, 'fuente_ubicacion', 'gps'))), true);
  perform pg_temp.prueba(r like 'ok %', 'preparación: casa 1', r);
  r := pg_temp.correr(c1, 'app-c1', format('select public.rpc_registrar_reconocimiento(%L::jsonb)',
    jsonb_build_object('vivienda', jsonb_build_object('id', x.casa2, 'lat', 4.3311, 'lng', -75.7011, 'precision_m', 8, 'fuente_ubicacion', 'gps'))), true);
  perform pg_temp.prueba(r like 'ok %', 'preparación: casa 2', r);
  r := pg_temp.correr(c1, 'app-c1', format('select public.rpc_registrar_visita(%L::jsonb)', pg_temp.visita(x.casa1, x.vis1, x.per1, '1094555123')), true);
  perform pg_temp.prueba(r like 'ok %', 'preparación: visita 1 con una cédula inventada', r);
  r := pg_temp.correr(c1, 'app-c1', format('select public.rpc_registrar_visita(%L::jsonb)', pg_temp.visita(x.casa2, x.vis2, x.per2, null)), true);
  perform pg_temp.prueba(r like 'ok %', 'preparación: visita 2 sin cédula', r);
  r := pg_temp.correr(c1, 'app-c1', format('select public.rpc_solicitud_titular(%L::jsonb)',
    jsonb_build_object('id', x.caso, 'tipo', 'consulta', 'nombre_solicitante', 'Zoraida', 'contacto', 'zora@prueba.co', 'detalle', 'Prueba')), true);
  perform pg_temp.prueba(r like 'ok %', 'preparación: solicitud de un titular', r);
end $$;

-- Teléfonos: el del Administrador es viejo; después se registra otro en la misma cuenta.
delete from public.dispositivos where usuario_id in (:admin, :dir);
insert into public.dispositivos (id, usuario_id, identificador, modelo, registrado_en) values
  ('ffffffff-0028-4000-8000-0000000000d1', :admin, 'tel-admin', 'Moto de siempre', now() - interval '10 days'),
  ('ffffffff-0028-4000-8000-0000000000d2', :admin, 'tel-otro', 'Teléfono nuevo', now() - interval '2 days'),
  ('ffffffff-0028-4000-8000-0000000000d3', :dir, 'tel-dir', 'Samsung', now() - interval '10 days');

-- Sesiones: cada cuenta tiene la app (sin código) y el panel (con el código confirmado).
delete from public.accesos_panel;
select pg_temp.abrir(:admin, 'admin-app', false), pg_temp.abrir(:admin, 'admin-panel', true), pg_temp.abrir(:admin, 'admin-otra', false),
       pg_temp.abrir(:dir, 'dir-app', false), pg_temp.abrir(:dir, 'dir-panel', true),
       pg_temp.abrir(:c1, 'c1-forzada', true), pg_temp.abrir(:c9, 'c9-app', false);

-- Todas las operaciones administrativas del panel. «quien»: admin = solo el Administrador; staff = también el Director.
create temp table _ops (nombre text primary key, quien text, consulta text);
insert into _ops select v.nombre, v.quien, v.consulta from _x x, lateral (values
  ('rpc_plan_cierre', 'admin', 'select public.rpc_plan_cierre(''ELIMINAR DATOS PERSONALES'')'),
  ('rpc_borrar_persona', 'admin', format('select public.rpc_borrar_persona(%L, ''Acta de prueba'')', x.per1)),
  ('rpc_designar_director', 'admin', 'select public.rpc_designar_director(''00000000-0000-0000-0000-0000000000c2'')'),
  ('rpc_config_guardar', 'admin', 'select public.rpc_config_guardar(''radio_duplicados_m'', ''22'')'),
  ('rpc_catalogo_guardar', 'admin', 'select public.rpc_catalogo_guardar(''C-08'', ''prueba_lote'', ''Prueba del lote'', 30)'),
  ('rpc_plantilla_guardar', 'admin', 'select public.rpc_plantilla_guardar(''Otra plantilla'', array[''O-09''], true)'),
  ('rpc_plantilla_eliminar', 'admin', 'select public.rpc_plantilla_eliminar(''Plantilla del lote'')'),
  ('rpc_auditoria_exportar', 'admin', 'select public.rpc_auditoria_exportar(''Revisión de prueba'')'),
  ('rpc_salud_sistema', 'admin', 'select public.rpc_salud_sistema()'),
  ('rpc_uso_recursos', 'admin', 'select public.rpc_uso_recursos()'),
  ('rpc_texto_legal_publicar', 'admin', 'select public.rpc_texto_legal_publicar(''guion_visita'', ''v9-lote'', repeat(''texto '', 10), true)'),
  ('rpc_baja_usuario', 'admin', 'select public.rpc_baja_usuario(''00000000-0000-0000-0000-0000000000c2'', ''Prueba'')'),
  ('rpc_verificar_auditoria', 'admin', 'select public.rpc_verificar_auditoria()'),
  ('rpc_admin_borrar', 'admin', format('select public.rpc_admin_borrar(''visitas'', %L, ''Prueba'')', x.vis1)),
  ('rpc_admin_borrar_todo', 'admin', 'select public.rpc_admin_borrar_todo(''BORRAR TODO'')'),
  ('rpc_set_permiso', 'staff', 'select public.rpc_set_permiso(''00000000-0000-0000-0000-0000000000c2'', ''O-09'', true)'),
  ('rpc_aplicar_plantilla', 'staff', 'select public.rpc_aplicar_plantilla(''00000000-0000-0000-0000-0000000000c2'', ''Plantilla del lote'')'),
  ('rpc_suspender_usuario', 'staff', 'select public.rpc_suspender_usuario(''00000000-0000-0000-0000-0000000000c2'', ''Prueba'')'),
  ('rpc_reactivar_usuario', 'staff', 'select public.rpc_reactivar_usuario(''00000000-0000-0000-0000-0000000000c8'')'),
  ('rpc_fusionar_viviendas', 'staff', format('select public.rpc_fusionar_viviendas(%L, %L, ''Prueba'')', x.casa1, x.casa2)),
  ('rpc_fusionar_personas', 'staff', format('select public.rpc_fusionar_personas(%L, %L, ''Prueba'')', x.per1, x.per2)),
  ('rpc_resolver_titular', 'staff', format('select public.rpc_resolver_titular(%L, ''en_proceso'', ''Prueba'')', x.caso)),
  ('rpc_dispositivos_por_aprobar', 'staff', 'select public.rpc_dispositivos_por_aprobar()'),
  ('rpc_duplicados', 'staff', 'select public.rpc_duplicados()'),
  ('rpc_duplicado_descartar', 'staff', format('select public.rpc_duplicado_descartar(''vivienda'', %L, %L)', x.casa1, x.casa2)),
  ('rpc_sortear_verificaciones', 'staff', 'select public.rpc_sortear_verificaciones(current_date - 7)'),
  ('rpc_verificaciones', 'staff', 'select public.rpc_verificaciones(current_date)'),
  ('rpc_informe_semana', 'staff', 'select public.rpc_informe_semana(current_date)'),
  ('rpc_metricas_piloto', 'staff', 'select public.rpc_metricas_piloto(current_date - 7, current_date)'),
  ('rpc_prueba_autorizacion', 'staff', format('select public.rpc_prueba_autorizacion(%L)', x.per1)),
  -- «dato»: se llaman con un registro que no existe; con el código deben pasar el control y responder otra cosa.
  ('rpc_guardar_zona', 'dato', 'select public.rpc_guardar_zona(''{}''::jsonb)'),
  ('rpc_eliminar_zona', 'dato', 'select public.rpc_eliminar_zona(gen_random_uuid())'),
  ('rpc_asignar_zona', 'dato', 'select public.rpc_asignar_zona(gen_random_uuid(), gen_random_uuid(), true)'),
  ('rpc_aprobar_diferido', 'dato', 'select public.rpc_aprobar_diferido(gen_random_uuid(), true)'),
  ('rpc_incidente_estado', 'dato', 'select public.rpc_incidente_estado(gen_random_uuid(), ''cerrado'', ''Prueba'')'),
  ('rpc_necesidad_estado', 'dato', 'select public.rpc_necesidad_estado(gen_random_uuid(), ''cerrada'')'),
  ('rpc_resolver_alerta', 'dato', 'select public.rpc_resolver_alerta(gen_random_uuid(), ''resuelta'')'),
  ('rpc_verificacion_resultado', 'dato', 'select public.rpc_verificacion_resultado(gen_random_uuid(), ''confirmada'', null)'),
  ('rpc_evento_cancelar', 'dato', 'select public.rpc_evento_cancelar(gen_random_uuid())')
) as v(nombre, quien, consulta);

-- ======================================================================= casos 1 a 5: segundo paso
do $$
declare
  o record; r text;
  a constant uuid := '00000000-0000-0000-0000-00000000000a'; d constant uuid := '00000000-0000-0000-0000-0000000000d1';
  c constant uuid := '00000000-0000-0000-0000-0000000000c1';
begin
  for o in select * from _ops order by quien, nombre loop
    r := pg_temp.correr(a, 'admin-app', o.consulta);
    perform pg_temp.prueba(r like '42501%', 'caso 1 · Administrador sin el código, rechazado: ' || o.nombre, r);
    r := pg_temp.correr(a, 'admin-panel', o.consulta);
    perform pg_temp.prueba(r like 'ok %' or (o.quien = 'dato' and r not like '42%'), 'caso 2 · Administrador con el código, autorizado: ' || o.nombre, r);
    r := pg_temp.correr(d, 'dir-app', o.consulta);
    perform pg_temp.prueba(r like '42501%', 'caso 3 · Director sin el código, rechazado: ' || o.nombre, r);
    r := pg_temp.correr(d, 'dir-panel', o.consulta);
    if o.quien <> 'admin' then
      perform pg_temp.prueba(r like 'ok %' or (o.quien = 'dato' and r not like '42%'), 'caso 3 · Director con el código, autorizado: ' || o.nombre, r);
    else
      perform pg_temp.prueba(r like '42501%', 'caso 3 · Director con el código, rechazado en lo que es del Administrador: ' || o.nombre, r);
    end if;
    r := pg_temp.correr(c, 'c1-forzada', o.consulta);
    perform pg_temp.prueba(r like '42501%', 'caso 4 · colaborador, rechazado aunque su sesión figure confirmada: ' || o.nombre, r);
    r := pg_temp.correr(a, 'admin-otra', o.consulta);
    perform pg_temp.prueba(r like '42501%', 'caso 5 · otra sesión del Administrador no reutiliza el código: ' || o.nombre, r);
  end loop;

  -- Caso 5, variantes con una operación de cada tipo.
  for o in select * from _ops where nombre in ('rpc_config_guardar', 'rpc_set_permiso', 'rpc_admin_borrar') loop
    begin
      delete from auth.sessions where id = pg_temp.ses('admin-panel')::uuid;
      r := pg_temp.correr(a, 'admin-panel', o.consulta);
      raise exception using errcode = 'P9998';
    exception when sqlstate 'P9998' then null; end;
    perform pg_temp.prueba(r like '42501%', 'caso 5 · una sesión cerrada pierde el código: ' || o.nombre, r);
    begin
      update public.accesos_panel set confirmado_en = now() - interval '13 hours' where sesion_id = pg_temp.ses('admin-panel');
      r := pg_temp.correr(a, 'admin-panel', o.consulta);
      raise exception using errcode = 'P9998';
    exception when sqlstate 'P9998' then null; end;
    perform pg_temp.prueba(r like '42501%', 'caso 5 · a las 12 horas el código deja de valer: ' || o.nombre, r);
    r := pg_temp.correr(a, 'dir-panel', o.consulta);
    perform pg_temp.prueba(r like '42501%', 'caso 5 · la confirmación del Director no le sirve al Administrador: ' || o.nombre, r);
  end loop;
end $$;

-- Ninguna función nueva puede quedar sin revisar: las que comprueban el rol de dirección exigen el código o están en esta
-- lista, con su razón. Si alguien agrega una administrativa sin protección, esta prueba falla.
create temp table _sin_codigo (nombre text primary key, razon text);
insert into _sin_codigo values
  -- Entrada al panel
  ('rpc_panel_verificado', 'entrada'), ('rpc_panel_pedir_codigo', 'entrada'), ('rpc_panel_codigo_para_app', 'entrada'), ('rpc_panel_confirmar_codigo', 'entrada'),
  -- La app del Director o del Administrador las usa en terreno (queda para la llave del teléfono, 0029)
  ('rpc_invitar', 'app'), ('rpc_aprobar_usuario', 'app'), ('rpc_rechazar_usuario', 'app'), ('rpc_codigo_acceso', 'app'),
  ('rpc_latido', 'app'), ('rpc_crear_tarea', 'app'), ('rpc_tarea_actualizar', 'app'), ('rpc_crear_anuncio', 'app'), ('rpc_evento_guardar', 'app'),
  ('rpc_editar_visita', 'app'), ('rpc_registrar_visita', 'app'), ('rpc_guardar_sensibles', 'app'), ('rpc_persona_votacion', 'app'),
  ('rpc_solicitud_titular', 'app'), ('rpc_atender_sos', 'app'), ('rpc_atender_alerta_terreno', 'app'),
  -- Consultas que también muestra la app
  ('rpc_alertas_terreno', 'consulta'), ('rpc_equipo_en_terreno', 'consulta'), ('rpc_recorrido_jornada', 'consulta'), ('rpc_estadisticas', 'consulta'),
  ('rpc_persona_historia', 'consulta'), ('rpc_personas_clasificaciones', 'consulta'), ('rpc_personas_lista', 'consulta'), ('rpc_personas_resumen', 'consulta'),
  ('rpc_seguridad_panel', 'consulta'), ('_foto_visible', 'consulta'), ('tiene_permiso', 'consulta');
select pg_temp.prueba(count(*) = 0, 'inventario · toda función de dirección exige el código o tiene una razón escrita', string_agg(p.proname, ', '))
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
   and p.prosrc ~ 'es_admin|es_staff|_exigir_staff_o|mi_rol\(\) (is distinct from|<>|=) ''(admin|director)'
   and regexp_replace(p.prosrc, '--[^\n]*', '', 'g') !~ '_exigir_aal2|_exigir_admin_aal2|_solo_admin_en_panel|_exigir_staff_en_panel'
   and p.proname not in (select nombre from _sin_codigo);
select pg_temp.prueba(count(*) = 0, 'inventario · nadie desde afuera puede llamar las funciones internas de seguridad', string_agg(p.proname || ' (' || r.rol || ')', ', '))
  from pg_proc p, (values ('anon'), ('authenticated')) as r(rol)
 where p.pronamespace = 'public'::regnamespace and has_function_privilege(r.rol, p.oid, 'execute')
   and p.proname in ('_panel_verificado', '_exigir_aal2', '_exigir_admin_aal2', '_exigir_staff_en_panel', '_telefono_estado', '_puede_dar_acceso',
                     '_cuenta_con_privilegios', '_sin_documentos', '_sin_documentos_texto', '_filtros_usados', '_solo_admin_en_panel', 'fn_auditar');
select pg_temp.prueba(count(*) = 0, 'inventario · sin sesión no se llama ninguna función administrativa', string_agg(p.proname, ', '))
  from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
   and (p.proname in (select nombre from _ops) or p.proname in ('rpc_dispositivo_aprobar', 'rpc_codigo_acceso', 'rpc_eliminar_registro', 'rpc_consumir_codigo_acceso'));

-- ======================================================================= caso 6: teléfonos
do $$
declare
  r text; q record; v_cod text;
  a constant uuid := '00000000-0000-0000-0000-00000000000a'; d constant uuid := '00000000-0000-0000-0000-0000000000d1';
  c constant uuid := '00000000-0000-0000-0000-0000000000c1';
  viejo constant text := 'ffffffff-0028-4000-8000-0000000000d1'; nuevo constant text := 'ffffffff-0028-4000-8000-0000000000d2';
  mio constant text := 'ffffffff-0028-4000-8000-0000000000d3';
  ver constant text := 'select public.rpc_panel_codigo_para_app(%L)';
begin
  for q in select * from (values (a, 'admin-app', 'Administrador'), (d, 'dir-app', 'Director'), (c, 'app-c1', 'colaborador')) as t(id, ses, nombre) loop
    r := pg_temp.correr(q.id, q.ses, 'select string_agg(identificador, '','') from public.dispositivos');
    perform pg_temp.prueba(r like '42501%', 'caso 6 · no se lee el identificador de los teléfonos: ' || q.nombre, r);
    r := pg_temp.correr(q.id, q.ses, 'select count(*) from (select * from public.dispositivos) t');
    perform pg_temp.prueba(r like '42501%', 'caso 6 · tampoco pidiendo todas las columnas: ' || q.nombre, r);
    r := pg_temp.correr(q.id, q.ses, 'select count(*) from public.dispositivos where identificador like ''tel%''');
    perform pg_temp.prueba(r like '42501%', 'caso 6 · ni adivinándolo con un filtro: ' || q.nombre, r);
    r := pg_temp.correr(q.id, q.ses, format('select count(*) from (select id, modelo, ultimo_acceso, activo, version_app from public.dispositivos where usuario_id = %L) t', q.id));
    perform pg_temp.prueba(r like 'ok %', 'caso 6 · la consulta de la app sigue funcionando: ' || q.nombre, r);
  end loop;
  r := pg_temp.correr(a, 'admin-panel', 'select count(*) from (select id,usuario_id,modelo,plataforma,version_app,ultimo_acceso,activo,reportado_perdido_en,cola_pendiente,ultima_sincronizacion,espacio_libre_mb,bateria_pct from public.dispositivos order by ultimo_acceso desc) t');
  perform pg_temp.prueba(r ~ '^ok [1-9]', 'caso 6 · la consulta del panel sigue funcionando', r);

  -- El panel pide un código; solo el teléfono de siempre lo muestra.
  r := pg_temp.correr(a, 'admin-otra', 'select public.rpc_panel_pedir_codigo()', true);
  select codigo into v_cod from public.accesos_panel where sesion_id = pg_temp.ses('admin-otra');
  r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-admin'));
  perform pg_temp.prueba(position('"codigo": "' || v_cod in r) > 0, 'teléfonos · el de siempre muestra el código', r);
  r := pg_temp.correr(a, 'admin-otra', format(ver, 'tel-admin'));
  perform pg_temp.prueba(r = 'ok ', 'teléfonos · la sesión que pidió el código no lo ve', r);
  r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-otro'));
  perform pg_temp.prueba(r like 'ok %' and position('"codigo"' in r) = 0, 'teléfonos · uno nuevo no muestra el código aunque pase la espera', r);
  begin
    perform pg_temp.correr(a, 'admin-app', format('select public.rpc_reportar_perdido(%L)', viejo), true);
    r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-otro'));
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null; end;
  perform pg_temp.prueba(r like 'ok %' and position('"codigo"' in r) = 0, 'teléfonos · tampoco si antes reportan como perdido el de siempre', r);
  begin
    perform pg_temp.correr(a, 'admin-app', 'select public.rpc_latido(''{"identificador":"tel-inventado","modelo":"X"}''::jsonb)', true);
    r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-inventado'));
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null; end;
  perform pg_temp.prueba(r like 'ok %' and position('"codigo"' in r) = 0, 'teléfonos · uno registrado en el momento no muestra el código', r);

  -- Primer teléfono de la cuenta: basta la espera.
  begin
    delete from public.dispositivos where usuario_id = a;
    insert into public.dispositivos (usuario_id, identificador, registrado_en) values (a, 'tel-primero', now() - interval '1 hour');
    r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-primero'));
    perform pg_temp.prueba(position('6 horas' in r) > 0 and position('"codigo"' in r) = 0, 'teléfonos · el primero de la cuenta espera 6 horas', r);
    update public.dispositivos set registrado_en = now() - interval '7 hours' where identificador = 'tel-primero';
    r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-primero'));
    perform pg_temp.prueba(position('"codigo"' in r) > 0, 'teléfonos · y después sí muestra el código', r);
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null; end;

  -- Aprobar: solo la otra persona, con el código confirmado.
  r := pg_temp.correr(a, 'admin-panel', format('select public.rpc_dispositivo_aprobar(%L)', nuevo));
  perform pg_temp.prueba(r like '42501%', 'teléfonos · nadie aprueba el suyo', r);
  r := pg_temp.correr(d, 'dir-app', format('select public.rpc_dispositivo_aprobar(%L)', nuevo));
  perform pg_temp.prueba(r like '42501%', 'teléfonos · sin el código no se aprueba', r);
  r := pg_temp.correr(c, 'c1-forzada', format('select public.rpc_dispositivo_aprobar(%L)', nuevo));
  perform pg_temp.prueba(r like '42501%', 'teléfonos · un colaborador no aprueba', r);
  r := pg_temp.correr(d, 'dir-panel', 'select public.rpc_dispositivos_por_aprobar()');
  perform pg_temp.prueba(position(nuevo in r) > 0 and position(viejo in r) = 0 and position('tel-otro' in r) = 0,
                         'teléfonos · el panel lista los que faltan, sin el identificador', r);
  begin
    r := pg_temp.correr(d, 'dir-panel', format('select public.rpc_dispositivo_aprobar(%L)', nuevo), true);
    perform pg_temp.prueba(r like 'ok %', 'teléfonos · la Directora aprueba el del Administrador', r);
    r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-otro'));
    perform pg_temp.prueba(position('"codigo"' in r) > 0, 'teléfonos · ya aprobado, muestra el código', r);
    perform pg_temp.prueba(exists (select 1 from public.avisos_cuenta where usuario_id = a and datos ->> 'dispositivo_id' = nuevo),
                           'teléfonos · al dueño le llega un aviso para cerrarlo si no es suyo');
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null; end;

  r := pg_temp.correr(d, 'dir-panel', format('select public.rpc_reportar_perdido(%L)', viejo));
  perform pg_temp.prueba(r not like 'ok %', 'teléfonos · la Directora no cierra el del Administrador', r);
  r := pg_temp.correr(a, 'admin-app', format('select public.rpc_reportar_perdido(%L)', mio));
  perform pg_temp.prueba(r like '42501%', 'teléfonos · el Administrador no cierra el de la Directora sin el código (dejaría a los dos sin panel)', r);
  r := pg_temp.correr(d, 'dir-app', format('select public.rpc_reportar_perdido(%L)', viejo));
  perform pg_temp.prueba(r like '42501%', 'teléfonos · ni la Directora el del Administrador', r);
  r := pg_temp.correr(c, 'app-c1', format('select public.rpc_reportar_perdido(%L)', mio));
  perform pg_temp.prueba(r not like 'ok %', 'teléfonos · un colaborador no cierra el de otra persona', r);
  r := pg_temp.correr(a, 'admin-panel', format('select public.rpc_reportar_perdido(%L)', mio));
  perform pg_temp.prueba(r like 'ok %', 'teléfonos · el Administrador sí cierra el de la Directora', r);
  r := pg_temp.correr(d, 'dir-app', format('select public.rpc_reportar_perdido(%L)', mio));
  perform pg_temp.prueba(r like 'ok %', 'teléfonos · cada quien cierra el suyo desde la app', r);
  -- Salida de emergencia escrita en el informe: si ninguno de los dos tiene un teléfono listo, se aprueba desde Supabase.
  begin
    update public.dispositivos set activo = false, orden_borrado = true where usuario_id in (a, d);
    insert into public.dispositivos (usuario_id, identificador, modelo) values (a, 'tel-rescate', 'Recién comprado');
    r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-rescate'));
    perform pg_temp.prueba(position('"codigo"' in r) = 0, 'emergencia · sin teléfonos listos, uno nuevo no muestra códigos', r);
    update public.dispositivos set aprobado_en = now() where identificador = 'tel-rescate';
    r := pg_temp.correr(a, 'admin-app', format(ver, 'tel-rescate'));
    perform pg_temp.prueba(position('"codigo"' in r) > 0, 'emergencia · aprobado desde Supabase, vuelve a mostrarlos', r);
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null;
    when undefined_column then perform pg_temp.prueba(false, 'emergencia · aprobar un teléfono desde Supabase', 'no existe la columna');
  end;
end $$;
do $$
begin
  alter table public.dispositivos add column columna_futura text;
  perform pg_temp.prueba(not has_column_privilege('authenticated', 'public.dispositivos', 'columna_futura', 'select'),
                         'caso 6 · una columna que se agregue después tampoco queda a la vista');
  alter table public.dispositivos drop column columna_futura;
end $$;

-- ======================================================================= caso 7: recuperar cuentas con O-08
do $$
declare
  r text; q record; v_id uuid; v_cod text;
  a constant uuid := '00000000-0000-0000-0000-00000000000a'; d constant uuid := '00000000-0000-0000-0000-0000000000d1';
  c1 constant uuid := '00000000-0000-0000-0000-0000000000c1'; c2 constant uuid := '00000000-0000-0000-0000-0000000000c2';
  c9 constant uuid := '00000000-0000-0000-0000-0000000000c9';
  dar constant text := 'select public.rpc_codigo_acceso(%L) ->> ''codigo''';
begin
  insert into public.permisos_opcionales (usuario_id, codigo, otorgado_por, vence_en) values (c2, 'O-01', d, now() + interval '30 days');
  for q in select * from (values (a, 'al Administrador'), (d, 'a la Directora'), (c2, 'a un colaborador con permisos especiales'), (c9, 'a sí mismo')) as t(id, quien) loop
    r := pg_temp.correr(c9, 'c9-app', format(dar, q.id));
    perform pg_temp.prueba(r like '42501%', 'caso 7 · con O-08 no se da un código ' || q.quien, r);
  end loop;
  r := pg_temp.correr(c9, 'c9-app', format(dar, c1));
  perform pg_temp.prueba(r ~ '^ok [A-Z0-9]{10}$', 'caso 7 · con O-08 sí a un colaborador sin permisos especiales', r);
  r := pg_temp.correr(d, 'dir-app', format(dar, c2));
  perform pg_temp.prueba(r ~ '^ok [A-Z0-9]{10}$', 'caso 7 · la Directora sí, a un colaborador con permisos', r);
  r := pg_temp.correr(a, 'admin-app', format(dar, d));
  perform pg_temp.prueba(r like '42501%', 'caso 7 · con solo la contraseña del Administrador no se toma la cuenta de la Directora', r);
  r := pg_temp.correr(a, 'admin-app', format(dar, a));
  perform pg_temp.prueba(r like '42501%', 'caso 7 · ni se renueva la del propio Administrador', r);
  r := pg_temp.correr(a, 'admin-panel', format(dar, d));
  perform pg_temp.prueba(r ~ '^ok [A-Z0-9]{10}$', 'caso 7 · el Administrador sí, a la Directora, con el código', r);
  r := pg_temp.correr(d, 'dir-app', format(dar, a));
  perform pg_temp.prueba(r like '42501%', 'caso 7 · la Directora no, al Administrador', r);

  -- El código se comprueba otra vez al usarlo (lo usa el servidor, no la persona).
  begin
    v_cod := substr(pg_temp.correr(c9, 'c9-app', format(dar, c1), true), 4);
    v_id := public.rpc_consumir_codigo_acceso('ana@prueba.co', v_cod);
    perform pg_temp.prueba(v_id = c1, 'caso 7 · un código legítimo funciona', v_id::text);
    perform pg_temp.prueba(public.rpc_consumir_codigo_acceso('ana@prueba.co', v_cod) is null, 'caso 7 · y sirve una sola vez');
    v_cod := substr(pg_temp.correr(c9, 'c9-app', format(dar, c1), true), 4);
    insert into public.permisos_opcionales (usuario_id, codigo, otorgado_por) values (c1, 'O-14', d);
    v_id := public.rpc_consumir_codigo_acceso('ana@prueba.co', v_cod);
    perform pg_temp.prueba(v_id is null, 'caso 7 · si la persona recibió permisos después, el código ya no sirve', v_id::text);
    update public.permisos_opcionales set activo = false where usuario_id = c1;
    perform pg_temp.prueba(public.rpc_consumir_codigo_acceso('ana@prueba.co', v_cod) is null, 'caso 7 · y queda anulado, no en pausa');
    v_cod := substr(pg_temp.correr(c9, 'c9-app', format(dar, c1), true), 4);
    update public.permisos_opcionales set activo = false where usuario_id = c9;
    v_id := public.rpc_consumir_codigo_acceso('ana@prueba.co', v_cod);
    perform pg_temp.prueba(v_id is null, 'caso 7 · si quien lo dio perdió O-08, tampoco sirve', v_id::text);
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null; end;
end $$;

-- ======================================================================= caso 8: auditoría sin cédulas
create or replace function pg_temp.en_auditoria(p_desde bigint, p_que text) returns bigint language sql as $$
  select count(*) from public.auditoria a where a.seq > p_desde
     and (regexp_replace(concat_ws('|', a.accion, a.entidad, a.entidad_id, a.detalle::text, a.actor_rol), '[^[:alnum:]|]', '', 'g') ilike '%' || p_que || '%')
$$;
do $$
declare
  r text; q record; v_desde bigint; x record;
  a constant uuid := '00000000-0000-0000-0000-00000000000a'; d constant uuid := '00000000-0000-0000-0000-0000000000d1';
  c1 constant uuid := '00000000-0000-0000-0000-0000000000c1';
begin
  select * into x from _x;
  select coalesce(max(seq), 0) into v_desde from public.auditoria;
  for q in select * from (values ('1094555123'), ('1.094.555.123'), ('1 094 555 123')) as t(texto) loop
    r := pg_temp.correr(d, 'dir-app', format('select public.rpc_personas_lista(%L::jsonb)', jsonb_build_object('texto', q.texto)), true);
    perform pg_temp.prueba(r like 'ok %' and position('Zoraida' in r) > 0, 'caso 8 · la búsqueda por cédula encuentra a la persona: ' || q.texto, r);
  end loop;
  r := pg_temp.correr(d, 'dir-app', 'select public.rpc_personas_lista(''{"texto":"Zoraida"}''::jsonb)', true);
  perform pg_temp.prueba((select count(*) = 4 from public.auditoria where seq > v_desde and accion = 'ver_lista_personas' and usuario_id = d),
                         'caso 8 · cada búsqueda queda registrada, con quién la hizo');
  perform pg_temp.prueba(pg_temp.en_auditoria(v_desde, '1094555123') = 0, 'caso 8 · el número buscado no aparece en la auditoría');
  perform pg_temp.prueba(pg_temp.en_auditoria(v_desde, 'zoraida') = 0, 'caso 8 · el nombre buscado tampoco');
  perform pg_temp.prueba((select count(*) = 3 from public.auditoria where seq > v_desde and detalle #>> '{filtros,busqueda}' = 'cedula')
                     and (select count(*) = 1 from public.auditoria where seq > v_desde and detalle #>> '{filtros,busqueda}' = 'nombre'),
                         'caso 8 · sí queda qué clase de búsqueda fue');

  -- Textos libres: motivos, notas, filtros inventados y números sin comillas.
  perform pg_temp.correr(c1, 'app-c1', format('select public.rpc_eliminar_registro(''visitas'', %L, ''Repetida, CC 1.094.555.123'')', x.vis2), true);
  perform pg_temp.correr(d, 'dir-app', 'select public.rpc_estadisticas_exportadas(''{"vereda":"cc1094555123","n":1094555123,"1094555123":[{"a":"1-094-555-123"}]}''::jsonb)', true);
  perform pg_temp.correr(d, 'dir-app', format('select public.rpc_editar_visita(%L, ''{"notas":"Llamar al 109 455 5123"}''::jsonb)', x.vis1), true);
  perform pg_temp.correr(d, 'dir-app', format('select public.rpc_editar_visita(%L, ''{"notas":"Listo"}''::jsonb)', x.vis1), true);
  perform pg_temp.prueba((select count(*) = 4 from public.auditoria where seq > v_desde and accion in ('eliminar', 'exportar_estadisticas', 'editar_visita')),
                         'caso 8 · esas cuatro acciones quedaron registradas');
  perform pg_temp.prueba(pg_temp.en_auditoria(v_desde, '1094555123') = 0, 'caso 8 · un número escrito en un motivo, una nota o un filtro también se oculta');
  perform pg_temp.prueba(exists (select 1 from public.auditoria where seq > v_desde and accion = 'eliminar' and entidad_id = x.vis2::text
                                    and detalle ->> 'motivo' like 'Repetida, CC [%'), 'caso 8 · se conserva lo demás: qué registro y por qué');

  r := pg_temp.correr(a, 'admin-panel', 'select public.rpc_verificar_auditoria()');
  perform pg_temp.prueba(position('"integra": true' in r) > 0, 'caso 8 · la cadena de la auditoría sigue íntegra', r);
end $$;
do $$
declare
  v jsonb; bueno constant jsonb := '{"id":"12345678-1234-4234-8234-123456789012","ruta":"anuncios/12345678-1234-4234-8234-123456789012.jpg",
    "fecha":"2026-12-29","nota":"vence 2026-12-31, no antes","reunion":"el 2026-12-29 14:10:00","horario":"8:00 - 10:00","rango":"2026-12-01..2026-12-31","hora":"2026-12-29T14:10:00.123456+00:00","lat":4.320123,"lng":-75.710123,"mesa":"12","n":99999,"si":true,"nada":null,"lista":[1,"dos"]}';
begin
  execute 'select public._sin_documentos($1)' into v using bueno;
  perform pg_temp.prueba(v = bueno, 'caso 8 · identificadores internos, fechas y coordenadas no se alteran', v::text);
exception when undefined_function then
  perform pg_temp.prueba(false, 'caso 8 · identificadores internos, fechas y coordenadas no se alteran', 'no existe la función');
end $$;

do $$
declare q text; v text; v_mal text := '';
begin
  foreach q in array array['1094555123', '1.094.555.123', '1’094’555’123', '1''094.555.123', '1094 - 555 - 123', '1094   555   123', '1094/555/123',
                           '1_094_555_123', '1094–555–123', '(1094) 555 123', 'CC1094555123X', '1,094,555,123', E'1094\n555\n123', E'1094\u200b555\u200b123',
                           '1*094*555*123', '10:94:55:51:23', '10:45:55:51:23', '2026-12-31 1094555123'] loop
    execute 'select public._sin_documentos(jsonb_build_object(''motivo'', ''Dato: '' || $1 || '' fin''))::text' into v using q;
    if regexp_replace(v, '[^0-9]', '', 'g') !~ '^(20261231)?$' or position('fin' in v) = 0 then v_mal := v_mal || ' | ' || q || ' => ' || v; end if;
  end loop;
  perform pg_temp.prueba(v_mal = '', 'caso 8 · 18 maneras de escribir la cédula quedan ocultas', v_mal);
exception when undefined_function then
  perform pg_temp.prueba(false, 'caso 8 · 18 maneras de escribir la cédula quedan ocultas', 'no existe la función');
end $$;
-- Un permiso opcional sigue sirviendo sin el código: el colaborador no entra al panel.
do $$
declare r text;
begin
  begin
    insert into public.permisos_opcionales (usuario_id, codigo, otorgado_por) values ('00000000-0000-0000-0000-0000000000c1', 'O-20', '00000000-0000-0000-0000-0000000000d1');
    r := pg_temp.correr('00000000-0000-0000-0000-0000000000c1', 'app-c1', 'select public.rpc_duplicados()');
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null; end;
  perform pg_temp.prueba(r like 'ok %', 'permisos · un colaborador con O-20 sigue viendo los repetidos', r);
end $$;

-- ======================================================================= caso 9: retirar registros
do $$
declare
  r text; x record; q record;
  a constant uuid := '00000000-0000-0000-0000-00000000000a'; d constant uuid := '00000000-0000-0000-0000-0000000000d1';
  c1 constant uuid := '00000000-0000-0000-0000-0000000000c1'; c2 constant uuid := '00000000-0000-0000-0000-0000000000c2';
begin
  select * into x from _x;
  insert into public.permisos_opcionales (usuario_id, codigo, otorgado_por) values (c2, 'O-06', d);
  for q in select * from (values ('visitas', x.vis1), ('personas', x.per1), ('viviendas', x.casa1)) as t(tabla, id) loop
    r := pg_temp.correr(d, 'dir-panel', format('select public.rpc_eliminar_registro(%L, %L, ''Prueba'')', q.tabla, q.id));
    perform pg_temp.prueba(r like '42501%', 'caso 9 · la Directora no retira lo de otra persona, ni con el código: ' || q.tabla, r);
    r := pg_temp.correr(c2, 'c2-app', format('select public.rpc_eliminar_registro(%L, %L, ''Prueba'')', q.tabla, q.id));
    perform pg_temp.prueba(r like '42501%', 'caso 9 · con O-06 tampoco: ' || q.tabla, r);
    r := pg_temp.correr(a, 'admin-app', format('select public.rpc_eliminar_registro(%L, %L, ''Prueba'')', q.tabla, q.id));
    perform pg_temp.prueba(r like '42501%', 'caso 9 · el Administrador no, sin el código: ' || q.tabla, r);
    r := pg_temp.correr(a, 'admin-panel', format('select public.rpc_eliminar_registro(%L, %L, ''Prueba'')', q.tabla, q.id));
    perform pg_temp.prueba(r like 'ok %', 'caso 9 · el Administrador sí, con el código: ' || q.tabla, r);
    r := pg_temp.correr(c1, 'app-c1', format('select public.rpc_eliminar_registro(%L, %L, ''Prueba'')', q.tabla, q.id));
    perform pg_temp.prueba(r like 'ok %', 'caso 9 · quien lo registró sí, dentro de 72 horas: ' || q.tabla, r);
    r := pg_temp.correr(d, 'dir-panel', format('delete from public.%I where id = %L returning id', q.tabla, q.id));
    perform pg_temp.prueba(r like '42501%', 'caso 9 · nadie borra directamente en la tabla: ' || q.tabla, r);
    r := pg_temp.correr(d, 'dir-panel', format('update public.%I set eliminado_en = now() where id = %L returning id', q.tabla, q.id));
    perform pg_temp.prueba(r like '42501%', 'caso 9 · ni la marca como eliminada: ' || q.tabla, r);
  end loop;
  begin
    update public.visitas set creado_en = now() - interval '73 hours' where id = x.vis1;
    r := pg_temp.correr(c1, 'app-c1', format('select public.rpc_eliminar_registro(''visitas'', %L, ''Prueba'')', x.vis1));
    raise exception using errcode = 'P9998';
  exception when sqlstate 'P9998' then null; end;
  perform pg_temp.prueba(r like '42501%', 'caso 9 · pasadas 72 horas, quien lo registró ya no', r);
end $$;

-- ======================================================================= la app Android sigue igual, sin código del panel
do $$
declare
  r text; q record; o record; x record;
begin
  select * into x from _x;
  for q in select * from (values ('00000000-0000-0000-0000-00000000000a'::uuid, 'admin-app', 'Administrador'), ('00000000-0000-0000-0000-0000000000d1', 'dir-app', 'Directora')) as t(id, ses, nombre) loop
    for o in select * from (values
      ('invitar', 'select public.rpc_invitar(''Persona Nueva'')'),
      ('código para un colaborador', 'select public.rpc_codigo_acceso(''00000000-0000-0000-0000-0000000000c1'')'),
      ('latido', 'select public.rpc_latido(''{"identificador":"tel-admin","modelo":"Moto"}''::jsonb)'),
      ('mi perfil', 'select public.rpc_mi_perfil()'), ('avisos', 'select public.rpc_mis_avisos()'),
      ('lista de personas', 'select public.rpc_personas_lista(''{}''::jsonb)'), ('resumen', 'select public.rpc_personas_resumen()'),
      ('datos completos', format('select public.rpc_persona_completa(%L)', x.per1)), ('historia', format('select public.rpc_persona_historia(%L)', x.per1)),
      ('estadísticas', 'select public.rpc_estadisticas(''{}''::jsonb)'), ('equipo en terreno', 'select public.rpc_equipo_en_terreno()'),
      ('alertas de terreno', 'select public.rpc_alertas_terreno()'), ('seguridad', 'select public.rpc_seguridad_panel()'),
      ('publicar anuncio', 'select public.rpc_crear_anuncio(''{"titulo":"Reunión","texto":"El sábado"}''::jsonb)'),
      ('asignar tarea', 'select public.rpc_crear_tarea(''{"titulo":"Visitar","tipo":"otra","asignada_a":"00000000-0000-0000-0000-0000000000c1"}''::jsonb)'),
      ('editar visita', format('select public.rpc_editar_visita(%L, ''{"notas":"Nota"}''::jsonb)', x.vis1))
    ) as t(que, consulta) loop
      r := pg_temp.correr(q.id, q.ses, o.consulta);
      perform pg_temp.prueba(r like 'ok %', 'app · ' || q.nombre || ' · ' || o.que, r);
    end loop;
  end loop;
end $$;
select pg_temp.prueba((select (valor #>> '{}')::int >= 28 from public.configuracion where clave = 'esquema_version'), '0028: esquema_version >= 28');

\o
do $$
begin
  if (select is_called from _mal) then
    raise exception 'FALLÓ: % comprobaciones de la 0028 (% bien)', (select last_value from _mal), (select last_value from _bien);
  end if;
end $$;
\echo 'TODAS LAS PRUEBAS DE LA 0028 PASARON'
