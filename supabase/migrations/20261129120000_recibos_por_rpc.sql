-- Recibos por RPC (S10) y validación del insumo de despensa en
-- `sync_push_lista` (S11).
--
-- `public.lote_aplicado` se comparte entre todas las RPC `sync_push*` con la
-- clave `(hogar_id, autor_miembro_id, lote_id)`. Cada RPC devolvía como éxito
-- cualquier recibo guardado con esa clave, aunque lo hubiera escrito otra
-- operación. Ahora el recibo registra en `rpc` qué RPC lo escribió y cada una
-- acepta como reintento solo un recibo propio; cualquier otro responde
-- `duplicado / lote_id usado por otra operación` sin aplicar nada.
--
-- Los recibos escritos antes de esta migración tienen `rpc` nulo. Para ellos se
-- conserva la discriminación por forma: cada fila pertenece al conjunto de
-- tablas que esa RPC escribe y hay al menos una tabla ancla, que toda operación
-- aplicada de la RPC escribe siempre:
--   sync_push              compra, compra_item_lista, plan_de_cuotas, cuota,
--                          costo_financiero, alias_comercio (ancla: compra)
--   sync_push_obligaciones pago_de_deuda, costo_financiero, pasivo, tarjeta,
--                          credito, deuda, plan_de_cuotas, cuota, obligacion,
--                          compra (ancla: pago_de_deuda, pasivo, obligacion,
--                          compra)
--   sync_push_balance      aporte, ingreso, recepcion_ingreso, hogar (ancla:
--                          cualquiera de ellas)
--   sync_push_mascotas     mascota, item_despensa, nivel_despensa, compra,
--                          plan_de_cuotas, cuota, costo_financiero (ancla:
--                          mascota, item_despensa, nivel_despensa)
--   sync_push_lista        item_lista (ancla: item_lista)
--
-- Ningún recibo aplicado queda con `filas` vacío, así que el ancla nunca
-- rechaza un reintento legítimo.
--
-- Los recibos anteriores a `rpc` que contienen una `compra` se distinguen
-- además por un hecho guardado: la compra de `sync_push` deja
-- `compra.obligacion_id` nulo y la del pago de una obligación
-- (`sync_push_obligaciones`, tipo `pago_obligacion`) lo deja no nulo. No queda
-- otro cruce heredado entre las cinco: `sync_push_balance` escribe tablas que
-- ninguna otra escribe y una recompra de `sync_push_mascotas` siempre lleva
-- `nivel_despensa`, fuera del conjunto de `sync_push`.
--
-- Las cinco RPC toman el mismo lock por `(hogar, autor, lote)` con el namespace
-- `lote_aplicado:`, así que dos RPC distintas con el mismo `lote_id` se
-- serializan: la segunda espera el commit de la primera, encuentra su recibo y
-- responde `duplicado / lote_id usado por otra operación` en vez de chocar con
-- la clave del recibo. Como defensa en profundidad, un `unique_violation` sobre
-- `lote_aplicado_pkey` responde ese mismo rechazo.
--
-- `lote_aplicado` sigue siendo solo del servidor: conserva RLS activo sin
-- políticas y los privilegios de tabla sin cambios (revocado para `anon` y
-- `authenticated`); `rpc` solo se llena desde estas RPC `security definer`.
--
-- Los cuerpos se copian de su última definición; solo cambian la declaración de
-- `v_rpc`, el namespace del lock, la lectura y la rama de reintento, el `rpc`
-- del recibo escrito y las salidas de rechazo, que pasan por
-- `private.rechazo_lote_ajeno` (incluido el choque con `lote_aplicado_pkey`).
--
-- S11: `sync_push_lista` valida el insumo de despensa referido después de
-- tomar el pre-lock del carril del hogar. El insumo numera en ese carril
-- (`item_despensa_seq` -> `private.siguiente_seq_hogar`, que actualiza
-- `public.hogar_seq`), así que un tombstone o una desactivación concurrente
-- retiene el mismo lock y su commit queda visible para la validación.
--
-- Un recibo ajeno responde el mismo rechazo, pero además deja rastro en el log
-- del servidor con el prefijo estable `lote_ajeno` (ver
-- `private.rechazo_lote_ajeno`).

-- La CLI de Supabase 3.4.0 no aplica el archivo dentro de una transacción
-- (con `set local` a nivel de archivo el servidor avisa "SET LOCAL can only be
-- used in transaction blocks" en el log del contenedor), así que el límite se
-- fija dentro de un bloque: `set_config(..., true)` vale para la transacción de
-- ese bloque y se revierte sola al terminarlo. Así el `alter table` no deja en
-- cola cada escritura de sincronización: si el ACCESS EXCLUSIVE no llega en
-- cinco segundos, la migración falla.
do $$
begin
  perform pg_catalog.set_config('lock_timeout', '5s', true);

  -- -------------------------------------------------------------------------
  -- El recibo dice qué RPC lo escribió.
  -- -------------------------------------------------------------------------

  alter table public.lote_aplicado add column rpc text;

  -- La restricción entra `not valid`: se crea sin recorrer las filas existentes
  -- mientras se retiene el ACCESS EXCLUSIVE. La valida la migración siguiente
  -- (20261129120500_validar_recibo_rpc.sql): la CLI aplica cada archivo en su
  -- propia transacción, así que ese `validate constraint` toma solo SHARE UPDATE
  -- EXCLUSIVE y no bloquea escrituras. Validarla aquí la recorrería con el
  -- ACCESS EXCLUSIVE todavía tomado.
  alter table public.lote_aplicado
    add constraint lote_aplicado_rpc_check
    check (rpc is null or rpc in (
      'sync_push', 'sync_push_lista', 'sync_push_obligaciones',
      'sync_push_balance', 'sync_push_mascotas'))
    not valid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Un recibo ajeno se rechaza siempre igual y deja rastro en el log.
-- ---------------------------------------------------------------------------

create function private.rechazo_lote_ajeno(
  p_rpc text, p_hogar uuid, p_autor uuid, p_lote uuid, p_rpc_recibo text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- `raise log` va al log del servidor. Las respuestas de la API (PostgREST)
  -- no lo incluyen; una sesión SQL directa solo lo vería si sube
  -- `client_min_messages` a `log`, y el mensaje solo trae ids del propio actor.
  raise log 'lote_ajeno rpc=% hogar=% autor=% lote=% recibo=%',
    p_rpc, p_hogar, p_autor, p_lote, p_rpc_recibo;
  return private.rechazo('duplicado', 'lote_id usado por otra operación');
end;
$$;

revoke all on function private.rechazo_lote_ajeno(text, uuid, uuid, uuid, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- `sync_push`: último cuerpo en 20261129090000_lista_mercado.sql.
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
  v_rpc text;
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
    'lote_aplicado:' || v_hogar_id::text || ':' || v_actor::text || ':' || v_lote_id::text, 0));

  -- Reintento del mismo autor: el resultado guardado, sin reevaluar. Solo un
  -- recibo de compra (con su fila `compra`) cuenta: un recibo de otra RPC con
  -- el mismo `lote_id` nunca confirma una compra que no se registró.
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
      if v_rpc is distinct from 'sync_push' then
        return private.rechazo_lote_ajeno('sync_push', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
    elsif exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' is null
          or f ->> 'tabla' not in ('compra', 'compra_item_lista', 'plan_de_cuotas', 'cuota', 'costo_financiero', 'alias_comercio'))
       or not exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' in ('compra'))
       or exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' = 'compra'
         and not exists (
           select 1
             from public.compra c
            where c.id = (f ->> 'id')::uuid
              and c.hogar_id = v_hogar_id
              and c.obligacion_id is null)) then
      return private.rechazo_lote_ajeno('sync_push', v_hogar_id, v_actor, v_lote_id, v_rpc);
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

    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado, 'sync_push');

    -- Las reglas ya se evaluaron: se devuelve el modo diferido (el de todas las
    -- restricciones de este esquema) para no alterar la transacción del invocador.
    set constraints all deferred;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      -- Defensa en profundidad: si el recibo del mismo lote se insertó en
      -- paralelo, el choque de clave responde el mismo motivo.
      if v_restriccion = 'lote_aplicado_pkey' then
        return private.rechazo_lote_ajeno('sync_push', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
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
-- `sync_push_obligaciones`: último cuerpo en
-- 20261128010000_medios_miembro_y_abonos_gasto.sql.
-- ---------------------------------------------------------------------------

create or replace function public.sync_push_obligaciones(p_lote jsonb)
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
  v_rpc text;
  v_tipo text;
  v_filas jsonb;
  v_tabla text;
  v_permitidas text[];
  v_pasivo_id uuid;
  v_ambito text;
  v_dueno uuid;
  v_fila jsonb;
  v_n int;
  v_pasivos int;
  v_abonos int;
  v_safs int;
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
   where m.hogar_id = v_hogar_id and m.usuario_id = v_usuario_id
     and m.activo and m.eliminado_en is null;
  if v_actor is null then
    return private.rechazo('no_autorizado');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'lote_aplicado:' || v_hogar_id::text || ':' || v_actor::text || ':' || v_lote_id::text, 0));

  select la.resultado, la.rpc into v_previo, v_rpc
    from public.lote_aplicado la
   where la.hogar_id = v_hogar_id and la.autor_miembro_id = v_actor and la.lote_id = v_lote_id;
  if found then
    -- `lote_aplicado` se comparte entre RPCs: solo un recibo que esta RPC
    -- escribió es un reintento. Un recibo anterior a la columna `rpc`
    -- (nulo) se reconoce por su forma: cada tabla del conjunto y el ancla.
    if v_rpc is not null then
      if v_rpc is distinct from 'sync_push_obligaciones' then
        return private.rechazo_lote_ajeno('sync_push_obligaciones', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
    elsif exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' is null
          or f ->> 'tabla' not in ('pago_de_deuda', 'costo_financiero', 'pasivo', 'tarjeta', 'credito', 'deuda', 'plan_de_cuotas', 'cuota', 'obligacion', 'compra'))
       or not exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' in ('pago_de_deuda', 'pasivo', 'obligacion', 'compra'))
       or exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' = 'compra'
         and not exists (
           select 1
             from public.compra c
            where c.id = (f ->> 'id')::uuid
              and c.hogar_id = v_hogar_id
              and c.obligacion_id is not null)) then
      return private.rechazo_lote_ajeno('sync_push_obligaciones', v_hogar_id, v_actor, v_lote_id, v_rpc);
    end if;
    return v_previo;
  end if;

  v_tipo := p_lote ->> 'tipo';
  v_permitidas := case v_tipo
    when 'pago' then array['pago_de_deuda', 'costo_financiero']
    when 'pasivo' then array['pasivo', 'tarjeta', 'credito', 'deuda', 'plan_de_cuotas', 'cuota']
    when 'obligacion' then array['obligacion']
    when 'pago_obligacion' then array['compra']
  end;
  if v_permitidas is null then
    return private.rechazo('invalido', 'tipo de lote desconocido');
  end if;

  v_filas := p_lote -> 'filas';
  for v_tabla in select pg_catalog.jsonb_object_keys(v_filas) loop
    if not (v_tabla = any (v_permitidas))
       or pg_catalog.jsonb_typeof(v_filas -> v_tabla) <> 'array'
       or pg_catalog.jsonb_array_length(v_filas -> v_tabla) > 360 then
      return private.rechazo('invalido', 'tabla no admitida: ' || v_tabla);
    end if;
  end loop;

  if exists (
    select 1
      from pg_catalog.jsonb_each(v_filas) t, pg_catalog.jsonb_array_elements(t.value) e
     where pg_catalog.jsonb_typeof(e) <> 'object'
        or (t.key <> 'costo_financiero'
            and pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from null
            and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null')
  ) then
    return private.rechazo('invalido', 'solo altas: base_seq debe ser nulo');
  end if;

  begin
    if v_tipo = 'pago' then
      select count(*), count(distinct coalesce(e ->> 'pasivo_id', '')), min(coalesce(e ->> 'pasivo_id', '')),
             count(*) filter (where coalesce(e ->> 'tipo', 'abono') = 'abono'),
             count(*) filter (where (e ->> 'tipo') = 'saldo_a_favor')
        into v_n, v_pasivos, v_mensaje, v_abonos, v_safs
        from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'pago_de_deuda', '[]')) e;
      if v_n not between 1 and 2 or v_pasivos <> 1 or v_mensaje = '' or v_abonos > 1 or v_safs > 1 then
        return private.rechazo('invalido', 'un pago lleva un abono y/o un saldo a favor de un pasivo');
      end if;
      v_pasivo_id := v_mensaje::uuid;
      if (select count(*) - count(distinct (e ->> 'id'))
            from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e) > 0 then
        return private.rechazo('invalido', 'un costo aparece dos veces en el lote');
      end if;
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
         where pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from 'number'
           and ((e ->> 'pasivo_id')::uuid is distinct from v_pasivo_id
                or (e ->> 'origen') is distinct from 'manual')
      ) then
        return private.rechazo('invalido', 'los costos del pago son manuales y de su pasivo');
      end if;
    elsif v_tipo = 'pasivo' then
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'pasivo', '[]')) <> 1 then
        return private.rechazo('invalido', 'un lote de alta lleva exactamente un pasivo');
      end if;
      v_fila := v_filas -> 'pasivo' -> 0;
      v_pasivo_id := (v_fila ->> 'id')::uuid;
      if (v_fila ->> 'tipo') in ('tarjeta', 'credito') and (v_fila ->> 'owner_tipo') is distinct from 'miembro' then
        return private.rechazo('invalido', 'tarjeta y crédito son de un miembro');
      end if;
      if (v_fila ->> 'ambito') = 'personal' and (v_fila ->> 'owner_miembro_id')::uuid is distinct from v_actor then
        return private.rechazo('no_autorizado');
      end if;
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'plan_de_cuotas', '[]')) e
         where (e ->> 'origen') not in ('saldo_inicial', 'desembolso')
            or (e ->> 'pasivo_id')::uuid is distinct from v_pasivo_id
            or (e ->> 'tasa_tipo') is distinct from (v_fila ->> 'tasa_tipo')
            or (e ->> 'tasa_ppm') is distinct from (v_fila ->> 'tasa_ppm')
      ) or pg_catalog.jsonb_array_length(coalesce(v_filas -> 'plan_de_cuotas', '[]')) > 1
        or exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'cuota', '[]')) e
         where (e ->> 'plan_id') is distinct from (v_filas -> 'plan_de_cuotas' -> 0 ->> 'id')
      ) or exists (
        select 1 from pg_catalog.jsonb_each(v_filas) t, pg_catalog.jsonb_array_elements(t.value) e
         where t.key in ('tarjeta', 'credito', 'deuda')
           and (t.key <> (v_fila ->> 'tipo') or (e ->> 'pasivo_id')::uuid is distinct from v_pasivo_id)
      ) then
        return private.rechazo('invalido', 'el plan, las cuotas y el subtipo son de ese pasivo');
      end if;
    elsif v_tipo = 'obligacion' then
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'obligacion', '[]')) <> 1 then
        return private.rechazo('invalido', 'un lote lleva exactamente una obligación');
      end if;
    else
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'compra', '[]')) <> 1
         or (v_filas -> 'compra' -> 0 ->> 'obligacion_id') is null
         or (v_filas -> 'compra' -> 0 ->> 'ambito') is distinct from 'hogar'
         or (v_filas -> 'compra' -> 0 ->> 'medio_de_pago_id') is null then
        return private.rechazo('invalido', 'el pago de una obligación es una compra de contado del hogar');
      end if;
    end if;

    if v_tipo = 'pago' then
      select pa.ambito, pa.owner_miembro_id into v_ambito, v_dueno
        from public.pasivo pa
       where pa.id = v_pasivo_id and pa.hogar_id = v_hogar_id
         and private.puede_ver(pa.hogar_id, pa.ambito, pa.owner_miembro_id);
      if not found then
        return private.rechazo('invalido', 'pasivo inexistente');
      end if;
    elsif v_tipo = 'pasivo' then
      v_ambito := v_fila ->> 'ambito';
      v_dueno := (v_fila ->> 'owner_miembro_id')::uuid;
    else
      v_ambito := 'hogar';
    end if;

    if v_ambito = 'personal' then
      perform 1 from public.personal_seq
       where hogar_id = v_hogar_id and miembro_id = v_dueno for update;
    else
      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;
    end if;
    if v_tipo = 'pago' then
      perform 1 from public.pasivo where id = v_pasivo_id for update;
    end if;

    if v_tipo = 'pago' then
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
         where e ? 'base_seq' and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null'
           and not exists (
             select 1 from public.costo_financiero k
              where k.id = (e ->> 'id')::uuid and k.pasivo_id = v_pasivo_id and k.eliminado_en is null)
      ) then
        return private.rechazo('invalido', 'costo inexistente');
      end if;
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
          join public.costo_financiero k on k.id = (e ->> 'id')::uuid
         where pg_catalog.jsonb_typeof(e -> 'base_seq') = 'number'
           and k.seq <> (e ->> 'base_seq')::bigint
      ) then
        return private.rechazo('conflicto', 'el costo cambió en el servidor');
      end if;

      with upd as (
        update public.costo_financiero k
           set monto = (e ->> 'monto')::bigint,
               origen = 'manual',
               actualizado_en = now(),
               actualizado_por = v_actor
          from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
         where k.id = (e ->> 'id')::uuid
           and pg_catalog.jsonb_typeof(e -> 'base_seq') = 'number'
        returning k.id, k.seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'costo_financiero', 'id', id, 'seq', seq))
        into v_parcial from upd;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.costo_financiero (
          id, hogar_id, tipo, monto, fecha_causacion, pasivo_id, medio_de_pago_id, cuota_id,
          origen, descripcion, registrado_por, actualizado_por)
        select k.id, v_hogar_id, k.tipo, k.monto, k.fecha_causacion, v_pasivo_id, null, k.cuota_id,
               'manual', k.descripcion, v_actor, v_actor
          from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e,
               pg_catalog.jsonb_to_record(e) as k (
                 id uuid, tipo text, monto bigint, fecha_causacion date, cuota_id uuid, descripcion text)
         where pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from 'number'
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'costo_financiero', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.pago_de_deuda (
          id, hogar_id, pasivo_id, tipo, cuota_id, medio_de_pago_id, monto, fecha, nota,
          incluir_en_gastos, categoria_gasto_id, registrado_por, actualizado_por)
        select g.id, v_hogar_id, v_pasivo_id, coalesce(g.tipo, 'abono'), g.cuota_id, g.medio_de_pago_id,
               g.monto, g.fecha, g.nota,
               coalesce(g.incluir_en_gastos, false),
               case when coalesce(g.incluir_en_gastos, false) then g.categoria_gasto_id else null end,
               v_actor, v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'pago_de_deuda') as g (
            id uuid, tipo text, cuota_id uuid, medio_de_pago_id uuid, monto bigint, fecha date, nota text,
            incluir_en_gastos boolean, categoria_gasto_id uuid)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'pago_de_deuda', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'pasivo' then
      with ins as (
        insert into public.pasivo (
          id, hogar_id, tipo, nombre, ambito, owner_tipo, owner_miembro_id, tasa_tipo, tasa_ppm, actualizado_por)
        select p.id, v_hogar_id, p.tipo, p.nombre, coalesce(p.ambito, 'hogar'), p.owner_tipo,
               p.owner_miembro_id, p.tasa_tipo, p.tasa_ppm, v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'pasivo') as p (
            id uuid, tipo text, nombre text, ambito text, owner_tipo text, owner_miembro_id uuid,
            tasa_tipo text, tasa_ppm integer)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'pasivo', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.tarjeta (pasivo_id, hogar_id, franquicia, ultimos_4, dia_corte, dia_pago, cupo, actualizado_por)
        select t.pasivo_id, v_hogar_id, t.franquicia, t.ultimos_4, t.dia_corte, t.dia_pago, t.cupo, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'tarjeta', '[]')) as t (
            pasivo_id uuid, franquicia text, ultimos_4 text, dia_corte smallint, dia_pago smallint, cupo bigint)
        returning pasivo_id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'tarjeta', 'id', pasivo_id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.credito (pasivo_id, hogar_id, entidad, referencia, actualizado_por)
        select c.pasivo_id, v_hogar_id, c.entidad, c.referencia, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'credito', '[]')) as c (
            pasivo_id uuid, entidad text, referencia text)
        returning pasivo_id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'credito', 'id', pasivo_id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.deuda (pasivo_id, hogar_id, acreedor, actualizado_por)
        select d.pasivo_id, v_hogar_id, d.acreedor, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'deuda', '[]')) as d (pasivo_id uuid, acreedor text)
        returning pasivo_id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'deuda', 'id', pasivo_id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.plan_de_cuotas (
          id, hogar_id, pasivo_id, origen, compra_id, fecha_inicio, capital, sistema,
          n_cuotas, fecha_primera_cuota, tasa_tipo, tasa_ppm, actualizado_por)
        select p.id, v_hogar_id, p.pasivo_id, p.origen, null, p.fecha_inicio, p.capital,
               coalesce(p.sistema, 'sin_calendario'), p.n_cuotas, p.fecha_primera_cuota,
               p.tasa_tipo, p.tasa_ppm, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'plan_de_cuotas', '[]')) as p (
            id uuid, pasivo_id uuid, origen text, fecha_inicio date, capital bigint, sistema text,
            n_cuotas smallint, fecha_primera_cuota date, tasa_tipo text, tasa_ppm integer)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'plan_de_cuotas', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.cuota (id, hogar_id, plan_id, numero, fecha_vencimiento, capital, actualizado_por)
        select c.id, v_hogar_id, c.plan_id, c.numero, c.fecha_vencimiento, c.capital, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'cuota', '[]')) as c (
            id uuid, plan_id uuid, numero smallint, fecha_vencimiento date, capital bigint)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'cuota', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'obligacion' then
      with ins as (
        insert into public.obligacion (
          id, hogar_id, nombre, categoria_id, monto_estimado, dia_vencimiento, periodicidad,
          mes_inicio, medio_sugerido_id, activa, actualizado_por)
        select o.id, v_hogar_id, o.nombre, o.categoria_id, o.monto_estimado, o.dia_vencimiento,
               o.periodicidad, o.mes_inicio, o.medio_sugerido_id, coalesce(o.activa, true), v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'obligacion') as o (
            id uuid, nombre text, categoria_id uuid, monto_estimado bigint, dia_vencimiento smallint,
            periodicidad text, mes_inicio text, medio_sugerido_id uuid, activa boolean)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'obligacion', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    else
      with ins as (
        insert into public.compra (
          id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito, miembro_id,
          pago_tipo, medio_de_pago_id, registrado_por, origen, obligacion_id, periodo, actualizado_por)
        select x.id, v_hogar_id, x.fecha, x.descripcion, x.monto_total, x.categoria_id, 'hogar', null,
               'contado', x.medio_de_pago_id, v_actor, 'manual', x.obligacion_id, x.periodo, v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'compra') as x (
            id uuid, fecha date, descripcion text, monto_total bigint, categoria_id uuid,
            medio_de_pago_id uuid, obligacion_id uuid, periodo text)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'compra', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
    end if;

    set constraints all immediate;

    v_resultado := pg_catalog.jsonb_build_object('estado', 'aplicado', 'filas', v_salida);
    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado, 'sync_push_obligaciones');

    set constraints all deferred;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      -- Defensa en profundidad: si el recibo del mismo lote se insertó en
      -- paralelo, el choque de clave responde el mismo motivo.
      if v_restriccion = 'lote_aplicado_pkey' then
        return private.rechazo_lote_ajeno('sync_push_obligaciones', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
      return private.rechazo('duplicado', v_restriccion);
    when integrity_constraint_violation or data_exception then
      get stacked diagnostics v_restriccion = constraint_name, v_mensaje = message_text;
      return private.rechazo('invalido', coalesce(nullif(v_restriccion, ''), v_mensaje));
  end;

  return v_resultado;
end;
$$;

-- ---------------------------------------------------------------------------
-- `sync_push_balance`: último cuerpo en 20261126090000_balance.sql.
-- ---------------------------------------------------------------------------

create or replace function public.sync_push_balance(p_lote jsonb)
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
  v_rpc text;
  v_tipo text;
  v_filas jsonb;
  v_tabla text;
  v_permitidas text[];
  v_salida jsonb := '[]'::jsonb;
  v_parcial jsonb;
  v_resultado jsonb;
  v_restriccion text;
  v_mensaje text;
  v_fila jsonb;
  v_id uuid;
  v_ingreso_id uuid;
  v_serie_id uuid;
  v_base_seq bigint;
  v_seq_actual bigint;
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
      if v_rpc is distinct from 'sync_push_balance' then
        return private.rechazo_lote_ajeno('sync_push_balance', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
    elsif exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' is null
          or f ->> 'tabla' not in ('aporte', 'ingreso', 'recepcion_ingreso', 'hogar'))
       or not exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' in ('aporte', 'ingreso', 'recepcion_ingreso', 'hogar')) then
      return private.rechazo_lote_ajeno('sync_push_balance', v_hogar_id, v_actor, v_lote_id, v_rpc);
    end if;
    return v_previo;
  end if;

  v_tipo := p_lote ->> 'tipo';
  v_permitidas := case v_tipo
    when 'aporte' then array['aporte']
    when 'ingreso' then array['ingreso', 'recepcion_ingreso']
    when 'recepcion_ingreso' then array['recepcion_ingreso']
    when 'hogar_preferencia' then array['hogar']
  end;
  if v_permitidas is null then
    return private.rechazo('invalido', 'tipo de lote desconocido');
  end if;

  v_filas := p_lote -> 'filas';
  for v_tabla in select pg_catalog.jsonb_object_keys(v_filas) loop
    if not (v_tabla = any (v_permitidas))
       or pg_catalog.jsonb_typeof(v_filas -> v_tabla) <> 'array'
       or pg_catalog.jsonb_array_length(v_filas -> v_tabla) > 10 then
      return private.rechazo('invalido', 'tabla no admitida: ' || v_tabla);
    end if;
  end loop;

  if exists (
    select 1
      from pg_catalog.jsonb_each(v_filas) t, pg_catalog.jsonb_array_elements(t.value) e
     where pg_catalog.jsonb_typeof(e) <> 'object'
  ) then
    return private.rechazo('invalido', 'forma de fila inválida');
  end if;

  begin
    perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

    if v_tipo = 'aporte' then
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'aporte', '[]')) <> 1 then
        return private.rechazo('invalido', 'un lote de aporte lleva una fila');
      end if;
      v_fila := v_filas -> 'aporte' -> 0;
      if pg_catalog.jsonb_typeof(v_fila -> 'base_seq') is distinct from null
         and pg_catalog.jsonb_typeof(v_fila -> 'base_seq') <> 'null' then
        return private.rechazo('invalido', 'aporte solo admite altas');
      end if;

      with ins as (
        insert into public.aporte (
          id, hogar_id, medio_origen_id, medio_destino_id, monto, fecha, nota,
          registrado_por, actualizado_por)
        select a.id, v_hogar_id, a.medio_origen_id, a.medio_destino_id, a.monto, a.fecha, a.nota,
               v_actor, v_actor
          from pg_catalog.jsonb_to_record(v_fila) as a (
            id uuid, medio_origen_id uuid, medio_destino_id uuid, monto bigint, fecha date, nota text)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'aporte', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'ingreso' then
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'ingreso', '[]')) not between 1 and 2
         or pg_catalog.jsonb_array_length(coalesce(v_filas -> 'recepcion_ingreso', '[]')) > 1 then
        return private.rechazo('invalido', 'cantidad de filas de ingreso inválida');
      end if;

      -- Procesa actualizaciones (cierre de versión anterior) y luego altas de ingreso.
      for v_fila in
        select e from pg_catalog.jsonb_array_elements(v_filas -> 'ingreso') e
      loop
        if pg_catalog.jsonb_typeof(v_fila -> 'base_seq') = 'number' then
          v_id := (v_fila ->> 'id')::uuid;
          v_base_seq := (v_fila ->> 'base_seq')::bigint;
          select i.seq into v_seq_actual
            from public.ingreso i
           where i.id = v_id and i.hogar_id = v_hogar_id and i.eliminado_en is null;
          if not found then
            return private.rechazo('invalido', 'ingreso inexistente');
          end if;
          if v_seq_actual <> v_base_seq then
            return private.rechazo('conflicto', 'el ingreso cambió en el servidor');
          end if;

          with upd as (
            update public.ingreso i
               set vigente_hasta = case
                     when v_fila ? 'vigente_hasta' then (v_fila ->> 'vigente_hasta')::date
                     else i.vigente_hasta
                   end,
                   eliminado_en = case
                     when v_fila ? 'eliminado_en' then (v_fila ->> 'eliminado_en')::timestamptz
                     else i.eliminado_en
                   end,
                   actualizado_en = now(),
                   actualizado_por = v_actor
             where i.id = v_id and i.hogar_id = v_hogar_id
            returning i.id, i.seq
          )
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'ingreso', 'id', id, 'seq', seq))
            into v_parcial from upd;
          v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
        elsif pg_catalog.jsonb_typeof(v_fila -> 'base_seq') is distinct from null
              and pg_catalog.jsonb_typeof(v_fila -> 'base_seq') <> 'null' then
          return private.rechazo('invalido', 'base_seq inválido');
        else
          with ins as (
            insert into public.ingreso (
              id, hogar_id, miembro_id, tipo, serie_id, descripcion, monto,
              dia_esperado, vigente_desde, vigente_hasta, fecha, actualizado_por)
            select i.id, v_hogar_id, i.miembro_id, i.tipo, i.serie_id, i.descripcion, i.monto,
                   i.dia_esperado, i.vigente_desde, i.vigente_hasta, i.fecha, v_actor
              from pg_catalog.jsonb_to_record(v_fila) as i (
                id uuid, miembro_id uuid, tipo text, serie_id uuid, descripcion text, monto bigint,
                dia_esperado smallint, vigente_desde date, vigente_hasta date, fecha date)
            returning id, seq
          )
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'ingreso', 'id', id, 'seq', seq))
            into v_parcial from ins;
          v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
        end if;
      end loop;

      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'recepcion_ingreso', '[]')) = 1 then
        v_fila := v_filas -> 'recepcion_ingreso' -> 0;
        if pg_catalog.jsonb_typeof(v_fila -> 'base_seq') is distinct from null
           and pg_catalog.jsonb_typeof(v_fila -> 'base_seq') <> 'null' then
          return private.rechazo('invalido', 'el recibo inicial no lleva base_seq');
        end if;
        v_ingreso_id := (v_fila ->> 'ingreso_id')::uuid;
        -- El servidor resuelve siempre serie_id desde la versión fija del mismo hogar.
        select i.serie_id into v_serie_id
          from public.ingreso i
         where i.id = v_ingreso_id and i.hogar_id = v_hogar_id
           and i.tipo = 'fijo' and i.eliminado_en is null;
        if v_serie_id is null then
          return private.rechazo('invalido', 'ingreso fijo inexistente');
        end if;

        with ins as (
          insert into public.recepcion_ingreso (
            id, hogar_id, ingreso_id, serie_id, periodo, recibido, monto_recibido,
            fecha_recepcion, registrado_por, actualizado_por)
          select r.id, v_hogar_id, r.ingreso_id, v_serie_id, r.periodo, r.recibido,
                 r.monto_recibido, r.fecha_recepcion, v_actor, v_actor
            from pg_catalog.jsonb_to_record(v_fila) as r (
              id uuid, ingreso_id uuid, periodo text, recibido boolean,
              monto_recibido bigint, fecha_recepcion date)
          returning id, seq
        )
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'recepcion_ingreso', 'id', id, 'seq', seq))
          into v_parcial from ins;
        v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
      end if;

    elsif v_tipo = 'recepcion_ingreso' then
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'recepcion_ingreso', '[]')) <> 1 then
        return private.rechazo('invalido', 'un lote de recepción lleva una fila');
      end if;
      v_fila := v_filas -> 'recepcion_ingreso' -> 0;
      v_ingreso_id := (v_fila ->> 'ingreso_id')::uuid;
      select i.serie_id into v_serie_id
        from public.ingreso i
       where i.id = v_ingreso_id and i.hogar_id = v_hogar_id
         and i.tipo = 'fijo' and i.eliminado_en is null;
      if v_serie_id is null then
        return private.rechazo('invalido', 'ingreso fijo inexistente');
      end if;

      if pg_catalog.jsonb_typeof(v_fila -> 'base_seq') = 'number' then
        v_id := (v_fila ->> 'id')::uuid;
        v_base_seq := (v_fila ->> 'base_seq')::bigint;
        select r.seq into v_seq_actual
          from public.recepcion_ingreso r
         where r.id = v_id
           and r.hogar_id = v_hogar_id
           and r.serie_id = v_serie_id
           and r.eliminado_en is null;
        if not found then
          return private.rechazo('invalido', 'recibo inexistente');
        end if;
        if v_seq_actual <> v_base_seq then
          return private.rechazo('conflicto', 'el recibo cambió en el servidor');
        end if;

        with upd as (
          update public.recepcion_ingreso r
             set recibido = (v_fila ->> 'recibido')::boolean,
                 monto_recibido = (v_fila ->> 'monto_recibido')::bigint,
                 fecha_recepcion = (v_fila ->> 'fecha_recepcion')::date,
                 registrado_por = v_actor,
                 actualizado_en = now(),
                 actualizado_por = v_actor
           where r.id = v_id and r.hogar_id = v_hogar_id
          returning r.id, r.seq
        )
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'recepcion_ingreso', 'id', id, 'seq', seq))
          into v_parcial from upd;
        v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
      elsif pg_catalog.jsonb_typeof(v_fila -> 'base_seq') is distinct from null
            and pg_catalog.jsonb_typeof(v_fila -> 'base_seq') <> 'null' then
        return private.rechazo('invalido', 'base_seq inválido');
      else
        with ins as (
          insert into public.recepcion_ingreso (
            id, hogar_id, ingreso_id, serie_id, periodo, recibido, monto_recibido,
            fecha_recepcion, registrado_por, actualizado_por)
          select r.id, v_hogar_id, r.ingreso_id, v_serie_id, r.periodo, r.recibido,
                 r.monto_recibido, r.fecha_recepcion, v_actor, v_actor
            from pg_catalog.jsonb_to_record(v_fila) as r (
              id uuid, ingreso_id uuid, periodo text, recibido boolean,
              monto_recibido bigint, fecha_recepcion date)
          returning id, seq
        )
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'recepcion_ingreso', 'id', id, 'seq', seq))
          into v_parcial from ins;
        v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
      end if;

    else
      -- hogar_preferencia: actualiza mostrar_pct_ingreso con base_seq obligatorio.
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'hogar', '[]')) <> 1 then
        return private.rechazo('invalido', 'un lote de preferencia lleva una fila de hogar');
      end if;
      v_fila := v_filas -> 'hogar' -> 0;
      if (v_fila ->> 'id')::uuid is distinct from v_hogar_id
         or pg_catalog.jsonb_typeof(v_fila -> 'base_seq') <> 'number'
         or pg_catalog.jsonb_typeof(v_fila -> 'mostrar_pct_ingreso') <> 'boolean' then
        return private.rechazo('invalido', 'preferencia de hogar inválida');
      end if;
      v_base_seq := (v_fila ->> 'base_seq')::bigint;
      select h.seq into v_seq_actual
        from public.hogar h
       where h.id = v_hogar_id and h.eliminado_en is null;
      if v_seq_actual <> v_base_seq then
        return private.rechazo('conflicto', 'la preferencia cambió en el servidor');
      end if;

      with upd as (
        update public.hogar h
           set mostrar_pct_ingreso = (v_fila ->> 'mostrar_pct_ingreso')::boolean,
               actualizado_en = now(),
               actualizado_por = v_actor
         where h.id = v_hogar_id
        returning h.id, h.seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'hogar', 'id', id, 'seq', seq))
        into v_parcial from upd;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
    end if;

    set constraints all immediate;

    v_resultado := pg_catalog.jsonb_build_object('estado', 'aplicado', 'filas', v_salida);
    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado, 'sync_push_balance');

    set constraints all deferred;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      -- Defensa en profundidad: si el recibo del mismo lote se insertó en
      -- paralelo, el choque de clave responde el mismo motivo.
      if v_restriccion = 'lote_aplicado_pkey' then
        return private.rechazo_lote_ajeno('sync_push_balance', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
      return private.rechazo('duplicado', v_restriccion);
    when integrity_constraint_violation or data_exception then
      get stacked diagnostics v_restriccion = constraint_name, v_mensaje = message_text;
      return private.rechazo('invalido', coalesce(nullif(v_restriccion, ''), v_mensaje));
  end;

  return v_resultado;
end;
$$;

-- ---------------------------------------------------------------------------
-- `sync_push_mascotas`: último cuerpo en
-- 20261127180000_item_despensa_multi_mascotas.sql.
-- ---------------------------------------------------------------------------

create or replace function public.sync_push_mascotas(p_lote jsonb)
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
  v_mascotas jsonb;
  v_items jsonb;
  v_niveles jsonb;
  v_compras jsonb;
  v_planes jsonb;
  v_cuotas jsonb;
  v_costos jsonb;
  v_compra_ambito text;
  v_compra_miembro uuid;
  v_item_id uuid;
  v_mascota_id uuid;
  v_mascota_ids uuid[];
  v_item_mascota uuid;
  v_actualizar_monto boolean;
  v_compra_id uuid;
  v_compra_monto bigint;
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
  if v_tipo is null or v_tipo not in ('mascota', 'item_despensa', 'ajuste_nivel', 'recompra') then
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
      if v_rpc is distinct from 'sync_push_mascotas' then
        return private.rechazo_lote_ajeno('sync_push_mascotas', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
    elsif exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' is null
          or f ->> 'tabla' not in ('mascota', 'item_despensa', 'nivel_despensa', 'compra', 'plan_de_cuotas', 'cuota', 'costo_financiero'))
       or not exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' in ('mascota', 'item_despensa', 'nivel_despensa')) then
      return private.rechazo_lote_ajeno('sync_push_mascotas', v_hogar_id, v_actor, v_lote_id, v_rpc);
    end if;
    return v_previo;
  end if;

  v_filas := p_lote -> 'filas';
  for v_tabla in select pg_catalog.jsonb_object_keys(v_filas) loop
    if pg_catalog.jsonb_typeof(v_filas -> v_tabla) <> 'array' then
      return private.rechazo('invalido', 'tabla mal formada: ' || v_tabla);
    end if;
    if v_tipo = 'mascota' and v_tabla <> 'mascota'
       or v_tipo = 'item_despensa' and v_tabla <> 'item_despensa'
       or v_tipo = 'ajuste_nivel' and v_tabla <> 'nivel_despensa'
       or v_tipo = 'recompra' and v_tabla not in (
         'compra', 'plan_de_cuotas', 'cuota', 'costo_financiero', 'nivel_despensa') then
      return private.rechazo('invalido', 'tabla no admitida para este lote: ' || v_tabla);
    end if;
  end loop;

  if exists (
    select 1
      from pg_catalog.jsonb_each(v_filas) t,
           pg_catalog.jsonb_array_elements(t.value) e
     where pg_catalog.jsonb_typeof(e) <> 'object'
        or pg_catalog.jsonb_typeof(e -> 'base_seq') is not null
           and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null'
  ) then
    return private.rechazo('invalido', 'solo altas: base_seq debe ser nulo');
  end if;

  begin
    if v_tipo = 'mascota' then
      v_mascotas := coalesce(v_filas -> 'mascota', '[]'::jsonb);
      if pg_catalog.jsonb_array_length(v_mascotas) <> 1 then
        return private.rechazo('invalido', 'un lote de mascota lleva exactamente una fila');
      end if;

      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

      with ins as (
        insert into public.mascota (
          id, hogar_id, nombre, especie, fecha_nacimiento, activa, actualizado_por)
        select x.id, v_hogar_id, x.nombre, x.especie, x.fecha_nacimiento,
               coalesce(x.activa, true), v_actor
          from pg_catalog.jsonb_to_recordset(v_mascotas) as x (
            id uuid, nombre text, especie text, fecha_nacimiento date, activa boolean)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'mascota', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'item_despensa' then
      v_items := coalesce(v_filas -> 'item_despensa', '[]'::jsonb);
      if pg_catalog.jsonb_array_length(v_items) <> 1 then
        return private.rechazo('invalido', 'un lote de insumo lleva exactamente una fila');
      end if;

      v_mascota_id := (v_items -> 0 ->> 'mascota_id')::uuid;
      select coalesce(
               array_agg(distinct mid) filter (where mid is not null),
               '{}'::uuid[]
             )
        into v_mascota_ids
        from (
          select (e)::uuid as mid
            from pg_catalog.jsonb_array_elements_text(
              case
                when pg_catalog.jsonb_typeof(v_items -> 0 -> 'mascota_ids') = 'array'
                  then v_items -> 0 -> 'mascota_ids'
                else '[]'::jsonb
              end
            ) as e
          union all
          select v_mascota_id
           where (
             pg_catalog.jsonb_typeof(v_items -> 0 -> 'mascota_ids') is distinct from 'array'
             or pg_catalog.jsonb_array_length(v_items -> 0 -> 'mascota_ids') = 0
           )
             and v_mascota_id is not null
        ) s;

      if exists (
        select 1
          from unnest(v_mascota_ids) as mid
         where not exists (
           select 1 from public.mascota ma
            where ma.hogar_id = v_hogar_id
              and ma.id = mid
              and ma.eliminado_en is null
         )
      ) then
        return private.rechazo('invalido', 'mascota no pertenece al hogar');
      end if;

      v_mascota_id := case when cardinality(v_mascota_ids) = 1 then v_mascota_ids[1] else null end;

      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

      with ins as (
        insert into public.item_despensa (
          id, hogar_id, mascota_id, mascota_ids, nombre, tipo, categoria_id, frecuencia_dias,
          umbral_alerta_pct, monto_habitual, activo, actualizado_por)
        select x.id, v_hogar_id, v_mascota_id, v_mascota_ids, x.nombre, coalesce(x.tipo, 'otro'),
               x.categoria_id, x.frecuencia_dias, coalesce(x.umbral_alerta_pct, 20),
               x.monto_habitual, coalesce(x.activo, true), v_actor
          from pg_catalog.jsonb_to_recordset(v_items) as x (
            id uuid, nombre text, tipo text, categoria_id uuid,
            frecuencia_dias smallint, umbral_alerta_pct integer, monto_habitual bigint,
            activo boolean)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'item_despensa', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'ajuste_nivel' then
      v_niveles := coalesce(v_filas -> 'nivel_despensa', '[]'::jsonb);
      if pg_catalog.jsonb_array_length(v_niveles) <> 1 then
        return private.rechazo('invalido', 'un lote de ajuste lleva exactamente un nivel');
      end if;
      if (v_niveles -> 0 ->> 'origen') is distinct from 'ajuste'
         or (v_niveles -> 0 ->> 'compra_id') is not null then
        return private.rechazo('invalido', 'un ajuste manual exige origen ajuste y compra_id nulo');
      end if;

      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;

      with ins as (
        insert into public.nivel_despensa (
          id, hogar_id, item_despensa_id, compra_id, fecha, nivel_pct, origen, actualizado_por)
        select x.id, v_hogar_id, x.item_despensa_id, null, x.fecha, x.nivel_pct, 'ajuste', v_actor
          from pg_catalog.jsonb_to_recordset(v_niveles) as x (
            id uuid, item_despensa_id uuid, fecha date, nivel_pct integer)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'nivel_despensa', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    else
      v_compras := coalesce(v_filas -> 'compra', '[]'::jsonb);
      v_planes := coalesce(v_filas -> 'plan_de_cuotas', '[]'::jsonb);
      v_cuotas := coalesce(v_filas -> 'cuota', '[]'::jsonb);
      v_costos := coalesce(v_filas -> 'costo_financiero', '[]'::jsonb);
      v_niveles := coalesce(v_filas -> 'nivel_despensa', '[]'::jsonb);

      if pg_catalog.jsonb_array_length(v_compras) <> 1
         or pg_catalog.jsonb_array_length(v_niveles) <> 1 then
        return private.rechazo('invalido', 'una recompra lleva exactamente una compra y un nivel');
      end if;

      if pg_catalog.jsonb_array_length(v_planes) > 1
         or pg_catalog.jsonb_array_length(v_cuotas) > 360
         or pg_catalog.jsonb_array_length(v_costos) > 360 then
        return private.rechazo('invalido', 'demasiadas cuotas en el lote');
      end if;

      v_compra_ambito := v_compras -> 0 ->> 'ambito';
      v_compra_miembro := (v_compras -> 0 ->> 'miembro_id')::uuid;
      v_compra_id := (v_compras -> 0 ->> 'id')::uuid;
      v_item_id := (v_compras -> 0 ->> 'item_despensa_id')::uuid;
      v_mascota_id := (v_compras -> 0 ->> 'mascota_id')::uuid;
      v_actualizar_monto := coalesce((p_lote ->> 'actualizar_monto_habitual')::boolean, false);

      if v_compra_ambito is distinct from 'hogar' and v_compra_ambito is distinct from 'personal' then
        return private.rechazo('invalido', 'ámbito de compra inválido');
      end if;

      if v_compra_ambito = 'personal' and v_compra_miembro is distinct from v_actor then
        return private.rechazo('no_autorizado');
      end if;

      -- I23: una compra personal jamás modifica el monto habitual compartido.
      if v_compra_ambito = 'personal' and v_actualizar_monto then
        return private.rechazo('invalido', 'una compra personal no actualiza el monto habitual compartido');
      end if;

      if v_item_id is null then
        return private.rechazo('invalido', 'la recompra exige item_despensa_id');
      end if;

      select it.mascota_id into v_item_mascota
        from public.item_despensa it
       where it.id = v_item_id
         and it.hogar_id = v_hogar_id
         and it.eliminado_en is null;

      if not found then
        return private.rechazo('invalido', 'insumo inexistente');
      end if;

      if v_item_mascota is not null and v_mascota_id is distinct from v_item_mascota then
        return private.rechazo('invalido', 'la mascota de la compra no coincide con la del insumo');
      end if;

      -- Visibilidad del pasivo antes de inspeccionar atributos (no revela libros ajenos).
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

      if exists (
        select 1
          from pg_catalog.jsonb_to_recordset(v_planes) as p (
            origen text, compra_id uuid, pasivo_id uuid, tasa_tipo text, tasa_ppm integer)
          left join public.pasivo pa on pa.id = p.pasivo_id and pa.hogar_id = v_hogar_id
         where p.origen is distinct from 'compra'
            or p.compra_id is distinct from v_compra_id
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

      -- I25: solo bloquea el carril que toca la compra; personal nunca toca hogar_seq.
      if v_compra_ambito = 'hogar' then
        perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;
        if v_actualizar_monto then
          perform 1 from public.item_despensa
           where id = v_item_id and hogar_id = v_hogar_id
             for update;
        end if;
      else
        perform 1 from public.personal_seq
         where hogar_id = v_hogar_id and miembro_id = v_actor
           for update;
      end if;

      perform 1 from public.pasivo pa
       where pa.hogar_id = v_hogar_id
         and pa.id in (
           select (v_compras -> 0 ->> 'financiada_por_pasivo_id')::uuid
           union all
           select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_planes) e)
       order by pa.id
         for update;

      with ins as (
        insert into public.compra (
          id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito, miembro_id,
          pago_tipo, medio_de_pago_id, financiada_por_pasivo_id, registrado_por, cufe,
          nit_comercio, iva, origen, mascota_id, item_despensa_id, actualizado_por)
        select x.id, v_hogar_id, x.fecha, x.descripcion, x.monto_total, x.categoria_id,
               x.ambito, x.miembro_id, x.pago_tipo, x.medio_de_pago_id,
               x.financiada_por_pasivo_id, v_actor, x.cufe, x.nit_comercio, x.iva,
               coalesce(x.origen, 'manual'), x.mascota_id, x.item_despensa_id, v_actor
          from pg_catalog.jsonb_to_recordset(v_compras) as x (
            id uuid, fecha date, descripcion text, monto_total bigint, categoria_id uuid,
            ambito text, miembro_id uuid, pago_tipo text, medio_de_pago_id uuid,
            financiada_por_pasivo_id uuid, cufe text, nit_comercio text, iva bigint,
            origen text, mascota_id uuid, item_despensa_id uuid)
        returning id, seq, monto_total
      )
      select (select monto_total from ins limit 1),
             pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'compra', 'id', id, 'seq', seq))
        into v_compra_monto, v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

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
        insert into public.nivel_despensa (
          id, hogar_id, item_despensa_id, compra_id, fecha, nivel_pct, origen, actualizado_por)
        select n.id, v_hogar_id, n.item_despensa_id, n.compra_id, n.fecha, n.nivel_pct,
               n.origen, v_actor
          from pg_catalog.jsonb_to_recordset(v_niveles) as n (
            id uuid, item_despensa_id uuid, compra_id uuid, fecha date, nivel_pct integer,
            origen text)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'nivel_despensa', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      if v_compra_ambito = 'hogar' and v_actualizar_monto then
        with upd as (
          update public.item_despensa
             set monto_habitual = v_compra_monto,
                 actualizado_por = v_actor,
                 actualizado_en = now()
           where id = v_item_id and hogar_id = v_hogar_id
          returning id, seq
        )
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'item_despensa', 'id', id, 'seq', seq))
          into v_parcial from upd;
        v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
      end if;
    end if;

    set constraints all immediate;

    v_resultado := pg_catalog.jsonb_build_object('estado', 'aplicado', 'filas', v_salida);

    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado, 'sync_push_mascotas');

    set constraints all deferred;
  exception
    when unique_violation then
      set constraints all deferred;
      get stacked diagnostics v_restriccion = constraint_name;
      -- Defensa en profundidad: si el recibo del mismo lote se insertó en
      -- paralelo, el choque de clave responde el mismo motivo.
      if v_restriccion = 'lote_aplicado_pkey' then
        return private.rechazo_lote_ajeno('sync_push_mascotas', v_hogar_id, v_actor, v_lote_id, v_rpc);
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

-- ---------------------------------------------------------------------------
-- `sync_push_lista`: último cuerpo en 20261129090000_lista_mercado.sql.
-- Solo se mueve la validación del insumo detrás del pre-lock del hogar.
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
