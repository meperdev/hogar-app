-- Keep archived references available to historical expense readers.
alter table public.categoria
  add column retirada_del_catalogo boolean not null default false,
  add constraint categoria_retirada_inactiva check (not retirada_del_catalogo or not activa);
alter table public.medio_de_pago
  add column retirado_del_catalogo boolean not null default false,
  add constraint medio_retirado_inactivo check (not retirado_del_catalogo or not activo);

create function public.retirar_categoria(p_categoria_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Existing RPC validates household membership and protects the last category.
  perform public.eliminar_categoria(p_categoria_id);
  update public.categoria set retirada_del_catalogo = true where id = p_categoria_id;
end;
$$;

create function public.retirar_medio_de_pago(p_medio_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Existing RPC validates ownership and serializes catalog changes.
  perform public.archivar_medio_de_pago(p_medio_id, false);
  update public.medio_de_pago set retirado_del_catalogo = true where id = p_medio_id;
end;
$$;

revoke all on function public.retirar_categoria(uuid), public.retirar_medio_de_pago(uuid) from public, anon;
grant execute on function public.retirar_categoria(uuid), public.retirar_medio_de_pago(uuid) to authenticated;
