-- Pijao Nos Une · 0022 · Personas que viven fuera de Pijao, datos sensibles con su autorización y clasificaciones
--
-- Decisiones del dueño (28 de noviembre de 2026):
--  · 23.1-15: los pijaenses que viven en otra ciudad y votan en Pijao SÍ se registran, sin casa en el mapa: quedan solo en
--    la base de personas (pestaña «Personas»), con su propia clasificación para filtrarlos.
--  · 23.1-9: SÍ se guardan datos sensibles: discapacidad, víctima del conflicto y pertenencia étnica. Igual que la simpatía,
--    van cifrados, solo con una autorización aparte y expresa de la persona (Ley 1581, art. 6: no está obligada a
--    responder) y solo los ven el Director, el Administrador o quien tenga O-02. Cada consulta queda en la auditoría.
--  · Una lista de clasificación de las personas por todo lo que se pregunta en la visita, para encontrarlas fácil
--    (por ejemplo, solo las personas con discapacidad).

-- ======================================================================= 1. columnas, autorización nueva y versión

alter table public.personas add column if not exists sensibles_enc bytea;

alter table public.consentimientos drop constraint if exists consentimientos_proposito_check;
alter table public.consentimientos add constraint consentimientos_proposito_check check (proposito in (
  'registro_vivienda', 'datos_personales', 'contacto_whatsapp', 'contacto_llamada', 'contacto_sms', 'contacto_correo',
  'dato_sensible_simpatia', 'datos_sensibles', 'uso_historia', 'uso_foto', 'participacion_ciudadana'));

-- La app activa lo nuevo solo cuando el servidor ya lo tiene: así una versión nueva de la app nunca envía algo que un
-- servidor sin actualizar rechazaría.
insert into public.configuracion (clave, valor, descripcion)
values ('esquema_version', '22', 'Versión de la base de datos. La app activa sus funciones nuevas solo cuando el servidor ya las tiene')
on conflict (clave) do update set valor = excluded.valor, actualizado_en = now();

-- ======================================================================= 2. datos sensibles

-- Solo valores de las listas cerradas: C-22 discapacidad, C-23 víctima del conflicto y C-24 pertenencia étnica.
create or replace function public._sensibles_limpios(p jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'discapacidad', case when p ->> 'discapacidad' in ('ninguna', 'fisica', 'visual', 'auditiva', 'sordoceguera', 'intelectual',
                                                        'psicosocial', 'multiple', 'prefiere_no_decir') then p ->> 'discapacidad' end,
    'victima_conflicto', case when p ->> 'victima_conflicto' in ('si', 'no', 'prefiere_no_decir') then p ->> 'victima_conflicto' end,
    'etnia', case when p ->> 'etnia' in ('ninguna', 'indigena', 'afrocolombiana', 'raizal', 'palenquera', 'rrom', 'prefiere_no_decir')
                  then p ->> 'etnia' end))
$$;
revoke all on function public._sensibles_limpios(jsonb) from public, anon, authenticated;

create or replace function public._sensibles_de(p_enc bytea) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return coalesce(nullif(public._dec(p_enc), '')::jsonb, '{}'::jsonb);
exception when others then
  return '{}'::jsonb;
end $$;
revoke all on function public._sensibles_de(bytea) from public, anon, authenticated;

-- ¿Tiene esta persona una autorización vigente para ese propósito?
create or replace function public._autorizo(p_persona uuid, p_proposito text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.consentimientos c
                  where c.persona_id = p_persona and c.proposito = p_proposito and c.estado = 'vigente')
$$;
revoke all on function public._autorizo(uuid, text) from public, anon, authenticated;

-- La visita guarda los datos sensibles cifrados, solo si la persona dio la autorización «datos_sensibles». Se modifica
-- la definición vigente en un punto exacto (como 0018); si no se encuentra, la migración se detiene.
do $$
declare
  d text;
  a constant text := 'simpatia_enc = case when v_consent_simp then public._enc(nullif(v_per ->> ''simpatia'', '''')) end';
begin
  d := pg_get_functiondef('public.rpc_registrar_visita(jsonb)'::regprocedure);
  if position('sensibles_enc' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception '0022: no se encontró dónde rpc_registrar_visita guarda la simpatía'; end if;
  d := replace(d, a, a || ',' || chr(10)
    || '      sensibles_enc = case when exists (select 1 from jsonb_array_elements(v_cons) as t(c)'
    || ' where c ->> ''proposito'' = ''datos_sensibles'' and c ->> ''persona_id'' = v_per ->> ''id'')'
    || ' then public._enc(nullif(public._sensibles_limpios(v_per)::text, ''{}'')) end');
  execute d;
end $$;

-- Si la persona pide que borren sus datos, los sensibles se borran de inmediato (como la simpatía).
create or replace function public._borrar_sensibles() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.estado = 'solicito_eliminacion' then new.sensibles_enc := null; end if;
  return new;
end $$;
drop trigger if exists tr_personas_borrar_sensibles on public.personas;
create trigger tr_personas_borrar_sensibles before update of estado on public.personas
  for each row execute function public._borrar_sensibles();

-- Ver los datos sensibles de una persona: el Director, el Administrador o quien tenga O-02. Queda en la auditoría.
create or replace function public.rpc_persona_sensibles(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pe public.personas; v_zona uuid; s jsonb;
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  select * into pe from public.personas where id = p_id and eliminado_en is null;
  if not found or pe.estado = 'solicito_eliminacion' then raise exception 'Persona no encontrada'; end if;
  select zona_id into v_zona from public.viviendas where id = pe.vivienda_id;
  if not public.tiene_permiso('O-02', v_zona) then
    raise exception 'Los datos sensibles solo los ven el Director, el Administrador o quien tenga el permiso O-02' using errcode = '42501';
  end if;
  s := public._sensibles_de(pe.sensibles_enc);
  perform public.fn_auditar('ver_datos_sensibles', 'persona', p_id::text, '{}'::jsonb);
  return jsonb_build_object(
    'simpatia', nullif(public._dec(pe.simpatia_enc), ''),
    'discapacidad', s ->> 'discapacidad', 'victima_conflicto', s ->> 'victima_conflicto', 'etnia', s ->> 'etnia',
    'autorizo_simpatia', public._autorizo(p_id, 'dato_sensible_simpatia'),
    'autorizo_sensibles', public._autorizo(p_id, 'datos_sensibles'));
end $$;

-- Agregar o cambiar los datos sensibles de una persona ya registrada, con la autorización de la persona (nueva o vigente).
-- p: {simpatia?, sensibles?: {discapacidad, victima_conflicto, etnia}, consentimientos?: [...]}. Lo guarda quien la
-- registró, el Director, el Administrador o quien tenga O-06.
create or replace function public.rpc_guardar_sensibles(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  c_con constant text[] := array['id','persona_id','proposito','version_texto','metodo','evidencia','otorgado_en','lat','lng'];
  pe public.personas; v_zona uuid; v_con jsonb; v_err text; v_simp text; v_s jsonb;
  v_uid uuid := auth.uid();
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  select * into pe from public.personas where id = p_id and eliminado_en is null for update;
  if not found or pe.estado = 'solicito_eliminacion' then raise exception 'Persona no encontrada'; end if;
  select zona_id into v_zona from public.viviendas where id = pe.vivienda_id;
  if not (public.es_staff() or pe.creado_por = v_uid or public.tiene_permiso('O-06', v_zona)) then
    raise exception 'Solo quien registró a la persona, el Director o quien tiene permiso de editar puede cambiar estos datos'
      using errcode = '42501';
  end if;

  for v_con in select c from jsonb_array_elements(coalesce(p -> 'consentimientos', '[]'::jsonb)) as t(c) loop
    if v_con ->> 'persona_id' is distinct from p_id::text then raise exception 'Una autorización no es de esta persona'; end if;
    if v_con ->> 'proposito' not in ('dato_sensible_simpatia', 'datos_sensibles') then raise exception 'Autorización no válida para este cambio'; end if;
    if v_con ->> 'metodo' = 'papel' then raise exception 'Aquí la autorización es verbal o con firma en pantalla'; end if;
    v_err := public._consentimiento_valido(v_con, '[]'::jsonb);
    if v_err is not null then raise exception 'A1: autorización no válida (%): %', v_con ->> 'proposito', v_err; end if;
    insert into public.consentimientos
    select * from jsonb_populate_record(null::public.consentimientos,
      public._solo_campos(v_con, c_con) || jsonb_build_object(
        'vivienda_id', pe.vivienda_id, 'hogar_id', pe.hogar_id, 'recogido_por', v_uid,
        'estado', 'vigente', 'revocado_en', null, 'revocado_motivo', null,
        'evidencia', coalesce(v_con -> 'evidencia', '{}'::jsonb),
        'texto_hash', (select encode(extensions.digest(t.contenido, 'sha256'), 'hex') from public.textos_legales t
                        where t.tipo = 'autorizacion' and t.version = v_con ->> 'version_texto' limit 1),
        'creado_en', now(), 'actualizado_en', now()))
    on conflict (id) do nothing;
  end loop;

  if p ? 'simpatia' then
    v_simp := nullif(nullif(btrim(coalesce(p ->> 'simpatia', '')), ''), 'no_registrado');
    if v_simp is not null and v_simp not in ('apoya', 'simpatiza', 'neutral', 'indeciso', 'no_apoya', 'prefiere_no_decir') then
      raise exception 'Simpatía no válida';
    end if;
    if v_simp is not null and not public._autorizo(p_id, 'dato_sensible_simpatia') then
      raise exception 'R-19: falta la autorización de la persona para registrar su simpatía';
    end if;
    update public.personas set simpatia_enc = public._enc(v_simp) where id = p_id;
  end if;
  if p ? 'sensibles' and jsonb_typeof(p -> 'sensibles') = 'object' then
    -- Solo cambia lo que viene: un valor nuevo lo reemplaza y un valor vacío lo quita; lo demás queda como estaba.
    v_s := public._sensibles_limpios(p -> 'sensibles');
    if v_s <> '{}'::jsonb and not public._autorizo(p_id, 'datos_sensibles') then
      raise exception 'Falta la autorización de la persona para registrar datos sensibles';
    end if;
    v_s := (public._sensibles_de(pe.sensibles_enc)
            - coalesce(array(select key from jsonb_each(p -> 'sensibles')
                              where jsonb_typeof(value) = 'null' or value = '""'::jsonb), '{}'::text[]))
           || v_s;
    update public.personas set sensibles_enc = case when v_s = '{}'::jsonb then null else public._enc(v_s::text) end where id = p_id;
  end if;
  -- En la auditoría solo queda qué se cambió, nunca el valor.
  perform public.fn_auditar('guardar_datos_sensibles', 'persona', p_id::text,
    jsonb_build_object('simpatia', p ? 'simpatia', 'sensibles', p ? 'sensibles'));
  return jsonb_build_object('ok', true);
end $$;

-- ======================================================================= 3. personas que viven fuera de Pijao

-- Registra a una persona sin casa en Pijao (no aparece en el mapa). p: {persona: {..., vive_en_otra_ciudad}, consentimientos}.
-- La autorización es verbal (por ejemplo, por llamada) o con firma en pantalla. Desde la cola sin señal se puede repetir
-- sin duplicar.
create or replace function public.rpc_registrar_persona(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  c_per constant text[] := array['id','primer_nombre','segundo_nombre','primer_apellido','segundo_apellido','apodo','tipo_documento',
    'fecha_nacimiento','mayor_edad_confirmada','sexo','ocupacion','telefono_es_whatsapp','canal_preferido','mejor_horario',
    'vota_en_pijao','interes_info','voluntario','anfitrion','temas_interes','cumple_mes','cumple_dia','canales_preferidos'];
  c_con constant text[] := array['id','persona_id','proposito','version_texto','metodo','evidencia','otorgado_en','lat','lng'];
  v_uid uuid := auth.uid();
  v_per jsonb := coalesce(p -> 'persona', '{}'::jsonb);
  v_cons jsonb := coalesce(p -> 'consentimientos', '[]'::jsonb);
  v_pid uuid;
  v_existe public.personas;
  v_con jsonb;
  v_err text;
  v_nac date;
  v_ced text;
  v_tel text;
  v_correo text;
  v_otro uuid;
  v_ciudad text := nullif(btrim(regexp_replace(coalesce(v_per ->> 'vive_en_otra_ciudad', ''), '\s+', ' ', 'g')), '');
  v_puesto text := nullif(btrim(coalesce(v_per ->> 'puesto_votacion', '')), '');
  v_mesa text := nullif(ltrim(regexp_replace(coalesce(v_per ->> 'mesa_votacion', ''), '\D', '', 'g'), '0'), '');
  v_avisos text[] := '{}';
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  begin
    v_pid := (v_per ->> 'id')::uuid;
  exception when others then
    raise exception 'Falta el identificador de la persona';
  end;
  if v_pid is null then raise exception 'Falta el identificador de la persona'; end if;

  -- Reintento desde la cola: si ya quedó guardada por esta cuenta, no se repite.
  select * into v_existe from public.personas where id = v_pid;
  if found then
    if v_existe.creado_por = v_uid then return jsonb_build_object('ok', true, 'id', v_pid, 'ya_estaba', true); end if;
    raise exception 'Ese registro ya existe';
  end if;

  if nullif(btrim(coalesce(v_per ->> 'primer_nombre', '')), '') is null or nullif(btrim(coalesce(v_per ->> 'primer_apellido', '')), '') is null then
    raise exception 'Escriba el primer nombre y el primer apellido';
  end if;
  if v_ciudad is null then raise exception 'Escriba la ciudad o el municipio donde vive'; end if;
  if length(v_ciudad) > 80 then raise exception 'El nombre de la ciudad es muy largo (máximo 80 caracteres)'; end if;
  if public._norm(v_ciudad) = 'pijao' then raise exception 'Si vive en Pijao, regístrela en la visita a su casa'; end if;
  if v_puesto is not null and length(v_puesto) > 120 then raise exception 'El nombre del puesto es muy largo (máximo 120 caracteres)'; end if;
  if v_mesa is not null and length(v_mesa) > 3 then raise exception 'La mesa es un número de 1 a 999'; end if;

  for v_con in select c from jsonb_array_elements(v_cons) as t(c) loop
    if v_con ->> 'persona_id' is distinct from v_pid::text then raise exception 'Una autorización no es de esta persona'; end if;
    if v_con ->> 'metodo' = 'papel' then raise exception 'Aquí la autorización es verbal o con firma en pantalla'; end if;
    v_err := public._consentimiento_valido(v_con, '[]'::jsonb);
    if v_err is not null then
      raise exception 'A1: autorización no válida (%): %', coalesce(v_con ->> 'proposito', '?'), v_err;
    end if;
  end loop;
  if not exists (select 1 from jsonb_array_elements(v_cons) as t(c) where c ->> 'proposito' = 'datos_personales') then
    raise exception 'R-15: falta la autorización de datos personales';
  end if;

  begin
    v_nac := nullif(v_per ->> 'fecha_nacimiento', '')::date;
  exception when others then
    raise exception 'La fecha de nacimiento no es válida';
  end;
  if v_nac is not null then
    if date_part('year', age(current_date, v_nac)) < 18 then raise exception 'R-16: solo se registran personas mayores de 18 años'; end if;
    if date_part('year', age(current_date, v_nac)) > 110 then raise exception 'La fecha de nacimiento no es válida'; end if;
  elsif not coalesce((v_per ->> 'mayor_edad_confirmada')::boolean, false) then
    raise exception 'R-16: confirme que la persona es mayor de 18 años';
  end if;

  v_ced := nullif(regexp_replace(coalesce(v_per ->> 'cedula', ''), '\D', '', 'g'), '');
  if v_ced is not null and v_ced !~ '^\d{6,10}$' then raise exception 'R-17: la cédula debe tener entre 6 y 10 dígitos'; end if;
  if v_ced is not null then
    select id into v_otro from public.personas where cedula_hash = public._hash(v_ced) and eliminado_en is null limit 1;
    if v_otro is not null then
      -- M1: no se revela quién es; solo que ya está registrada, y queda en la auditoría.
      perform public.fn_auditar('persona_ya_registrada', 'persona', v_otro::text, jsonb_build_object('intento', v_pid));
      return jsonb_build_object('ok', false, 'id', v_pid, 'ya_registrada', true);
    end if;
  end if;

  insert into public.personas
  select * from jsonb_populate_record(null::public.personas,
    public._solo_campos(v_per, c_per) || jsonb_build_object(
      'id', v_pid, 'hogar_id', null, 'vivienda_id', null, 'estado', 'activa', 'vive_en_otra_ciudad', v_ciudad,
      'anios_en_pijao', null, 'puesto_votacion', v_puesto, 'mesa_votacion', v_mesa,
      'tipo_documento', case when v_per ->> 'tipo_documento' in ('CC', 'CE') then v_per ->> 'tipo_documento' else 'CC' end,
      'mayor_edad_confirmada', coalesce((v_per ->> 'mayor_edad_confirmada')::boolean, v_nac is not null),
      'creado_por', v_uid, 'creado_en', now(), 'actualizado_en', now()));

  -- Las autorizaciones primero: los datos sensibles se guardan solo si la persona los autorizó.
  for v_con in select c from jsonb_array_elements(v_cons) as t(c) loop
    insert into public.consentimientos
    select * from jsonb_populate_record(null::public.consentimientos,
      public._solo_campos(v_con, c_con) || jsonb_build_object(
        'vivienda_id', null, 'hogar_id', null, 'recogido_por', v_uid,
        'estado', 'vigente', 'revocado_en', null, 'revocado_motivo', null,
        'evidencia', coalesce(v_con -> 'evidencia', '{}'::jsonb),
        'texto_hash', (select encode(extensions.digest(t.contenido, 'sha256'), 'hex') from public.textos_legales t
                        where t.tipo = 'autorizacion' and t.version = v_con ->> 'version_texto' limit 1),
        'creado_en', now(), 'actualizado_en', now()))
    on conflict (id) do nothing;
  end loop;

  v_tel := nullif(regexp_replace(coalesce(v_per ->> 'telefono', ''), '\D', '', 'g'), '');
  v_correo := nullif(btrim(coalesce(v_per ->> 'correo', '')), '');
  if nullif(nullif(v_per ->> 'simpatia', ''), 'no_registrado') is not null and not public._autorizo(v_pid, 'dato_sensible_simpatia') then
    v_avisos := v_avisos || 'R-19: la simpatía no se guardó porque falta la autorización específica'::text;
  end if;
  if public._sensibles_limpios(v_per) <> '{}'::jsonb and not public._autorizo(v_pid, 'datos_sensibles') then
    v_avisos := v_avisos || 'Los datos sensibles no se guardaron porque falta la autorización específica'::text;
  end if;
  update public.personas set
    cedula_enc = public._enc(v_ced),
    cedula_hash = public._hash(v_ced),
    cedula_ult3 = case when v_ced is not null then right(v_ced, 3) end,
    telefono_enc = public._enc(v_tel),
    telefono_ult4 = case when v_tel is not null then right(v_tel, 4) end,
    telefono2_enc = public._enc(nullif(regexp_replace(coalesce(v_per ->> 'telefono2', ''), '\D', '', 'g'), '')),
    correo_enc = public._enc(v_correo),
    correo_parcial = case when v_correo is not null and position('@' in v_correo) > 1 then
      left(split_part(v_correo, '@', 1), 1) || '•••@' || left(split_part(v_correo, '@', 2), 1) || '•••.' ||
      regexp_replace(split_part(v_correo, '@', 2), '^.*\.', '') end,
    simpatia_enc = case when public._autorizo(v_pid, 'dato_sensible_simpatia')
                        then public._enc(nullif(nullif(v_per ->> 'simpatia', ''), 'no_registrado')) end,
    sensibles_enc = case when public._autorizo(v_pid, 'datos_sensibles')
                         then public._enc(nullif(public._sensibles_limpios(v_per)::text, '{}')) end
  where id = v_pid;

  perform public.fn_auditar('registrar_persona_fuera', 'persona', v_pid::text, jsonb_build_object('ciudad', v_ciudad));
  return jsonb_build_object('ok', true, 'id', v_pid, 'avisos', to_jsonb(v_avisos));
end $$;

-- ======================================================================= 4. clasificaciones

create or replace function public._rango_edad(d date) returns text
language sql stable set search_path = public, pg_temp as $$
  select case when d is null then 'sin_dato'
              when date_part('year', age(current_date, d)) < 25 then '18-24'
              when date_part('year', age(current_date, d)) < 35 then '25-34'
              when date_part('year', age(current_date, d)) < 45 then '35-44'
              when date_part('year', age(current_date, d)) < 55 then '45-54'
              when date_part('year', age(current_date, d)) < 65 then '55-64'
              else '65+' end
$$;

-- Clases de una persona como «campo:valor» (por ejemplo «sexo:mujer», «vive:fuera», «tema:salud»). Las sensibles
-- (simpatía, discapacidad, víctima y etnia) solo si p_sens. La app arma la misma lista sin señal (core/clasificaciones.ts).
create or replace function public._clases_persona(p_id uuid, p_sens boolean) returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  select array_remove(array[
      'vive:' || case when pe.vivienda_id is null or nullif(btrim(pe.vive_en_otra_ciudad), '') is not null then 'fuera'
                      when vi.zona_urbana_rural in ('urbana', 'rural') then vi.zona_urbana_rural else 'sin_dato' end,
      'vota:' || coalesce(pe.vota_en_pijao, 'sin_dato'),
      'puesto:' || case when nullif(btrim(pe.puesto_votacion), '') is not null then 'con_puesto' else 'sin_puesto' end,
      'sexo:' || coalesce(pe.sexo, 'sin_dato'),
      'edad:' || public._rango_edad(pe.fecha_nacimiento),
      'ocupacion:' || coalesce(nullif(pe.ocupacion, ''), 'sin_dato'),
      'anios:' || case when pe.vivienda_id is null then 'fuera' else coalesce(pe.anios_en_pijao, 'sin_dato') end,
      'voluntario:' || coalesce(pe.voluntario, 'sin_dato'),
      'anfitrion:' || case when pe.anfitrion then 'si' else 'no' end,
      'interes:' || case when pe.interes_info then 'si' else 'no' end,
      'contacto:' || case when exists (select 1 from public.consentimientos c where c.persona_id = pe.id and c.estado = 'vigente'
                                          and c.proposito like 'contacto\_%') then 'si' else 'no' end,
      'sosten:' || case when exists (select 1 from public.hogares h where h.sosten_persona_id = pe.id) then 'si' else 'no' end,
      'estado:' || pe.estado,
      case when p_sens then 'simpatia:' || coalesce(nullif(public._dec(pe.simpatia_enc), ''), 'no_registrado') end,
      case when p_sens then 'discapacidad:' || coalesce(z.s ->> 'discapacidad', 'sin_dato') end,
      case when p_sens then 'victima:' || coalesce(z.s ->> 'victima_conflicto', 'sin_dato') end,
      case when p_sens then 'etnia:' || coalesce(z.s ->> 'etnia', 'sin_dato') end
    ]::text[], null)
    || coalesce((select array_agg(distinct 'canal:' || x) from unnest(pe.canales_preferidos) x where x <> 'ninguno'), '{}'::text[])
    || coalesce((select array_agg(distinct 'tema:' || x) from unnest(pe.temas_interes) x), '{}'::text[])
  from public.personas pe
  left join public.viviendas vi on vi.id = pe.vivienda_id
  left join lateral (select case when p_sens then public._sensibles_de(pe.sensibles_enc) end as s) z on true
  where pe.id = p_id
$$;
revoke all on function public._clases_persona(uuid, boolean) from public, anon, authenticated;

-- Cuántas personas hay en cada clase, de las que quien consulta ve completas. Las sensibles, solo con O-02.
create or replace function public.rpc_personas_clasificaciones() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  with vis as materialized (
    select pe.id, public.tiene_permiso('O-02', vi.zona_id) as sens
      from public.personas pe left join public.viviendas vi on vi.id = pe.vivienda_id
     where pe.eliminado_en is null and pe.estado <> 'solicito_eliminacion' and public._ve_completa(pe.creado_por, vi.zona_id)
  ), clases as (
    select unnest(public._clases_persona(vis.id, vis.sens)) as c from vis
  )
  select jsonb_build_object(
    'total', (select count(*) from vis),
    'sensibles', coalesce((select bool_or(sens) from vis), public.es_staff()),
    'clases', coalesce((select jsonb_object_agg(x.c, x.n) from (select c, count(*) as n from clases group by c) x), '{}'::jsonb))
  into v;
  return v;
end $$;

-- ======================================================================= 5. lista de personas: dónde vive y clases

-- Igual que 0021, más la ciudad de quien vive fuera de Pijao y sus canales.
create or replace function public._persona_fila(p_id uuid, p_completo boolean) returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  select case when p_completo then jsonb_build_object(
      'id', pe.id, 'vivienda_id', pe.vivienda_id, 'completo', true, 'propia', pe.creado_por = auth.uid(),
      'nombre', trim(concat_ws(' ', pe.primer_nombre, pe.segundo_nombre, pe.primer_apellido, pe.segundo_apellido)),
      'apodo', pe.apodo, 'tipo_documento', pe.tipo_documento, 'cedula', public._dec(pe.cedula_enc),
      'telefono', public._dec(pe.telefono_enc), 'telefono_es_whatsapp', pe.telefono_es_whatsapp,
      'telefono2', public._dec(pe.telefono2_enc), 'correo', public._dec(pe.correo_enc),
      'fecha_nacimiento', pe.fecha_nacimiento,
      'edad', case when pe.fecha_nacimiento is not null then date_part('year', age(current_date, pe.fecha_nacimiento))::int end,
      'sexo', pe.sexo, 'ocupacion', pe.ocupacion, 'canal_preferido', pe.canal_preferido, 'canales_preferidos', pe.canales_preferidos,
      'mejor_horario', pe.mejor_horario,
      'direccion', vi.direccion, 'complemento', vi.complemento, 'nombre_finca', vi.nombre_finca,
      'barrio_vereda', vi.barrio_vereda, 'zona_urbana_rural', vi.zona_urbana_rural, 'zona', z.nombre,
      'predio', vi.referencia, 'lat', vi.lat, 'lng', vi.lng,
      'vive_en_otra_ciudad', nullif(btrim(pe.vive_en_otra_ciudad), ''),
      'fuera_de_pijao', pe.vivienda_id is null or nullif(btrim(pe.vive_en_otra_ciudad), '') is not null,
      'vota_en_pijao', pe.vota_en_pijao, 'puesto_votacion', pe.puesto_votacion, 'mesa_votacion', pe.mesa_votacion,
      'anios_en_pijao', pe.anios_en_pijao, 'voluntario', pe.voluntario, 'interes_info', pe.interes_info, 'anfitrion', pe.anfitrion,
      'temas_interes', pe.temas_interes, 'estado', pe.estado,
      'contacto_autorizado', exists (select 1 from public.consentimientos c
                                      where c.persona_id = pe.id and c.estado = 'vigente' and c.proposito like 'contacto\_%'),
      'registrado_por', pf.nombre_completo, 'creado_en', pe.creado_en,
      'ultima_visita', (select max(v.fecha) from public.visitas v where v.vivienda_id = pe.vivienda_id and v.eliminado_en is null))
    else jsonb_build_object(
      'id', pe.id, 'completo', false, 'propia', false,
      'nombre', trim(concat_ws(' ', pe.primer_nombre, pe.primer_apellido)), 'barrio_vereda', vi.barrio_vereda,
      'zona_urbana_rural', vi.zona_urbana_rural,
      'fuera_de_pijao', pe.vivienda_id is null or nullif(btrim(pe.vive_en_otra_ciudad), '') is not null) end
  from public.personas pe
  left join public.viviendas vi on vi.id = pe.vivienda_id
  left join public.zonas z on z.id = vi.zona_id
  left join public.perfiles pf on pf.id = pe.creado_por
  where pe.id = p_id
$$;
revoke all on function public._persona_fila(uuid, boolean) from public, anon, authenticated;

-- Igual que 0021, más el filtro «clase» («campo:valor», ver _clases_persona). Como los demás filtros de datos completos,
-- solo encuentra a quien uno ve completo; las clases sensibles, solo con O-02.
create or replace function public.rpc_personas_lista(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean;
  v_texto text := nullif(btrim(coalesce(p ->> 'texto', '')), '');
  v_clase text := nullif(btrim(coalesce(p ->> 'clase', '')), '');
  v_norm text;
  v_hash text;
  v_limite int := least(greatest(coalesce(nullif(p ->> 'limite', '')::int, 50), 1), 200);
  v_desde int := greatest(coalesce(nullif(p ->> 'desde', '')::int, 0), 0);
  v_total int;
  v_filas jsonb;
  v_completas int;
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  v_staff := public.es_staff();
  if v_texto is not null and regexp_replace(v_texto, '[\s.]', '', 'g') ~ '^\d{6,10}$' then
    v_hash := public._hash(regexp_replace(v_texto, '\D', '', 'g'));
  end if;
  v_norm := public._norm(v_texto);

  with base as materialized (
    select pe.id, pe.primer_nombre, pe.segundo_nombre, pe.primer_apellido, pe.segundo_apellido, pe.apodo, pe.cedula_hash,
           pe.puesto_votacion, pe.mesa_votacion, pe.vota_en_pijao, pe.estado, pe.creado_por,
           vi.barrio_vereda, vi.referencia, vi.zona_id,
           public._ve_completa(pe.creado_por, vi.zona_id) as completo
      from public.personas pe
      left join public.viviendas vi on vi.id = pe.vivienda_id
     where pe.eliminado_en is null and pe.estado <> 'solicito_eliminacion'
  ), filtrada as (
    select b.*,
           row_number() over (order by public._norm(concat_ws(' ', b.primer_nombre, b.primer_apellido)), b.id)::int as rn,
           count(*) over ()::int as total
      from base b
     where (v_texto is null
            or (v_hash is not null and b.completo and b.cedula_hash = v_hash)
            or (v_hash is null and public._norm(case when b.completo
                  then concat_ws(' ', b.primer_nombre, b.segundo_nombre, b.primer_apellido, b.segundo_apellido, b.apodo)
                  else concat_ws(' ', b.primer_nombre, b.primer_apellido) end) like '%' || v_norm || '%'))
       and (nullif(p ->> 'vereda', '') is null or public._norm(b.barrio_vereda) like '%' || public._norm(p ->> 'vereda') || '%')
       and (nullif(p ->> 'zona', '') is null or b.zona_id = (p ->> 'zona')::uuid)
       and (nullif(p ->> 'puesto', '') is null or (b.completo and public._norm(b.puesto_votacion) = public._norm(p ->> 'puesto')))
       and (nullif(p ->> 'mesa', '') is null or (b.completo and b.mesa_votacion = btrim(p ->> 'mesa')))
       and (not coalesce((p ->> 'sin_puesto')::boolean, false) or (b.completo and nullif(btrim(b.puesto_votacion), '') is null))
       and (nullif(p ->> 'vota', '') is null or (b.completo and
            case when p ->> 'vota' = 'sin_dato' then b.vota_en_pijao is null else b.vota_en_pijao = p ->> 'vota' end))
       and (nullif(p ->> 'predio', '') is null or (b.completo and b.referencia ilike '%' || btrim(p ->> 'predio') || '%'))
       and (nullif(p ->> 'estado', '') is null or b.estado = p ->> 'estado')
       and (not coalesce((p ->> 'mias')::boolean, false) or b.creado_por = v_uid)
       and (nullif(p ->> 'registro_por', '') is null or (v_staff and b.creado_por = (p ->> 'registro_por')::uuid))
       and (nullif(p ->> 'id', '') is null or b.id = (p ->> 'id')::uuid)
       and (v_clase is null or (b.completo and v_clase = any (public._clases_persona(b.id, public.tiene_permiso('O-02', b.zona_id)))))
  )
  , pagina as (
    select f.id, f.completo, f.rn from filtrada f where f.rn > v_desde and f.rn <= v_desde + v_limite
  )
  select (select coalesce(max(f.total), 0) from filtrada f),
         (select coalesce(jsonb_agg(public._persona_fila(g.id, g.completo) order by g.rn), '[]'::jsonb) from pagina g),
         (select count(*) from pagina g where g.completo)
    into v_total, v_filas, v_completas;

  if v_completas > 0 then
    perform public.fn_auditar('ver_lista_personas', 'persona', null,
      jsonb_build_object('filtros', p - 'limite' - 'desde', 'desde', v_desde, 'filas', jsonb_array_length(v_filas),
                         'con_datos_completos', v_completas));
  end if;
  return jsonb_build_object('total', v_total, 'desde', v_desde, 'limite', v_limite, 'filas', v_filas);
end $$;

-- ======================================================================= 6. unir personas repetidas: no perder nada nuevo

do $$
declare
  d text;
  a constant text := 'simpatia_enc = coalesce(c.simpatia_enc, a.simpatia_enc),';
begin
  d := pg_get_functiondef('public.rpc_fusionar_personas(uuid, uuid, text)'::regprocedure);
  if position('sensibles_enc' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception '0022: no se encontró la simpatía en rpc_fusionar_personas'; end if;
  d := replace(d, a, a || chr(10)
    || '    sensibles_enc = coalesce(c.sensibles_enc, a.sensibles_enc),' || chr(10)
    || '    vive_en_otra_ciudad = coalesce(nullif(c.vive_en_otra_ciudad, ''''), a.vive_en_otra_ciudad),' || chr(10)
    || '    anios_en_pijao = coalesce(c.anios_en_pijao, a.anios_en_pijao),' || chr(10)
    || '    cumple_mes = coalesce(c.cumple_mes, a.cumple_mes),' || chr(10)
    || '    cumple_dia = coalesce(c.cumple_dia, a.cumple_dia),');
  execute d;
end $$;

-- ======================================================================= 7. permisos de las funciones nuevas

revoke all on function public.rpc_persona_sensibles(uuid), public.rpc_guardar_sensibles(uuid, jsonb),
  public.rpc_registrar_persona(jsonb), public.rpc_personas_clasificaciones(), public._rango_edad(date)
  from public, anon;
grant execute on function public.rpc_persona_sensibles(uuid), public.rpc_guardar_sensibles(uuid, jsonb),
  public.rpc_registrar_persona(jsonb), public.rpc_personas_clasificaciones()
  to authenticated;
revoke all on function public._borrar_sensibles() from public, anon, authenticated;
