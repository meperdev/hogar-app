-- Un solo orden para todo lo que Compra ofrece para pagar.
--
-- Compra mezcla medios de contado (`medio_de_pago`) y obligaciones (`pasivo`:
-- tarjetas y préstamos), pero solo los primeros tenían `orden`. `pasivo.orden`
-- es presentación: nulo = sin posición guardada (va después de los ordenados).
-- No toca saldos, planes, cuotas ni pagos.
--
-- El límite de bloqueo va dentro de un bloque por el mismo motivo que en
-- 20261203120000_tarjetas_pago_mensual.sql.
do $$
begin
  perform pg_catalog.set_config('lock_timeout', '5s', true);
  alter table public.pasivo add column orden integer;
end;
$$;

-- Guarda el orden de una lista mezclada. Solo acepta medios del hogar y
-- obligaciones que el actor puede ver: del hogar o personales suyas.
create function public.reordenar_medios_de_compra(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor record;
  v_total integer := coalesce(pg_catalog.cardinality(p_ids), 0);
  v_medios integer;
  v_pasivos integer;
begin
  if auth.uid() is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id into v_actor
    from public.miembro m
   where m.usuario_id = auth.uid() and m.activo and m.eliminado_en is null
   limit 1;
  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if v_total = 0
     or v_total <> (select count(distinct t.id) from pg_catalog.unnest(p_ids) as t(id)) then
    raise exception 'la lista de medios está vacía o tiene repetidos' using errcode = '22023';
  end if;

  -- Orden de bloqueo del sistema: carril del hogar, carril personal del actor y
  -- luego los pasivos por id. Los carriles se toman solo si la lista los toca.
  if exists (
    select 1 from public.medio_de_pago mp
     where mp.hogar_id = v_actor.hogar_id and mp.id = any(p_ids)
  ) or exists (
    select 1 from public.pasivo p
     where p.hogar_id = v_actor.hogar_id and p.ambito = 'hogar' and p.id = any(p_ids)
  ) then
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;
  if exists (
    select 1 from public.pasivo p
     where p.hogar_id = v_actor.hogar_id and p.ambito = 'personal'
       and p.owner_miembro_id = v_actor.id and p.id = any(p_ids)
  ) then
    perform 1 from public.personal_seq
     where hogar_id = v_actor.hogar_id and miembro_id = v_actor.id for update;
  end if;
  perform 1 from public.pasivo p
   where p.hogar_id = v_actor.hogar_id and p.id = any(p_ids)
     and (p.ambito = 'hogar' or p.owner_miembro_id = v_actor.id)
   order by p.id
     for update;

  select count(*) into v_medios from public.medio_de_pago mp
   where mp.hogar_id = v_actor.hogar_id and mp.eliminado_en is null and mp.id = any(p_ids);
  select count(*) into v_pasivos from public.pasivo p
   where p.hogar_id = v_actor.hogar_id and p.eliminado_en is null and p.id = any(p_ids)
     and (p.ambito = 'hogar' or p.owner_miembro_id = v_actor.id);
  if v_medios + v_pasivos <> v_total then
    raise exception 'medio de pago no encontrado' using errcode = '22023';
  end if;

  update public.medio_de_pago mp
     set orden = (t.pos - 1)::smallint, actualizado_en = now(), actualizado_por = v_actor.id
    from pg_catalog.unnest(p_ids) with ordinality as t(id, pos)
   where mp.hogar_id = v_actor.hogar_id and mp.id = t.id
     and mp.orden is distinct from (t.pos - 1)::smallint;

  -- Solo las filas que cambian: cada escritura mueve `seq`, que protege la
  -- edición simultánea de la obligación.
  update public.pasivo p
     set orden = (t.pos - 1)::integer, actualizado_en = now(), actualizado_por = v_actor.id
    from pg_catalog.unnest(p_ids) with ordinality as t(id, pos)
   where p.hogar_id = v_actor.hogar_id and p.id = t.id
     and p.orden is distinct from (t.pos - 1)::integer;
end;
$$;

revoke all on function public.reordenar_medios_de_compra(uuid[]) from public, anon;
grant execute on function public.reordenar_medios_de_compra(uuid[]) to authenticated;
