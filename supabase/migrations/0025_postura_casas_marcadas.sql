-- Pijao Nos Une · 0025 · Postura de cada casa, casas solo marcadas y arreglo de la entrada de cuentas nuevas
-- (pedido del dueño, 3 de diciembre de 2026)
--
-- 1. Arreglo: una cuenta recién invitada (estado «aprobado», todavía en los acuerdos y el curso) o que espera aprobación
--    («pendiente») recibía en la señal del teléfono la orden de borrar los datos y cerrar la sesión: al aceptar los
--    acuerdos la app la devolvía a «Entrar». Ahora el borrado solo se ordena para un teléfono reportado como perdido o
--    cerrado, una cuenta dada de baja o una suspendida a mano (como dice 17.2). La suspensión automática sigue sin borrar.
-- 2. Postura de la casa frente a la campaña, para los 4 colores del mapa: «apoya» (verde), «duda» (amarillo) y
--    «otro_candidato» (rojo con candado). La anota quien hace la visita cuando hubo conversación; la casa guarda la de la
--    visita más reciente. Sin visita con conversación, la casa queda gris («falta visitarla»). Es dato de opinión
--    política: lo revisa el abogado (docs/Pendientes-del-Equipo.md).
-- 3. Casas solo marcadas (rpc_registrar_reconocimiento, ya existía desde 0011): quien las visita después completa los
--    datos de la casa que faltan (dirección, tipo, ocupación…). Solo se llenan los campos vacíos; nunca se reemplaza lo
--    que ya estaba.
-- 4. Cifras: la postura de las casas como clase de vivienda («vpostura:…»), con su lista al tocarla.
-- 5. Las alertas de terreno dicen de quién son, para que la app no le avise a una persona de su propia jornada.

-- ------------------------------------------------------------------ 1. señal del teléfono (rpc_latido)
create or replace function public.rpc_latido(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ident text := nullif(p ->> 'identificador', ''); v_d public.dispositivos; v_activos int; v_estado text; v_auto_en timestamptz;
begin
  if auth.uid() is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  if v_ident is null then raise exception 'Falta el identificador del dispositivo'; end if;
  select * into v_d from public.dispositivos where usuario_id = auth.uid() and identificador = v_ident;
  if not found then
    select count(*) into v_activos from public.dispositivos where usuario_id = auth.uid() and activo;
    if v_activos >= public.cfg_num('max_dispositivos', 2) and not public.es_staff() then
      return jsonb_build_object('ok', false, 'motivo', 'limite_dispositivos',
        'mensaje', 'Ya tiene el máximo de teléfonos permitidos. Pida al Administrador cerrar uno de ellos.');
    end if;
    insert into public.dispositivos (usuario_id, identificador, modelo, plataforma, version_app)
    values (auth.uid(), v_ident, p ->> 'modelo', p ->> 'plataforma', p ->> 'version_app') returning * into v_d;
    perform public.fn_auditar('dispositivo_nuevo', 'sesion', v_d.id::text, jsonb_build_object('modelo', p ->> 'modelo'));
    if v_activos > 0 then
      insert into public.avisos_cuenta (usuario_id, tipo, mensaje, datos)
      values (auth.uid(), 'dispositivo_nuevo',
              format('Se entró a su cuenta desde un teléfono nuevo (%s) el %s. Si no fue usted, toque «No fui yo» para cerrarlo y cambie su contraseña.',
                     coalesce(nullif(left(p ->> 'modelo', 60), ''), 'modelo desconocido'), public._fecha_co()),
              jsonb_build_object('dispositivo_id', v_d.id, 'modelo', left(p ->> 'modelo', 60)));
    end if;
  end if;
  update public.dispositivos set
    ultimo_acceso = now(), version_app = coalesce(p ->> 'version_app', version_app), modelo = coalesce(p ->> 'modelo', modelo),
    cola_pendiente = nullif(p ->> 'cola_pendiente', '')::int,
    ultima_sincronizacion = nullif(p ->> 'ultima_sincronizacion', '')::timestamptz,
    espacio_libre_mb = nullif(p ->> 'espacio_libre_mb', '')::int,
    bateria_pct = nullif(p ->> 'bateria_pct', '')::int
   where id = v_d.id;
  update public.perfiles set ultimo_acceso = now() where id = auth.uid() and estado = 'activo';
  select estado, suspendido_auto_en into v_estado, v_auto_en from public.perfiles where id = auth.uid();
  -- 0025: «aprobado» (acuerdos y curso) y «pendiente» (espera al Director) NO borran: la persona está entrando.
  return jsonb_build_object('ok', true, 'activo', v_d.activo, 'dispositivo_id', v_d.id,
    'borrar_datos', v_d.orden_borrado or not v_d.activo or v_estado is null or v_estado = 'baja'
                    or (v_estado = 'suspendido' and v_auto_en is null),
    'version_minima', (select valor #>> '{}' from public.configuracion where clave = 'version_minima_app'));
end $$;

-- ------------------------------------------------------------------ 2. postura de la casa
alter table public.visitas add column if not exists postura text;
alter table public.viviendas add column if not exists postura text, add column if not exists postura_en timestamptz;
alter table public.visitas drop constraint if exists visitas_postura_valida;
alter table public.visitas add constraint visitas_postura_valida check (postura in ('apoya', 'duda', 'otro_candidato'));
alter table public.viviendas drop constraint if exists viviendas_postura_valida;
alter table public.viviendas add constraint viviendas_postura_valida check (postura in ('apoya', 'duda', 'otro_candidato'));

-- Un valor que no se conoce se descarta (la visita se guarda igual, sin postura) en lugar de rechazar todo el registro.
create or replace function public._postura_limpia() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.postura is not null and new.postura not in ('apoya', 'duda', 'otro_candidato') then new.postura := null; end if;
  return new;
end $$;
drop trigger if exists tr_visitas_postura_limpia on public.visitas;
create trigger tr_visitas_postura_limpia before insert or update of postura on public.visitas
  for each row execute function public._postura_limpia();

-- La casa toma la postura de su visita más reciente que la trae (una visita vieja que llega tarde no la cambia).
create or replace function public._postura_a_vivienda() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.postura is null or new.eliminado_en is not null then return new; end if;
  update public.viviendas set postura = new.postura, postura_en = new.fecha
   where id = new.vivienda_id and (postura_en is null or postura_en <= new.fecha);
  return new;
end $$;
revoke all on function public._postura_a_vivienda() from public, anon, authenticated;
drop trigger if exists tr_visitas_postura_vivienda on public.visitas;
create trigger tr_visitas_postura_vivienda after insert or update of postura on public.visitas
  for each row execute function public._postura_a_vivienda();

-- ------------------------------------------------------------------ 3. completar una casa solo marcada
create or replace function public._completar_vivienda(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t constant text[] := array['zona_urbana_rural', 'barrio_vereda', 'direccion', 'complemento', 'nombre_finca', 'indicaciones',
    'referencia', 'tipo_vivienda', 'estado_ocupacion', 'tenencia', 'via_acceso', 'actividad_economica'];
  c text; v_sets text[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'object' then return; end if;
  foreach c in array t loop
    if nullif(btrim(coalesce(p ->> c, '')), '') is not null then
      v_sets := v_sets || format('%1$I = coalesce(nullif(btrim(%1$I), ''''), %2$L)', c, left(btrim(p ->> c), 300));
    end if;
  end loop;
  foreach c in array array['servicios', 'riesgos'] loop
    if jsonb_typeof(p -> c) = 'array' and jsonb_array_length(p -> c) > 0 then
      v_sets := v_sets || format('%1$I = case when cardinality(coalesce(%1$I, ''{}''::text[])) = 0 then %2$L::text[] else %1$I end',
        c, (select array_agg(left(x, 60)) from jsonb_array_elements_text(p -> c) x));
    end if;
  end loop;
  if cardinality(v_sets) > 0 then
    execute format('update public.viviendas set %s where id = $1', array_to_string(v_sets, ', ')) using p_id;
  end if;
end $$;
revoke all on function public._completar_vivienda(uuid, jsonb) from public, anon, authenticated;

-- rpc_registrar_visita: se modifica la definición vigente en dos puntos exactos (como 0018 y 0022); si alguno no se
-- encuentra, la migración se detiene. (a) la visita acepta «postura»; (b) a una casa que ya existía se le completan los
-- datos que traiga la visita.
do $$
declare
  d text;
  a constant text := '''motivo_manual'',''no_autorizo_foto'',''dispositivo_precision_m''];';
  b constant text := 'update public.viviendas set estado = public.estado_por_resultado(v_resultado), calidad = v_calidad where id = v_vid;';
begin
  d := pg_get_functiondef('public.rpc_registrar_visita(jsonb)'::regprocedure);
  if position('_completar_vivienda' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception '0025: no se encontró la lista de campos de la visita en rpc_registrar_visita'; end if;
  if position(b in d) = 0 then raise exception '0025: no se encontró dónde rpc_registrar_visita actualiza una vivienda existente'; end if;
  d := replace(d, a, '''motivo_manual'',''no_autorizo_foto'',''dispositivo_precision_m'',''postura''];');
  d := replace(d, b, b || chr(10) || '    perform public._completar_vivienda(v_vid, v_viv);   -- 0025: casa solo marcada');
  execute d;
end $$;

-- ------------------------------------------------------------------ 4. Cifras: postura como clase de vivienda
do $$
declare
  d text;
  a constant text := '''vestado:'' || coalesce(vi.estado, ''por_visitar''),';
begin
  d := pg_get_functiondef('public._clases_vivienda(uuid)'::regprocedure);
  if position('vpostura' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception '0025: no se encontró dónde _clases_vivienda arma el estado'; end if;
  d := replace(d, a, a || chr(10) || '      ''vpostura:'' || coalesce(vi.postura, ''sin_dato''),');
  execute d;
end $$;

-- ------------------------------------------------------------------ 5. alertas de terreno: de quién es cada una
-- La app no debe avisarle a una persona de su propia jornada (el 2 de diciembre el Administrador recibió muchas veces la
-- alerta «de noche» de una jornada de prueba que él mismo abrió). Igual que en 0024, más «usuario_id».
create or replace function public.rpc_alertas_terreno() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.es_staff() then raise exception 'Solo el Director o el Administrador' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'creada_en', a.creada_en, 'atendida_en', a.atendida_en,
      'jornada_id', a.jornada_id, 'jornada_abierta', j.fin is null, 'usuario_id', a.usuario_id, 'nombre', pf.nombre_completo, 'celular', pf.celular,
      'emergencia', pf.contacto_emergencia_nombre, 'emergencia_celular', pf.contacto_emergencia_celular,
      'fin_previsto', j.fin_previsto, 'en_pareja', j.en_pareja, 'ultima_senal', public._ultima_senal(j.id),
      'lat', u.lat, 'lng', u.lng, 'visto_en', u.tomada_en)
      order by a.atendida_en is not null, a.creada_en desc)
      from public.alertas_terreno a join public.jornadas j on j.id = a.jornada_id
      left join public.perfiles pf on pf.id = a.usuario_id
      left join lateral (select x.lat, x.lng, x.tomada_en from public.ubicaciones_jornada x where x.jornada_id = j.id
                          order by x.tomada_en desc limit 1) u on true
     where a.atendida_en is null or a.creada_en > now() - interval '7 days'), '[]'::jsonb);
end $$;
revoke all on function public.rpc_alertas_terreno() from public, anon;
grant execute on function public.rpc_alertas_terreno() to authenticated;

update public.configuracion set valor = '25', actualizado_en = now() where clave = 'esquema_version';
