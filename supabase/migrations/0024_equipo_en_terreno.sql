-- Pijao Nos Une · 0024 · Mapa del equipo en terreno y alertas de seguridad (pedido del dueño, 29 de noviembre de 2026)
--
-- 1. Mapa del equipo: el Director y el Administrador ven en el mapa (app y panel) dónde está cada persona que tiene la
--    jornada abierta: su última ubicación, hace cuánto se vio, si va en pareja, cuántas visitas lleva y su recorrido del
--    día. «Por el momento» nadie más la ve (decisión del dueño): las lecturas directas de las tablas quedan también solo
--    para la dirección (antes las abría el permiso O-21; se podrá volver a abrir cuando el dueño lo decida).
-- 2. Alertas de terreno: el servidor revisa cada 5 minutos las jornadas abiertas y avisa a la dirección cuando alguien
--    no cerró la jornada después de su hora de regreso, lleva más de 2 h 15 min sin dar señales (ni «Todo bien» ni
--    ubicación) o sigue en terreno de noche. Funciona aunque el teléfono del colaborador esté apagado o sin señal.
-- La ubicación sigue siendo SOLO durante la jornada (R-31) y se borra a los 7 días (_purgar_ubicaciones).

alter table public.jornadas
  add column if not exists fin_previsto timestamptz,
  add column if not exists en_pareja boolean,
  add column if not exists companero text,
  add column if not exists ultimo_bienestar timestamptz;
create index if not exists ix_jornadas_abiertas on public.jornadas (inicio desc) where fin is null;
create index if not exists ix_ubic_jornada on public.ubicaciones_jornada (jornada_id, tomada_en desc);

-- «Por el momento» solo la dirección (y cada quien lo suyo).
drop policy if exists sel_jornadas on public.jornadas;
create policy sel_jornadas on public.jornadas for select to authenticated
  using (usuario_id = auth.uid() or public.es_staff());
drop policy if exists sel_ubicaciones on public.ubicaciones_jornada;
create policy sel_ubicaciones on public.ubicaciones_jornada for select to authenticated
  using (usuario_id = auth.uid() or public.es_staff());

create table if not exists public.alertas_terreno (
  id uuid primary key default gen_random_uuid(),
  jornada_id uuid not null references public.jornadas(id) on delete cascade,
  usuario_id uuid not null,
  tipo text not null check (tipo in ('no_regreso', 'sin_senales', 'nocturna')),
  detalle jsonb not null default '{}'::jsonb,
  creada_en timestamptz not null default now(),
  atendida_en timestamptz,
  atendida_por uuid
);
create index if not exists ix_alertas_terreno on public.alertas_terreno (jornada_id, tipo, creada_en desc);
alter table public.alertas_terreno enable row level security;
revoke all on public.alertas_terreno from public, anon, authenticated;   -- solo por las funciones de abajo

-- Iniciar la jornada con la hora prevista de regreso y si va en pareja. Si se inició sin señal, llega con la hora real
-- de inicio (hasta 16 horas atrás) para que las alertas no se corran.
create or replace function public.rpc_jornada_iniciar_v2(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_ini timestamptz := now(); v_fin timestamptz; v_comp text;
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  begin
    v_ini := least(now(), greatest(now() - interval '16 hours', coalesce(nullif(p ->> 'inicio', '')::timestamptz, now())));
  exception when others then v_ini := now();
  end;
  begin
    v_fin := nullif(coalesce(p ->> 'fin_previsto', p ->> 'fin_prevista'), '')::timestamptz;
  exception when others then v_fin := null;
  end;
  if v_fin is not null and (v_fin <= v_ini or v_fin > v_ini + interval '18 hours') then v_fin := null; end if;
  v_comp := nullif(left(btrim(coalesce(p ->> 'companero', '')), 80), '');
  update public.jornadas set fin = greatest(inicio, least(now(), v_ini)) where usuario_id = auth.uid() and fin is null;
  insert into public.jornadas (usuario_id, inicio, fin_previsto, en_pareja, companero, ultimo_bienestar)
  values (auth.uid(), v_ini, v_fin, case when p ? 'en_pareja' and jsonb_typeof(p -> 'en_pareja') = 'boolean' then (p ->> 'en_pareja')::boolean end,
          v_comp, now())
  returning id into v_id;
  perform public.fn_auditar('iniciar_jornada', 'jornada', v_id::text,
    jsonb_build_object('fin_previsto', v_fin, 'en_pareja', p -> 'en_pareja'));
  return jsonb_build_object('ok', true, 'jornada_id', v_id);
end $$;

-- «Todo bien»: la persona respondió la pregunta o está usando la app.
create or replace function public.rpc_jornada_bienestar() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  update public.jornadas set ultimo_bienestar = now() where usuario_id = auth.uid() and fin is null;
  return jsonb_build_object('ok', true);
end $$;

-- Última señal de una jornada: el inicio, el último «Todo bien» o la última ubicación, lo que sea más reciente.
create or replace function public._ultima_senal(p_jornada uuid) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(j.inicio, coalesce(j.ultimo_bienestar, j.inicio),
                  coalesce((select max(u.tomada_en) from public.ubicaciones_jornada u where u.jornada_id = j.id), j.inicio))
    from public.jornadas j where j.id = p_jornada
$$;
revoke all on function public._ultima_senal(uuid) from public, anon, authenticated;

-- Mapa del equipo: cada persona con la jornada abierta (últimas 16 horas) y su última ubicación.
create or replace function public.rpc_equipo_en_terreno() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.es_staff() then raise exception 'Solo el Director o el Administrador' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'jornada_id', j.id, 'usuario_id', j.usuario_id, 'nombre', pf.nombre_completo, 'celular', pf.celular, 'rol', pf.rol,
      'emergencia', pf.contacto_emergencia_nombre, 'emergencia_celular', pf.contacto_emergencia_celular,
      'inicio', j.inicio, 'fin_previsto', j.fin_previsto, 'en_pareja', j.en_pareja, 'companero', j.companero,
      'lat', u.lat, 'lng', u.lng, 'precision_m', u.precision_m, 'visto_en', u.tomada_en,
      'ultima_senal', public._ultima_senal(j.id),
      'visitas', (select count(*) from public.visitas v where v.usuario_id = j.usuario_id and v.fecha >= j.inicio),
      'alertas', coalesce((select jsonb_agg(distinct a.tipo) from public.alertas_terreno a where a.jornada_id = j.id and a.atendida_en is null), '[]'::jsonb),
      'sos', exists (select 1 from public.sos_alertas s where s.usuario_id = j.usuario_id and s.atendida_en is null))
      order by pf.nombre_completo)
      from public.jornadas j join public.perfiles pf on pf.id = j.usuario_id
      left join lateral (select x.lat, x.lng, x.precision_m, x.tomada_en from public.ubicaciones_jornada x
                          where x.jornada_id = j.id order by x.tomada_en desc limit 1) u on true
     where j.fin is null and j.inicio > now() - interval '16 hours'), '[]'::jsonb);
end $$;

-- Recorrido de una jornada (los puntos en orden). Queda en la auditoría quién lo miró.
create or replace function public.rpc_recorrido_jornada(p_jornada uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not public.es_staff() then raise exception 'Solo el Director o el Administrador' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('lat', t.lat, 'lng', t.lng, 'precision_m', t.precision_m, 'tomada_en', t.tomada_en) order by t.tomada_en), '[]'::jsonb)
    into v
    from (select lat, lng, precision_m, tomada_en from public.ubicaciones_jornada where jornada_id = p_jornada
           order by tomada_en desc limit 2000) t;
  perform public.fn_auditar('ver_recorrido', 'jornada', p_jornada::text);
  return v;
end $$;

-- Cada 5 minutos: crea las alertas que falten. «No regreso» y «de noche», una vez por jornada; «sin señales», otra vez
-- solo si la persona volvió a dar señales después de la alerta anterior y esa ya se atendió.
create or replace function public._vigilar_terreno() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record; v_n int := 0; v_tipo text;
  v_hora int := extract(hour from now() at time zone 'America/Bogota')::int;
  v_regreso interval := make_interval(mins => public.cfg_num('alerta_no_regreso_min', 20)::int);
  v_silencio interval := make_interval(mins => public.cfg_num('alerta_sin_senales_min', 135)::int);
  v_noche_desde int := public.cfg_num('jornada_noche_desde', 21)::int;
  v_noche_hasta int := public.cfg_num('jornada_noche_hasta', 5)::int;
begin
  for r in
    select j.id, j.usuario_id, j.inicio, j.fin_previsto, j.en_pareja, public._ultima_senal(j.id) as ultima_senal
      from public.jornadas j where j.fin is null and j.inicio > now() - interval '16 hours'
  loop
    foreach v_tipo in array array['no_regreso', 'sin_senales', 'nocturna'] loop
      continue when v_tipo = 'no_regreso' and not (r.fin_previsto is not null and now() > r.fin_previsto + v_regreso);
      continue when v_tipo = 'sin_senales' and not (now() - r.ultima_senal > v_silencio);
      continue when v_tipo = 'nocturna' and not (v_hora >= v_noche_desde or v_hora < v_noche_hasta);
      continue when exists (select 1 from public.alertas_terreno a where a.jornada_id = r.id and a.tipo = v_tipo
                              and (v_tipo <> 'sin_senales' or a.atendida_en is null or a.creada_en > r.ultima_senal));
      insert into public.alertas_terreno (jornada_id, usuario_id, tipo, detalle)
      values (r.id, r.usuario_id, v_tipo, jsonb_build_object('fin_previsto', r.fin_previsto, 'ultima_senal', r.ultima_senal, 'en_pareja', r.en_pareja));
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;
revoke all on function public._vigilar_terreno() from public, anon, authenticated;

-- Para la dirección (app y panel): las alertas sin atender y las de los últimos 7 días.
create or replace function public.rpc_alertas_terreno() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.es_staff() then raise exception 'Solo el Director o el Administrador' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'creada_en', a.creada_en, 'atendida_en', a.atendida_en,
      'jornada_id', a.jornada_id, 'jornada_abierta', j.fin is null, 'nombre', pf.nombre_completo, 'celular', pf.celular,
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

create or replace function public.rpc_atender_alerta_terreno(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.es_staff() then raise exception 'Solo el Director o el Administrador' using errcode = '42501'; end if;
  update public.alertas_terreno set atendida_en = now(), atendida_por = auth.uid() where id = p_id and atendida_en is null;
  perform public.fn_auditar('atender_alerta_terreno', 'jornada', p_id::text);
  return jsonb_build_object('ok', true);
end $$;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'pijao_vigilar_terreno';
  perform cron.schedule('pijao_vigilar_terreno', '*/5 * * * *', 'select public._vigilar_terreno()');
exception when others then
  raise notice 'pg_cron no está disponible: las alertas de terreno no se revisarán solas (%).', sqlerrm;
end $$;

update public.configuracion set valor = '24', actualizado_en = now() where clave = 'esquema_version';

revoke all on function public.rpc_jornada_iniciar_v2(jsonb), public.rpc_jornada_bienestar(), public.rpc_equipo_en_terreno(),
  public.rpc_recorrido_jornada(uuid), public.rpc_alertas_terreno(), public.rpc_atender_alerta_terreno(uuid) from public, anon;
grant execute on function public.rpc_jornada_iniciar_v2(jsonb), public.rpc_jornada_bienestar(), public.rpc_equipo_en_terreno(),
  public.rpc_recorrido_jornada(uuid), public.rpc_alertas_terreno(), public.rpc_atender_alerta_terreno(uuid) to authenticated;
