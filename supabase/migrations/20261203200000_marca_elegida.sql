-- Logo que una persona eligió para un comercio o un medio de pago.
-- Nulo = la app adivina la marca por el nombre, como hasta ahora.
-- 'sin-logo' = la persona pidió no mostrar ninguna marca.
-- La lista de marcas vive en la app: aquí solo se guarda una clave con forma
-- válida, y una clave que la app no conoce vuelve a adivinarse por el nombre.

alter table public.comercio_frecuente
  add column marca text,
  add constraint comercio_frecuente_marca_check
    check (marca is null or (marca ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and pg_catalog.length(marca) <= 40));

alter table public.medio_de_pago
  add column marca text,
  add constraint medio_de_pago_marca_check
    check (marca is null or (marca ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and pg_catalog.length(marca) <= 40));

-- Elegir la marca es un RPC aparte: crear y editar conservan su firma, y una
-- versión vieja de la app nunca borra una marca al editar un nombre.

create function public.elegir_marca_comercio(p_comercio_id uuid, p_marca text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_marca is not null
     and (p_marca !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or pg_catalog.length(p_marca) > 40) then
    raise exception 'marca inválida' using errcode = '22023';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;

  update public.comercio_frecuente
     set marca = p_marca,
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where id = p_comercio_id
     and hogar_id = v_actor.hogar_id
     and eliminado_en is null;

  if not found then
    raise exception 'comercio no encontrado' using errcode = '22023';
  end if;

  return pg_catalog.jsonb_build_object('id', p_comercio_id, 'marca', p_marca);
end;
$$;

create function public.elegir_marca_medio(p_medio_id uuid, p_marca text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_medio public.medio_de_pago;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id, m.rol into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_marca is not null
     and (p_marca !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or pg_catalog.length(p_marca) > 40) then
    raise exception 'marca inválida' using errcode = '22023';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;

  select * into v_medio
    from public.medio_de_pago mp
   where mp.id = p_medio_id
     and mp.hogar_id = v_actor.hogar_id
     and mp.eliminado_en is null
   for update;

  if not found then
    raise exception 'medio de pago no encontrado' using errcode = '22023';
  end if;

  -- Misma regla que `editar_medio_de_pago`: el dueño o un administrador.
  if v_medio.owner_miembro_id is distinct from v_actor.id and v_actor.rol <> 'admin' then
    raise exception 'solo el dueño o un administrador puede modificar este medio' using errcode = '42501';
  end if;

  update public.medio_de_pago
     set marca = p_marca,
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where id = v_medio.id
     and hogar_id = v_actor.hogar_id;

  return pg_catalog.jsonb_build_object('id', v_medio.id, 'marca', p_marca);
end;
$$;

revoke all on function public.elegir_marca_comercio(uuid, text),
  public.elegir_marca_medio(uuid, text) from public, anon;
grant execute on function public.elegir_marca_comercio(uuid, text),
  public.elegir_marca_medio(uuid, text) to authenticated;
