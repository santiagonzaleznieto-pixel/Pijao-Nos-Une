-- Pruebas de la migración 0022: personas que viven fuera de Pijao, datos sensibles con su autorización y clasificaciones.
-- Usa las cuentas de fase1_seguridad.sql: Administrador (…0a), Ana (…c1) y Beto (…c2), colaboradores sin permisos extra.
\set ON_ERROR_STOP on
\o /dev/null
set client_min_messages = notice;
set app.pii_key = 'llave-de-prueba-solo-para-el-ambiente-local-0123456789';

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

update public.perfiles set estado = 'activo', ultimo_acceso = now(), suspendido_auto_en = null
 where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');
update public.permisos_opcionales set activo = false
 where usuario_id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');

create temp table _v as select
  '22000000-0000-4000-8000-000000000001'::uuid as p1,   -- vive en Bogotá; autorizó los datos sensibles
  '22000000-0000-4000-8000-000000000002'::uuid as p2,   -- trae la misma cédula de p1
  '22000000-0000-4000-8000-000000000003'::uuid as p3,   -- dio datos sensibles sin autorizarlos
  '22000000-0000-4000-8000-0000000000a1'::uuid as viv, '22000000-0000-4000-8000-0000000000a2'::uuid as vis,
  '22000000-0000-4000-8000-0000000000a3'::uuid as hog, '22000000-0000-4000-8000-0000000000a4'::uuid as p4,
  '22000000-0000-4000-8000-0000000000a5'::uuid as p5,
  coalesce((select version from public.textos_legales where tipo = 'autorizacion' and vigente and not es_borrador
             order by creado_en desc limit 1), 'v1-borrador') as ver;
grant select on _v to authenticated;

-- Una autorización como la arma la app (verbal, con la hora).
create or replace function pg_temp.aut(p_persona uuid, p_proposito text, p_metodo text default 'verbal') returns jsonb
language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'persona_id', p_persona, 'proposito', p_proposito, 'metodo', p_metodo,
    'version_texto', (select ver from _v), 'otorgado_en', now(), 'evidencia', jsonb_build_object('verbal', true, 'hora', now()))
$$;
grant execute on function pg_temp.aut(uuid, text, text) to authenticated;

select pg_temp.afirmar((select (valor #>> '{}')::int >= 22 from public.configuracion where clave = 'esquema_version'),
                       '0022: la app sabe que el servidor ya tiene lo nuevo (esquema_version)');
select pg_temp.afirmar(not has_function_privilege('anon', 'public.rpc_registrar_persona(jsonb)', 'execute')
                       and not has_function_privilege('anon', 'public.rpc_persona_sensibles(uuid)', 'execute')
                       and not has_function_privilege('authenticated', 'public._clases_persona(uuid, boolean)', 'execute'),
                       '0022: sin sesión no se registra ni se ven datos sensibles, y las funciones internas están cerradas');

-- ---------------------------------------------------------------- persona que vive fuera de Pijao
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
create temp table _r1 as select public.rpc_registrar_persona(jsonb_build_object(
  'persona', jsonb_build_object('id', (select p1 from _v), 'primer_nombre', 'Lucía', 'primer_apellido', 'Pérez',
    'fecha_nacimiento', '1975-03-02', 'cedula', '41.555.666', 'telefono', '310 555 6677', 'vive_en_otra_ciudad', '  Bogotá ',
    'vota_en_pijao', 'si', 'puesto_votacion', 'Escuela Central', 'mesa_votacion', '007', 'simpatia', 'apoya',
    'discapacidad', 'fisica', 'victima_conflicto', 'no', 'etnia', 'ninguna', 'interes_info', true,
    'canales_preferidos', jsonb_build_array('whatsapp')),
  'consentimientos', jsonb_build_array(pg_temp.aut((select p1 from _v), 'datos_personales'),
    pg_temp.aut((select p1 from _v), 'datos_sensibles'), pg_temp.aut((select p1 from _v), 'contacto_whatsapp')))) as r;
create temp table _r1b as select public.rpc_registrar_persona(jsonb_build_object(
  'persona', jsonb_build_object('id', (select p1 from _v), 'primer_nombre', 'Lucía', 'primer_apellido', 'Pérez',
    'mayor_edad_confirmada', true, 'vive_en_otra_ciudad', 'Bogotá'),
  'consentimientos', jsonb_build_array(pg_temp.aut((select p1 from _v), 'datos_personales')))) as r;
create temp table _r2 as select public.rpc_registrar_persona(jsonb_build_object(
  'persona', jsonb_build_object('id', (select p2 from _v), 'primer_nombre', 'Lucia', 'primer_apellido', 'Perez',
    'mayor_edad_confirmada', true, 'cedula', '41555666', 'vive_en_otra_ciudad', 'Cali'),
  'consentimientos', jsonb_build_array(pg_temp.aut((select p2 from _v), 'datos_personales')))) as r;
create temp table _r3 as select public.rpc_registrar_persona(jsonb_build_object(
  'persona', jsonb_build_object('id', (select p3 from _v), 'primer_nombre', 'Jorge', 'primer_apellido', 'Lara',
    'mayor_edad_confirmada', true, 'vive_en_otra_ciudad', 'Armenia', 'discapacidad', 'visual'),
  'consentimientos', jsonb_build_array(pg_temp.aut((select p3 from _v), 'datos_personales')))) as r;
select pg_temp.debe_fallar(format('select public.rpc_registrar_persona(%L::jsonb)', jsonb_build_object(
  'persona', jsonb_build_object('id', gen_random_uuid(), 'primer_nombre', 'Sin', 'primer_apellido', 'Permiso',
    'mayor_edad_confirmada', true, 'vive_en_otra_ciudad', 'Pereira'))), 'R-15', '0022: sin autorización de datos personales no se registra');
select pg_temp.debe_fallar(format('select public.rpc_registrar_persona(%L::jsonb)', (select jsonb_build_object(
  'persona', jsonb_build_object('id', i, 'primer_nombre', 'Sin', 'primer_apellido', 'Ciudad', 'mayor_edad_confirmada', true),
  'consentimientos', jsonb_build_array(pg_temp.aut(i, 'datos_personales'))) from gen_random_uuid() i)),
  'ciudad o el municipio', '0022: hay que escribir la ciudad donde vive');
select pg_temp.debe_fallar(format('select public.rpc_registrar_persona(%L::jsonb)', (select jsonb_build_object(
  'persona', jsonb_build_object('id', i, 'primer_nombre', 'Vive', 'primer_apellido', 'Aquí', 'mayor_edad_confirmada', true,
    'vive_en_otra_ciudad', 'PIJAO'),
  'consentimientos', jsonb_build_array(pg_temp.aut(i, 'datos_personales'))) from gen_random_uuid() i)),
  'visita a su casa', '0022: quien vive en Pijao se registra en la visita a su casa');
select pg_temp.debe_fallar(format('select public.rpc_registrar_persona(%L::jsonb)', (select jsonb_build_object(
  'persona', jsonb_build_object('id', i, 'primer_nombre', 'Con', 'primer_apellido', 'Papel', 'mayor_edad_confirmada', true,
    'vive_en_otra_ciudad', 'Ibagué'),
  'consentimientos', jsonb_build_array(pg_temp.aut(i, 'datos_personales', 'papel'))) from gen_random_uuid() i)),
  'verbal o con firma', '0022: fuera de Pijao la autorización es verbal o con firma en pantalla');
select pg_temp.debe_fallar(format('select public.rpc_registrar_persona(%L::jsonb)', (select jsonb_build_object(
  'persona', jsonb_build_object('id', i, 'primer_nombre', 'Menor', 'primer_apellido', 'Edad', 'fecha_nacimiento', (current_date - 3650)::text,
    'vive_en_otra_ciudad', 'Ibagué'),
  'consentimientos', jsonb_build_array(pg_temp.aut(i, 'datos_personales'))) from gen_random_uuid() i)),
  'R-16', '0022: los menores de edad no se registran');
reset role;

select pg_temp.afirmar((select (r ->> 'ok')::boolean from _r1), '0022: se registra una persona que vive fuera de Pijao');
select pg_temp.afirmar((select vivienda_id is null and hogar_id is null and vive_en_otra_ciudad = 'Bogotá' and mesa_votacion = '7'
                               and puesto_votacion = 'Escuela Central' and cedula_ult3 = '666' and telefono_ult4 = '6677'
                               and creado_por = '00000000-0000-0000-0000-0000000000c1'
                          from public.personas where id = (select p1 from _v)),
                       '0022: queda sin casa (no sale en el mapa), con su ciudad, su puesto y sus datos cifrados');
select pg_temp.afirmar((select public._sensibles_de(sensibles_enc) = '{"discapacidad": "fisica", "victima_conflicto": "no", "etnia": "ninguna"}'::jsonb
                               and simpatia_enc is null
                          from public.personas where id = (select p1 from _v)),
                       '0022: los datos sensibles autorizados se guardan cifrados; la simpatía sin su autorización, no');
select pg_temp.afirmar((select r -> 'avisos' ? 'R-19: la simpatía no se guardó porque falta la autorización específica' from _r1),
                       '0022: se avisa que la simpatía no se guardó');
select pg_temp.afirmar((select (r ->> 'ya_estaba')::boolean from _r1b), '0022: el reintento desde la cola no duplica');
select pg_temp.afirmar((select (r ->> 'ya_registrada')::boolean from _r2) and not exists (select 1 from public.personas where id = (select p2 from _v)),
                       '0022: una cédula ya registrada no se repite (y no se dice de quién es)');
select pg_temp.afirmar((select sensibles_enc is null from public.personas where id = (select p3 from _v))
                       and (select jsonb_array_length(r -> 'avisos') = 1 from _r3),
                       '0022: datos sensibles sin su autorización no se guardan');
select pg_temp.afirmar((select count(*) = 3 from public.consentimientos where persona_id = (select p1 from _v) and vivienda_id is null),
                       '0022: las autorizaciones quedan guardadas');

-- ---------------------------------------------------------------- ver y cambiar datos sensibles
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select pg_temp.debe_fallar(format('select public.rpc_persona_sensibles(%L)', (select p1 from _v)), 'solo los ven',
                           '0022: quien registró a la persona no ve sus datos sensibles sin O-02');
select pg_temp.debe_fallar(format('select public.rpc_guardar_sensibles(%L, %L::jsonb)', (select p3 from _v),
  jsonb_build_object('sensibles', jsonb_build_object('discapacidad', 'visual'))), 'falta la autorización',
  '0022: no se cambian datos sensibles sin la autorización de la persona');
create temp table _g as select public.rpc_guardar_sensibles((select p3 from _v), jsonb_build_object(
  'sensibles', jsonb_build_object('discapacidad', 'visual', 'etnia', 'no_existe'), 'simpatia', 'indeciso',
  'consentimientos', jsonb_build_array(pg_temp.aut((select p3 from _v), 'datos_sensibles'),
                                       pg_temp.aut((select p3 from _v), 'dato_sensible_simpatia')))) as r;
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
select pg_temp.debe_fallar(format('select public.rpc_guardar_sensibles(%L, %L::jsonb)', (select p1 from _v),
  jsonb_build_object('sensibles', jsonb_build_object('discapacidad', 'ninguna'))), 'solo quien registró',
  '0022: otro colaborador no cambia los datos sensibles');
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
set role authenticated;
create temp table _s1 as select public.rpc_persona_sensibles((select p1 from _v)) as r;
create temp table _s3 as select public.rpc_persona_sensibles((select p3 from _v)) as r;
reset role;
select pg_temp.afirmar((select r ->> 'discapacidad' = 'fisica' and (r ->> 'autorizo_sensibles')::boolean and r ->> 'simpatia' is null from _s1),
                       '0022: el Administrador ve los datos sensibles');
select pg_temp.afirmar((select r ->> 'discapacidad' = 'visual' and r ->> 'etnia' is null and r ->> 'simpatia' = 'indeciso' from _s3),
                       '0022: los datos sensibles se agregan después con su autorización (y un valor fuera de la lista no entra)');
select pg_temp.afirmar((select count(*) >= 2 from public.auditoria where accion = 'ver_datos_sensibles')
                       and not exists (select 1 from public.auditoria where accion = 'guardar_datos_sensibles' and detalle::text like '%visual%'),
                       '0022: cada consulta queda en la auditoría, sin guardar el valor');

-- ---------------------------------------------------------------- una visita con datos sensibles
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
create temp table _rv as select public.rpc_registrar_visita((select jsonb_build_object(
  'dispositivo', jsonb_build_object('lat', 4.3341, 'lng', -75.7051, 'precision_m', 8),
  'vivienda', jsonb_build_object('id', viv, 'lat', 4.3341, 'lng', -75.7051, 'precision_m', 8, 'fuente_ubicacion', 'gps',
    'zona_urbana_rural', 'urbana', 'direccion', 'Calle de prueba 0022', 'tipo_vivienda', 'casa', 'estado_ocupacion', 'habitada'),
  'visita', jsonb_build_object('id', vis, 'resultado', 'conversacion_completa', 'autorizacion_verbal', true, 'no_autorizo_foto', true),
  'hogar', jsonb_build_object('id', hog, 'total_personas', 2, 'edades', jsonb_build_object('35-44', 2), 'sosten_sexo', 'mujer'),
  'personas', jsonb_build_array(
    jsonb_build_object('id', p4, 'primer_nombre', 'Rosa', 'primer_apellido', 'Uno', 'mayor_edad_confirmada', true, 'sexo', 'mujer',
      'discapacidad', 'auditiva', 'victima_conflicto', 'si'),
    jsonb_build_object('id', p5, 'primer_nombre', 'Hugo', 'primer_apellido', 'Dos', 'mayor_edad_confirmada', true, 'discapacidad', 'fisica')),
  'consentimientos', jsonb_build_array(
    jsonb_build_object('id', gen_random_uuid(), 'proposito', 'registro_vivienda', 'metodo', 'verbal', 'version_texto', ver,
      'otorgado_en', now(), 'evidencia', jsonb_build_object('verbal', true, 'hora', now())),
    pg_temp.aut(p4, 'datos_personales'), pg_temp.aut(p5, 'datos_personales'), pg_temp.aut(p4, 'datos_sensibles'))) from _v)) as r;
reset role;
select pg_temp.afirmar((select public._sensibles_de(sensibles_enc) = '{"discapacidad": "auditiva", "victima_conflicto": "si"}'::jsonb
                          from public.personas where id = (select p4 from _v))
                       and (select sensibles_enc is null from public.personas where id = (select p5 from _v)),
                       '0022: en la visita se guardan los datos sensibles solo de quien los autorizó');

-- ---------------------------------------------------------------- clasificaciones y filtro por clase
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
set role authenticated;
create temp table _ca as select public.rpc_personas_clasificaciones() as r;
create temp table _la as select public.rpc_personas_lista(jsonb_build_object('clase', 'discapacidad:fisica', 'limite', 200)) as r;
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
create temp table _cc as select public.rpc_personas_clasificaciones() as r;
create temp table _lc as select public.rpc_personas_lista(jsonb_build_object('clase', 'vive:fuera', 'limite', 200)) as r;
create temp table _lcs as select public.rpc_personas_lista(jsonb_build_object('clase', 'discapacidad:fisica')) as r;
reset role;
select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
set role authenticated;
create temp table _lb as select public.rpc_personas_lista(jsonb_build_object('clase', 'vive:fuera', 'limite', 200)) as r;
reset role;

select pg_temp.afirmar((select (r #>> '{clases,vive:fuera}')::int >= 2 and (r #>> '{clases,discapacidad:fisica}')::int >= 1
                               and (r #>> '{clases,discapacidad:auditiva}')::int >= 1 and (r ->> 'sensibles')::boolean
                          from _ca), '0022: el Administrador ve cuántas personas hay en cada clase, también las sensibles');
select pg_temp.afirmar((select (r #>> '{clases,vive:fuera}')::int >= 2 and not (r ->> 'sensibles')::boolean
                               and not exists (select 1 from jsonb_object_keys(r -> 'clases') k
                                                where k like 'discapacidad:%' or k like 'simpatia:%' or k like 'etnia:%' or k like 'victima:%')
                          from _cc), '0022: un colaborador ve las clases, pero nunca las sensibles');
select pg_temp.afirmar((select exists (select 1 from jsonb_array_elements(r -> 'filas') f where f ->> 'id' = (select p1::text from _v))
                               and not exists (select 1 from jsonb_array_elements(r -> 'filas') f where f ->> 'id' = (select p5::text from _v))
                          from _la), '0022: el Administrador filtra solo las personas con discapacidad física (y autorizada)');
select pg_temp.afirmar((select (r ->> 'total')::int = 0 from _lcs), '0022: un colaborador no puede filtrar por datos sensibles');
select pg_temp.afirmar((select exists (select 1 from jsonb_array_elements(r -> 'filas') f
                                        where f ->> 'id' = (select p1::text from _v) and f ->> 'vive_en_otra_ciudad' = 'Bogotá'
                                          and (f ->> 'fuera_de_pijao')::boolean)
                          from _lc), '0022: quien la registró filtra «Fuera de Pijao» y ve la ciudad');
select pg_temp.afirmar((select not exists (select 1 from jsonb_array_elements(r -> 'filas') f where f ->> 'id' = (select p1::text from _v))
                          from _lb), '0022: otro colaborador no encuentra por clase a quien no ve completo');

-- ---------------------------------------------------------------- borrar y unir
update public.personas set estado = 'solicito_eliminacion' where id = (select p3 from _v);
select pg_temp.afirmar((select sensibles_enc is null from public.personas where id = (select p3 from _v)),
                       '0022: si la persona pide que borren sus datos, los sensibles se borran');
select pg_temp.afirmar(position('sensibles_enc' in pg_get_functiondef('public.rpc_fusionar_personas(uuid, uuid, text)'::regprocedure)) > 0
                       and position('vive_en_otra_ciudad' in pg_get_functiondef('public.rpc_fusionar_personas(uuid, uuid, text)'::regprocedure)) > 0,
                       '0022: al unir personas repetidas se conservan los datos sensibles y la ciudad');
