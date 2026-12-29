-- Pruebas de la migración 0026: entrada al panel con un código que aparece en la app (sin aplicación autenticadora) y
-- borrado de datos por el Administrador, solo desde un panel verificado. Cuentas de fase1_seguridad.sql: Administrador
-- ...0a, Director ...d1 y colaboradora ...c1. Corre de última: al final prueba «borrar todo».
\set ON_ERROR_STOP on
\o /dev/null
set client_min_messages = notice;
set app.pii_key = 'llave-de-prueba-solo-para-el-ambiente-local-0123456789';   -- la misma de fase1_seguridad.sql

-- Como una sesión concreta (el panel y la app de la misma persona tienen sesiones distintas).
-- 0028: la sesión tiene que existir en auth.sessions; aquí se nombra con un texto y se guarda como UUID.
create or replace function pg_temp.ses(p text) returns text language sql immutable as $$ select md5(p)::uuid::text $$;
create or replace function pg_temp.como(p_uid uuid, p_ses text default 'ses-x') returns void language plpgsql as $$
begin
  insert into auth.sessions (id, user_id) values (pg_temp.ses(p_ses)::uuid, p_uid) on conflict (id) do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1', 'session_id', pg_temp.ses(p_ses))::text, false);
  perform set_config('request.jwt.claim.sub', p_uid::text, false);
end $$;
create or replace function pg_temp.afirmar(p_ok boolean, p_que text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FALLÓ: %', p_que; end if;
  raise notice 'ok · %', p_que;
end $$;
create or replace function pg_temp.debe_fallar(p_sql text, p_texto text, p_que text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(lower(p_texto) in lower(sqlerrm)) > 0 then raise notice 'ok · %', p_que; return; end if;
    raise exception 'FALLÓ: % (falló con otro mensaje: %)', p_que, sqlerrm;
  end;
  raise exception 'FALLÓ: % (no falló)', p_que;
end $$;
grant execute on function pg_temp.como(uuid, text), pg_temp.afirmar(boolean, text), pg_temp.debe_fallar(text, text, text) to authenticated, anon, service_role;

update public.perfiles set estado = 'activo', suspendido_auto_en = null
 where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1');
select pg_temp.afirmar((select (valor #>> '{}')::int >= 26 from public.configuracion where clave = 'esquema_version'), '0026: esquema_version >= 26');
select pg_temp.afirmar(not has_table_privilege('authenticated', 'public.accesos_panel', 'select'), '0026: nadie lee los códigos directamente');

-- El teléfono del Administrador, registrado hace un día; y uno recién registrado.
delete from public.accesos_panel;   -- confirmaciones simuladas de las pruebas anteriores
delete from public.dispositivos where usuario_id = '00000000-0000-0000-0000-00000000000a';
insert into public.dispositivos (usuario_id, identificador, modelo, registrado_en) values
  ('00000000-0000-0000-0000-00000000000a', 'tel-admin', 'Moto', now() - interval '1 day'),
  ('00000000-0000-0000-0000-00000000000a', 'tel-nuevo', 'Robado', now());

-- 1. El panel (sesión «panel-1») pide el código; solo la app en el teléfono de siempre lo ve.
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-1');
set role authenticated;
select pg_temp.afirmar(not public.rpc_panel_verificado(), '0026: recién entrado con la contraseña, el panel no está verificado');
create temp table _p1 as select public.rpc_panel_pedir_codigo() as r;
create temp table _visto_panel as select public.rpc_panel_codigo_para_app('tel-admin') as r;   -- el mismo panel no lo ve
select pg_temp.debe_fallar($q$select public.rpc_admin_borrar('viviendas', gen_random_uuid(), 'x')$q$, 'solo se puede desde el panel', '0026: sin el código no se puede borrar');
reset role;
select pg_temp.afirmar((select (r ->> 'nuevo')::boolean from _p1) and (select r is null from _visto_panel),
                       '0026: el panel pide el código pero no puede verlo');

select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'app-1');
set role authenticated;
create temp table _app as select public.rpc_panel_codigo_para_app('tel-admin') as r;
create temp table _nuevo as select public.rpc_panel_codigo_para_app('tel-nuevo') as r;
create temp table _sin as select public.rpc_panel_codigo_para_app('tel-que-no-existe') as r;
reset role;
select pg_temp.afirmar((select r ->> 'codigo' ~ '^\d{6}$' from _app), '0026: la app en el teléfono de siempre muestra el código de 6 números');
select pg_temp.afirmar((select r ->> 'codigo' is null and (r ->> 'telefono_nuevo')::boolean from _nuevo), '0026: un teléfono recién registrado no ve el código');
select pg_temp.afirmar((select r ->> 'codigo' is null from _sin), '0026: un teléfono desconocido no ve el código');

-- 2. Un código errado cuenta como intento; el correcto verifica SOLO esa sesión del panel.
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-1');
set role authenticated;
create temp table _mal as select public.rpc_panel_confirmar_codigo('000000x') as r;
reset role;
select pg_temp.afirmar((select not (r ->> 'ok')::boolean from _mal) or (select codigo = '000000' from public.accesos_panel where sesion_id = pg_temp.ses('panel-1')),
                       '0026: un código errado no deja entrar');
select pg_temp.afirmar((select intentos >= 1 from public.accesos_panel where sesion_id = pg_temp.ses('panel-1')), '0026: el intento errado queda contado');
select codigo as cod from public.accesos_panel where sesion_id = pg_temp.ses('panel-1') \gset
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-1');
set role authenticated;
create temp table _bien as select public.rpc_panel_confirmar_codigo(:'cod') as r;
create temp table _ver as select public.rpc_panel_verificado() as v;
reset role;
select pg_temp.afirmar((select (r ->> 'ok')::boolean from _bien) and (select v from _ver), '0026: con el código de la app el panel queda verificado');
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-2');
set role authenticated;
select pg_temp.afirmar(not public.rpc_panel_verificado(), '0026: otra sesión con la misma contraseña sigue sin verificar');
reset role;
select pg_temp.afirmar(exists (select 1 from public.auditoria where accion = 'panel_entrada'), '0026: la entrada al panel queda en la auditoría');

-- 3. «No fui yo» anula el código.
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-3');
set role authenticated;
select public.rpc_panel_pedir_codigo();
reset role;
select id as acc3, codigo as cod3 from public.accesos_panel where sesion_id = pg_temp.ses('panel-3') \gset
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'app-1');
set role authenticated;
select public.rpc_panel_rechazar_codigo(:'acc3'::uuid);
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-3');
set role authenticated;
select pg_temp.debe_fallar(format('select public.rpc_panel_confirmar_codigo(%L)', :'cod3'), 'No fui yo', '0026: un código anulado desde la app ya no sirve');
reset role;

-- 4. El Director, aunque verifique su panel, no puede borrar.
insert into public.accesos_panel (usuario_id, sesion_id, codigo, expira_en, confirmado_en)
values ('00000000-0000-0000-0000-0000000000d1', pg_temp.ses('panel-d'), '123456', now() + interval '5 minutes', now());
select pg_temp.como('00000000-0000-0000-0000-0000000000d1', 'panel-d');
set role authenticated;
select pg_temp.debe_fallar($q$select public.rpc_admin_borrar('viviendas', gen_random_uuid(), 'x')$q$, 'Solo el Administrador', '0026: el Director no borra datos');
reset role;

-- 5. Borrar una visita (la casa vuelve a su postura anterior), una persona (sin sus datos cifrados) y una casa entera.
create temp table _v as select 'cccccccc-0026-4000-8000-000000000001'::uuid as casa, 'cccccccc-0026-4000-8000-000000000002'::uuid as v1,
  'cccccccc-0026-4000-8000-000000000003'::uuid as v2, 'cccccccc-0026-4000-8000-000000000004'::uuid as per,
  coalesce((select version from public.textos_legales where tipo = 'autorizacion' and vigente and not es_borrador order by creado_en desc limit 1), 'v1-borrador') as ver;
grant select on _v to authenticated;
create or replace function pg_temp.visita(p_id uuid, p_postura text, p_fecha timestamptz, p_personas jsonb default '[]') returns jsonb language sql as $$
  select jsonb_build_object(
    'dispositivo', jsonb_build_object('lat', 4.3201, 'lng', -75.7101, 'precision_m', 8),
    'vivienda', jsonb_build_object('id', (select casa from _v), 'solo_visita', true),
    'visita', jsonb_build_object('id', p_id, 'resultado', 'conversacion_completa', 'autorizacion_verbal', true, 'no_autorizo_foto', true, 'fecha', p_fecha, 'postura', p_postura),
    'personas', p_personas,
    'consentimientos', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'proposito', 'registro_vivienda', 'metodo', 'verbal',
      'version_texto', (select ver from _v), 'otorgado_en', now(), 'evidencia', jsonb_build_object('verbal', true, 'hora', now())))
    || (select coalesce(jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'persona_id', x ->> 'id', 'proposito', 'datos_personales', 'metodo', 'verbal',
          'version_texto', (select ver from _v), 'otorgado_en', now(), 'evidencia', jsonb_build_object('verbal', true, 'hora', now()))), '[]'::jsonb)
        from jsonb_array_elements(p_personas) x))
$$;
grant execute on function pg_temp.visita(uuid, text, timestamptz, jsonb) to authenticated;
select pg_temp.como('00000000-0000-0000-0000-0000000000c1', 'app-c1');
set role authenticated;
select public.rpc_registrar_reconocimiento((select jsonb_build_object('vivienda', jsonb_build_object('id', casa, 'lat', 4.3201, 'lng', -75.7101, 'precision_m', 8, 'fuente_ubicacion', 'gps')) from _v));
select public.rpc_registrar_visita(pg_temp.visita((select v1 from _v), 'duda', now() - interval '2 days',
  (select jsonb_build_array(jsonb_build_object('id', per, 'primer_nombre', 'Ana', 'primer_apellido', 'Borrable', 'mayor_edad_confirmada', true, 'cedula', '12345678')) from _v)));
select public.rpc_registrar_visita(pg_temp.visita((select v2 from _v), 'apoya', now() - interval '1 day'));
reset role;
select pg_temp.afirmar((select postura = 'apoya' from public.viviendas where id = (select casa from _v)), '0026: antes de borrar, la casa está en verde');

select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-1');
set role authenticated;
select public.rpc_admin_borrar('visitas', (select v2 from _v), 'Visita de prueba');
reset role;
select pg_temp.afirmar((select eliminado_en is not null from public.visitas where id = (select v2 from _v)), '0026: el Administrador borra una visita');
select pg_temp.afirmar((select postura = 'duda' from public.viviendas where id = (select casa from _v)), '0026: la casa vuelve a la postura de la visita que queda');

select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-1');
set role authenticated;
select public.rpc_admin_borrar('personas', (select per from _v), 'Persona de prueba');
reset role;
select pg_temp.afirmar((select eliminado_en is not null and cedula_enc is null and cedula_hash is null and telefono_enc is null
                          from public.personas where id = (select per from _v)), '0026: la persona borrada pierde sus datos cifrados');

select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-1');
set role authenticated;
select public.rpc_admin_borrar('viviendas', (select casa from _v), 'Casa de prueba');
reset role;
select pg_temp.afirmar((select eliminado_en is not null from public.viviendas where id = (select casa from _v))
                       and not exists (select 1 from public.visitas where vivienda_id = (select casa from _v) and eliminado_en is null),
                       '0026: borrar la casa borra también sus visitas (los teléfonos las quitan con la lápida)');
select pg_temp.afirmar((select count(*) >= 3 from public.auditoria where accion = 'admin_borrar'), '0026: cada borrado queda en la auditoría');

-- 6. Borrar todo (con la frase exacta) y la marca para que los teléfonos borren lo suyo.
select pg_temp.como('00000000-0000-0000-0000-00000000000a', 'panel-1');
set role authenticated;
select pg_temp.debe_fallar($q$select public.rpc_admin_borrar_todo('borrar')$q$, 'BORRAR TODO', '0026: borrar todo pide la frase exacta');
select public.rpc_admin_borrar_todo('BORRAR TODO');
reset role;
select pg_temp.afirmar((select count(*) = 0 from public.viviendas) and (select count(*) = 0 from public.visitas)
                       and exists (select 1 from public.configuracion where clave = 'datos_reinicio')
                       and (select count(*) >= 3 from public.perfiles), '0026: borrar todo deja el servidor en cero y conserva las cuentas');

\o
\echo 'TODAS LAS PRUEBAS DE LA 0026 PASARON'
