-- Reorder the active catalog without changing historical category references.
create function public.reordenar_categorias(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.miembro;
begin
  select m.* into v_actor from public.miembro m
   where m.usuario_id = auth.uid() and m.activo and m.eliminado_en is null;
  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  if coalesce(cardinality(p_ids), 0) = 0
     or cardinality(p_ids) <> (select count(distinct id) from unnest(p_ids) as t(id))
     or cardinality(p_ids) <> (
       select count(*) from public.categoria c
        where c.hogar_id = v_actor.hogar_id and c.activa and c.eliminado_en is null
     )
     or cardinality(p_ids) <> (
       select count(*) from public.categoria c
        where c.hogar_id = v_actor.hogar_id and c.activa and c.eliminado_en is null
          and c.id = any(p_ids)
     ) then
    raise exception 'la lista de categorías activas cambió' using errcode = '22023';
  end if;

  update public.categoria c
     set orden = t.pos::integer, actualizado_en = now(), actualizado_por = v_actor.id
    from unnest(p_ids) with ordinality as t(id, pos)
   where c.hogar_id = v_actor.hogar_id and c.id = t.id and c.orden <> t.pos;
end;
$$;

revoke all on function public.reordenar_categorias(uuid[]) from public, anon;
grant execute on function public.reordenar_categorias(uuid[]) to authenticated;
