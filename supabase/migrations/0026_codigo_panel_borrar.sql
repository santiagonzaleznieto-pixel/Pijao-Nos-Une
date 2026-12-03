-- Pijao Nos Une · 0026 · Entrada al panel con un código que aparece en la app y borrado de datos por el Administrador
-- (pedido del dueño, 3 de diciembre de 2026)
--
-- 1. Sin aplicación autenticadora: después del correo y la contraseña, el panel pide «el código que le aparece en la app»,
--    como GitHub. El código (6 números, vence en 5 minutos) solo lo muestra la app de la MISMA persona en un teléfono que
--    ya estaba registrado desde antes (así una contraseña robada no basta: hace falta el teléfono). Se confirma solo en
--    la misma sesión del panel que lo pidió, con máximo 5 intentos. «No fui yo» en la app lo anula.
-- 2. El Administrador puede borrar desde el panel (y solo desde un panel verificado con ese código): una casa con todo
--    lo suyo, una visita, una persona, una necesidad, una foto o un evento; y «borrar todos los datos» para empezar de
--    cero. Lo borrado sale de los teléfonos en su próxima sincronización (lápida «eliminado_en»), los datos cifrados de
--    las personas se borran de verdad y todo queda en la auditoría.

-- ------------------------------------------------------------------ 1. código de entrada al panel
-- Cuándo se registró cada teléfono (los de antes de esta migración cuentan desde ahora).
alter table public.dispositivos add column if not exists registrado_en timestamptz not null default now();

create table if not exists public.accesos_panel (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles(id) on delete cascade,
  sesion_id text not null,
  codigo text not null,
  creado_en timestamptz not null default now(),
  expira_en timestamptz not null,
  intentos int not null default 0,
  confirmado_en timestamptz,
  rechazado_en timestamptz
);
create index if not exists ix_accesos_panel on public.accesos_panel (usuario_id, creado_en desc);
alter table public.accesos_panel enable row level security;
revoke all on public.accesos_panel from public, anon, authenticated;   -- solo por las funciones de abajo

create or replace function public._sesion_actual() returns text
language sql stable set search_path = public, pg_temp as $$
  select nullif(auth.jwt() ->> 'session_id', '')
$$;
revoke all on function public._sesion_actual() from public, anon, authenticated;

-- ¿Esta sesión del panel ya confirmó su código? (vale 12 horas; al cerrar la pestaña del panel la sesión se pierde)
create or replace function public._panel_verificado() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.accesos_panel
                  where usuario_id = auth.uid() and sesion_id = public._sesion_actual() and confirmado_en is not null
                    and confirmado_en > now() - interval '12 hours')
$$;
revoke all on function public._panel_verificado() from public, anon, authenticated;

create or replace function public.rpc_panel_verificado() returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.es_staff() then return false; end if;
  return public._panel_verificado();
end $$;

-- El panel pide un código. Si ya hay uno vigente para esta sesión, no crea otro.
create or replace function public.rpc_panel_pedir_codigo() returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_ses text := public._sesion_actual(); v_fila public.accesos_panel; v_codigo text;
begin
  if not public.es_staff() then raise exception 'Este panel es solo para el Director y el Administrador' using errcode = '42501'; end if;
  if v_ses is null then raise exception 'La sesión no tiene identificador: salga y vuelva a entrar'; end if;
  select * into v_fila from public.accesos_panel
   where usuario_id = auth.uid() and sesion_id = v_ses and confirmado_en is null and rechazado_en is null and expira_en > now()
   order by creado_en desc limit 1;
  if found then return jsonb_build_object('ok', true, 'expira_en', v_fila.expira_en, 'nuevo', false); end if;
  if (select count(*) from public.accesos_panel where usuario_id = auth.uid() and creado_en > now() - interval '15 minutes') >= 5 then
    raise exception 'Pidió demasiados códigos. Espere 15 minutos.';
  end if;
  v_codigo := lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into public.accesos_panel (usuario_id, sesion_id, codigo, expira_en)
  values (auth.uid(), v_ses, v_codigo, now() + make_interval(mins => public.cfg_num('panel_codigo_min', 5)::int))
  returning * into v_fila;
  perform public.fn_auditar('panel_pedir_codigo', 'sesion', v_fila.id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'expira_en', v_fila.expira_en, 'nuevo', true);
end $$;

-- La app muestra el código. Solo en un teléfono activo de la misma persona registrado desde antes (por defecto 6 horas)
-- y nunca a la misma sesión que lo pidió (la del panel).
create or replace function public.rpc_panel_codigo_para_app(p_dispositivo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fila public.accesos_panel; v_horas int := public.cfg_num('panel_dispositivo_horas', 6)::int;
begin
  if not public.es_staff() then return null; end if;
  select * into v_fila from public.accesos_panel
   where usuario_id = auth.uid() and confirmado_en is null and rechazado_en is null and expira_en > now()
     and sesion_id is distinct from public._sesion_actual()
   order by creado_en desc limit 1;
  if not found then return null; end if;
  if not exists (select 1 from public.dispositivos d
                  where d.usuario_id = auth.uid() and d.identificador = nullif(p_dispositivo, '') and d.activo and not d.orden_borrado
                    and d.registrado_en <= v_fila.creado_en - make_interval(hours => v_horas)) then
    return jsonb_build_object('id', v_fila.id, 'telefono_nuevo', true, 'expira_en', v_fila.expira_en,
      'mensaje', format('Por seguridad, este teléfono podrá mostrar códigos del panel %s horas después de registrarse.', v_horas));
  end if;
  return jsonb_build_object('id', v_fila.id, 'codigo', v_fila.codigo, 'expira_en', v_fila.expira_en, 'creado_en', v_fila.creado_en);
end $$;

-- «No fui yo»: la app anula el código y queda en la auditoría.
create or replace function public.rpc_panel_rechazar_codigo(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.accesos_panel set rechazado_en = now() where id = p_id and usuario_id = auth.uid() and confirmado_en is null;
  if found then perform public.fn_auditar('panel_codigo_rechazado', 'sesion', p_id::text, '{}'::jsonb); end if;
  return jsonb_build_object('ok', true);
end $$;

-- El panel confirma el código escrito por la persona.
create or replace function public.rpc_panel_confirmar_codigo(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ses text := public._sesion_actual(); v_fila public.accesos_panel;
begin
  if not public.es_staff() then raise exception 'Este panel es solo para el Director y el Administrador' using errcode = '42501'; end if;
  select * into v_fila from public.accesos_panel
   where usuario_id = auth.uid() and sesion_id = v_ses and confirmado_en is null
   order by creado_en desc limit 1 for update;
  if not found then raise exception 'No hay un código pedido. Toque «Enviar otro código».'; end if;
  if v_fila.rechazado_en is not null then raise exception 'El código se anuló desde la app («No fui yo»). Si fue usted, pida otro.'; end if;
  if v_fila.expira_en <= now() then raise exception 'El código venció. Toque «Enviar otro código».'; end if;
  if v_fila.intentos >= 5 then raise exception 'Demasiados intentos. Toque «Enviar otro código».'; end if;
  update public.accesos_panel set intentos = intentos + 1 where id = v_fila.id;
  if regexp_replace(coalesce(p_codigo, ''), '\D', '', 'g') <> v_fila.codigo then
    perform public.fn_auditar('panel_codigo_errado', 'sesion', v_fila.id::text, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'mensaje', 'El código no coincide. Revise el que le aparece en la app.');
  end if;
  update public.accesos_panel set confirmado_en = now() where id = v_fila.id;
  perform public.fn_auditar('panel_entrada', 'sesion', v_fila.id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ 2. borrado por el Administrador (solo desde el panel)
create or replace function public._solo_admin_en_panel() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'Solo el Administrador puede borrar datos' using errcode = '42501'; end if;
  if not public._panel_verificado() then
    raise exception 'Borrar datos solo se puede desde el panel web, después de confirmar el código de la app' using errcode = '42501';
  end if;
end $$;
revoke all on function public._solo_admin_en_panel() from public, anon, authenticated;

-- Las personas borradas pierden también sus datos cifrados (cédula, teléfono, correo, simpatía y sensibles).
create or replace function public._borrar_personas(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update public.personas set eliminado_en = coalesce(eliminado_en, now()),
    cedula_enc = null, cedula_hash = null, telefono_enc = null, telefono2_enc = null, correo_enc = null, simpatia_enc = null, sensibles_enc = null
   where id = any (p_ids);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public._borrar_personas(uuid[]) from public, anon, authenticated;

-- Tras borrar una visita, la casa vuelve al estado y la postura de su última visita que queda (o a «por visitar»).
create or replace function public._recalcular_casa(p_vivienda uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_res text; v_pos text; v_pos_en timestamptz;
begin
  select resultado into v_res from public.visitas where vivienda_id = p_vivienda and eliminado_en is null order by fecha desc limit 1;
  select postura, fecha into v_pos, v_pos_en from public.visitas
   where vivienda_id = p_vivienda and eliminado_en is null and postura is not null order by fecha desc limit 1;
  update public.viviendas set
    estado = case when estado = 'no_contactar' then estado when v_res is null then 'por_visitar' else public.estado_por_resultado(v_res) end,
    postura = v_pos, postura_en = v_pos_en
   where id = p_vivienda;
end $$;
revoke all on function public._recalcular_casa(uuid) from public, anon, authenticated;

create or replace function public.rpc_admin_borrar(p_tabla text, p_id uuid, p_motivo text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_viv uuid; n int := 0; m int;
begin
  perform public._solo_admin_en_panel();
  if p_tabla = 'viviendas' then
    if not exists (select 1 from public.viviendas where id = p_id) then raise exception 'La casa no existe'; end if;
    update public.viviendas set eliminado_en = coalesce(eliminado_en, now()), motivo_eliminacion = left(p_motivo, 300) where id = p_id;
    update public.visitas set eliminado_en = coalesce(eliminado_en, now()) where vivienda_id = p_id;
    update public.hogares set eliminado_en = coalesce(eliminado_en, now()) where vivienda_id = p_id;
    update public.necesidades set eliminado_en = coalesce(eliminado_en, now()) where vivienda_id = p_id;
    update public.fotos set eliminado_en = coalesce(eliminado_en, now()) where vivienda_id = p_id;
    n := public._borrar_personas(array(select id from public.personas where vivienda_id = p_id));
  elsif p_tabla = 'visitas' then
    select vivienda_id into v_viv from public.visitas where id = p_id;
    if v_viv is null then raise exception 'La visita no existe'; end if;
    update public.visitas set eliminado_en = coalesce(eliminado_en, now()) where id = p_id;
    update public.fotos set eliminado_en = coalesce(eliminado_en, now()) where visita_id = p_id;
    perform public._recalcular_casa(v_viv);
  elsif p_tabla = 'personas' then
    n := public._borrar_personas(array[p_id]);
    if n = 0 then raise exception 'La persona no existe'; end if;
  elsif p_tabla in ('necesidades', 'fotos', 'eventos') then
    execute format('update public.%I set eliminado_en = coalesce(eliminado_en, now()) where id = $1', p_tabla) using p_id;
    get diagnostics m = row_count;
    if m = 0 then raise exception 'El registro no existe'; end if;
  else
    raise exception 'No se puede borrar «%» desde aquí', p_tabla;
  end if;
  perform public.fn_auditar('admin_borrar', p_tabla, p_id::text, jsonb_build_object('motivo', left(p_motivo, 300), 'personas', n));
  return jsonb_build_object('ok', true, 'personas', n);
end $$;

-- «Borrar todos los datos»: lo mismo que se hizo el 3 de diciembre (tools/reiniciar_datos.sql). Se escribe «BORRAR TODO».
create or replace function public.rpc_admin_borrar_todo(p_confirmacion text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._solo_admin_en_panel();
  if p_confirmacion is distinct from 'BORRAR TODO' then raise exception 'Para borrar todo escriba exactamente: BORRAR TODO'; end if;
  truncate table
    public.alertas_terreno, public.ubicaciones_jornada, public.sos_alertas, public.jornadas, public.incidentes,
    public.verificaciones, public.fusiones, public.duplicados_descartados, public.solicitudes_titulares, public.alertas_calidad,
    public.tareas, public.anuncios_lecturas, public.anuncios, public.eventos, public.exportaciones,
    public.necesidades, public.consentimientos, public.fotos, public.personas, public.hogares, public.visitas, public.viviendas,
    public.metricas_piloto, public.errores_app;
  insert into public.configuracion (clave, valor, descripcion)
  values ('datos_reinicio', to_jsonb(to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
          'Marca del borrado de los datos: al cambiar, cada teléfono borra lo que tiene guardado y baja todo de nuevo.')
  on conflict (clave) do update set valor = excluded.valor, actualizado_en = now();
  perform public.fn_auditar('admin_borrar_todo', 'sistema', null, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.rpc_panel_verificado(), public.rpc_panel_pedir_codigo(), public.rpc_panel_codigo_para_app(text),
  public.rpc_panel_rechazar_codigo(uuid), public.rpc_panel_confirmar_codigo(text), public.rpc_admin_borrar(text, uuid, text),
  public.rpc_admin_borrar_todo(text) from public, anon;
grant execute on function public.rpc_panel_verificado(), public.rpc_panel_pedir_codigo(), public.rpc_panel_codigo_para_app(text),
  public.rpc_panel_rechazar_codigo(uuid), public.rpc_panel_confirmar_codigo(text), public.rpc_admin_borrar(text, uuid, text),
  public.rpc_admin_borrar_todo(text) to authenticated;

update public.configuracion set valor = '26', actualizado_en = now() where clave = 'esquema_version';
