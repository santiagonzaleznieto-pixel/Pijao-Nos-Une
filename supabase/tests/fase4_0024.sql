-- Pruebas de la migración 0024: mapa del equipo en terreno (solo la dirección) y alertas de terreno.
-- Usa las cuentas de fase1_seguridad.sql: Administrador ...0a, Director ...d1 y colaboradores Ana ...c1 y Beto ...c2.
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
grant execute on function pg_temp.como(uuid, text), pg_temp.afirmar(boolean, text), pg_temp.debe_fallar(text, text, text)
  to authenticated, anon, service_role;

select pg_temp.afirmar(not has_function_privilege('anon', 'public.rpc_equipo_en_terreno()', 'execute')
                       and not has_function_privilege('anon', 'public.rpc_jornada_iniciar_v2(jsonb)', 'execute')
                       and not has_function_privilege('authenticated', 'public._vigilar_terreno()', 'execute')
                       and not has_function_privilege('authenticated', 'public._ultima_senal(uuid)', 'execute'),
                       '0024: sin sesión no hay mapa del equipo y las funciones internas están cerradas');
select pg_temp.afirmar((select (valor #>> '{}')::int >= 24 from public.configuracion where clave = 'esquema_version'), '0024: esquema_version >= 24');

-- Ana sale hace 3 horas (sin señal: la jornada llega después con su hora real), en pareja, y debía volver hace 1 hora.
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.rpc_jornada_iniciar_v2(jsonb_build_object('inicio', now() - interval '3 hours', 'fin_previsto', now() - interval '1 hour',
                                                        'en_pareja', true, 'companero', 'Beto'));
select public.rpc_ubicaciones(jsonb_build_array(jsonb_build_object('lat', 4.3341, 'lng', -75.7051, 'precision_m', 8, 'tomada_en', now() - interval '5 minutes')));
select pg_temp.debe_fallar('select public.rpc_equipo_en_terreno()', 'Director', '0024: un colaborador no ve el mapa del equipo');
select pg_temp.debe_fallar('select public.rpc_alertas_terreno()', 'Director', '0024: un colaborador no ve las alertas de terreno');
reset role;
select pg_temp.afirmar((select inicio < now() - interval '170 minutes' and en_pareja and companero = 'Beto' and fin_previsto is not null
                          from public.jornadas where usuario_id = '00000000-0000-0000-0000-0000000000c1' and fin is null),
                       '0024: la jornada guarda la hora real de inicio, el regreso previsto y la pareja');

-- Beto sale hace 4 horas sin hora fija y no ha dado señales desde que salió.
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
select public.rpc_jornada_iniciar_v2(jsonb_build_object('inicio', now() - interval '4 hours', 'fin_previsto', 'no es una fecha'));
create temp table _ajena as select count(*) as n from public.ubicaciones_jornada where usuario_id = '00000000-0000-0000-0000-0000000000c1';
reset role;
update public.jornadas set ultimo_bienestar = now() - interval '4 hours' where usuario_id = '00000000-0000-0000-0000-0000000000c2' and fin is null;
select pg_temp.afirmar((select n = 0 from _ajena), '0024: un colaborador no lee la ubicación de otro');
select pg_temp.afirmar((select fin_previsto is null and en_pareja is null from public.jornadas
                         where usuario_id = '00000000-0000-0000-0000-0000000000c2' and fin is null),
                       '0024: una hora de regreso inválida se ignora sin dañar la jornada');

-- La vigilancia: «no regreso» para Ana, «sin señales» para Beto, una sola vez cada una.
select public._vigilar_terreno();
select public._vigilar_terreno();
select pg_temp.afirmar((select count(*) = 1 from public.alertas_terreno where usuario_id = '00000000-0000-0000-0000-0000000000c1' and tipo = 'no_regreso')
                       and not exists (select 1 from public.alertas_terreno where usuario_id = '00000000-0000-0000-0000-0000000000c1' and tipo = 'sin_senales'),
                       '0024: Ana no volvió a la hora prevista: una alerta «no regreso» (y no «sin señales», porque su ubicación llegó)');
select pg_temp.afirmar((select count(*) = 1 from public.alertas_terreno where usuario_id = '00000000-0000-0000-0000-0000000000c2' and tipo = 'sin_senales')
                       and not exists (select 1 from public.alertas_terreno where usuario_id = '00000000-0000-0000-0000-0000000000c2' and tipo = 'no_regreso'),
                       '0024: Beto lleva 4 horas sin señales: una sola alerta «sin señales»');

-- De noche (se simula que la noche empieza a las 0 horas): una alerta por jornada.
insert into public.configuracion (clave, valor, descripcion) values ('jornada_noche_desde', '0', 'Prueba 0024')
  on conflict (clave) do update set valor = excluded.valor;
select public._vigilar_terreno();
select public._vigilar_terreno();
delete from public.configuracion where clave = 'jornada_noche_desde';
select pg_temp.afirmar((select count(*) = 2 from public.alertas_terreno where tipo = 'nocturna'
                         and usuario_id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2')),
                       '0024: la jornada de noche avisa una vez por persona');

-- El Director ve el mapa del equipo, las alertas y el recorrido; atiende la alerta (su id se toma antes: la tabla de
-- alertas está cerrada a las cuentas y solo se lee por las funciones).
select id as alerta_beto from public.alertas_terreno
 where usuario_id = '00000000-0000-0000-0000-0000000000c2' and tipo = 'sin_senales' \gset
select pg_temp.afirmar(not has_table_privilege('authenticated', 'public.alertas_terreno', 'select'),
                       '0024: ninguna cuenta lee la tabla de alertas directamente');
select pg_temp.como('00000000-0000-0000-0000-0000000000d1');
set role authenticated;
create temp table _eq as select public.rpc_equipo_en_terreno() as r;
create temp table _al as select public.rpc_alertas_terreno() as r;
create temp table _rec as select public.rpc_recorrido_jornada((select id from public.jornadas where usuario_id = '00000000-0000-0000-0000-0000000000c1' and fin is null)) as r;
select public.rpc_atender_alerta_terreno(:'alerta_beto'::uuid);
create temp table _todas as select count(*) as n from public.ubicaciones_jornada;
reset role;
select pg_temp.afirmar((select exists (select 1 from jsonb_array_elements(r) j where (j ->> 'usuario_id')::uuid = '00000000-0000-0000-0000-0000000000c1'
                                         and (j ->> 'lat')::float8 = 4.3341 and (j ->> 'en_pareja')::boolean and j -> 'alertas' ? 'no_regreso')
                          and exists (select 1 from jsonb_array_elements(r) j where (j ->> 'usuario_id')::uuid = '00000000-0000-0000-0000-0000000000c2'
                                         and j ->> 'lat' is null and j -> 'alertas' ? 'sin_senales')
                          from _eq), '0024: el Director ve a todos los que están en jornada, con su última ubicación y sus alertas');
select pg_temp.afirmar((select jsonb_array_length(r) >= 4 and (r -> 0 ->> 'atendida_en') is null from _al),
                       '0024: el Director ve las alertas de terreno, las sin atender primero');
select pg_temp.afirmar((select jsonb_array_length(r) = 1 and (r -> 0 ->> 'lat')::float8 = 4.3341 from _rec),
                       '0024: el recorrido de la jornada trae sus puntos');
select pg_temp.afirmar((select n >= 1 from _todas), '0024: el Director sí lee las ubicaciones del equipo');
select pg_temp.afirmar(exists (select 1 from public.auditoria where accion = 'ver_recorrido')
                       and exists (select 1 from public.auditoria where accion = 'atender_alerta_terreno'),
                       '0024: mirar un recorrido y atender una alerta quedan en la auditoría');

-- Ya atendida y sin nuevas señales, «sin señales» no se repite; el «Todo bien» de Beto cuenta como señal.
select public._vigilar_terreno();
select pg_temp.afirmar((select count(*) = 1 from public.alertas_terreno where usuario_id = '00000000-0000-0000-0000-0000000000c2' and tipo = 'sin_senales'),
                       '0024: una alerta atendida no se repite mientras la persona siga sin dar señales');
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
select public.rpc_jornada_bienestar();
reset role;
select pg_temp.afirmar((select ultimo_bienestar > now() - interval '1 minute' from public.jornadas
                         where usuario_id = '00000000-0000-0000-0000-0000000000c2' and fin is null),
                       '0024: «Todo bien» queda como la última señal');

-- Cerrar la jornada saca a la persona del mapa.
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
select public.rpc_jornada_terminar();
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
set role authenticated;
create temp table _eq2 as select public.rpc_equipo_en_terreno() as r;
reset role;
select pg_temp.afirmar((select not exists (select 1 from jsonb_array_elements(r) j where (j ->> 'usuario_id')::uuid = '00000000-0000-0000-0000-0000000000c2') from _eq2),
                       '0024: quien cerró la jornada ya no aparece en el mapa');

-- Limpieza
delete from public.alertas_terreno where usuario_id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');
delete from public.ubicaciones_jornada where usuario_id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');
delete from public.jornadas where usuario_id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');

\o
\echo 'TODAS LAS PRUEBAS DE LA 0024 PASARON'
