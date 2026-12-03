-- Pijao Nos Une · 0027 · Anuncios con foto, publicados desde la app (pedido del dueño, 3 de diciembre de 2026)
--
-- «Desde administrador y desde director que se puedan publicar anuncios que tengan su foto… para registrar cosas que yo
-- hago y que toda la gente lo vea»: el anuncio puede llevar una imagen (opcional). La imagen va en un espacio privado
-- «anuncios»: la ve cualquier cuenta activa del equipo (con un enlace temporal) y solo la sube el Director, el
-- Administrador o quien tenga el permiso O-11. Los eventos ya se podían crear con rpc_evento_guardar (0019): la app
-- 0.26.0 agrega la pantalla.

alter table public.anuncios add column if not exists imagen_path text;

insert into storage.buckets (id, name, public) values ('anuncios', 'anuncios', false) on conflict (id) do nothing;

drop policy if exists pijao_anuncios_leer on storage.objects;
create policy pijao_anuncios_leer on storage.objects for select to authenticated
  using (bucket_id = 'anuncios' and public.mi_rol() is not null);
drop policy if exists pijao_anuncios_subir on storage.objects;
create policy pijao_anuncios_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'anuncios' and (public.es_staff() or public.tiene_permiso('O-11'))
              and name like 'anuncios/%' and lower(name) like '%.jpg');

-- Igual que antes, más la imagen (solo una ruta del espacio «anuncios») y la auditoría.
create or replace function public.rpc_crear_anuncio(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid := coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid()); v_img text := nullif(p ->> 'imagen_path', '');
begin
  perform public._exigir_staff_o('O-11');
  if length(btrim(coalesce(p ->> 'titulo', ''))) < 3 then raise exception 'Escriba el título del anuncio'; end if;
  if v_img is not null and v_img !~ '^anuncios/[0-9a-f-]{36}\.jpg$' then raise exception 'La imagen del anuncio no es válida'; end if;
  insert into public.anuncios (id, titulo, texto, prioridad, zona_id, fijado, caduca_en, creado_por, imagen_path)
  values (v_id, left(btrim(p ->> 'titulo'), 160), left(p ->> 'texto', 4000), coalesce(p ->> 'prioridad', 'normal'), nullif(p ->> 'zona_id', '')::uuid,
          coalesce((p ->> 'fijado')::boolean, false), nullif(p ->> 'caduca_en', '')::timestamptz, auth.uid(), v_img)
  on conflict (id) do nothing;
  perform public.fn_auditar('crear_anuncio', 'anuncio', v_id::text, jsonb_build_object('con_imagen', v_img is not null));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.rpc_crear_anuncio(jsonb) from public, anon;
grant execute on function public.rpc_crear_anuncio(jsonb) to authenticated;

update public.configuracion set valor = '27', actualizado_en = now() where clave = 'esquema_version';
