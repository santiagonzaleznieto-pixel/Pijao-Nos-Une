-- Pruebas de la migración 0025: la cuenta nueva ya no se cierra sola, postura de cada casa (4 colores del mapa) y casas
-- solo marcadas que otra persona completa al visitarlas. Usa las cuentas de fase1_seguridad.sql: Director ...d1 y
-- colaboradores Ana ...c1 y Beto ...c2.
\set ON_ERROR_STOP on
\o /dev/null
set client_min_messages = notice;

create or replace function pg_temp.como(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, false);
  perform set_config('request.jwt.claim.sub', p_uid::text, false);
end $$;
create or replace function pg_temp.afirmar(p_ok boolean, p_que text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FALLÓ: %', p_que; end if;
  raise notice 'ok · %', p_que;
end $$;
grant execute on function pg_temp.como(uuid, text), pg_temp.afirmar(boolean, text) to authenticated, anon, service_role;

update public.perfiles set estado = 'activo', ultimo_acceso = now(), suspendido_auto_en = null
 where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');
select pg_temp.afirmar((select (valor #>> '{}')::int >= 25 from public.configuracion where clave = 'esquema_version'), '0025: esquema_version >= 25');

-- 1. La señal del teléfono de una cuenta que está entrando (acuerdos y curso) o que espera aprobación ya no ordena borrar.
create or replace function pg_temp.latido_como(p_estado text, p_auto boolean default false) returns boolean language plpgsql as $$
declare r jsonb;
begin
  update public.perfiles set estado = p_estado, suspendido_auto_en = case when p_auto then now() end
   where id = '00000000-0000-0000-0000-0000000000c2';
  perform pg_temp.como('00000000-0000-0000-0000-0000000000c2');
  set local role authenticated;
  r := public.rpc_latido('{"identificador":"tel-c2","modelo":"Moto G"}'::jsonb);
  reset role;
  return (r ->> 'borrar_datos')::boolean;
end $$;
begin;
delete from public.dispositivos where usuario_id = '00000000-0000-0000-0000-0000000000c2';   -- un teléfono limpio (las pruebas de antes lo cerraron)
select pg_temp.afirmar(not pg_temp.latido_como('aprobado'), '0025: la cuenta recién invitada (acuerdos y curso) no recibe la orden de borrar');
select pg_temp.afirmar(not pg_temp.latido_como('pendiente'), '0025: la cuenta que espera al Director no recibe la orden de borrar');
select pg_temp.afirmar(not pg_temp.latido_como('activo'), '0025: la cuenta activa no recibe la orden de borrar');
select pg_temp.afirmar(not pg_temp.latido_como('suspendido', true), '0025: la suspensión automática sigue sin borrar');
select pg_temp.afirmar(pg_temp.latido_como('suspendido'), '0025: la suspensión a mano sí ordena borrar');
select pg_temp.afirmar(pg_temp.latido_como('baja'), '0025: la baja sí ordena borrar');
rollback;
update public.perfiles set estado = 'activo', suspendido_auto_en = null where id = '00000000-0000-0000-0000-0000000000c2';

-- 2. Ana solo marca una casa en la vereda (sin visita): queda gris, sin postura.
create temp table _v as select
  'bbbbbbbb-0025-4000-8000-000000000001'::uuid as casa, 'bbbbbbbb-0025-4000-8000-000000000002'::uuid as v1,
  'bbbbbbbb-0025-4000-8000-000000000003'::uuid as v2, 'bbbbbbbb-0025-4000-8000-000000000004'::uuid as v3,
  'bbbbbbbb-0025-4000-8000-000000000005'::uuid as v4, 'bbbbbbbb-0025-4000-8000-000000000006'::uuid as v0,
  coalesce((select version from public.textos_legales where tipo = 'autorizacion' and vigente and not es_borrador order by creado_en desc limit 1), 'v1-borrador') as ver;
grant select on _v to authenticated;

select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.rpc_registrar_reconocimiento((select jsonb_build_object('vivienda', jsonb_build_object('id', casa, 'lat', 4.3101, 'lng', -75.7302,
  'precision_m', 9, 'fuente_ubicacion', 'gps', 'referencia', 'Casa de tejas junto a la quebrada')) from _v));
reset role;
select pg_temp.afirmar((select estado = 'por_visitar' and es_reconocimiento and postura is null and direccion is null and creado_por = '00000000-0000-0000-0000-0000000000c1'
                          from public.viviendas where id = (select casa from _v)), '0025: la casa solo marcada queda por visitar y sin postura (gris)');

-- 3. Beto la visita: completa los datos que faltaban y anota que la familia apoya la campaña (verde).
create or replace function pg_temp.visita(p_id uuid, p_resultado text, p_postura text, p_fecha timestamptz, p_extra jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'dispositivo', jsonb_build_object('lat', 4.3101, 'lng', -75.7302, 'precision_m', 8),
    'vivienda', jsonb_build_object('id', (select casa from _v), 'solo_visita', true) || p_extra,
    'visita', jsonb_strip_nulls(jsonb_build_object('id', p_id, 'resultado', p_resultado, 'autorizacion_verbal', true, 'no_autorizo_foto', true,
      'fecha', p_fecha, 'postura', p_postura)),
    'consentimientos', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'proposito', 'registro_vivienda', 'metodo', 'verbal',
      'version_texto', (select ver from _v), 'otorgado_en', now(), 'evidencia', jsonb_build_object('verbal', true, 'hora', now()))))
$$;
grant execute on function pg_temp.visita(uuid, text, text, timestamptz, jsonb) to authenticated;

select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
select public.rpc_registrar_visita(pg_temp.visita((select v1 from _v), 'conversacion_completa', 'apoya', now() - interval '2 hours',
  jsonb_build_object('direccion', 'Vereda Los Juanes, casa de tejas', 'barrio_vereda', 'Los Juanes', 'zona_urbana_rural', 'rural',
    'tipo_vivienda', 'finca_rural', 'estado_ocupacion', 'habitada', 'servicios', jsonb_build_array('energia', 'agua_nacimiento'),
    'referencia', 'otra referencia que no debe reemplazar la primera')));
reset role;
select pg_temp.afirmar((select postura = 'apoya' from public.visitas where id = (select v1 from _v)), '0025: la visita guarda la postura');
select pg_temp.afirmar((select postura = 'apoya' and postura_en is not null and estado = 'visitada_conversacion' from public.viviendas where id = (select casa from _v)),
                       '0025: la casa toma la postura de la visita (verde) y queda visitada');
select pg_temp.afirmar((select direccion = 'Vereda Los Juanes, casa de tejas' and barrio_vereda = 'Los Juanes' and zona_urbana_rural = 'rural'
                               and tipo_vivienda = 'finca_rural' and estado_ocupacion = 'habitada' and servicios = array['energia', 'agua_nacimiento']
                          from public.viviendas where id = (select casa from _v)), '0025: la visita completa los datos que faltaban de la casa marcada');
select pg_temp.afirmar((select referencia = 'Casa de tejas junto a la quebrada' from public.viviendas where id = (select casa from _v)),
                       '0025: lo que ya tenía la casa no se reemplaza');
select pg_temp.afirmar('vpostura:apoya' = any (public._clases_vivienda((select casa from _v))), '0025: Cifras cuenta la casa como «apoya»');

-- 4. Otra visita más reciente: ya está con otro candidato (rojo). Una visita vieja que llega tarde no la cambia.
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.rpc_registrar_visita(pg_temp.visita((select v2 from _v), 'conversacion_breve', 'otro_candidato', now() - interval '1 hour'));
select public.rpc_registrar_visita(pg_temp.visita((select v0 from _v), 'conversacion_breve', 'duda', now() - interval '5 hours'));
reset role;
select pg_temp.afirmar((select postura = 'otro_candidato' from public.viviendas where id = (select casa from _v)),
                       '0025: manda la postura de la visita más reciente (otro candidato), no la de una visita vieja que llegó tarde');
select pg_temp.afirmar('vpostura:otro_candidato' = any (public._clases_vivienda((select casa from _v))), '0025: Cifras la cuenta como «otro candidato»');

-- 5. Nadie en casa (sin postura): la casa conserva lo que se sabía. Un valor desconocido se descarta sin rechazar la visita.
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
select public.rpc_registrar_visita(pg_temp.visita((select v3 from _v), 'nadie_en_casa', null, now() - interval '30 minutes'));
create temp table _r4 as select public.rpc_registrar_visita(pg_temp.visita((select v4 from _v), 'conversacion_breve', 'tal_vez', now())) as r;
reset role;
select pg_temp.afirmar((select postura = 'otro_candidato' from public.viviendas where id = (select casa from _v)),
                       '0025: una visita sin postura (nadie en casa) no borra la que había');
select pg_temp.afirmar((select (r ->> 'ok')::boolean from _r4) and (select postura is null from public.visitas where id = (select v4 from _v)),
                       '0025: una postura desconocida se descarta y la visita se guarda igual');

-- 6. Todos los colaboradores ven la postura en el mapa (la tabla de viviendas es de lectura para las cuentas activas).
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
create temp table _ve as select postura from public.viviendas where id = (select casa from _v);
reset role;
select pg_temp.afirmar((select postura = 'otro_candidato' from _ve), '0025: el colaborador lee la postura de la casa para pintar el mapa');

-- 7. Las alertas de terreno dicen de quién son (la app no le avisa a una persona de su propia jornada).
insert into public.jornadas (id, usuario_id, inicio) values ('bbbbbbbb-0025-4000-8000-0000000000aa', '00000000-0000-0000-0000-0000000000c1', now() - interval '1 hour');
insert into public.alertas_terreno (jornada_id, usuario_id, tipo) values ('bbbbbbbb-0025-4000-8000-0000000000aa', '00000000-0000-0000-0000-0000000000c1', 'nocturna');
select pg_temp.como('00000000-0000-0000-0000-0000000000d1');
set role authenticated;
create temp table _al25 as select public.rpc_alertas_terreno() as r;
reset role;
select pg_temp.afirmar((select exists (select 1 from jsonb_array_elements(r) j where j ->> 'usuario_id' = '00000000-0000-0000-0000-0000000000c1' and j ->> 'tipo' = 'nocturna') from _al25),
                       '0025: cada alerta de terreno dice de quién es');
delete from public.alertas_terreno where jornada_id = 'bbbbbbbb-0025-4000-8000-0000000000aa';
delete from public.jornadas where id = 'bbbbbbbb-0025-4000-8000-0000000000aa';

-- Limpieza
delete from public.tareas where vivienda_id = (select casa from _v);
delete from public.consentimientos where vivienda_id = (select casa from _v);
delete from public.alertas_calidad where vivienda_id = (select casa from _v);
delete from public.visitas where vivienda_id = (select casa from _v);
delete from public.viviendas where id = (select casa from _v);

\o
\echo 'TODAS LAS PRUEBAS DE LA 0025 PASARON'
