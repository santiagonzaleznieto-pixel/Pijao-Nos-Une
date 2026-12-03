-- Pruebas de la migración 0027: anuncios con foto publicados por la dirección y vistos por todo el equipo.
-- Cuentas de fase1_seguridad.sql: Director ...d1 y colaboradora ...c1.
\set ON_ERROR_STOP on
\o /dev/null
set client_min_messages = notice;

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
grant execute on function pg_temp.como(uuid), pg_temp.afirmar(boolean, text), pg_temp.debe_fallar(text, text, text) to authenticated, anon, service_role;

update public.perfiles set estado = 'activo', suspendido_auto_en = null
 where id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1');
select pg_temp.afirmar((select (valor #>> '{}')::int >= 27 from public.configuracion where clave = 'esquema_version'), '0027: esquema_version >= 27');
select pg_temp.afirmar(exists (select 1 from storage.buckets where id = 'anuncios' and not public), '0027: las imágenes de los anuncios van en un espacio privado');

-- El Director publica un anuncio con foto; una ruta extraña se rechaza.
select pg_temp.como('00000000-0000-0000-0000-0000000000d1');
set role authenticated;
select public.rpc_crear_anuncio(jsonb_build_object('id', 'dddddddd-0027-4000-8000-000000000001', 'titulo', 'Reunión en La Mina',
  'texto', 'Asistieron 40 personas. Gracias a todos.', 'imagen_path', 'anuncios/dddddddd-0027-4000-8000-000000000001.jpg'));
select pg_temp.debe_fallar($q$select public.rpc_crear_anuncio('{"titulo":"Otro","imagen_path":"fotos/viviendas/x.jpg"}'::jsonb)$q$, 'no es válida',
                           '0027: la imagen solo puede ser del espacio de anuncios');
reset role;
select pg_temp.afirmar((select imagen_path = 'anuncios/dddddddd-0027-4000-8000-000000000001.jpg' and creado_por = '00000000-0000-0000-0000-0000000000d1'
                          from public.anuncios where id = 'dddddddd-0027-4000-8000-000000000001'), '0027: el anuncio guarda su imagen');

-- La colaboradora lo ve pero no puede publicar.
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
create temp table _ve as select count(*) as n from public.anuncios where id = 'dddddddd-0027-4000-8000-000000000001';
select pg_temp.debe_fallar($q$select public.rpc_crear_anuncio('{"titulo":"No debo"}'::jsonb)$q$, '', '0027: un colaborador sin O-11 no publica anuncios');
reset role;
select pg_temp.afirmar((select n = 1 from _ve), '0027: todo el equipo ve el anuncio');

delete from public.anuncios where id = 'dddddddd-0027-4000-8000-000000000001';
\o
\echo 'TODAS LAS PRUEBAS DE LA 0027 PASARON'
