-- Debit is a label on a cash-account instrument, not a new ledger type.
alter table public.medio_de_pago
  add column es_debito boolean not null default false,
  add constraint medio_debito_es_cuenta check (not es_debito or tipo = 'cuenta');

create function public.crear_medio_debito(
  p_nombre text, p_owner_tipo text, p_owner_miembro_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_medio jsonb;
begin
  -- Reuse ownership, tenant checks, uniqueness and the household lane lock.
  v_medio := public.crear_medio_de_pago(p_nombre, 'cuenta', p_owner_tipo, p_owner_miembro_id);
  update public.medio_de_pago set es_debito = true where id = (v_medio ->> 'id')::uuid;
  return v_medio || pg_catalog.jsonb_build_object('es_debito', true);
end;
$$;

create function public.editar_medio_modalidad(
  p_medio_id uuid, p_nombre text, p_owner_tipo text, p_owner_miembro_id uuid, p_es_debito boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_medio jsonb;
begin
  v_medio := public.editar_medio_de_pago(p_medio_id, p_nombre, p_owner_tipo, p_owner_miembro_id);
  if p_es_debito is null or v_medio ->> 'tipo' <> 'cuenta' then
    raise exception 'modalidad de medio inválida' using errcode = '22023';
  end if;
  update public.medio_de_pago set es_debito = p_es_debito where id = p_medio_id;
  return v_medio || pg_catalog.jsonb_build_object('es_debito', p_es_debito);
end;
$$;

revoke all on function public.crear_medio_debito(text, text, uuid),
  public.editar_medio_modalidad(uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.crear_medio_debito(text, text, uuid),
  public.editar_medio_modalidad(uuid, text, text, uuid, boolean) to authenticated;
