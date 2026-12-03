-- Tarjetas con pago mensual (S1, S3, S5, S6, S9) y edición de pasivos.
--
-- C1: `tarjeta.pago_libre_desde` (date, nulo). Nulo conserva el comportamiento
-- actual (cuotas por compra); una fecha marca el modo de pago libre mensual
-- desde ese día. El alta de pasivo acepta la clave; ausente queda nula, así
-- las versiones anteriores de la app siguen creando tarjetas con cuotas.
--
-- C2: `pago_de_deuda.periodo_cubierto` (text, nulo) con el formato `YYYY-MM`.
-- Nulo significa "el mes de `fecha`"; una fecha explícita permite que un abono
-- del 30 de noviembre cubra diciembre. El lote de pago acepta la clave y
-- `editar_pago_de_deuda` conserva el valor guardado (no lo toca).
--
-- El cuerpo de `sync_push_obligaciones` se copia de su última definición en
-- 20261129120000_recibos_por_rpc.sql; solo cambian las dos columnas de sus
-- altas. El resto (tablas admitidas, reconocimiento del recibo, alto de
-- subtipos y grants) queda igual.
--
-- El límite de bloqueo se fija con `set_config(..., true)` dentro de un bloque
-- porque la CLI de Supabase aplica el archivo fuera de una transacción (mismo
-- motivo que 20261129120000_recibos_por_rpc.sql).
do $$
begin
  perform pg_catalog.set_config('lock_timeout', '5s', true);

  alter table public.tarjeta add column pago_libre_desde date;

  alter table public.pago_de_deuda add column periodo_cubierto text;

  -- La columna es nueva y todas las filas existentes son nulas: la validación
  -- recorre cero filas y la restricción queda ya validada.
  alter table public.pago_de_deuda
    add constraint pago_de_deuda_periodo_cubierto_check
    check (periodo_cubierto is null or periodo_cubierto ~ '^\d{4}-(0[1-9]|1[0-2])$');
end;
$$;

-- ---------------------------------------------------------------------------
-- `sync_push_obligaciones`: el alta de tarjeta lee `pago_libre_desde` y el alta
-- de pago lee `periodo_cubierto`. Último cuerpo en
-- 20261129120000_recibos_por_rpc.sql.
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
          incluir_en_gastos, categoria_gasto_id, periodo_cubierto, registrado_por, actualizado_por)
        select g.id, v_hogar_id, v_pasivo_id, coalesce(g.tipo, 'abono'), g.cuota_id, g.medio_de_pago_id,
               g.monto, g.fecha, g.nota,
               coalesce(g.incluir_en_gastos, false),
               case when coalesce(g.incluir_en_gastos, false) then g.categoria_gasto_id else null end,
               g.periodo_cubierto,
               v_actor, v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'pago_de_deuda') as g (
            id uuid, tipo text, cuota_id uuid, medio_de_pago_id uuid, monto bigint, fecha date, nota text,
            incluir_en_gastos boolean, categoria_gasto_id uuid, periodo_cubierto text)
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
        insert into public.tarjeta (pasivo_id, hogar_id, franquicia, ultimos_4, dia_corte, dia_pago, cupo, pago_libre_desde, actualizado_por)
        select t.pasivo_id, v_hogar_id, t.franquicia, t.ultimos_4, t.dia_corte, t.dia_pago, t.cupo, t.pago_libre_desde, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'tarjeta', '[]')) as t (
            pasivo_id uuid, franquicia text, ultimos_4 text, dia_corte smallint, dia_pago smallint, cupo bigint,
            pago_libre_desde date)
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
-- Saldo del libro (`recorrerLibro(libro, null)`): misma recorrida por fecha que
-- `private.verificar_libro`, sin lanzar, para que el saldo incluya el saldo a
-- favor no aplicado. No es de cliente: se revoca como el resto de `private`.
-- ---------------------------------------------------------------------------

create function private.saldo_pasivo(p_pasivo_id uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_saldo bigint := 0;
  v_pool bigint := 0;
  v_cubierto bigint;
begin
  for r in
    select e.fecha, e.orden, e.monto
      from (
        select pl.fecha_inicio as fecha, 0 as orden, pl.id::text as id, pl.capital as monto
          from public.plan_de_cuotas pl
         where pl.pasivo_id = p_pasivo_id and pl.eliminado_en is null
        union all
        select c.fecha_causacion, 0, c.id::text, c.monto
          from public.costo_financiero c
         where c.pasivo_id = p_pasivo_id and c.eliminado_en is null
        union all
        select g.fecha, case g.tipo when 'abono' then 1 else 2 end, g.id::text, g.monto
          from public.pago_de_deuda g
         where g.pasivo_id = p_pasivo_id and g.eliminado_en is null
      ) e
     order by e.fecha, e.orden, e.id collate "C"
  loop
    if r.orden = 0 then
      v_cubierto := least(v_pool, r.monto);
      v_pool := v_pool - v_cubierto;
      v_saldo := v_saldo + r.monto - v_cubierto;
    elsif r.orden = 1 then
      v_saldo := v_saldo - r.monto;
    else
      v_pool := v_pool + r.monto;
    end if;
  end loop;

  return v_saldo;
end;
$$;

revoke all on function private.saldo_pasivo(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC `editar_pasivo` (C3): edita un pasivo y su subtipo, nunca su ámbito ni
-- sus hechos (planes, cuotas, costos, pagos). `p_datos` es parcial: una clave
-- ausente conserva el valor, un nulo explícito limpia una columna nulable y
-- una clave desconocida o de otro subtipo se rechaza con 22023.
--
-- `pago_libre` es una clave virtual de tarjeta: verdadero fija
-- `pago_libre_desde` en hoy (America/Bogota) solo si estaba nulo; falso la
-- limpia; un nulo explícito se rechaza. Siempre se actualiza la fila de
-- `pasivo` para mover su `seq`; un `p_base_seq` viejo responde PT409. El tipo,
-- el dueño y el par de tasa se leen de la fila ya bloqueada (C15).
-- ---------------------------------------------------------------------------

create function public.editar_pasivo(
  p_pasivo_id uuid,
  p_base_seq bigint,
  p_datos jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_pasivo public.pasivo;
  v_hoy date := (pg_catalog.now() at time zone 'America/Bogota')::date;
  v_ahora timestamptz := now();
  v_tiene_owner boolean;
  v_owner uuid;
  v_nombre text;
  v_tasa_tipo text;
  v_tasa_ppm integer;
  v_ultimos_4 text;
  v_dia_corte smallint;
  v_dia_pago smallint;
  v_cupo bigint;
  v_pago_libre boolean;
  v_entidad text;
  v_referencia text;
  v_acreedor text;
  v_tasa_tipo_final text;
  v_tasa_ppm_final integer;
  v_seq bigint;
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

  if p_pasivo_id is null then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if p_datos is null or pg_catalog.jsonb_typeof(p_datos) is distinct from 'object' then
    raise exception 'datos inválidos para editar el pasivo' using errcode = '22023';
  end if;

  -- Lectura previa solo para visibilidad y para elegir el carril; todo lo que
  -- decide el contenido se lee de la fila bloqueada más abajo.
  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null;

  if not found or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if v_pasivo.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_pasivo.owner_miembro_id
       for update;
  else
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null
     for update;

  if not found
     or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if p_base_seq is null or v_pasivo.seq is distinct from p_base_seq then
    raise exception 'el pasivo cambió en el servidor' using errcode = 'PT409';
  end if;

  -- Claves admitidas: las comunes más las del subtipo de la fila bloqueada; el
  -- ámbito y el tipo nunca se editan.
  if exists (
    select 1
      from pg_catalog.jsonb_object_keys(p_datos) as k(k_clave)
     where k.k_clave not in ('nombre', 'owner_miembro_id', 'tasa_tipo', 'tasa_ppm')
       and not (
         (v_pasivo.tipo = 'tarjeta'
          and k.k_clave in ('ultimos_4', 'dia_corte', 'dia_pago', 'cupo', 'pago_libre'))
         or (v_pasivo.tipo = 'credito' and k.k_clave in ('entidad', 'referencia'))
         or (v_pasivo.tipo = 'deuda' and k.k_clave in ('acreedor'))
       )
  ) then
    raise exception 'campo no editable para este pasivo' using errcode = '22023';
  end if;

  -- El dueño de un libro personal es inmutable (también su ámbito).
  if v_pasivo.ambito = 'personal' and p_datos ? 'owner_miembro_id' then
    raise exception 'el dueño de un libro personal no se edita' using errcode = '22023';
  end if;

  -- Las columnas obligatorias no se limpian, y `pago_libre` solo acepta un
  -- booleano: un nulo explícito no es "mantener".
  if (p_datos ? 'nombre' and p_datos -> 'nombre' = 'null'::jsonb)
     or (p_datos ? 'dia_corte' and p_datos -> 'dia_corte' = 'null'::jsonb)
     or (p_datos ? 'dia_pago' and p_datos -> 'dia_pago' = 'null'::jsonb)
     or (p_datos ? 'entidad' and p_datos -> 'entidad' = 'null'::jsonb)
     or (p_datos ? 'acreedor' and p_datos -> 'acreedor' = 'null'::jsonb)
     or (p_datos ? 'pago_libre' and p_datos -> 'pago_libre' = 'null'::jsonb) then
    raise exception 'una columna obligatoria no puede quedar nula' using errcode = '22023';
  end if;

  begin
    v_nombre := case when p_datos ? 'nombre' then p_datos ->> 'nombre' end;
    v_tiene_owner := p_datos ? 'owner_miembro_id';
    v_owner := case when v_tiene_owner then (p_datos ->> 'owner_miembro_id')::uuid end;
    v_tasa_tipo := case when p_datos ? 'tasa_tipo' then p_datos ->> 'tasa_tipo' end;
    v_tasa_ppm := case when p_datos ? 'tasa_ppm' then (p_datos ->> 'tasa_ppm')::integer end;
    v_ultimos_4 := case when p_datos ? 'ultimos_4' then p_datos ->> 'ultimos_4' end;
    v_dia_corte := case when p_datos ? 'dia_corte' then (p_datos ->> 'dia_corte')::smallint end;
    v_dia_pago := case when p_datos ? 'dia_pago' then (p_datos ->> 'dia_pago')::smallint end;
    v_cupo := case when p_datos ? 'cupo' then (p_datos ->> 'cupo')::bigint end;
    v_pago_libre := case when p_datos ? 'pago_libre' then (p_datos ->> 'pago_libre')::boolean end;
    v_entidad := case when p_datos ? 'entidad' then p_datos ->> 'entidad' end;
    v_referencia := case when p_datos ? 'referencia' then p_datos ->> 'referencia' end;
    v_acreedor := case when p_datos ? 'acreedor' then p_datos ->> 'acreedor' end;
  exception
    when invalid_text_representation or numeric_value_out_of_range then
      raise exception 'datos inválidos para editar el pasivo' using errcode = '22023';
  end;

  -- Una tarjeta o un crédito siempre son de un miembro activo del hogar.
  if v_tiene_owner then
    if v_owner is null and v_pasivo.tipo in ('tarjeta', 'credito') then
      raise exception 'la tarjeta y el crédito son de un miembro' using errcode = '22023';
    end if;
    if v_owner is not null and not exists (
      select 1
        from public.miembro m
       where m.id = v_owner
         and m.hogar_id = v_actor.hogar_id
         and m.activo
         and m.eliminado_en is null
    ) then
      raise exception 'dueño no válido para este pasivo' using errcode = '22023';
    end if;
  end if;

  -- La tasa es un par: tipo y partes por millón viven juntos.
  v_tasa_tipo_final := case when p_datos ? 'tasa_tipo' then v_tasa_tipo else v_pasivo.tasa_tipo end;
  v_tasa_ppm_final := case when p_datos ? 'tasa_ppm' then v_tasa_ppm else v_pasivo.tasa_ppm end;
  if (v_tasa_tipo_final is null) <> (v_tasa_ppm_final is null) then
    raise exception 'la tasa necesita tipo y partes por millón' using errcode = '22023';
  end if;

  update public.pasivo
     set nombre = case when p_datos ? 'nombre' then v_nombre else nombre end,
         owner_tipo = case
           when not v_tiene_owner then owner_tipo
           when v_owner is null then 'hogar'
           else 'miembro'
         end,
         owner_miembro_id = case when v_tiene_owner then v_owner else owner_miembro_id end,
         tasa_tipo = v_tasa_tipo_final,
         tasa_ppm = v_tasa_ppm_final,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where id = v_pasivo.id
     and hogar_id = v_actor.hogar_id
  returning seq into v_seq;

  if v_pasivo.tipo = 'tarjeta'
     and (p_datos ? 'ultimos_4' or p_datos ? 'dia_corte' or p_datos ? 'dia_pago'
          or p_datos ? 'cupo' or p_datos ? 'pago_libre') then
    update public.tarjeta t
       set ultimos_4 = case when p_datos ? 'ultimos_4' then v_ultimos_4 else t.ultimos_4 end,
           dia_corte = case when p_datos ? 'dia_corte' then v_dia_corte else t.dia_corte end,
           dia_pago = case when p_datos ? 'dia_pago' then v_dia_pago else t.dia_pago end,
           cupo = case when p_datos ? 'cupo' then v_cupo else t.cupo end,
           pago_libre_desde = case
             when not (p_datos ? 'pago_libre') then t.pago_libre_desde
             when v_pago_libre then coalesce(t.pago_libre_desde, v_hoy)
             else null
           end,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where t.pasivo_id = v_pasivo.id
       and t.hogar_id = v_actor.hogar_id;
  elsif v_pasivo.tipo = 'credito'
        and (p_datos ? 'entidad' or p_datos ? 'referencia') then
    update public.credito c
       set entidad = case when p_datos ? 'entidad' then v_entidad else c.entidad end,
           referencia = case when p_datos ? 'referencia' then v_referencia else c.referencia end,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where c.pasivo_id = v_pasivo.id
       and c.hogar_id = v_actor.hogar_id;
  elsif v_pasivo.tipo = 'deuda' and p_datos ? 'acreedor' then
    update public.deuda d
       set acreedor = v_acreedor,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where d.pasivo_id = v_pasivo.id
       and d.hogar_id = v_actor.hogar_id;
  end if;

  -- Disparar triggers diferidos dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_pasivo.id, 'seq', v_seq);
end;
$$;

revoke all on function public.editar_pasivo(uuid, bigint, jsonb) from public, anon;
grant execute on function public.editar_pasivo(uuid, bigint, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC `actualizar_saldo_pasivo` (C4, C13): lleva el saldo del libro al que
-- muestra el banco sin registrar compra, costo ni aporte.
--
-- El saldo se calcula con la misma recorrida por fecha que
-- `private.verificar_libro` / `recorrerLibro` (`private.saldo_pasivo`), así que
-- incluye el saldo a favor no aplicado. Subir inserta un plan `saldo_inicial`
-- `sin_calendario` por el objetivo menos el neto bruto del libro (cargos menos
-- abonos menos saldos a favor), no por la diferencia contra el saldo recorrido:
-- un saldo a favor no aplicado consumiría parte del capital nuevo. Después de
-- escribir, la recorrida debe llegar exactamente al objetivo o la llamada se
-- rechaza con 22023.
--
-- Bajar reduce esos planes del más nuevo al más viejo (elimina, con tombstone,
-- el que queda en cero) y exige que alcancen. `p_saldo_visto` viejo responde
-- PT409; un objetivo negativo, una fecha futura (America/Bogota) o un saldo
-- inicial insuficiente responden 22023. El libro se revalida con
-- `private.verificar_libro`.
-- ---------------------------------------------------------------------------

create function public.actualizar_saldo_pasivo(
  p_pasivo_id uuid,
  p_saldo_visto bigint,
  p_saldo_nuevo bigint,
  p_plan_id uuid,
  p_fecha date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_pasivo public.pasivo;
  v_hoy date := (pg_catalog.now() at time zone 'America/Bogota')::date;
  v_ahora timestamptz := now();
  v_saldo bigint;
  v_bruto bigint;
  v_delta bigint;
  v_restante bigint;
  v_disponible bigint;
  v_plan public.plan_de_cuotas;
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

  if p_pasivo_id is null then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if p_saldo_nuevo is null or p_saldo_nuevo < 0 then
    raise exception 'el saldo nuevo no puede ser negativo' using errcode = '22023';
  end if;

  if p_saldo_visto is null then
    raise exception 'datos inválidos para actualizar el saldo' using errcode = '22023';
  end if;

  if p_fecha is null or p_fecha > v_hoy then
    raise exception 'la fecha del ajuste no puede ser futura' using errcode = '22023';
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null;

  if not found or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  -- Carril del libro y luego el pasivo, como `eliminar_pasivo`.
  if v_pasivo.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_pasivo.owner_miembro_id
       for update;
  else
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null
     for update;

  if not found then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  v_saldo := private.saldo_pasivo(v_pasivo.id);

  if v_saldo is distinct from p_saldo_visto then
    raise exception 'el saldo cambió en el servidor' using errcode = 'PT409';
  end if;

  -- Neto bruto del libro: cargos menos abonos menos saldos a favor, sin
  -- recortar. Subir usa este valor porque el saldo a favor no aplicado cubrirá
  -- parte del capital nuevo.
  select coalesce((
           select sum(pl.capital)
             from public.plan_de_cuotas pl
            where pl.pasivo_id = v_pasivo.id and pl.eliminado_en is null), 0)
         + coalesce((
           select sum(k.monto)
             from public.costo_financiero k
            where k.pasivo_id = v_pasivo.id and k.eliminado_en is null), 0)
         - coalesce((
           select sum(g.monto)
             from public.pago_de_deuda g
            where g.pasivo_id = v_pasivo.id and g.eliminado_en is null
              and g.tipo = 'abono'), 0)
         - coalesce((
           select sum(g.monto)
             from public.pago_de_deuda g
            where g.pasivo_id = v_pasivo.id and g.eliminado_en is null
              and g.tipo = 'saldo_a_favor'), 0)
    into v_bruto;

  v_delta := p_saldo_nuevo - v_saldo;

  if v_delta > 0 then
    if p_plan_id is null then
      raise exception 'falta el plan del ajuste de saldo' using errcode = '22023';
    end if;

    insert into public.plan_de_cuotas (
      id, hogar_id, pasivo_id, origen, compra_id, fecha_inicio, capital, sistema,
      n_cuotas, fecha_primera_cuota, tasa_tipo, tasa_ppm, actualizado_por)
    values (
      p_plan_id, v_actor.hogar_id, v_pasivo.id, 'saldo_inicial', null, p_fecha,
      p_saldo_nuevo - v_bruto, 'sin_calendario', null, null, null, null, v_actor.id);

  elsif v_delta < 0 then
    v_restante := -v_delta;

    select coalesce(sum(pl.capital), 0)
      into v_disponible
      from public.plan_de_cuotas pl
     where pl.pasivo_id = v_pasivo.id
       and pl.origen = 'saldo_inicial'
       and pl.sistema = 'sin_calendario'
       and pl.eliminado_en is null;

    if v_disponible < v_restante then
      raise exception 'el saldo inicial no alcanza para bajar el saldo' using errcode = '22023';
    end if;

    for v_plan in
      select *
        from public.plan_de_cuotas pl
       where pl.pasivo_id = v_pasivo.id
         and pl.origen = 'saldo_inicial'
         and pl.sistema = 'sin_calendario'
         and pl.eliminado_en is null
       order by pl.fecha_inicio desc, pl.id desc
         for update
    loop
      if v_plan.capital <= v_restante then
        update public.plan_de_cuotas
           set eliminado_en = v_ahora,
               actualizado_en = v_ahora,
               actualizado_por = v_actor.id
         where id = v_plan.id
           and hogar_id = v_actor.hogar_id;
        v_restante := v_restante - v_plan.capital;
      else
        update public.plan_de_cuotas
           set capital = v_plan.capital - v_restante,
               actualizado_en = v_ahora,
               actualizado_por = v_actor.id
         where id = v_plan.id
           and hogar_id = v_actor.hogar_id;
        v_restante := 0;
      end if;

      exit when v_restante = 0;
    end loop;

    if v_restante > 0 then
      raise exception 'el saldo inicial no alcanza para bajar el saldo' using errcode = '22023';
    end if;
  end if;

  -- La recorrida debe llegar al objetivo: un saldo a favor con la misma fecha
  -- del ajuste no puede cubrirlo y el resultado sería un saldo falso.
  v_saldo := private.saldo_pasivo(v_pasivo.id);
  if v_saldo is distinct from p_saldo_nuevo then
    raise exception 'el ajuste no alcanza el saldo objetivo' using errcode = '22023';
  end if;

  -- El cambio no puede dejar un pago por encima del saldo causado (I20).
  perform private.verificar_libro(v_pasivo.id);

  -- Disparar triggers diferidos dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_pasivo.id, 'saldo', v_saldo);
end;
$$;

revoke all on function public.actualizar_saldo_pasivo(uuid, bigint, bigint, uuid, date) from public, anon;
grant execute on function public.actualizar_saldo_pasivo(uuid, bigint, bigint, uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- `anular_compra`: último cuerpo en
-- 20261127220000_fix_constraints_eliminar_pasivo.sql. Solo agrega la
-- revalidación del libro cuando el plan es `sin_calendario`: sin cuotas no hay
-- enlace que impida dejar un abono por encima del saldo (C14).
-- ---------------------------------------------------------------------------

create or replace function public.anular_compra(p_compra_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_compra public.compra;
  v_plan public.plan_de_cuotas;
  v_ahora timestamptz := now();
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

  if p_compra_id is null then
    raise exception 'compra no encontrada' using errcode = '22023';
  end if;

  select * into v_compra
    from public.compra c
   where c.id = p_compra_id
     and c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null;

  if not found or (v_compra.ambito = 'personal' and v_compra.miembro_id is distinct from v_actor.id) then
    raise exception 'compra no encontrada' using errcode = '22023';
  end if;

  if v_compra.ambito = 'hogar' or v_compra.item_despensa_id is not null then
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;
  if v_compra.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_actor.id
       for update;
  end if;

  select * into v_compra
    from public.compra c
   where c.id = p_compra_id
     and c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null
     for update;

  if not found then
    raise exception 'compra no encontrada' using errcode = '22023';
  end if;

  if v_compra.pago_tipo = 'financiado' then
    select * into v_plan
      from public.plan_de_cuotas pl
     where pl.compra_id = v_compra.id
       and pl.hogar_id = v_actor.hogar_id
       and pl.eliminado_en is null
       for update;

    if found then
      if exists (
        select 1
          from public.pago_de_deuda pg
          join public.cuota c on c.id = pg.cuota_id
         where c.plan_id = v_plan.id
           and pg.hogar_id = v_actor.hogar_id
           and pg.eliminado_en is null
      ) then
        raise exception 'la compra a cuotas ya tiene pagos registrados' using errcode = '23514';
      end if;

      update public.costo_financiero kf
         set eliminado_en = v_ahora,
             actualizado_en = v_ahora,
             actualizado_por = v_actor.id
       where kf.hogar_id = v_actor.hogar_id
         and kf.eliminado_en is null
         and kf.cuota_id in (
           select c.id from public.cuota c
            where c.plan_id = v_plan.id and c.hogar_id = v_actor.hogar_id
         );

      update public.cuota
         set eliminado_en = v_ahora,
             actualizado_en = v_ahora,
             actualizado_por = v_actor.id
       where plan_id = v_plan.id
         and hogar_id = v_actor.hogar_id
         and eliminado_en is null;

      update public.plan_de_cuotas
         set eliminado_en = v_ahora,
             actualizado_en = v_ahora,
             actualizado_por = v_actor.id
       where id = v_plan.id
         and hogar_id = v_actor.hogar_id;

      -- Un plan sin calendario no tiene cuotas: sin este chequeo el borrado
      -- podría dejar abonos por encima del saldo (I20).
      if v_plan.sistema = 'sin_calendario' then
        perform private.verificar_libro(v_plan.pasivo_id);
      end if;
    end if;
  end if;

  if v_compra.item_despensa_id is not null then
    update public.nivel_despensa
       set eliminado_en = v_ahora,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where compra_id = v_compra.id
       and hogar_id = v_actor.hogar_id
       and eliminado_en is null;
  end if;

  update public.compra
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where id = v_compra.id
     and hogar_id = v_actor.hogar_id;

  -- Disparar triggers diferidos dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_compra.id, 'anulada', true);
end;
$$;

revoke all on function public.anular_compra(uuid) from public, anon;
grant execute on function public.anular_compra(uuid) to authenticated;
