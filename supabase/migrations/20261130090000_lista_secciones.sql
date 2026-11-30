-- Secciones de la lista de mercado (S3): columna `item_lista.seccion` con el
-- conjunto fijo de pasillos y el tipo de lote `item_lista_seccion` en
-- `sync_push_lista`.
--
-- `seccion` es texto nulo: las filas anteriores a esta migración quedan sin
-- sección y el cliente las muestra como "otros". El CHECK entra validado dentro
-- del bloque: la columna es nueva y todas las filas existentes son nulas, así
-- que el recorrido de validación no cuesta nada y la tabla queda con su
-- restricción ya validada (un `not valid` con su archivo de `validate` aparte
-- solo se justifica cuando la tabla ya es grande).
--
-- El límite de bloqueo se fija con `set_config(..., true)` dentro de un bloque
-- porque la CLI de Supabase aplica el archivo fuera de una transacción (mismo
-- motivo que 20261129120000_recibos_por_rpc.sql): si el ACCESS EXCLUSIVE no
-- llega en cinco segundos, la migración falla en vez de encolar las escrituras
-- de sincronización.
--
-- El cambio de sección copia el carril del tombstone: un lote de
-- `item_lista_seccion` con filas {id, seccion, base_seq} toma el lock del carril
-- del hogar antes de validar y exige que cada ítem exista vivo en el hogar con
-- el `seq` observado; cualquier fila que no cumpla rechaza el lote completo con
-- `conflicto` y sin escribir nada. El alta admite `seccion` opcional (nula o de
-- la lista) y una sección desconocida cae en el CHECK y responde `invalido`.
--
-- El cuerpo de `sync_push_lista` se copia de su última definición en
-- 20261129120000_recibos_por_rpc.sql; solo cambian la lista de tipos
-- admitidos, la columna del alta y la rama nueva. El recibo sigue marcado con
-- `rpc = 'sync_push_lista'` y conserva el lock compartido de `lote_aplicado`,
-- el registro de rechazos ajenos y la validación del insumo después del lock.

do $$
begin
  perform pg_catalog.set_config('lock_timeout', '5s', true);

  alter table public.item_lista add column seccion text;

  -- Los ids son los de S2 (`docs/` y el catálogo del cliente); no son las
  -- categorías de gasto (`Categoria`).
  alter table public.item_lista
    add constraint item_lista_seccion_check
    check (seccion is null or seccion in (
      'frutas_verduras', 'carnes', 'lacteos', 'panaderia', 'despensa',
      'bebidas', 'aseo_hogar', 'cuidado_personal', 'mascotas', 'otros'));
end;
$$;

-- ---------------------------------------------------------------------------
-- `sync_push_lista`: alta, tombstone y cambio de sección con conflicto de
-- versión. Último cuerpo en 20261129120000_recibos_por_rpc.sql.
-- ---------------------------------------------------------------------------

create or replace function public.sync_push_lista(p_lote jsonb)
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
  v_rpc text;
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
  if v_tipo is null or v_tipo not in ('item_lista_alta', 'item_lista_eliminar', 'item_lista_seccion') then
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
    'lote_aplicado:' || v_hogar_id::text || ':' || v_actor::text || ':' || v_lote_id::text, 0));

  select la.resultado, la.rpc into v_previo, v_rpc
    from public.lote_aplicado la
   where la.hogar_id = v_hogar_id
     and la.autor_miembro_id = v_actor
     and la.lote_id = v_lote_id;
  if found then
    -- `lote_aplicado` se comparte entre RPCs: solo un recibo que esta RPC
    -- escribió es un reintento. Un recibo anterior a la columna `rpc`
    -- (nulo) se reconoce por su forma: cada tabla del conjunto y el ancla.
    if v_rpc is not null then
      if v_rpc is distinct from 'sync_push_lista' then
        return private.rechazo_lote_ajeno('sync_push_lista', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
    elsif exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' is null
          or f ->> 'tabla' not in ('item_lista'))
       or not exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' in ('item_lista')) then
      return private.rechazo_lote_ajeno('sync_push_lista', v_hogar_id, v_actor, v_lote_id, v_rpc);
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

      -- Pre-lock del carril del hogar antes de validar: el tombstone o la
      -- desactivación de un insumo también numera en ese carril, así que un
      -- cambio ya commiteado en otro dispositivo es visible aquí.
      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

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

      with ins as (
        insert into public.item_lista (
          id, hogar_id, nombre, cantidad, item_despensa_id, seccion, actualizado_por)
        select x.id, v_hogar_id, x.nombre, x.cantidad, x.item_despensa_id, x.seccion, v_actor
          from pg_catalog.jsonb_to_recordset(v_items) as x (
            id uuid, nombre text, cantidad text, item_despensa_id uuid, seccion text)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'item_lista', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'item_lista_seccion' then
      -- Pre-lock del carril del hogar ANTES de validar: un cambio de sección
      -- concurrente ya commiteado es visible al validar, y el lote se rechaza
      -- completo sin escribir filas ni recibo.
      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

      if exists (
        select 1 from pg_catalog.jsonb_array_elements(v_items) e
         where pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from 'number'
      ) then
        return private.rechazo('invalido', 'el cambio de sección exige base_seq');
      end if;

      if (select count(*) - count(distinct e ->> 'id')
            from pg_catalog.jsonb_array_elements(v_items) e) > 0 then
        return private.rechazo('invalido', 'un ítem aparece dos veces en el lote');
      end if;

      -- Mismo conflicto de versión que el tombstone: cada fila debe existir viva
      -- en el hogar y conservar el `seq` que el cliente observó. Un ítem
      -- eliminado en otro dispositivo o de otro hogar también cae aquí y el
      -- cliente refresca la lista.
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

      -- El `seq` avanza con el trigger de la tabla. Una sección desconocida cae
      -- en el CHECK y responde `invalido` con el lote completo revertido.
      with upd as (
        update public.item_lista il
           set seccion = x.seccion,
               actualizado_en = now(),
               actualizado_por = v_actor
          from pg_catalog.jsonb_to_recordset(v_items) as x (
            id uuid, base_seq bigint, seccion text)
         where il.id = x.id
           and il.hogar_id = v_hogar_id
           and il.eliminado_en is null
           and il.seq = x.base_seq
        returning il.id, il.seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'item_lista', 'id', id, 'seq', seq))
        into v_parcial from upd;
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

    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado, 'sync_push_lista');

    set constraints all deferred;
  exception
    when unique_violation then
      set constraints all deferred;
      get stacked diagnostics v_restriccion = constraint_name;
      -- Defensa en profundidad: si el recibo del mismo lote se insertó en
      -- paralelo, el choque de clave responde el mismo motivo.
      if v_restriccion = 'lote_aplicado_pkey' then
        return private.rechazo_lote_ajeno('sync_push_lista', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
      return private.rechazo('duplicado', v_restriccion);
    when integrity_constraint_violation or data_exception then
      set constraints all deferred;
      get stacked diagnostics v_restriccion = constraint_name, v_mensaje = message_text;
      return private.rechazo('invalido', coalesce(nullif(v_restriccion, ''), v_mensaje));
  end;

  return v_resultado;
end;
$$;
