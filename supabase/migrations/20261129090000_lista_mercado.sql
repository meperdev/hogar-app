-- Lista de mercado: `item_lista` y `compra_item_lista`, RLS, RPC
-- `sync_push_lista` (altas y tombstones de ítems) y extensión aditiva de
-- `sync_push` para crear los vínculos junto con la compra.
-- Referencias: docs/plans/2026-11-29-lista-mercado-design.md §Modelo y §Errores,
-- odd/tasks/lista-mercado.md (S5, S6, S8) e invariantes L1..L5.
--
-- Convención de conflicto de `sync_push_lista`: un `item_lista_eliminar` exige
-- que la fila exista en el hogar, esté viva y conserve el `seq` observado por
-- el cliente. Cualquier otro caso rechaza el lote completo con
-- `private.rechazo('conflicto', '...')`, igual que `sync_push_balance` y
-- `sync_push_obligaciones`: el payload es `{estado, motivo, detalle}` y no
-- incluye la versión del servidor; el cliente refresca y reintenta sobre la
-- versión vigente.

-- ---------------------------------------------------------------------------
-- ItemLista (§Modelo): carril del hogar, con tombstone. El estado
-- comprado/pendiente se deriva de `compra_item_lista`, nunca se guarda.
-- ---------------------------------------------------------------------------

create table public.item_lista (
  id uuid primary key,
  hogar_id uuid not null references public.hogar (id),
  nombre text not null
    constraint item_lista_nombre_check check (private.nombre_visible(nombre)),
  cantidad text
    constraint item_lista_cantidad_check check (
      cantidad is null
      or (cantidad ~ '[^[:space:]]' and pg_catalog.char_length(cantidad) <= 40)
    ),
  item_despensa_id uuid,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  eliminado_en timestamptz,
  actualizado_por uuid not null,
  seq bigint not null default 0,
  constraint item_lista_hogar_id_id_key unique (hogar_id, id),
  constraint item_lista_item_despensa_fkey
    foreign key (hogar_id, item_despensa_id) references public.item_despensa (hogar_id, id),
  constraint item_lista_actualizado_por_fkey
    foreign key (hogar_id, actualizado_por) references public.miembro (hogar_id, id)
);

create trigger item_lista_tenencia before update on public.item_lista
  for each row execute function private.tenencia_inmutable();
create trigger item_lista_seq before insert or update on public.item_lista
  for each row execute function private.fundacion_seq_hogar();

-- ---------------------------------------------------------------------------
-- CompraItemLista (§Modelo): carril del hogar y de solo inserción (L2).
-- El precio de referencia es informativo: nunca suma a ningún total (L1).
-- ---------------------------------------------------------------------------

create table public.compra_item_lista (
  id uuid primary key,
  hogar_id uuid not null references public.hogar (id),
  compra_id uuid not null,
  item_lista_id uuid not null,
  precio_referencia bigint
    constraint compra_item_lista_precio_referencia_check
    check (precio_referencia is null or precio_referencia > 0),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  eliminado_en timestamptz,
  actualizado_por uuid not null,
  seq bigint not null default 0,
  constraint compra_item_lista_hogar_id_id_key unique (hogar_id, id),
  constraint compra_item_lista_compra_fkey
    foreign key (hogar_id, compra_id) references public.compra (hogar_id, id),
  constraint compra_item_lista_item_fkey
    foreign key (hogar_id, item_lista_id) references public.item_lista (hogar_id, id),
  constraint compra_item_lista_actualizado_por_fkey
    foreign key (hogar_id, actualizado_por) references public.miembro (hogar_id, id)
);

-- Único entre vínculos vigentes (L4 permite dos compras con el mismo ítem).
create unique index compra_item_lista_vigente_key
  on public.compra_item_lista (compra_id, item_lista_id)
  where eliminado_en is null;

-- L2: un vínculo es de solo inserción: no se actualiza ni se borra.
create function private.compra_item_lista_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'un vínculo de lista es de solo inserción: no se borra' using errcode = '23514';
  end if;
  raise exception 'un vínculo de lista es de solo inserción: no se actualiza' using errcode = '23514';
end;
$$;

create trigger compra_item_lista_tenencia before update on public.compra_item_lista
  for each row execute function private.tenencia_inmutable();
create trigger compra_item_lista_inmutable before update or delete on public.compra_item_lista
  for each row execute function private.compra_item_lista_inmutable();
create trigger compra_item_lista_seq before insert or update on public.compra_item_lista
  for each row execute function private.fundacion_seq_hogar();

-- ---------------------------------------------------------------------------
-- L3 diferida: el vínculo solo admite compras de ámbito 'hogar'. La misma
-- compra puede insertarse en el mismo lote, antes del vínculo.
-- ---------------------------------------------------------------------------

create function private.validar_compra_item_lista()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ambito text;
begin
  select c.ambito into v_ambito
    from public.compra c
   where c.id = new.compra_id and c.hogar_id = new.hogar_id;

  if not found then
    raise exception 'compra asociada al vínculo de lista inexistente' using errcode = '23503';
  end if;

  if v_ambito is distinct from 'hogar' then
    raise exception 'el vínculo de lista exige una compra de ámbito hogar' using errcode = '23514';
  end if;

  return null;
end;
$$;

create constraint trigger compra_item_lista_compra_hogar
  after insert on public.compra_item_lista
  deferrable initially deferred
  for each row execute function private.validar_compra_item_lista();

-- ---------------------------------------------------------------------------
-- L3 también al editar la compra: una compra con vínculos vivos no puede
-- dejar de ser del hogar. Las compras sin vínculos conservan su libertad y
-- anular/editar (que no tocan `ambito`) siguen funcionando.
-- ---------------------------------------------------------------------------

create function private.compra_ambito_con_vinculos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.ambito is distinct from old.ambito
     and new.ambito is distinct from 'hogar'
     and exists (
       select 1
         from public.compra_item_lista l
        where l.hogar_id = old.hogar_id
          and l.compra_id = old.id
          and l.eliminado_en is null) then
    raise exception 'una compra con vínculos de lista no puede dejar de ser del hogar'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger compra_ambito_con_vinculos before update on public.compra
  for each row execute function private.compra_ambito_con_vinculos();

-- ---------------------------------------------------------------------------
-- RLS (§5.9): una sola política de lectura por tabla, solo para authenticated.
-- ---------------------------------------------------------------------------

alter table public.item_lista enable row level security;
alter table public.compra_item_lista enable row level security;

create policy item_lista_lectura on public.item_lista for select to authenticated
  using (private.puede_ver(hogar_id, 'hogar', null));

create policy compra_item_lista_lectura on public.compra_item_lista for select to authenticated
  using (private.puede_ver(hogar_id, 'hogar', null));

-- ---------------------------------------------------------------------------
-- RPC `sync_push_lista`: alta de ítems y tombstone con conflicto de versión.
-- ---------------------------------------------------------------------------

create function public.sync_push_lista(p_lote jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_hogar_id uuid;
  v_lote_id uuid;
  v_tipo text;
  v_actor uuid;
  v_previo jsonb;
  v_filas jsonb;
  v_tabla text;
  v_items jsonb;
  v_salida jsonb := '[]'::jsonb;
  v_parcial jsonb;
  v_resultado jsonb;
  v_restriccion text;
  v_mensaje text;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  if pg_catalog.jsonb_typeof(p_lote) is distinct from 'object'
     or pg_catalog.jsonb_typeof(p_lote -> 'filas') is distinct from 'object' then
    return private.rechazo('invalido', 'forma del lote');
  end if;

  if (p_lote ->> 'schema_version') is distinct from '1' then
    return private.rechazo('actualizar_app');
  end if;

  v_tipo := p_lote ->> 'tipo';
  if v_tipo is null or v_tipo not in ('item_lista_alta', 'item_lista_eliminar') then
    return private.rechazo('invalido', 'tipo de lote no admitido');
  end if;

  begin
    v_hogar_id := (p_lote ->> 'hogar_id')::uuid;
    v_lote_id := (p_lote ->> 'lote_id')::uuid;
  exception when invalid_text_representation then
    return private.rechazo('invalido', 'identificadores del lote');
  end;

  if v_hogar_id is null or v_lote_id is null then
    return private.rechazo('invalido', 'identificadores del lote');
  end if;

  select m.id into v_actor
    from public.miembro m
   where m.hogar_id = v_hogar_id
     and m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null;

  if v_actor is null then
    return private.rechazo('no_autorizado');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'sync_push_lista:' || v_hogar_id::text || ':' || v_actor::text || ':' || v_lote_id::text, 0));

  select la.resultado into v_previo
    from public.lote_aplicado la
   where la.hogar_id = v_hogar_id
     and la.autor_miembro_id = v_actor
     and la.lote_id = v_lote_id;
  if found then
    -- `lote_aplicado` es compartido entre RPCs: solo un recibo de esta RPC
    -- (filas de `item_lista`) es un reintento; otro recibo nunca se devuelve
    -- como éxito de esta operación.
    if pg_catalog.jsonb_array_length(coalesce(v_previo -> 'filas', '[]'::jsonb)) = 0
       or exists (
         select 1 from pg_catalog.jsonb_array_elements(v_previo -> 'filas') f
          where f ->> 'tabla' is distinct from 'item_lista') then
      return private.rechazo('duplicado', 'lote_id usado por otra operación');
    end if;
    return v_previo;
  end if;

  v_filas := p_lote -> 'filas';
  for v_tabla in select pg_catalog.jsonb_object_keys(v_filas) loop
    if v_tabla <> 'item_lista' or pg_catalog.jsonb_typeof(v_filas -> v_tabla) <> 'array' then
      return private.rechazo('invalido', 'tabla no admitida para este lote: ' || v_tabla);
    end if;
  end loop;

  v_items := coalesce(v_filas -> 'item_lista', '[]'::jsonb);

  if pg_catalog.jsonb_array_length(v_items) not between 1 and 50 then
    return private.rechazo('invalido', 'un lote de lista lleva entre 1 y 50 filas');
  end if;

  if exists (
    select 1 from pg_catalog.jsonb_array_elements(v_items) e
     where pg_catalog.jsonb_typeof(e) <> 'object'
  ) then
    return private.rechazo('invalido', 'fila mal formada en el lote');
  end if;

  begin
    if v_tipo = 'item_lista_alta' then
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(v_items) e
         where pg_catalog.jsonb_typeof(e -> 'base_seq') is not null
           and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null'
      ) then
        return private.rechazo('invalido', 'solo altas: base_seq debe ser nulo');
      end if;

      -- El insumo de despensa referido debe existir vivo y activo en el hogar.
      if exists (
        select 1
          from pg_catalog.jsonb_to_recordset(v_items) as x (item_despensa_id uuid)
         where x.item_despensa_id is not null
           and not exists (
             select 1 from public.item_despensa it
              where it.id = x.item_despensa_id
                and it.hogar_id = v_hogar_id
                and it.activo
                and it.eliminado_en is null)
      ) then
        return private.rechazo('invalido', 'insumo de despensa inexistente');
      end if;

      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

      with ins as (
        insert into public.item_lista (
          id, hogar_id, nombre, cantidad, item_despensa_id, actualizado_por)
        select x.id, v_hogar_id, x.nombre, x.cantidad, x.item_despensa_id, v_actor
          from pg_catalog.jsonb_to_recordset(v_items) as x (
            id uuid, nombre text, cantidad text, item_despensa_id uuid)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'item_lista', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    else
      -- Pre-lock del carril del hogar ANTES de validar: el tombstone de un
      -- ítem concurrente ya commiteado es visible al validar, y el lote se
      -- rechaza completo sin escribir filas ni recibo.
      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

      if exists (
        select 1 from pg_catalog.jsonb_array_elements(v_items) e
         where pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from 'number'
      ) then
        return private.rechazo('invalido', 'la eliminación exige base_seq');
      end if;

      if (select count(*) - count(distinct e ->> 'id')
            from pg_catalog.jsonb_array_elements(v_items) e) > 0 then
        return private.rechazo('invalido', 'un ítem aparece dos veces en el lote');
      end if;

      -- Conflicto de versión: la fila debe existir viva en el hogar y conservar
      -- el `seq` que el cliente observó. Un ítem eliminado en otro dispositivo
      -- también cae aquí y el cliente refresca la lista.
      if exists (
        select 1
          from pg_catalog.jsonb_to_recordset(v_items) as x (id uuid, base_seq bigint)
         where not exists (
           select 1 from public.item_lista il
            where il.id = x.id
              and il.hogar_id = v_hogar_id
              and il.eliminado_en is null
              and il.seq = x.base_seq)
      ) then
        return private.rechazo('conflicto', 'el ítem de la lista cambió en el servidor');
      end if;

      with upd as (
        update public.item_lista il
           set eliminado_en = now(),
               actualizado_en = now(),
               actualizado_por = v_actor
          from pg_catalog.jsonb_to_recordset(v_items) as x (id uuid, base_seq bigint)
         where il.id = x.id
           and il.hogar_id = v_hogar_id
           and il.eliminado_en is null
           and il.seq = x.base_seq
        returning il.id, il.seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'item_lista', 'id', id, 'seq', seq))
        into v_parcial from upd;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
    end if;

    set constraints all immediate;

    v_resultado := pg_catalog.jsonb_build_object('estado', 'aplicado', 'filas', v_salida);

    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado);

    set constraints all deferred;
  exception
    when unique_violation then
      set constraints all deferred;
      get stacked diagnostics v_restriccion = constraint_name;
      return private.rechazo('duplicado', v_restriccion);
    when integrity_constraint_violation or data_exception then
      set constraints all deferred;
      get stacked diagnostics v_restriccion = constraint_name, v_mensaje = message_text;
      return private.rechazo('invalido', coalesce(nullif(v_restriccion, ''), v_mensaje));
  end;

  return v_resultado;
end;
$$;

-- ---------------------------------------------------------------------------
-- `sync_push` (versión 1): se conserva el cuerpo y solo se agrega el arreglo
-- opcional `compra_item_lista`. Un lote sin esa llave se comporta igual que
-- antes; con ella, cada vínculo debe ser de la compra del lote, de una compra
-- de ámbito hogar y de un ítem vivo del mismo hogar (L3, L5).
-- ---------------------------------------------------------------------------

create or replace function public.sync_push(p_lote jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_hogar_id uuid;
  v_lote_id uuid;
  v_actor uuid;
  v_previo jsonb;
  v_filas jsonb;
  v_tabla text;
  v_compras jsonb;
  v_planes jsonb;
  v_cuotas jsonb;
  v_costos jsonb;
  v_alias jsonb;
  v_links jsonb;
  v_salida jsonb := '[]'::jsonb;
  v_parcial jsonb;
  v_resultado jsonb;
  v_restriccion text;
  v_mensaje text;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  if pg_catalog.jsonb_typeof(p_lote) is distinct from 'object'
     or pg_catalog.jsonb_typeof(p_lote -> 'filas') is distinct from 'object' then
    return private.rechazo('invalido', 'forma del lote');
  end if;

  if (p_lote ->> 'schema_version') is distinct from '1' then
    return private.rechazo('actualizar_app');
  end if;

  begin
    v_hogar_id := (p_lote ->> 'hogar_id')::uuid;
    v_lote_id := (p_lote ->> 'lote_id')::uuid;
  exception when invalid_text_representation then
    return private.rechazo('invalido', 'identificadores del lote');
  end;

  if v_hogar_id is null or v_lote_id is null then
    return private.rechazo('invalido', 'identificadores del lote');
  end if;

  select m.id into v_actor
    from public.miembro m
   where m.hogar_id = v_hogar_id
     and m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null;

  if v_actor is null then
    return private.rechazo('no_autorizado');
  end if;

  -- Un mismo lote del mismo autor se serializa: un reintento que se cruza con
  -- el envío original espera su commit y devuelve el resultado guardado en vez
  -- de chocar con sus filas y responder 'duplicado'.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'sync_push:' || v_hogar_id::text || ':' || v_actor::text || ':' || v_lote_id::text, 0));

  -- Reintento del mismo autor: el resultado guardado, sin reevaluar. Solo un
  -- recibo de compra (con su fila `compra`) cuenta: un recibo de otra RPC con
  -- el mismo `lote_id` nunca confirma una compra que no se registró.
  select la.resultado into v_previo
    from public.lote_aplicado la
   where la.hogar_id = v_hogar_id
     and la.autor_miembro_id = v_actor
     and la.lote_id = v_lote_id;
  if found then
    if not exists (
      select 1 from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' = 'compra') then
      return private.rechazo('duplicado', 'lote_id usado por otra operación');
    end if;
    return v_previo;
  end if;

  v_filas := p_lote -> 'filas';
  for v_tabla in select pg_catalog.jsonb_object_keys(v_filas) loop
    if v_tabla not in ('compra', 'plan_de_cuotas', 'cuota', 'costo_financiero', 'alias_comercio', 'compra_item_lista')
       or pg_catalog.jsonb_typeof(v_filas -> v_tabla) <> 'array' then
      return private.rechazo('invalido', 'tabla no admitida: ' || v_tabla);
    end if;
  end loop;

  -- Versión 1: solo altas. Una fila con `base_seq` pide una actualización que
  -- esta versión no aplica; tratarla como alta crearía otro hecho de dinero.
  if exists (
    select 1
      from pg_catalog.jsonb_each(v_filas) t,
           pg_catalog.jsonb_array_elements(t.value) e
     where pg_catalog.jsonb_typeof(e) <> 'object'
        or pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from null
           and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null'
  ) then
    return private.rechazo('invalido', 'solo altas: base_seq debe ser nulo');
  end if;

  v_compras := coalesce(v_filas -> 'compra', '[]'::jsonb);
  v_planes := coalesce(v_filas -> 'plan_de_cuotas', '[]'::jsonb);
  v_cuotas := coalesce(v_filas -> 'cuota', '[]'::jsonb);
  v_costos := coalesce(v_filas -> 'costo_financiero', '[]'::jsonb);
  v_alias := coalesce(v_filas -> 'alias_comercio', '[]'::jsonb);

  if pg_catalog.jsonb_array_length(v_compras) <> 1 then
    return private.rechazo('invalido', 'un lote lleva exactamente una compra');
  end if;

  if pg_catalog.jsonb_array_length(v_planes) > 1 then
    return private.rechazo('invalido', 'un lote lleva como máximo un plan de cuotas');
  end if;

  -- Mismo tope que el dominio (MAX_CUOTAS): la validación del plan recorre sus
  -- cuotas por cada cuota insertada mientras retiene los carriles de `seq`.
  if pg_catalog.jsonb_array_length(v_cuotas) > 360
     or pg_catalog.jsonb_array_length(v_costos) > 360 then
    return private.rechazo('invalido', 'demasiadas cuotas en el lote');
  end if;

  if pg_catalog.jsonb_array_length(v_alias) > 1 then
    return private.rechazo('invalido', 'un lote lleva como máximo un alias de comercio');
  end if;

  -- Vínculos con la lista de mercado: tope del arreglo. Las reglas de
  -- pertenencia se validan dentro del bloque, antes de insertar.
  v_links := coalesce(v_filas -> 'compra_item_lista', '[]'::jsonb);
  if pg_catalog.jsonb_array_length(v_links) > 200 then
    return private.rechazo('invalido', 'demasiados vínculos de lista en el lote');
  end if;

  begin
    -- Una compra personal es solo de quien la registra.
    if exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_compras) as x (ambito text, miembro_id uuid)
       where x.ambito = 'personal' and x.miembro_id is distinct from v_actor
    ) then
      return private.rechazo('no_autorizado');
    end if;

    -- I23: una compra personal no escribe filas compartidas.
    if pg_catalog.jsonb_array_length(v_alias) > 0 and exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_compras) as x (ambito text)
       where x.ambito is distinct from 'hogar'
    ) then
      return private.rechazo('invalido', 'una compra personal no escribe alias compartidos');
    end if;

    -- Un pasivo que el actor no ve es, para el lote, un pasivo inexistente.
    -- Va antes de cualquier chequeo que lea el pasivo (tipo, tasa): así ni el
    -- motivo ni el detalle distinguen un libro personal ajeno de uno que no existe.
    if exists (
      select 1
        from (
          select (v_compras -> 0 ->> 'financiada_por_pasivo_id')::uuid as pasivo_id
          union all
          select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_planes) e
          union all
          select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_costos) e
        ) r
       where r.pasivo_id is not null
         and not exists (
           select 1 from public.pasivo pa
            where pa.id = r.pasivo_id
              and pa.hogar_id = v_hogar_id
              and private.puede_ver(pa.hogar_id, pa.ambito, pa.owner_miembro_id))
    ) then
      return private.rechazo('invalido', 'pasivo inexistente');
    end if;

    -- Los dependientes cuelgan de la compra del lote: plan de esa compra con
    -- la tasa vigente del pasivo, cuotas de ese plan e intereses calculados de
    -- esas cuotas.
    if exists (
      select 1
        from pg_catalog.jsonb_to_recordset(v_planes) as p (
          origen text, compra_id uuid, pasivo_id uuid, tasa_tipo text, tasa_ppm integer)
        left join public.pasivo pa on pa.id = p.pasivo_id and pa.hogar_id = v_hogar_id
       where p.origen is distinct from 'compra'
          or p.compra_id is distinct from (v_compras -> 0 ->> 'id')::uuid
          or pa.id is null
          or (p.tasa_tipo, p.tasa_ppm) is distinct from (pa.tasa_tipo, pa.tasa_ppm)
    ) or exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_cuotas) as c (plan_id uuid)
       where c.plan_id is null or c.plan_id not in (
         select (e ->> 'id')::uuid from pg_catalog.jsonb_array_elements(v_planes) e)
    ) or exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_costos) as k (tipo text, origen text, cuota_id uuid)
       where k.tipo is distinct from 'interes'
          or k.origen is distinct from 'calculado'
          or k.cuota_id is null
          or k.cuota_id not in (
            select (e ->> 'id')::uuid from pg_catalog.jsonb_array_elements(v_cuotas) e)
    ) then
      return private.rechazo('invalido', 'dependientes ajenos a la compra del lote');
    end if;

    -- L3/L5: cada vínculo pertenece a la compra del lote (de ámbito hogar) y a
    -- un ítem vivo del mismo hogar; sin repetir ítem dentro del lote.
    if pg_catalog.jsonb_array_length(v_links) > 0 then
      if (v_compras -> 0 ->> 'ambito') is distinct from 'hogar' then
        return private.rechazo('invalido', 'los vínculos de lista exigen una compra del hogar');
      end if;

      if exists (
        select 1
          from pg_catalog.jsonb_to_recordset(v_links) as l (compra_id uuid)
         where l.compra_id is distinct from (v_compras -> 0 ->> 'id')::uuid
      ) then
        return private.rechazo('invalido', 'los vínculos de lista pertenecen a la compra del lote');
      end if;

      if (select count(*) - count(distinct l.item_lista_id)
            from pg_catalog.jsonb_to_recordset(v_links) as l (item_lista_id uuid)) > 0 then
        return private.rechazo('invalido', 'un ítem aparece dos veces en el lote');
      end if;
    end if;

    -- Pre-lock determinista (§5.2): primero el carril del hogar, luego el
    -- personal del actor, y solo los que el lote toca (I25). Después los
    -- pasivos referidos, en orden de id.
    if (v_compras -> 0 ->> 'ambito') = 'hogar' then
      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;
    end if;
    perform 1 from public.personal_seq
     where hogar_id = v_hogar_id and miembro_id = v_actor
       and (v_compras -> 0 ->> 'ambito') = 'personal'
       for update;
    perform 1 from public.pasivo pa
     where pa.hogar_id = v_hogar_id
       and pa.id in (
         select (v_compras -> 0 ->> 'financiada_por_pasivo_id')::uuid
         union all
         select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_planes) e)
     order by pa.id
       for update;

    -- L5 después del pre-lock: el alta y el tombstone de `item_lista` toman el
    -- mismo carril del hogar, así que un ítem borrado en paralelo ya es visible
    -- aquí y el lote se rechaza completo, sin compra ni vínculos.
    if pg_catalog.jsonb_array_length(v_links) > 0 and exists (
        select 1
          from pg_catalog.jsonb_to_recordset(v_links) as l (item_lista_id uuid)
         where l.item_lista_id is null
            or not exists (
              select 1 from public.item_lista il
               where il.id = l.item_lista_id
                 and il.hogar_id = v_hogar_id
                 and il.eliminado_en is null)
      ) then
      return private.rechazo('invalido', 'ítem de lista inexistente');
    end if;

    with ins as (
      insert into public.compra (
        id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito, miembro_id,
        pago_tipo, medio_de_pago_id, financiada_por_pasivo_id, registrado_por, cufe,
        nit_comercio, iva, origen, actualizado_por)
      select x.id, v_hogar_id, x.fecha, x.descripcion, x.monto_total, x.categoria_id,
             x.ambito, x.miembro_id, x.pago_tipo, x.medio_de_pago_id,
             x.financiada_por_pasivo_id, v_actor, x.cufe, x.nit_comercio, x.iva,
             coalesce(x.origen, 'manual'), v_actor
        from pg_catalog.jsonb_to_recordset(v_compras) as x (
          id uuid, fecha date, descripcion text, monto_total bigint, categoria_id uuid,
          ambito text, miembro_id uuid, pago_tipo text, medio_de_pago_id uuid,
          financiada_por_pasivo_id uuid, cufe text, nit_comercio text, iva bigint, origen text)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'compra', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    if pg_catalog.jsonb_array_length(v_links) > 0 then
      with ins as (
        insert into public.compra_item_lista (
          id, hogar_id, compra_id, item_lista_id, precio_referencia, actualizado_por)
        select l.id, v_hogar_id, l.compra_id, l.item_lista_id, l.precio_referencia, v_actor
          from pg_catalog.jsonb_to_recordset(v_links) as l (
            id uuid, compra_id uuid, item_lista_id uuid, precio_referencia bigint)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'compra_item_lista', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
    end if;

    with ins as (
      insert into public.plan_de_cuotas (
        id, hogar_id, pasivo_id, origen, compra_id, fecha_inicio, capital, sistema,
        n_cuotas, fecha_primera_cuota, tasa_tipo, tasa_ppm, actualizado_por)
      select p.id, v_hogar_id, p.pasivo_id, p.origen, p.compra_id, p.fecha_inicio, p.capital,
             p.sistema, p.n_cuotas, p.fecha_primera_cuota, p.tasa_tipo, p.tasa_ppm, v_actor
        from pg_catalog.jsonb_to_recordset(v_planes) as p (
          id uuid, pasivo_id uuid, origen text, compra_id uuid, fecha_inicio date,
          capital bigint, sistema text, n_cuotas smallint, fecha_primera_cuota date,
          tasa_tipo text, tasa_ppm integer)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'plan_de_cuotas', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    with ins as (
      insert into public.cuota (id, hogar_id, plan_id, numero, fecha_vencimiento, capital, actualizado_por)
      select c.id, v_hogar_id, c.plan_id, c.numero, c.fecha_vencimiento, c.capital, v_actor
        from pg_catalog.jsonb_to_recordset(v_cuotas) as c (
          id uuid, plan_id uuid, numero smallint, fecha_vencimiento date, capital bigint)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'cuota', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    with ins as (
      -- `monto` es la estimación del cliente: no se recalcula (ver cabecera).
      insert into public.costo_financiero (
        id, hogar_id, tipo, monto, fecha_causacion, pasivo_id, medio_de_pago_id, cuota_id,
        origen, descripcion, registrado_por, actualizado_por)
      select k.id, v_hogar_id, k.tipo, k.monto, k.fecha_causacion, k.pasivo_id, null,
             k.cuota_id, k.origen, k.descripcion, v_actor, v_actor
        from pg_catalog.jsonb_to_recordset(v_costos) as k (
          id uuid, tipo text, monto bigint, fecha_causacion date, pasivo_id uuid,
          cuota_id uuid, origen text, descripcion text)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'costo_financiero', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    with ins as (
      insert into public.alias_comercio (id, hogar_id, nit_comercio, nombre, categoria_sugerida_id, actualizado_por)
      select a.id, v_hogar_id, a.nit_comercio, a.nombre, a.categoria_sugerida_id, v_actor
        from pg_catalog.jsonb_to_recordset(v_alias) as a (
          id uuid, nit_comercio text, nombre text, categoria_sugerida_id uuid)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'alias_comercio', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    -- Las reglas entre filas se evalúan aquí, dentro del bloque, para que un
    -- lote inválido se rechace completo y con un motivo.
    set constraints all immediate;

    v_resultado := pg_catalog.jsonb_build_object('estado', 'aplicado', 'filas', v_salida);

    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado);

    -- Las reglas ya se evaluaron: se devuelve el modo diferido (el de todas las
    -- restricciones de este esquema) para no alterar la transacción del invocador.
    set constraints all deferred;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      return private.rechazo('duplicado', v_restriccion);
    -- Clases completas de datos (22) e integridad (23): todo cuerpo mal formado
    -- termina en un rechazo terminal y no en un error que el outbox reintentaría
    -- para siempre. Bloqueos, cancelaciones y timeouts siguen siendo errores
    -- reintentables.
    when integrity_constraint_violation or data_exception then
      get stacked diagnostics v_restriccion = constraint_name, v_mensaje = message_text;
      return private.rechazo('invalido', coalesce(nullif(v_restriccion, ''), v_mensaje));
  end;

  return v_resultado;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privilegios
-- ---------------------------------------------------------------------------

revoke all on table public.item_lista, public.compra_item_lista
  from anon, authenticated;
grant select on table public.item_lista, public.compra_item_lista
  to authenticated;

revoke all on function
  private.compra_item_lista_inmutable(),
  private.validar_compra_item_lista(),
  private.compra_ambito_con_vinculos()
  from public, anon, authenticated;

revoke all on function public.sync_push_lista(jsonb) from public, anon;
grant execute on function public.sync_push_lista(jsonb) to authenticated;
