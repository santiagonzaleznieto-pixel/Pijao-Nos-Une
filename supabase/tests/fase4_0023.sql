-- Pruebas de la migración 0023: estadísticas y lista de personas desde cualquier cifra.
-- Usa las cuentas de fase1_seguridad.sql (Administrador …0a, Ana …c1, Beto …c2) y los datos de fase4_0022.sql.
\set ON_ERROR_STOP on
\o /dev/null
set client_min_messages = notice;
set app.pii_key = 'llave-de-prueba-solo-para-el-ambiente-local-0123456789';

create or replace function pg_temp.como(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, false);
  perform set_config('request.jwt.claim.sub', p_uid::text, false);
end $$;
create or replace function pg_temp.afirmar(p_ok boolean, p_que text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FALLÓ: %', p_que; end if;
  raise notice 'ok · %', p_que;
end $$;
grant execute on function pg_temp.como(uuid), pg_temp.afirmar(boolean, text) to authenticated;

-- Una casa de Ana sin internet ni gas, con una persona y una necesidad de salud.
insert into public.viviendas (id, lat, lng, direccion, barrio_vereda, zona_urbana_rural, servicios, creado_por) values
  ('23000000-0000-4000-8000-0000000000a1', 4.3350, -75.7060, 'Calle 0023', 'La Mina', 'rural', array['energia', 'agua_acueducto'],
   '00000000-0000-0000-0000-0000000000c1');
insert into public.personas (id, vivienda_id, primer_nombre, primer_apellido, sexo, creado_por, estado) values
  ('23000000-0000-4000-8000-000000000001', '23000000-0000-4000-8000-0000000000a1', 'Marta', 'Cero', 'mujer',
   '00000000-0000-0000-0000-0000000000c1', 'activa');
insert into public.necesidades (id, vivienda_id, tema, prioridad, alcance, estado, origen, creado_por) values
  ('23000000-0000-4000-8000-0000000000b1', '23000000-0000-4000-8000-0000000000a1', 'salud', 1, 'hogar', 'recibida', 'visita',
   '00000000-0000-0000-0000-0000000000c1');

select pg_temp.afirmar(public._clases_vivienda('23000000-0000-4000-8000-0000000000a1') @> array['vsin:internet', 'vsin:gas', 'ntema:salud', 'vzona:rural']
                       and not (public._clases_vivienda('23000000-0000-4000-8000-0000000000a1') @> array['vsin:energia']),
                       '0023: las clases de la vivienda dicen qué servicios le faltan y qué pidió');
select pg_temp.afirmar(not has_function_privilege('anon', 'public.rpc_estadisticas(jsonb)', 'execute')
                       and not has_function_privilege('authenticated', 'public._clases_vivienda(uuid)', 'execute'),
                       '0023: sin sesión no hay estadísticas y las funciones internas están cerradas');

select pg_temp.como('00000000-0000-0000-0000-00000000000a');
set role authenticated;
create temp table _ea as select public.rpc_estadisticas('{}'::jsonb) as r;
create temp table _ef as select public.rpc_estadisticas('{"lugar": "fuera"}'::jsonb) as r;
create temp table _la as select public.rpc_personas_lista('{"vclase": "vsin:internet", "limite": 200}'::jsonb) as r;
create temp table _ln as select public.rpc_personas_lista('{"vclase": "ntema:salud", "limite": 200}'::jsonb) as r;
create temp table _lf as select public.rpc_personas_lista('{"lugar": "fuera", "limite": 200}'::jsonb) as r;
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
create temp table _ec as select public.rpc_estadisticas('{}'::jsonb) as r;
reset role;

select pg_temp.afirmar((select r ->> 'alcance' = 'campana' and (r ->> 'sensibles')::boolean and r ? 'equipo' and r -> 'equipo' <> 'null'::jsonb
                               and (r ->> 'personas')::int >= 3 and (r #>> '{clases,sexo:mujer}')::int >= 1
                               and (r #>> '{vclases,vsin:internet}')::int >= 1 and (r #>> '{necesidades,tema,salud}')::int >= 1
                               and jsonb_array_length(r #> '{visitas,semanas}') = 8
                          from _ea), '0023: el Administrador ve las estadísticas de toda la campaña');
select pg_temp.afirmar((select (r ->> 'viviendas')::int = 0 and (r ->> 'personas')::int >= 1 and (r #>> '{clases,vive:fuera}')::int = (r ->> 'personas')::int
                          from _ef), '0023: el filtro «Fuera de Pijao» cuenta solo a quienes viven fuera');
select pg_temp.afirmar((select r ->> 'alcance' = 'propio' and not (r ->> 'sensibles')::boolean and r -> 'equipo' = 'null'::jsonb
                               and not exists (select 1 from jsonb_object_keys(r -> 'clases') k where k like 'discapacidad:%' or k like 'simpatia:%')
                          from _ec), '0023: un colaborador ve solo lo que registró, sin datos sensibles ni del equipo');
select pg_temp.afirmar((select exists (select 1 from jsonb_array_elements(r -> 'filas') f where f ->> 'id' = '23000000-0000-4000-8000-000000000001') from _la)
                       and (select exists (select 1 from jsonb_array_elements(r -> 'filas') f where f ->> 'id' = '23000000-0000-4000-8000-000000000001') from _ln),
                       '0023: tocar «Sin internet» o «Salud» abre la lista de esas personas');
select pg_temp.afirmar((select (r ->> 'total')::int >= 1 and not exists (select 1 from jsonb_array_elements(r -> 'filas') f where f ->> 'id' = '23000000-0000-4000-8000-000000000001') from _lf),
                       '0023: la lista «Fuera de Pijao» no incluye a quien vive en Pijao');

select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.rpc_estadisticas_exportadas('{"lugar": "rural"}'::jsonb);
reset role;
select pg_temp.afirmar(exists (select 1 from public.auditoria where accion = 'exportar_estadisticas'),
                       '0023: exportar el documento queda en la auditoría');
