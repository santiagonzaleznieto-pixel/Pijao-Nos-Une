-- Pijao Nos Une · 0023 · Estadísticas (pestaña «Cifras») y lista de personas desde cualquier cifra
--
-- Decisión del dueño (28 de noviembre de 2026): una pestaña con estadísticas de todo lo que guarda la app, con documento
-- para exportar; al tocar cualquier nombre de una estadística («Mujeres», «Discapacidad · Física», «Sin internet»,
-- «Salud y bienestar») aparece la lista de esas personas. El Director y el Administrador ven toda la campaña; cada
-- colaborador, lo que él registró. Los datos sensibles, solo con O-02 (como en 0022).

-- ======================================================================= clases de una vivienda

-- «campo:valor» de una vivienda: estado, tipo, ocupación, tenencia, vía, zona, predio del IGAC, actividad, jefatura
-- femenina, varios hogares, servicios que le faltan (solo si se preguntaron), riesgos y temas de sus necesidades.
create or replace function public._clases_vivienda(p_id uuid) returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  select array_remove(array[
      'vestado:' || coalesce(vi.estado, 'por_visitar'),
      'vtipo:' || coalesce(vi.tipo_vivienda, 'sin_dato'),
      'vocupacion:' || coalesce(vi.estado_ocupacion, 'sin_dato'),
      'vtenencia:' || coalesce(vi.tenencia, 'sin_dato'),
      'vvia:' || coalesce(vi.via_acceso, 'sin_dato'),
      'vzona:' || coalesce(vi.zona_urbana_rural, 'sin_dato'),
      'vpredio:' || case when vi.referencia like 'Predio IGAC %' then 'si' else 'no' end,
      case when nullif(vi.actividad_economica, '') is not null then 'vactividad:' || vi.actividad_economica end,
      case when exists (select 1 from public.hogares h where h.vivienda_id = vi.id and h.eliminado_en is null and h.jefatura_femenina)
           then 'vjefatura:si' end,
      case when (select count(*) from public.hogares h where h.vivienda_id = vi.id and h.eliminado_en is null) > 1
                or exists (select 1 from public.hogares h where h.vivienda_id = vi.id and h.eliminado_en is null and h.otros_hogares)
           then 'vhogares:varios' end
    ]::text[], null)
    || coalesce((select array_agg('vsin:' || s)
                   from unnest(array['agua_acueducto', 'alcantarillado', 'energia', 'gas', 'internet', 'basura', 'senal_celular']) s
                  where cardinality(coalesce(vi.servicios, '{}'::text[])) > 0 and not (s = any (vi.servicios))), '{}'::text[])
    || coalesce((select array_agg(distinct 'vriesgo:' || r) from unnest(coalesce(vi.riesgos, '{}'::text[])) r), '{}'::text[])
    || coalesce((select array_agg(distinct 'ntema:' || n.tema) from public.necesidades n
                  where n.vivienda_id = vi.id and n.eliminado_en is null and n.tema is not null), '{}'::text[])
  from public.viviendas vi where vi.id = p_id
$$;
revoke all on function public._clases_vivienda(uuid) from public, anon, authenticated;

-- ======================================================================= lista de personas: más filtros

-- Igual que 0022, más: «vclase» (una clase de su vivienda), «lugar» (urbana, rural o fuera) y el periodo en que se
-- registró («fecha_desde», «fecha_hasta»), para que cada cifra de las estadísticas abra exactamente su lista.
create or replace function public.rpc_personas_lista(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean;
  v_texto text := nullif(btrim(coalesce(p ->> 'texto', '')), '');
  v_clase text := nullif(btrim(coalesce(p ->> 'clase', '')), '');
  v_vclase text := nullif(btrim(coalesce(p ->> 'vclase', '')), '');
  v_lugar text := nullif(btrim(coalesce(p ->> 'lugar', '')), '');
  v_fd date;
  v_fh date;
  v_norm text;
  v_hash text;
  v_limite int := least(greatest(coalesce(nullif(p ->> 'limite', '')::int, 50), 1), 200);
  v_desde int := greatest(coalesce(nullif(p ->> 'desde', '')::int, 0), 0);
  v_total int;
  v_filas jsonb;
  v_completas int;
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  begin
    v_fd := nullif(p ->> 'fecha_desde', '')::date;
    v_fh := nullif(p ->> 'fecha_hasta', '')::date;
  exception when others then
    raise exception 'La fecha no es válida';
  end;
  v_staff := public.es_staff();
  if v_texto is not null and regexp_replace(v_texto, '[\s.]', '', 'g') ~ '^\d{6,10}$' then
    v_hash := public._hash(regexp_replace(v_texto, '\D', '', 'g'));
  end if;
  v_norm := public._norm(v_texto);

  with base as materialized (
    select pe.id, pe.primer_nombre, pe.segundo_nombre, pe.primer_apellido, pe.segundo_apellido, pe.apodo, pe.cedula_hash,
           pe.puesto_votacion, pe.mesa_votacion, pe.vota_en_pijao, pe.estado, pe.creado_por, pe.vivienda_id, pe.vive_en_otra_ciudad,
           pe.creado_en, vi.barrio_vereda, vi.referencia, vi.zona_id, vi.zona_urbana_rural,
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
       and (v_vclase is null or (b.completo and b.vivienda_id is not null and v_vclase = any (public._clases_vivienda(b.vivienda_id))))
       and (v_lugar is null
            or (v_lugar = 'fuera' and (b.vivienda_id is null or nullif(btrim(b.vive_en_otra_ciudad), '') is not null))
            or (v_lugar in ('urbana', 'rural') and b.zona_urbana_rural = v_lugar and nullif(btrim(b.vive_en_otra_ciudad), '') is null))
       and (v_fd is null or (b.creado_en at time zone 'America/Bogota')::date >= v_fd)
       and (v_fh is null or (b.creado_en at time zone 'America/Bogota')::date <= v_fh)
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

-- ======================================================================= estadísticas

-- p: {fecha_desde?, fecha_hasta?, lugar? ('urbana'|'rural'|'fuera'), vereda?}. Solo cifras agregadas, nunca personas.
create or replace function public.rpc_estadisticas(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean;
  v_fd date;
  v_fh date;
  v_lugar text := nullif(btrim(coalesce(p ->> 'lugar', '')), '');
  v_vereda text := nullif(btrim(coalesce(p ->> 'vereda', '')), '');
  v_hoy date := public._hoy_co();
  v jsonb;
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  begin
    v_fd := nullif(p ->> 'fecha_desde', '')::date;
    v_fh := nullif(p ->> 'fecha_hasta', '')::date;
  exception when others then
    raise exception 'La fecha no es válida';
  end;
  if v_lugar is not null and v_lugar not in ('urbana', 'rural', 'fuera') then raise exception 'Lugar no válido'; end if;
  v_staff := public.es_staff();

  with
  vivl as materialized (   -- viviendas del lugar elegido (sin mirar quién las registró)
    select vi.* from public.viviendas vi
     where vi.eliminado_en is null
       and (v_lugar is null or (v_lugar in ('urbana', 'rural') and vi.zona_urbana_rural = v_lugar))
       and (v_vereda is null or public._norm(vi.barrio_vereda) = public._norm(v_vereda))
  ),
  viv as materialized (    -- las que cuentan: de quien consulta (o todas para la dirección) y del periodo
    select * from vivl
     where (v_staff or creado_por = v_uid)
       and (v_fd is null or (creado_en at time zone 'America/Bogota')::date >= v_fd)
       and (v_fh is null or (creado_en at time zone 'America/Bogota')::date <= v_fh)
  ),
  per as materialized (
    select pe.id, pe.puesto_votacion, pe.mesa_votacion, pe.vota_en_pijao, vi.barrio_vereda,
           public.tiene_permiso('O-02', vi.zona_id) as sens,
           public._clases_persona(pe.id, public.tiene_permiso('O-02', vi.zona_id)) as clases
      from public.personas pe left join public.viviendas vi on vi.id = pe.vivienda_id
     where pe.eliminado_en is null and pe.estado <> 'solicito_eliminacion' and (v_staff or pe.creado_por = v_uid)
       and (v_lugar is null
            or (v_lugar = 'fuera' and (pe.vivienda_id is null or nullif(btrim(pe.vive_en_otra_ciudad), '') is not null))
            or (v_lugar in ('urbana', 'rural') and vi.zona_urbana_rural = v_lugar and nullif(btrim(pe.vive_en_otra_ciudad), '') is null))
       and (v_vereda is null or public._norm(vi.barrio_vereda) = public._norm(v_vereda))
       and (v_fd is null or (pe.creado_en at time zone 'America/Bogota')::date >= v_fd)
       and (v_fh is null or (pe.creado_en at time zone 'America/Bogota')::date <= v_fh)
  ),
  vcl as (select unnest(public._clases_vivienda(viv.id)) as c from viv),
  hog as materialized (select h.* from public.hogares h join viv on viv.id = h.vivienda_id where h.eliminado_en is null),
  vis as materialized (
    select x.*, vi.barrio_vereda from public.visitas x join vivl vi on vi.id = x.vivienda_id
     where x.eliminado_en is null and (v_staff or x.usuario_id = v_uid)
       and (v_fd is null or (x.fecha at time zone 'America/Bogota')::date >= v_fd)
       and (v_fh is null or (x.fecha at time zone 'America/Bogota')::date <= v_fh)
  ),
  nec as materialized (
    select n.*, vi.barrio_vereda from public.necesidades n left join vivl vi on vi.id = n.vivienda_id
     where n.eliminado_en is null and (v_staff or n.creado_por = v_uid)
       and ((v_lugar is null and v_vereda is null) or vi.id is not null)
       and (v_fd is null or (n.creado_en at time zone 'America/Bogota')::date >= v_fd)
       and (v_fh is null or (n.creado_en at time zone 'America/Bogota')::date <= v_fh)
  ),
  pue as (select btrim(puesto_votacion) as pu, count(*)::int as n from per where nullif(btrim(puesto_votacion), '') is not null group by 1),
  mes as (select btrim(puesto_votacion) as pu, btrim(mesa_votacion) as m, count(*)::int as k from per
           where nullif(btrim(puesto_votacion), '') is not null and nullif(btrim(mesa_votacion), '') is not null group by 1, 2)
  select jsonb_build_object(
    'alcance', case when v_staff then 'campana' else 'propio' end,
    'sensibles', v_staff or coalesce((select bool_or(sens) from per), false),
    'personas', (select count(*) from per),
    'clases', coalesce((select jsonb_object_agg(z.c, z.n) from (select c, count(*) as n from per, unnest(per.clases) c group by c) z), '{}'::jsonb),
    'viviendas', (select count(*) from viv),
    'viviendas_con_predio', (select count(*) from viv where referencia like 'Predio IGAC %'),
    'vclases', coalesce((select jsonb_object_agg(z.c, z.n) from (select c, count(*) as n from vcl group by c) z), '{}'::jsonb),
    'hogares', jsonb_build_object(
      'total', (select count(*) from hog),
      'personas', coalesce((select sum(total_personas) from hog), 0),
      'menores', jsonb_build_object(
        '0-5', coalesce((select sum(coalesce((edades ->> '0-5')::int, 0)) from hog), 0),
        '6-12', coalesce((select sum(coalesce((edades ->> '6-12')::int, 0)) from hog), 0),
        '13-17', coalesce((select sum(coalesce((edades ->> '13-17')::int, 0)) from hog), 0)),
      'jefatura_femenina', (select count(*) from hog where jefatura_femenina),
      'con_mascotas', (select count(*) from hog where nullif(btrim(mascotas ->> 'texto'), '') is not null),
      'familiares_fuera', (select count(*) from hog where nullif(btrim(familiares_fuera ->> 'texto'), '') is not null),
      'votantes_pijao', coalesce((select sum(votantes_pijao_est) from hog), 0),
      'votantes_otro', coalesce((select sum(votantes_otro_mpio_est) from hog), 0),
      'votantes_no_sabe', coalesce((select sum(votantes_no_sabe_est) from hog), 0),
      'primeros_votantes', coalesce((select sum(futuros_primeros_votantes) from hog), 0),
      'sosten_ocupacion', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(sosten_ocupacion, 'sin_dato') as k, count(*) as n from hog group by 1) z), '{}'::jsonb),
      'sosten_laboral', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(sosten_situacion_laboral, 'sin_dato') as k, count(*) as n from hog group by 1) z), '{}'::jsonb)),
    'votacion', jsonb_build_object(
      'puestos', coalesce((select jsonb_agg(jsonb_build_object('puesto', pue.pu, 'personas', pue.n,
                   'mesas', coalesce((select jsonb_agg(jsonb_build_object('mesa', mes.m, 'personas', mes.k)
                                                       order by nullif(regexp_replace(mes.m, '\D', '', 'g'), '')::int nulls last, mes.m)
                                        from mes where mes.pu = pue.pu), '[]'::jsonb)) order by pue.n desc, pue.pu) from pue), '[]'::jsonb),
      'por_vereda', coalesce((select jsonb_agg(z.x order by z.n desc) from (
          select jsonb_build_object('vereda', coalesce(nullif(barrio_vereda, ''), 'Sin vereda'), 'personas', count(*),
                   'vota_si', count(*) filter (where vota_en_pijao = 'si'),
                   'con_puesto', count(*) filter (where nullif(btrim(puesto_votacion), '') is not null)) as x, count(*) as n
            from per group by coalesce(nullif(barrio_vereda, ''), 'Sin vereda') order by count(*) desc limit 40) z), '[]'::jsonb)),
    'necesidades', jsonb_build_object(
      'total', (select count(*) from nec),
      'desea_respuesta', (select count(*) from nec where desea_respuesta),
      'tema', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(tema, 'otro') as k, count(*) as n from nec group by 1) z), '{}'::jsonb),
      'alcance', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(alcance, 'hogar') as k, count(*) as n from nec group by 1) z), '{}'::jsonb),
      'prioridad', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(prioridad::text, 'sin_dato') as k, count(*) as n from nec group by 1) z), '{}'::jsonb),
      'estado', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(estado, 'recibida') as k, count(*) as n from nec group by 1) z), '{}'::jsonb),
      'por_mes', (select jsonb_agg(jsonb_build_object('mes', to_char(s, 'YYYY-MM'),
                    'n', (select count(*) from nec where date_trunc('month', creado_en at time zone 'America/Bogota') = s)) order by s)
                    from generate_series(date_trunc('month', v_hoy::timestamp) - interval '5 months', date_trunc('month', v_hoy::timestamp), interval '1 month') s),
      'por_vereda', coalesce((select jsonb_agg(z.x order by z.n desc) from (
          select jsonb_build_object('vereda', coalesce(nullif(barrio_vereda, ''), 'Sin vereda'), 'n', count(*),
                   'tema', mode() within group (order by tema)) as x, count(*) as n
            from nec group by coalesce(nullif(barrio_vereda, ''), 'Sin vereda') order by count(*) desc limit 20) z), '[]'::jsonb)),
    'visitas', jsonb_build_object(
      'total', (select count(*) from vis),
      'con_conversacion', (select count(*) from vis where resultado in ('conversacion_completa', 'conversacion_breve', 'pidio_volver')),
      'volantes', (select count(*) from vis where volante_entregado),
      'semanas', (select jsonb_agg(jsonb_build_object('desde', s::date,
                    'n', (select count(*) from vis where (fecha at time zone 'America/Bogota')::date >= s::date
                                                    and (fecha at time zone 'America/Bogota')::date < s::date + 7)) order by s)
                    from generate_series(date_trunc('week', v_hoy::timestamp) - interval '7 weeks', date_trunc('week', v_hoy::timestamp), interval '1 week') s),
      'resultado', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(resultado, 'sin_dato') as k, count(*) as n from vis group by 1) z), '{}'::jsonb),
      'calidad', coalesce((select jsonb_object_agg(z.k, z.n) from (select coalesce(calidad, 'sin_dato') as k, count(*) as n from vis group by 1) z), '{}'::jsonb),
      'horario', coalesce((select jsonb_object_agg(z.k, z.n) from (
          select case when extract(hour from fecha at time zone 'America/Bogota') < 12 then 'manana'
                      when extract(hour from fecha at time zone 'America/Bogota') < 18 then 'tarde' else 'noche' end as k, count(*) as n
            from vis group by 1) z), '{}'::jsonb),
      'por_vereda', coalesce((select jsonb_object_agg(z.k, z.n) from (
          select coalesce(nullif(barrio_vereda, ''), 'Sin vereda') as k, count(*) as n from vis group by 1 order by 2 desc limit 30) z), '{}'::jsonb)),
    'seguimientos', jsonb_build_object(
      'pendientes', (select count(*) from viv where estado = 'requiere_seguimiento'),
      'vencidos', (select count(*) from viv vi where vi.estado = 'requiere_seguimiento'
                     and exists (select 1 from public.visitas x where x.vivienda_id = vi.id and x.eliminado_en is null and x.seguimiento_requerido
                                    and x.seguimiento_fecha < now()
                                    and x.fecha = (select max(y.fecha) from public.visitas y where y.vivienda_id = vi.id and y.eliminado_en is null)))),
    'autorizaciones', jsonb_build_object(
      'proposito', coalesce((select jsonb_object_agg(z.k, z.n) from (select c.proposito as k, count(*) as n from public.consentimientos c
                     join per on per.id = c.persona_id where c.estado = 'vigente' group by 1) z), '{}'::jsonb),
      'metodo', coalesce((select jsonb_object_agg(z.k, z.n) from (select c.metodo as k, count(*) as n from public.consentimientos c
                     join per on per.id = c.persona_id where c.estado = 'vigente' group by 1) z), '{}'::jsonb)),
    'equipo', case when v_staff then jsonb_build_object(
      'activos_semana', (select count(distinct usuario_id) from public.visitas where eliminado_en is null and fecha > now() - interval '7 days'),
      'colaboradores', coalesce((select jsonb_agg(z.x order by z.n desc) from (
          select jsonb_build_object('nombre', coalesce(pf.nombre_completo, 'Sin nombre'), 'visitas', count(*),
                   'conversaciones', count(*) filter (where vis.resultado in ('conversacion_completa', 'conversacion_breve', 'pidio_volver')),
                   'completas', count(*) filter (where vis.calidad = 'verde')) as x, count(*) as n
            from vis left join public.perfiles pf on pf.id = vis.usuario_id group by pf.id, pf.nombre_completo order by count(*) desc limit 40) z), '[]'::jsonb),
      'jornadas', coalesce((select jsonb_agg(z.x order by z.h desc) from (
          select jsonb_build_object('nombre', coalesce(pf.nombre_completo, 'Sin nombre'), 'jornadas', count(*),
                   'horas', round((sum(extract(epoch from (coalesce(j.fin, least(now(), j.inicio + interval '12 hours')) - j.inicio))) / 3600)::numeric, 1)) as x,
                 sum(extract(epoch from (coalesce(j.fin, least(now(), j.inicio + interval '12 hours')) - j.inicio))) as h
            from public.jornadas j left join public.perfiles pf on pf.id = j.usuario_id
           where (v_fd is null or (j.inicio at time zone 'America/Bogota')::date >= v_fd)
             and (v_fh is null or (j.inicio at time zone 'America/Bogota')::date <= v_fh)
           group by pf.id, pf.nombre_completo order by 2 desc limit 40) z), '[]'::jsonb),
      'verificaciones', coalesce((select jsonb_object_agg(z.k, z.n) from (select estado as k, count(*) as n from public.verificaciones
                     where (v_fd is null or semana >= v_fd) and (v_fh is null or semana <= v_fh) group by 1) z), '{}'::jsonb),
      'alertas', coalesce((select jsonb_object_agg(z.k, z.n) from (select tipo as k, count(*) as n from public.alertas_calidad
                     where resuelta_en is null group by 1) z), '{}'::jsonb),
      'fusiones', (select count(*) from public.fusiones),
      'sos', (select count(*) from public.sos_alertas where (v_fd is null or (creada_en at time zone 'America/Bogota')::date >= v_fd)
                                                     and (v_fh is null or (creada_en at time zone 'America/Bogota')::date <= v_fh)),
      'incidentes', coalesce((select jsonb_object_agg(z.k, z.n) from (select tipo as k, count(*) as n from public.incidentes
                     where (v_fd is null or (creado_en at time zone 'America/Bogota')::date >= v_fd)
                       and (v_fh is null or (creado_en at time zone 'America/Bogota')::date <= v_fh) group by 1) z), '{}'::jsonb),
      'tareas', coalesce((select jsonb_object_agg(z.k, z.n) from (select estado as k, count(*) as n from public.tareas group by 1) z), '{}'::jsonb),
      'eventos', (select count(*) from public.eventos where eliminado_en is null
                    and (v_fd is null or (inicio at time zone 'America/Bogota')::date >= v_fd)
                    and (v_fh is null or (inicio at time zone 'America/Bogota')::date <= v_fh))) end
  ) into v;
  return v;
end $$;

-- El documento exportado queda en la auditoría (quién, cuándo y con qué filtros; nunca las cifras).
create or replace function public.rpc_estadisticas_exportadas(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.mi_rol() is null then raise exception 'Cuenta no activa' using errcode = '42501'; end if;
  perform public.fn_auditar('exportar_estadisticas', 'estadisticas', null, jsonb_build_object('filtros', coalesce(p, '{}'::jsonb)));
  return jsonb_build_object('ok', true);
end $$;

update public.configuracion set valor = '23', actualizado_en = now() where clave = 'esquema_version';

revoke all on function public.rpc_estadisticas(jsonb), public.rpc_estadisticas_exportadas(jsonb) from public, anon;
grant execute on function public.rpc_estadisticas(jsonb), public.rpc_estadisticas_exportadas(jsonb) to authenticated;
