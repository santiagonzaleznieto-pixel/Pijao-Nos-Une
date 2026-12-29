-- Pijao Nos Une · 0028 · Protección de las funciones administrativas
--
-- 1. Las operaciones administrativas exigen, en el servidor, el código de la app confirmado en ESA MISMA sesión del panel,
--    y la sesión tiene que seguir abierta (auth.sessions). La app Android no usa ninguna de estas operaciones.
-- 2. Teléfonos: el identificador deja de poder leerse. Un teléfono nuevo del Director o del Administrador no muestra
--    códigos del panel hasta que la otra persona lo apruebe; solo el primero de la cuenta queda listo con la espera.
-- 3. Códigos de recuperación: quien tiene O-08 no puede darlos a cuentas con más privilegios. Se comprueba al crear el
--    código y otra vez al usarlo. Para una cuenta de la dirección se dan solo desde el panel.
-- 4. Auditoría: no guarda lo que se escribe en las búsquedas y oculta los números de identificación en cualquier detalle.
-- 5. Retirar registros: cada autor lo suyo dentro de la ventana de edición; lo de otros, solo el Administrador en el panel.
--
-- No borra ni cambia datos existentes. _aal2() y tiene_permiso() quedan igual: la app los usa para mostrar datos.

-- ======================================================================= 1. segundo paso en el servidor

-- Igual que en la 0026, y además la sesión debe seguir abierta y el código no estar anulado.
create or replace function public._panel_verificado() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.accesos_panel a
                   join auth.sessions s on s.id::text = a.sesion_id and s.user_id = a.usuario_id
                  where a.usuario_id = auth.uid() and a.sesion_id = public._sesion_actual()
                    and a.confirmado_en is not null and a.rechazado_en is null
                    and a.confirmado_en > now() - interval '12 hours')
$$;
revoke all on function public._panel_verificado() from public, anon, authenticated;

create or replace function public._exigir_aal2() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public._panel_verificado() then
    raise exception 'Esta acción solo se hace en el panel web, después de confirmar el código de la app. Si ya lo confirmó, salga del panel y vuelva a entrar.'
      using errcode = '42501';
  end if;
end $$;
revoke all on function public._exigir_aal2() from public, anon, authenticated;

-- El Director y el Administrador, solo con el código confirmado. Un colaborador, solo si tiene ese permiso opcional.
create or replace function public._exigir_staff_en_panel(p_permiso text default null) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._exigir_staff_o(p_permiso);
  if public.es_staff() then perform public._exigir_aal2(); end if;
end $$;
revoke all on function public._exigir_staff_en_panel(text) from public, anon, authenticated;

-- Cambia una sola línea de una función que ya existe, sin copiar el resto. Si no está exactamente una vez, se detiene.
create or replace function pg_temp.cambiar(p_funcion regprocedure, p_antes text, p_despues text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_funcion);
begin
  if position(p_despues in d) > 0 then return; end if;
  if (length(d) - length(replace(d, p_antes, ''))) / length(p_antes) <> 1 then
    raise exception '0028: no se encontró la línea esperada en %', p_funcion;
  end if;
  execute replace(d, p_antes, p_despues);
end $$;

do $$
declare
  solo_admin constant text := 'if not public.es_admin() then raise exception ''Solo el Administrador'' using errcode = ''42501''; end if;';
  solo_staff constant text := 'if not public.es_staff() then raise exception ''Solo el Director o el Administrador'' using errcode = ''42501''; end if;';
  con_codigo constant text := ' perform public._exigir_aal2();';
begin
  perform pg_temp.cambiar('public.rpc_baja_usuario(uuid, text)', solo_admin, solo_admin || con_codigo);
  perform pg_temp.cambiar('public.rpc_verificar_auditoria()', solo_admin, solo_admin || con_codigo);
  perform pg_temp.cambiar('public.rpc_uso_recursos()', solo_admin, solo_admin || con_codigo);
  perform pg_temp.cambiar('public.rpc_set_permiso(uuid, text, boolean, timestamptz, uuid[], text)', solo_staff, solo_staff || con_codigo);
  perform pg_temp.cambiar('public.rpc_aplicar_plantilla(uuid, text, timestamptz, uuid[])', solo_staff, solo_staff || con_codigo);
  perform pg_temp.cambiar('public.rpc_resolver_titular(uuid, text, text)', solo_staff, solo_staff || con_codigo);
  perform pg_temp.cambiar('public.rpc_suspender_usuario(uuid, text)', 'public._exigir_staff_o(null)', 'public._exigir_staff_en_panel(null)');
  perform pg_temp.cambiar('public.rpc_reactivar_usuario(uuid)', 'public._exigir_staff_o(null)', 'public._exigir_staff_en_panel(null)');
  perform pg_temp.cambiar('public.rpc_fusionar_viviendas(uuid, uuid, text)', 'public._exigir_staff_o(''O-20'')', 'public._exigir_staff_en_panel(''O-20'')');
  perform pg_temp.cambiar('public.rpc_fusionar_personas(uuid, uuid, text)', 'public._exigir_staff_o(''O-20'')', 'public._exigir_staff_en_panel(''O-20'')');
  -- El resto del trabajo que solo se hace en el panel (la app no llama ninguna). Un colaborador con el permiso opcional sigue igual.
  perform pg_temp.cambiar('public.rpc_incidente_estado(uuid, text, text)', solo_staff, solo_staff || con_codigo);
  perform pg_temp.cambiar('public.rpc_necesidad_estado(uuid, text)', solo_staff, solo_staff || con_codigo);
  perform pg_temp.cambiar('public.rpc_metricas_piloto(date, date)', solo_staff, solo_staff || con_codigo);
  perform pg_temp.cambiar('public.rpc_prueba_autorizacion(uuid)', solo_staff, solo_staff || con_codigo);
  perform pg_temp.cambiar('public.rpc_guardar_zona(jsonb)', 'public._exigir_staff_o(''O-14'')', 'public._exigir_staff_en_panel(''O-14'')');
  perform pg_temp.cambiar('public.rpc_eliminar_zona(uuid)', 'public._exigir_staff_o(''O-14'')', 'public._exigir_staff_en_panel(''O-14'')');
  perform pg_temp.cambiar('public.rpc_asignar_zona(uuid, uuid, boolean)', 'public._exigir_staff_o(''O-14'')', 'public._exigir_staff_en_panel(''O-14'')');
  perform pg_temp.cambiar('public.rpc_aprobar_diferido(uuid, boolean)', 'public._exigir_staff_o(''O-07'')', 'public._exigir_staff_en_panel(''O-07'')');
  perform pg_temp.cambiar('public.rpc_duplicados()', 'public._exigir_staff_o(''O-20'')', 'public._exigir_staff_en_panel(''O-20'')');
  perform pg_temp.cambiar('public.rpc_duplicado_descartar(text, uuid, uuid)', 'public._exigir_staff_o(''O-20'')', 'public._exigir_staff_en_panel(''O-20'')');
  perform pg_temp.cambiar('public.rpc_resolver_alerta(uuid, text)', 'public._exigir_staff_o(''O-07'')', 'public._exigir_staff_en_panel(''O-07'')');
  perform pg_temp.cambiar('public.rpc_sortear_verificaciones(date)', 'public._exigir_staff_o(''O-07'')', 'public._exigir_staff_en_panel(''O-07'')');
  perform pg_temp.cambiar('public.rpc_verificaciones(date)', 'public._exigir_staff_o(''O-07'')', 'public._exigir_staff_en_panel(''O-07'')');
  perform pg_temp.cambiar('public.rpc_verificacion_resultado(uuid, text, text)', 'public._exigir_staff_o(''O-07'')', 'public._exigir_staff_en_panel(''O-07'')');
  perform pg_temp.cambiar('public.rpc_evento_cancelar(uuid)', 'public._exigir_staff_o(''O-10'')', 'public._exigir_staff_en_panel(''O-10'')');
  perform pg_temp.cambiar('public.rpc_informe_semana(date)', 'public._exigir_staff_o(''O-03'')', 'public._exigir_staff_en_panel(''O-03'')');
end $$;

-- ======================================================================= 2. teléfonos

alter table public.dispositivos add column if not exists aprobado_en timestamptz;
alter table public.dispositivos add column if not exists aprobado_por uuid references public.perfiles(id) on delete set null;

-- Los teléfonos que el Director y el Administrador ya usan (con la espera cumplida) siguen sirviendo.
update public.dispositivos d set aprobado_en = now()
  from public.perfiles p
 where p.id = d.usuario_id and p.rol in ('admin', 'director') and d.aprobado_en is null
   and d.activo and not d.orden_borrado and d.reportado_perdido_en is null
   and d.registrado_en <= now() - make_interval(hours => public.cfg_num('panel_dispositivo_horas', 6)::int);

-- Lectura columna por columna: ni «identificador» ni «orden_borrado», ni las columnas que se agreguen después.
revoke select on public.dispositivos from anon, authenticated;
grant select (id, usuario_id, modelo, plataforma, version_app, ultimo_acceso, activo, reportado_perdido_en, cola_pendiente,
              ultima_sincronizacion, espacio_libre_mb, bateria_pct, registrado_en, aprobado_en, aprobado_por)
  on public.dispositivos to authenticated;

-- ¿Este teléfono puede mostrar códigos del panel? «confiable», «en_espera», «por_aprobar» o «cerrado».
create or replace function public._telefono_estado(p_id uuid, p_en timestamptz default now()) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select case
        when not d.activo or d.orden_borrado or d.reportado_perdido_en is not null then 'cerrado'
        when d.aprobado_en is not null then 'confiable'
        -- La cuenta ya tuvo otro teléfono (aunque esté cerrado o perdido): esperar no basta.
        when exists (select 1 from public.dispositivos o where o.usuario_id = d.usuario_id and o.id <> d.id
                        and (o.registrado_en, o.id) < (d.registrado_en, d.id)) then 'por_aprobar'
        when d.registrado_en > p_en - make_interval(hours => public.cfg_num('panel_dispositivo_horas', 6)::int) then 'en_espera'
        else 'confiable' end
      from public.dispositivos d where d.id = p_id), 'cerrado')
$$;
revoke all on function public._telefono_estado(uuid, timestamptz) from public, anon, authenticated;

-- La app muestra el código solo en un teléfono confiable y nunca a la misma sesión que lo pidió (la del panel).
create or replace function public.rpc_panel_codigo_para_app(p_dispositivo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fila public.accesos_panel; v_tel uuid; v_estado text;
begin
  if not public.es_staff() then return null; end if;
  select * into v_fila from public.accesos_panel
   where usuario_id = auth.uid() and confirmado_en is null and rechazado_en is null and expira_en > now()
     and sesion_id is distinct from public._sesion_actual()
   order by creado_en desc limit 1;
  if not found then return null; end if;
  select id into v_tel from public.dispositivos where usuario_id = auth.uid() and identificador = nullif(p_dispositivo, '');
  v_estado := public._telefono_estado(v_tel, v_fila.creado_en);
  if v_estado <> 'confiable' then
    return jsonb_build_object('id', v_fila.id, 'telefono_nuevo', true, 'expira_en', v_fila.expira_en, 'mensaje', case v_estado
      when 'en_espera' then format('Por seguridad, este teléfono podrá mostrar códigos del panel %s horas después de registrarse.',
                                   public.cfg_num('panel_dispositivo_horas', 6)::int)
      when 'por_aprobar' then format('Este teléfono es nuevo en su cuenta. Pídale al %s que lo apruebe en el panel, en «Colaboradores».',
                                     case when public.es_admin() then 'Director' else 'Administrador' end)
      else 'Este teléfono no puede mostrar códigos del panel.' end);
  end if;
  return jsonb_build_object('id', v_fila.id, 'codigo', v_fila.codigo, 'expira_en', v_fila.expira_en, 'creado_en', v_fila.creado_en);
end $$;
revoke all on function public.rpc_panel_codigo_para_app(text) from public, anon;
grant execute on function public.rpc_panel_codigo_para_app(text) to authenticated;

-- Teléfonos del Director y del Administrador que todavía no muestran códigos.
create or replace function public.rpc_dispositivos_por_aprobar() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._exigir_staff_en_panel();
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'usuario', t.nombre_completo, 'rol', t.rol, 'modelo', t.modelo,
                                                       'registrado_en', t.registrado_en, 'estado', t.situacion, 'propio', t.usuario_id = auth.uid())
                                    order by t.registrado_en desc)
    from (select d.id, d.usuario_id, d.modelo, d.registrado_en, p.nombre_completo, p.rol, public._telefono_estado(d.id) as situacion
            from public.dispositivos d join public.perfiles p on p.id = d.usuario_id
           where p.rol in ('admin', 'director') and p.estado = 'activo') t
   where t.situacion in ('por_aprobar', 'en_espera')), '[]'::jsonb);
end $$;
revoke all on function public.rpc_dispositivos_por_aprobar() from public, anon;
grant execute on function public.rpc_dispositivos_por_aprobar() to authenticated;

-- La OTRA persona de la dirección aprueba el teléfono, desde un panel con el código confirmado.
create or replace function public.rpc_dispositivo_aprobar(p_dispositivo uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dueno uuid; v_modelo text; v_estado text;
begin
  perform public._exigir_staff_en_panel();
  select d.usuario_id, d.modelo into v_dueno, v_modelo
    from public.dispositivos d join public.perfiles p on p.id = d.usuario_id
   where d.id = p_dispositivo and p.rol in ('admin', 'director') and p.estado = 'activo' for update of d;
  if not found then raise exception 'Ese teléfono no existe o no necesita aprobación'; end if;
  if v_dueno = auth.uid() then
    raise exception 'Su propio teléfono lo aprueba la otra persona de la dirección, no usted' using errcode = '42501';
  end if;
  v_estado := public._telefono_estado(p_dispositivo);
  if v_estado = 'cerrado' then raise exception 'Ese teléfono está cerrado o reportado como perdido'; end if;
  if v_estado = 'confiable' then return jsonb_build_object('ok', true, 'ya_estaba', true); end if;
  update public.dispositivos set aprobado_en = now(), aprobado_por = auth.uid() where id = p_dispositivo;
  insert into public.avisos_cuenta (usuario_id, tipo, mensaje, datos)
  values (v_dueno, 'dispositivo_nuevo',
          format('Se aprobó un teléfono (%s) para mostrar los códigos del panel de su cuenta el %s. Si no es suyo, toque «No fui yo» para cerrarlo y cambie su contraseña.',
                 coalesce(nullif(left(v_modelo, 60), ''), 'modelo desconocido'), public._fecha_co()),
          jsonb_build_object('dispositivo_id', p_dispositivo, 'modelo', left(v_modelo, 60)));
  perform public.fn_auditar('dispositivo_aprobado', 'seguridad', p_dispositivo::text, jsonb_build_object('cuenta', v_dueno));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.rpc_dispositivo_aprobar(uuid) from public, anon;
grant execute on function public.rpc_dispositivo_aprobar(uuid) to authenticated;

-- Cada quien cierra sus teléfonos desde la app. Los de otra persona, solo desde el panel con el código, y los del
-- Administrador solo él: un teléfono cerrado obliga a pedir aprobación, y sin esto se podría dejar a los dos sin panel.
create or replace function public.rpc_reportar_perdido(p_dispositivo uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dueno uuid; v_rol text;
begin
  if auth.uid() is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  select d.usuario_id, p.rol into v_dueno, v_rol from public.dispositivos d join public.perfiles p on p.id = d.usuario_id where d.id = p_dispositivo;
  if v_dueno is distinct from auth.uid() then
    if v_dueno is null or not public.es_staff() then raise exception 'Dispositivo no encontrado'; end if;
    perform public._exigir_aal2();
    if v_rol = 'admin' and not public.es_admin() then
      raise exception 'Los teléfonos del Administrador solo los cierra él' using errcode = '42501';
    end if;
  end if;
  update public.dispositivos set activo = false, orden_borrado = true, reportado_perdido_en = now() where id = p_dispositivo;
  perform public.fn_auditar('dispositivo_perdido', 'seguridad', p_dispositivo::text);
  return jsonb_build_object('ok', true);
end $$;

-- ======================================================================= 3. códigos de recuperación

-- Director, Administrador o cualquier cuenta con un permiso opcional encendido y vigente.
create or replace function public._cuenta_con_privilegios(p_usuario uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.perfiles where id = p_usuario and rol <> 'colaborador')
      or exists (select 1 from public.permisos_opcionales where usuario_id = p_usuario and activo and (vence_en is null or vence_en > now()))
$$;
revoke all on function public._cuenta_con_privilegios(uuid) from public, anon, authenticated;

-- ¿p_quien puede darle a p_para un código para cambiar la contraseña?
create or replace function public._puede_dar_acceso(p_quien uuid, p_para uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select case
        when d.estado = 'baja' then false
        when d.rol <> 'colaborador' then q.rol = 'admin'
        when q.rol in ('admin', 'director') then true
        when public._cuenta_con_privilegios(d.id) then false
        else exists (select 1 from public.permisos_opcionales po where po.usuario_id = q.id and po.codigo = 'O-08' and po.activo
                        and po.zonas is null and (po.vence_en is null or po.vence_en > now())) end
      from public.perfiles q, public.perfiles d
     where q.id = p_quien and q.estado = 'activo' and d.id = p_para), false)
$$;
revoke all on function public._puede_dar_acceso(uuid, uuid) from public, anon, authenticated;

create or replace function public.rpc_codigo_acceso(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_alfabeto constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(10);
  v_codigo text := '';
  v_exp timestamptz := now() + interval '24 hours';
  v public.perfiles;
  i int;
begin
  perform public._exigir_staff_o('O-08');
  select * into v from public.perfiles where id = p_usuario;
  if not found or v.estado = 'baja' then raise exception 'Esa cuenta no puede recuperar el acceso'; end if;
  if v.rol in ('admin', 'director') and not public.es_admin() then
    raise exception 'Solo el Administrador puede dar un código a un Director' using errcode = '42501';
  end if;
  -- Con ese código se cambia la contraseña: para una cuenta de la dirección se pide desde el panel, con el código de la app.
  if v.rol <> 'colaborador' then perform public._exigir_aal2(); end if;
  if not public._puede_dar_acceso(auth.uid(), p_usuario) then
    raise exception 'Esa persona tiene permisos especiales: el código se lo da el Director o el Administrador' using errcode = '42501';
  end if;
  for i in 0 .. 9 loop
    v_codigo := v_codigo || substr(v_alfabeto, (get_byte(v_bytes, i) % length(v_alfabeto)) + 1, 1);
  end loop;
  update public.codigos_acceso set usado_en = now() where usuario_id = p_usuario and usado_en is null;
  insert into public.codigos_acceso (usuario_id, codigo_hash, creado_por, expira_en)
  values (p_usuario, encode(extensions.digest(v_codigo, 'sha256'), 'hex'), auth.uid(), v_exp);
  perform public.fn_auditar('codigo_acceso', 'perfil', p_usuario::text);
  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'expira_en', v_exp);
end $$;

-- Solo la llama la función Edge (service_role). Si quien dio el código ya no podría darlo, el código se anula.
create or replace function public.rpc_consumir_codigo_acceso(p_correo text, p_codigo text) returns uuid
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_id uuid; v_cod uuid; v_quien uuid;
begin
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_correo));
  if v_id is null then return null; end if;
  select c.id, c.creado_por into v_cod, v_quien from public.codigos_acceso c
   where c.usuario_id = v_id and c.usado_en is null and c.expira_en > now()
     and c.codigo_hash = encode(extensions.digest(upper(regexp_replace(coalesce(p_codigo, ''), '[\s-]', '', 'g')), 'sha256'), 'hex')
   for update;
  if v_cod is null then return null; end if;
  update public.codigos_acceso set usado_en = now() where id = v_cod;
  if not public._puede_dar_acceso(v_quien, v_id) then
    insert into public.auditoria (usuario_id, accion, entidad, entidad_id, detalle)
    values (v_id, 'codigo_acceso_anulado', 'perfil', v_id::text, jsonb_build_object('dado_por', v_quien));
    return null;
  end if;
  insert into public.auditoria (usuario_id, accion, entidad, entidad_id, detalle)
  values (v_id, 'acceso_restablecido', 'perfil', v_id::text, '{}'::jsonb);
  return v_id;
end $$;

-- ======================================================================= 4. auditoría sin números de identificación

-- Oculta los números de 6 o más cifras de un texto, aunque entre las cifras haya hasta 5 signos o espacios (puntos, comas,
-- apóstrofos, barras, guiones…). Los identificadores internos (UUID), las fechas AAAA-MM-DD y las horas se conservan.
create or replace function public._sin_documentos_texto(p text) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_guardar constant text := '\m(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])|(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?![\d:]))\M';
  v_partes text[]; v_ids text[]; v_res text := ''; i int;
begin
  if p is null or p !~ '\d' then return p; end if;
  if p ~ '^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s?(Z|[+-]\d{2}(:?\d{2})?)?)?$' then return p; end if;
  v_partes := regexp_split_to_array(p, v_guardar, 'i');
  v_ids := array(select m[1] from regexp_matches(p, '(' || v_guardar || ')', 'gi') as m);
  for i in 1 .. array_length(v_partes, 1) loop
    v_res := v_res || regexp_replace(v_partes[i], '\d(?:[^[:alnum:]]{0,5}\d){5,}', '[número oculto]', 'g') || coalesce(v_ids[i], '');
  end loop;
  return v_res;
end $$;
revoke all on function public._sin_documentos_texto(text) from public, anon, authenticated;

create or replace function public._sin_documentos(p jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
begin
  return case jsonb_typeof(p)
    when 'object' then (select coalesce(jsonb_object_agg(public._sin_documentos_texto(k), public._sin_documentos(v)), '{}'::jsonb)
                          from jsonb_each(p) as t(k, v))
    when 'array' then (select coalesce(jsonb_agg(public._sin_documentos(v) order by n), '[]'::jsonb)
                         from jsonb_array_elements(p) with ordinality as t(v, n))
    when 'string' then to_jsonb(public._sin_documentos_texto(p #>> '{}'))
    -- Las coordenadas nunca llegan a 100.000; una cédula o un celular escritos como número, siempre.
    when 'number' then case when abs((p #>> '{}')::numeric) >= 100000 then to_jsonb('[número oculto]'::text) else p end
    else p end;
end $$;
revoke all on function public._sin_documentos(jsonb) from public, anon, authenticated;

create or replace function public.fn_auditar(p_accion text, p_entidad text, p_id text default null,
                                             p_detalle jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ip text;
begin
  begin
    v_ip := (current_setting('request.headers', true)::jsonb) ->> 'x-forwarded-for';
  exception when others then
    v_ip := null;
  end;
  insert into public.auditoria (usuario_id, accion, entidad, entidad_id, detalle, ip, actor_rol)
  values (auth.uid(), p_accion, p_entidad, public._sin_documentos_texto(p_id), public._sin_documentos(coalesce(p_detalle, '{}'::jsonb)), v_ip,
          coalesce(auth.role(), current_user));
end $$;

-- De una búsqueda queda QUÉ filtros se usaron y si fue por cédula o por nombre; nunca lo que se escribió.
create or replace function public._filtros_usados(p jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'usados', coalesce((select jsonb_agg(f order by f)
                          from unnest(array['texto', 'vereda', 'zona', 'puesto', 'mesa', 'sin_puesto', 'vota', 'predio', 'estado', 'mias',
                                            'registro_por', 'id', 'clase', 'vclase', 'lugar', 'fecha_desde', 'fecha_hasta']) as f
                         where coalesce(p ->> f, '') not in ('', 'false')), '[]'::jsonb),
    'busqueda', case when nullif(btrim(coalesce(p ->> 'texto', '')), '') is null then null
                     when regexp_replace(p ->> 'texto', '\D', '', 'g') ~ '^\d{6,}$' then 'cedula' else 'nombre' end,
    'persona', case when p ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p ->> 'id' end)
$$;
revoke all on function public._filtros_usados(jsonb) from public, anon, authenticated;

do $$
begin
  perform pg_temp.cambiar('public.rpc_personas_lista(jsonb)', '''filtros'', p - ''limite'' - ''desde'',', '''filtros'', public._filtros_usados(p),');
end $$;

-- ======================================================================= 5. retirar registros

create or replace function public.rpc_eliminar_registro(p_tabla text, p_id uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_autor uuid; v_creado timestamptz; v_col text;
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  if p_tabla not in ('viviendas', 'visitas', 'hogares', 'personas', 'fotos', 'necesidades') then
    raise exception 'Tabla no permitida';
  end if;
  v_col := case when p_tabla in ('visitas', 'fotos') then 'usuario_id' else 'creado_por' end;
  execute format('select %I, creado_en from public.%I where id = $1', v_col, p_tabla) into v_autor, v_creado using p_id;
  if v_creado is null then raise exception 'Registro no encontrado'; end if;
  -- R-22: el autor, dentro de la ventana de edición. Lo de otras personas, solo el Administrador desde el panel.
  if v_autor is distinct from auth.uid()
     or now() - v_creado > make_interval(hours => public.cfg_num('ventana_edicion_h', 72)::int) then
    if not public.es_admin() then
      raise exception 'R-22: solo puede retirar lo que usted registró en las últimas % horas; pida lo demás al Administrador',
        public.cfg_num('ventana_edicion_h', 72)::int using errcode = '42501';
    end if;
    perform public._exigir_aal2();
  end if;
  execute format('update public.%I set eliminado_en = now() where id = $1 and eliminado_en is null', p_tabla) using p_id;
  if p_tabla = 'viviendas' then
    update public.viviendas set motivo_eliminacion = p_motivo where id = p_id;
  end if;
  perform public.fn_auditar('eliminar', p_tabla, p_id::text, jsonb_build_object('motivo', p_motivo));
  return jsonb_build_object('ok', true);
end $$;

update public.configuracion set valor = '28', actualizado_en = now() where clave = 'esquema_version';
