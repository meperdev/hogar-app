-- Tarjetas con pago mensual (S1, S3, S5, S6, S9; contrato C1-C6) y edición de
-- pasivos. Todo se mira por la interfaz pública (columnas, RPCs, filas
-- persistidas y resultado jsonb); termina en rollback.
--
-- C1: `tarjeta.pago_libre_desde` con alta vieja (nula) y con fecha en el lote.
-- C2: `pago_de_deuda.periodo_cubierto` con alta vieja, valor válido y formato
-- inválido. C3: `editar_pasivo` por subtipo, clave ausente, nulo explícito,
-- clave desconocida/de otro subtipo, `seq` viejo, modo libre y aislamiento.
-- C4: `actualizar_saldo_pasivo` arriba, abajo, hasta cero, insuficiente,
-- `p_saldo_visto` viejo, fecha futura, objetivo negativo e historia negativa.
-- C6: compra en tarjeta libre con plan `sin_calendario`, sin cuotas ni costos.
begin;
set search_path = public, extensions;
select plan(60);

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

-- Alta de pasivo con su subtipo y, opcionalmente, un plan; falla el archivo si
-- el lote no se aplica.
create function pg_temp.alta_pasivo(
  p_id uuid, p_tipo text, p_nombre text, p_ambito text, p_owner uuid,
  p_tasa_tipo text, p_tasa_ppm integer, p_sub jsonb, p_plan jsonb
) returns void language plpgsql as $$
declare
  v_res jsonb;
  v_owner_tipo text := case when p_owner is null then 'hogar' else 'miembro' end;
begin
  v_res := public.sync_push_obligaciones(jsonb_build_object(
    'lote_id', gen_random_uuid(),
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'tipo', 'pasivo',
    'filas', jsonb_build_object(
      'pasivo', jsonb_build_array(jsonb_build_object(
        'id', p_id, 'tipo', p_tipo, 'nombre', p_nombre, 'ambito', p_ambito,
        'owner_tipo', v_owner_tipo, 'owner_miembro_id', p_owner,
        'tasa_tipo', p_tasa_tipo, 'tasa_ppm', p_tasa_ppm)),
      p_tipo, jsonb_build_array(p_sub || jsonb_build_object('pasivo_id', p_id)),
      'plan_de_cuotas', case
        when p_plan is null then '[]'::jsonb
        else jsonb_build_array(p_plan || jsonb_build_object(
          'pasivo_id', p_id, 'tasa_tipo', p_tasa_tipo, 'tasa_ppm', p_tasa_ppm))
      end
    )));
  if v_res ->> 'estado' is distinct from 'aplicado' then
    raise exception 'alta de % falló: %', p_nombre, v_res;
  end if;
end;
$$;

-- Abono por el lote de pago; omite `periodo_cubierto` si no se pide (lote
-- viejo) y devuelve el estado.
create function pg_temp.pago(
  p_id uuid, p_pasivo uuid, p_monto bigint, p_fecha date, p_periodo text
) returns text language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push_obligaciones(jsonb_build_object(
    'lote_id', gen_random_uuid(),
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'tipo', 'pago',
    'filas', jsonb_build_object(
      'pago_de_deuda', jsonb_build_array(jsonb_build_object(
        'id', p_id, 'pasivo_id', p_pasivo, 'tipo', 'abono',
        'medio_de_pago_id', current_setting('prueba.medio_id')::uuid,
        'monto', p_monto, 'fecha', p_fecha) ||
        case when p_periodo is null then '{}'::jsonb
             else jsonb_build_object('periodo_cubierto', p_periodo) end)
    )));
  return v_res ->> 'estado';
end;
$$;

-- Compra financiada del hogar con su plan; devuelve el estado.
create function pg_temp.compra(
  p_compra uuid, p_plan uuid, p_pasivo uuid, p_monto bigint, p_fecha date
) returns text language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push(jsonb_build_object(
    'lote_id', gen_random_uuid(),
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'filas', jsonb_build_object(
      'compra', jsonb_build_array(jsonb_build_object(
        'id', p_compra, 'fecha', p_fecha, 'descripcion', 'Compra con tarjeta',
        'monto_total', p_monto, 'categoria_id', current_setting('prueba.cat_id')::uuid,
        'ambito', 'hogar', 'pago_tipo', 'financiado')),
      'plan_de_cuotas', jsonb_build_array(jsonb_build_object(
        'id', p_plan, 'pasivo_id', p_pasivo, 'origen', 'compra', 'compra_id', p_compra,
        'fecha_inicio', p_fecha, 'capital', p_monto, 'sistema', 'sin_calendario'))
    )));
  return v_res ->> 'estado';
end;
$$;

-- Un abono con un saldo a favor, como los manda el lote de pago.
create function pg_temp.pago_y_saldo(
  p_abono uuid, p_saf uuid, p_pasivo uuid, p_abono_monto bigint, p_abono_fecha date,
  p_saf_monto bigint, p_saf_fecha date
) returns text language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push_obligaciones(jsonb_build_object(
    'lote_id', gen_random_uuid(),
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'tipo', 'pago',
    'filas', jsonb_build_object('pago_de_deuda', jsonb_build_array(
      jsonb_build_object(
        'id', p_abono, 'pasivo_id', p_pasivo, 'tipo', 'abono',
        'medio_de_pago_id', current_setting('prueba.medio_id')::uuid,
        'monto', p_abono_monto, 'fecha', p_abono_fecha),
      jsonb_build_object(
        'id', p_saf, 'pasivo_id', p_pasivo, 'tipo', 'saldo_a_favor',
        'medio_de_pago_id', current_setting('prueba.medio_id')::uuid,
        'monto', p_saf_monto, 'fecha', p_saf_fecha)))));
  return v_res ->> 'estado';
end;
$$;

-- Compra con plan de dos cuotas y, si se pide, su primer pago enlazado.
create function pg_temp.compra_cuotas(
  p_compra uuid, p_plan uuid, p_pasivo uuid, p_monto bigint, p_fecha date, p_primera date
) returns text language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push(jsonb_build_object(
    'lote_id', gen_random_uuid(),
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'filas', jsonb_build_object(
      'compra', jsonb_build_array(jsonb_build_object(
        'id', p_compra, 'fecha', p_fecha, 'descripcion', 'Compra a cuotas',
        'monto_total', p_monto, 'categoria_id', current_setting('prueba.cat_id')::uuid,
        'ambito', 'hogar', 'pago_tipo', 'financiado')),
      'plan_de_cuotas', jsonb_build_array(jsonb_build_object(
        'id', p_plan, 'pasivo_id', p_pasivo, 'origen', 'compra', 'compra_id', p_compra,
        'fecha_inicio', p_fecha, 'capital', p_monto, 'sistema', 'capital_fijo',
        'n_cuotas', 2, 'fecha_primera_cuota', p_primera)),
      'cuota', jsonb_build_array(
        jsonb_build_object('id', gen_random_uuid(), 'plan_id', p_plan, 'numero', 1,
          'fecha_vencimiento', p_primera, 'capital', p_monto / 2),
        jsonb_build_object('id', gen_random_uuid(), 'plan_id', p_plan, 'numero', 2,
          'fecha_vencimiento', (p_primera + interval '1 month')::date, 'capital', p_monto / 2))
    )));
  return v_res ->> 'estado';
end;
$$;

create function pg_temp.pago_cuota(
  p_id uuid, p_pasivo uuid, p_monto bigint, p_fecha date, p_cuota uuid
) returns text language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push_obligaciones(jsonb_build_object(
    'lote_id', gen_random_uuid(),
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'tipo', 'pago',
    'filas', jsonb_build_object('pago_de_deuda', jsonb_build_array(
      jsonb_build_object(
        'id', p_id, 'pasivo_id', p_pasivo, 'tipo', 'abono', 'cuota_id', p_cuota,
        'medio_de_pago_id', current_setting('prueba.medio_id')::uuid,
        'monto', p_monto, 'fecha', p_fecha)))));
  return v_res ->> 'estado';
end;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('eeeeeeee-eeee-4eee-8eee-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'santiago@tarjetas.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('eeeeeeee-eeee-4eee-8eee-00000000b102', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'sofia@tarjetas.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

-- Hogar de Santiago y Sofía.
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');
do $$
declare
  v_alta jsonb;
  v_inv jsonb;
  v_medio jsonb;
  v_cat uuid;
  v_visa uuid := gen_random_uuid();
  v_libre uuid := gen_random_uuid();
  v_credito uuid := gen_random_uuid();
  v_deuda uuid := gen_random_uuid();
  v_saldo uuid := gen_random_uuid();
  v_pago uuid := gen_random_uuid();
  v_hist uuid := gen_random_uuid();
  v_personal uuid := gen_random_uuid();
  v_cierre uuid := gen_random_uuid();
  v_mismo uuid := gen_random_uuid();
  v_pasado uuid := gen_random_uuid();
  v_res jsonb;
begin
  v_alta := public.crear_hogar('Casa Tarjetas', 'Santiago');
  perform set_config('prueba.hogar_id', v_alta ->> 'hogar_id', true);
  perform set_config('prueba.santiago_id', v_alta ->> 'miembro_id', true);

  select id into v_cat from public.categoria
   where hogar_id = (v_alta ->> 'hogar_id')::uuid and nombre = 'Otros' limit 1;
  perform set_config('prueba.cat_id', v_cat::text, true);

  v_inv := public.crear_invitacion(null, null);
  perform set_config('prueba.inv_tok', v_inv ->> 'token', true);

  v_medio := public.crear_medio_de_pago('Nequi', 'cuenta', 'miembro');
  perform set_config('prueba.medio_id', v_medio ->> 'id', true);

  -- Tarjeta del hogar sin `pago_libre_desde` (alta vieja).
  perform pg_temp.alta_pasivo(v_visa, 'tarjeta', 'Visa', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, 'EA', 280000,
    jsonb_build_object('ultimos_4', '1234', 'dia_corte', 15, 'dia_pago', 20, 'cupo', 3000000),
    null);
  perform set_config('prueba.visa_id', v_visa::text, true);

  -- Tarjeta del hogar que ya nace en modo de pago libre.
  perform pg_temp.alta_pasivo(v_libre, 'tarjeta', 'Libre', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 5, 'dia_pago', 10, 'pago_libre_desde', '2026-10-01'),
    null);
  perform set_config('prueba.libre_id', v_libre::text, true);

  perform pg_temp.alta_pasivo(v_credito, 'credito', 'Crédito', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('entidad', 'Banco Uno', 'referencia', 'OB-1'), null);
  perform set_config('prueba.credito_id', v_credito::text, true);

  -- Deuda del hogar sin dueño (acreedor externo).
  perform pg_temp.alta_pasivo(v_deuda, 'deuda', 'Deuda clínica', 'hogar',
    null, null, null, jsonb_build_object('acreedor', 'Clínica'), null);
  perform set_config('prueba.deuda_id', v_deuda::text, true);

  -- Libro con saldo inicial para subir/bajar saldo.
  perform pg_temp.alta_pasivo(v_saldo, 'deuda', 'Deuda saldo', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null, jsonb_build_object('acreedor', 'Familiar'),
    jsonb_build_object('id', gen_random_uuid(), 'origen', 'saldo_inicial',
      'fecha_inicio', '2026-11-01', 'capital', 1000000, 'sistema', 'sin_calendario'));
  perform set_config('prueba.saldo_id', v_saldo::text, true);

  -- Libro para los lotes de pago (C2).
  perform pg_temp.alta_pasivo(v_pago, 'deuda', 'Deuda pago', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null, jsonb_build_object('acreedor', 'Vecino'),
    jsonb_build_object('id', gen_random_uuid(), 'origen', 'saldo_inicial',
      'fecha_inicio', '2026-11-01', 'capital', 1000000, 'sistema', 'sin_calendario'));
  perform set_config('prueba.pago_id', v_pago::text, true);

  -- Libro con un cargo posterior y un pago que no tolera recortar el saldo
  -- inicial por debajo del abono de su fecha.
  perform pg_temp.alta_pasivo(v_hist, 'deuda', 'Deuda historia', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null, jsonb_build_object('acreedor', 'Hermano'),
    jsonb_build_object('id', gen_random_uuid(), 'origen', 'saldo_inicial',
      'fecha_inicio', '2026-11-01', 'capital', 1000000, 'sistema', 'sin_calendario'));
  perform set_config('prueba.hist_id', v_hist::text, true);
  if pg_temp.pago(gen_random_uuid(), v_hist, 900000, '2026-11-02', null) is distinct from 'aplicado' then
    raise exception 'pago inicial de la deuda con historia no se aplicó';
  end if;
  if pg_temp.compra(gen_random_uuid(), gen_random_uuid(), v_hist, 500000, '2026-11-20')
     is distinct from 'aplicado' then
    raise exception 'compra de la deuda con historia no se aplicó';
  end if;

  -- C13: libro con saldo a favor no aplicado (recorrido 0, neto bruto -500).
  perform pg_temp.alta_pasivo(v_cierre, 'deuda', 'Deuda cierre', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null, jsonb_build_object('acreedor', 'Cierre'),
    jsonb_build_object('id', gen_random_uuid(), 'origen', 'saldo_inicial',
      'fecha_inicio', '2024-11-01', 'capital', 1000, 'sistema', 'sin_calendario'));
  perform set_config('prueba.cierre_id', v_cierre::text, true);
  if pg_temp.pago_y_saldo(gen_random_uuid(), gen_random_uuid(), v_cierre,
       1000, '2024-11-02', 500, '2024-11-05') is distinct from 'aplicado' then
    raise exception 'el abono con saldo a favor de la deuda de cierre no se aplicó';
  end if;

  -- C13: saldo a favor fechado el mismo día del ajuste (no puede cubrirlo).
  perform pg_temp.alta_pasivo(v_mismo, 'deuda', 'Deuda mismo día', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null, jsonb_build_object('acreedor', 'Mismo'),
    jsonb_build_object('id', gen_random_uuid(), 'origen', 'saldo_inicial',
      'fecha_inicio', '2024-10-01', 'capital', 1000, 'sistema', 'sin_calendario'));
  perform set_config('prueba.mismo_id', v_mismo::text, true);
  if pg_temp.pago_y_saldo(gen_random_uuid(), gen_random_uuid(), v_mismo,
       1000, '2024-10-02', 500, '2024-10-10') is distinct from 'aplicado' then
    raise exception 'el abono con saldo a favor del libro del mismo día no se aplicó';
  end if;

  -- C13/C12: ajuste con fecha pasada sobre un libro sin pagos.
  perform pg_temp.alta_pasivo(v_pasado, 'deuda', 'Deuda fecha pasada', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null, jsonb_build_object('acreedor', 'Pasado'),
    jsonb_build_object('id', gen_random_uuid(), 'origen', 'saldo_inicial',
      'fecha_inicio', '2024-11-01', 'capital', 1000, 'sistema', 'sin_calendario'));
  perform set_config('prueba.pasado_id', v_pasado::text, true);

  -- Tarjeta personal de Santiago.
  perform pg_temp.alta_pasivo(v_personal, 'tarjeta', 'Visa personal', 'personal',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 12, 'dia_pago', 18), null);
  perform set_config('prueba.personal_id', v_personal::text, true);
end;
$$;

select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000b102');
do $$
declare
  v_canje jsonb;
begin
  v_canje := public.canjear_invitacion(current_setting('prueba.inv_tok'), 'Sofía');
  perform set_config('prueba.sofia_id', v_canje ->> 'miembro_id', true);
end;
$$;

select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');

-- 1-2. Las dos columnas nuevas existen.
select has_column('public', 'tarjeta', 'pago_libre_desde',
  'tarjeta tiene pago_libre_desde (C1)');
select has_column('public', 'pago_de_deuda', 'periodo_cubierto',
  'pago_de_deuda tiene periodo_cubierto (C2)');

-- 3-4. C1: un lote viejo deja la columna nula; uno nuevo guarda la fecha.
select is(
  (select pago_libre_desde from public.tarjeta
    where pasivo_id = current_setting('prueba.visa_id')::uuid),
  null::date,
  'un alta de tarjeta sin la clave deja pago_libre_desde nula (C1)'
);

select is(
  (select pago_libre_desde from public.tarjeta
    where pasivo_id = current_setting('prueba.libre_id')::uuid),
  '2026-10-01'::date,
  'el alta de tarjeta guarda pago_libre_desde enviada en el lote (C1)'
);

-- 5-8. C2: lote viejo nulo, valor válido, formato inválido rechazado sin fila.
do $$
begin
  perform set_config('prueba.r_pago1', pg_temp.pago(
    gen_random_uuid(), current_setting('prueba.pago_id')::uuid, 100000,
    '2026-11-05', null), true);
end;
$$;
select is(current_setting('prueba.r_pago1'), 'aplicado',
  'un lote de pago sin periodo_cubierto se aplica (C2)');
select is(
  (select periodo_cubierto from public.pago_de_deuda
    where pasivo_id = current_setting('prueba.pago_id')::uuid and fecha = '2026-11-05'),
  null,
  'un pago sin la clave deja periodo_cubierto nulo (C2)'
);

do $$
declare
  v_id uuid := gen_random_uuid();
begin
  perform set_config('prueba.r_pago2', pg_temp.pago(
    v_id, current_setting('prueba.pago_id')::uuid, 100000, '2026-11-30', '2026-12'), true);
  perform set_config('prueba.pago2_id', v_id::text, true);
end;
$$;
select is(current_setting('prueba.r_pago2'), 'aplicado',
  'un pago con periodo_cubierto válido se aplica (C2)');
select is(
  (select periodo_cubierto from public.pago_de_deuda
    where id = current_setting('prueba.pago2_id')::uuid),
  '2026-12',
  'el pago guarda el mes que cubre (C2)'
);

do $$
declare
  v_id uuid := gen_random_uuid();
begin
  perform set_config('prueba.pago_malo_id', v_id::text, true);
  perform set_config('prueba.r_pago3', pg_temp.pago(
    v_id, current_setting('prueba.pago_id')::uuid, 10000, '2026-11-30', '2026-13'), true);
end;
$$;
select is(current_setting('prueba.r_pago3'), 'rechazado',
  'un periodo_cubierto con formato inválido rechaza el lote (C2)');
select is(
  (select count(*)::int from public.pago_de_deuda
    where id = current_setting('prueba.pago_malo_id')::uuid),
  0,
  'el lote rechazado por periodo_cubierto no deja la fila (C2)'
);

do $$
begin
  perform public.editar_pago_de_deuda(
    current_setting('prueba.pago2_id')::uuid, 90000, '2026-11-30'::date,
    current_setting('prueba.medio_id')::uuid, null, false, null);
end;
$$;
select is(
  (select periodo_cubierto from public.pago_de_deuda
    where id = current_setting('prueba.pago2_id')::uuid),
  '2026-12',
  'editar_pago_de_deuda conserva el periodo_cubierto guardado (C2)'
);

-- Un reintento del mismo lote devuelve el recibo y no duplica la fila.
do $$
declare
  v_id uuid := gen_random_uuid();
  v_lote jsonb;
  v_res1 jsonb;
  v_res2 jsonb;
begin
  v_lote := jsonb_build_object(
    'lote_id', '22222222-2222-4222-8222-222222222222'::uuid,
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'tipo', 'pago',
    'filas', jsonb_build_object('pago_de_deuda', jsonb_build_array(
      jsonb_build_object(
        'id', v_id, 'pasivo_id', current_setting('prueba.pago_id')::uuid,
        'tipo', 'abono', 'medio_de_pago_id', current_setting('prueba.medio_id')::uuid,
        'monto', 10000, 'fecha', '2026-11-28'))));
  v_res1 := public.sync_push_obligaciones(v_lote);
  v_res2 := public.sync_push_obligaciones(v_lote);
  perform set_config('prueba.r_retry', jsonb_build_object(
    'estado', v_res2 ->> 'estado', 'igual', v_res1 = v_res2,
    'filas', (select count(*)::int from public.pago_de_deuda where id = v_id))::text, true);
end;
$$;
select is(
  current_setting('prueba.r_retry')::jsonb,
  '{"estado":"aplicado","igual":true,"filas":1}'::jsonb,
  'el mismo lote reenviado devuelve el recibo guardado y no duplica la fila'
);

-- 9-12. C3: edita cada campo de la tarjeta, conserva lo ausente, limpia nulos.
do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.visa_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
    '{"nombre":"Visa Santiago","ultimos_4":"9999","dia_corte":10,"dia_pago":25,"cupo":4000000,"tasa_tipo":"MV","tasa_ppm":25000}'::jsonb);
end;
$$;
select is(
  (select jsonb_build_object(
     'nombre', p.nombre, 'ultimos_4', t.ultimos_4, 'dia_corte', t.dia_corte,
     'dia_pago', t.dia_pago, 'cupo', t.cupo,
     'tasa_tipo', p.tasa_tipo, 'tasa_ppm', p.tasa_ppm)
    from public.pasivo p join public.tarjeta t on t.pasivo_id = p.id
   where p.id = current_setting('prueba.visa_id')::uuid),
  '{"nombre":"Visa Santiago","ultimos_4":"9999","dia_corte":10,"dia_pago":25,"cupo":4000000,"tasa_tipo":"MV","tasa_ppm":25000}'::jsonb,
  'editar_pasivo edita nombre, tarjeta y tasa (C3)'
);

do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.visa_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
    '{"nombre":"Visa editada"}'::jsonb);
end;
$$;
select is(
  (select jsonb_build_object('nombre', p.nombre, 'dia_corte', t.dia_corte, 'cupo', t.cupo)
    from public.pasivo p join public.tarjeta t on t.pasivo_id = p.id
   where p.id = current_setting('prueba.visa_id')::uuid),
  '{"nombre":"Visa editada","dia_corte":10,"cupo":4000000}'::jsonb,
  'una clave ausente conserva el valor guardado (C3)'
);

do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.visa_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
    '{"ultimos_4":null,"cupo":null}'::jsonb);
end;
$$;
select is(
  (select jsonb_build_object('ultimos_4', t.ultimos_4, 'cupo', t.cupo)
    from public.tarjeta t where t.pasivo_id = current_setting('prueba.visa_id')::uuid),
  '{"ultimos_4":null,"cupo":null}'::jsonb,
  'un nulo explícito limpia columnas nulables (C3)'
);

do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.visa_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
    '{"tasa_tipo":null,"tasa_ppm":null}'::jsonb);
end;
$$;
select is(
  (select jsonb_build_object('tasa_tipo', p.tasa_tipo, 'tasa_ppm', p.tasa_ppm)
    from public.pasivo p where p.id = current_setting('prueba.visa_id')::uuid),
  '{"tasa_tipo":null,"tasa_ppm":null}'::jsonb,
  'un nulo explícito limpia la tasa como par (C3)'
);

-- C15: el par de tasa y `pago_libre` se validan sobre la fila bloqueada.
select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.visa_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
       '{"tasa_tipo":"EA"}'::jsonb) $$,
  '22023', null,
  'editar_pasivo rechaza media tasa sin partes por millón (C15)'
);

select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.visa_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
       '{"pago_libre":null}'::jsonb) $$,
  '22023', null,
  'editar_pasivo rechaza un nulo explícito en pago_libre (C15)'
);

-- 13-15. C3: crédito y deuda, incluido el dueño nulo de una deuda del hogar.
do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.credito_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.credito_id')::uuid),
    '{"entidad":"Banco Dos","referencia":null}'::jsonb);
end;
$$;
select is(
  (select jsonb_build_object('entidad', c.entidad, 'referencia', c.referencia)
    from public.credito c where c.pasivo_id = current_setting('prueba.credito_id')::uuid),
  '{"entidad":"Banco Dos","referencia":null}'::jsonb,
  'editar_pasivo edita entidad y referencia del crédito (C3)'
);

do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.deuda_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.deuda_id')::uuid),
    jsonb_build_object('acreedor', 'Familia', 'owner_miembro_id',
      current_setting('prueba.santiago_id')::uuid));
end;
$$;
select is(
  (select jsonb_build_object('acreedor', d.acreedor, 'owner_tipo', p.owner_tipo,
                             'owner_miembro_id', p.owner_miembro_id)
    from public.pasivo p join public.deuda d on d.pasivo_id = p.id
   where p.id = current_setting('prueba.deuda_id')::uuid),
  jsonb_build_object('acreedor', 'Familia', 'owner_tipo', 'miembro',
                     'owner_miembro_id', current_setting('prueba.santiago_id')::uuid),
  'editar_pasivo edita acreedor y asigna la deuda a un miembro (C3)'
);

do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.deuda_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.deuda_id')::uuid),
    '{"owner_miembro_id":null}'::jsonb);
end;
$$;
select is(
  (select jsonb_build_object('owner_tipo', p.owner_tipo, 'owner_miembro_id', p.owner_miembro_id)
    from public.pasivo p where p.id = current_setting('prueba.deuda_id')::uuid),
  '{"owner_tipo":"hogar","owner_miembro_id":null}'::jsonb,
  'una deuda del hogar puede quedar sin dueño (C3)'
);

-- El ámbito nunca se edita y una tarjeta no puede quedar sin miembro.
select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.deuda_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.deuda_id')::uuid),
       '{"ambito":"personal"}'::jsonb) $$,
  '22023', null,
  'editar_pasivo rechaza intentar cambiar el ámbito (C3)'
);

select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.visa_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
       '{"owner_miembro_id":null}'::jsonb) $$,
  '22023', null,
  'una tarjeta no puede quedar sin miembro dueño (C3)'
);

-- 16-18. C3: claves no admitidas y `seq` viejo.
select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.visa_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
       '{"color":"azul"}'::jsonb) $$,
  '22023', null,
  'editar_pasivo rechaza una clave desconocida (C3)'
);

select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.visa_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
       '{"entidad":"Banco"}'::jsonb) $$,
  '22023', null,
  'editar_pasivo rechaza una clave de otro subtipo (C3)'
);

select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.visa_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid) - 1,
       '{"nombre":"Vieja"}'::jsonb) $$,
  'PT409', null,
  'editar_pasivo rechaza un p_base_seq viejo con PT409 (C3)'
);

-- 19-20. C3: el modo libre se enciende una vez y se apaga.
do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.visa_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
    '{"pago_libre":true}'::jsonb);
  perform set_config('prueba.libre_desde1',
    (select pago_libre_desde::text from public.tarjeta
      where pasivo_id = current_setting('prueba.visa_id')::uuid), true);
  perform public.editar_pasivo(
    current_setting('prueba.visa_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
    '{"pago_libre":true}'::jsonb);
end;
$$;
select is(
  (select jsonb_build_object(
     'antes', current_setting('prueba.libre_desde1'),
     'despues', pago_libre_desde::text,
     'no_nulo', pago_libre_desde is not null)
    from public.tarjeta
   where pasivo_id = current_setting('prueba.visa_id')::uuid),
  jsonb_build_object(
    'antes', current_setting('prueba.libre_desde1'),
    'despues', current_setting('prueba.libre_desde1'),
    'no_nulo', true),
  'encender pago_libre dos veces conserva la primera fecha sin dejarla nula (C3)'
);

do $$
begin
  perform public.editar_pasivo(
    current_setting('prueba.visa_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.visa_id')::uuid),
    '{"pago_libre":false}'::jsonb);
end;
$$;
select is(
  (select pago_libre_desde from public.tarjeta
    where pasivo_id = current_setting('prueba.visa_id')::uuid),
  null::date,
  'apagar pago_libre limpia la fecha (C3)'
);

-- 21-23. C3: un libro personal solo lo edita y lo ve su dueño; su dueño es fijo.
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000b102');
select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.personal_id')::uuid, 1, '{"nombre":"Otra"}'::jsonb) $$,
  '22023', null,
  'otro miembro no puede editar una tarjeta personal ajena (C3)'
);
select is(
  (select count(*)::int from public.pasivo
    where id = current_setting('prueba.personal_id')::uuid),
  0,
  'una tarjeta personal ajena no se descubre por RLS (C3)'
);

select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');
select throws_ok(
  $$ select public.editar_pasivo(
       current_setting('prueba.personal_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.personal_id')::uuid),
       jsonb_build_object('owner_miembro_id',
         current_setting('prueba.sofia_id')::uuid)) $$,
  '22023', null,
  'el dueño de un libro personal no se edita (C3)'
);

-- 24-25. C5: anon no puede ejecutar ninguna de las dos RPCs.
select set_config('role', 'anon', true);
select throws_ok(
  $$ select public.editar_pasivo(gen_random_uuid(), 1, '{}'::jsonb) $$,
  '42501', null,
  'anon no puede ejecutar editar_pasivo (C5)'
);
select throws_ok(
  $$ select public.actualizar_saldo_pasivo(gen_random_uuid(), 0, 0, null, '2026-11-20') $$,
  '42501', null,
  'anon no puede ejecutar actualizar_saldo_pasivo (C5)'
);

-- 26. Las restricciones diferidas quedan satisfechas tras editar.
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');
select lives_ok(
  $$ set constraints all immediate $$,
  'las restricciones diferidas validan sin error tras editar pasivos (C5)'
);

-- 27-28. C4: subir inserta un plan saldo_inicial sin calendario con la diferencia.
do $$
begin
  perform set_config('prueba.r_up', public.actualizar_saldo_pasivo(
    current_setting('prueba.saldo_id')::uuid, 1000000, 1200000,
    '11111111-1111-4111-8111-111111111111'::uuid, '2026-11-15')::text, true);
end;
$$;
select is(
  (current_setting('prueba.r_up')::jsonb ->> 'saldo')::bigint,
  1200000::bigint,
  'actualizar_saldo_pasivo sube el saldo al objetivo (C4)'
);
select is(
  (select jsonb_build_object('origen', pl.origen, 'sistema', pl.sistema,
                             'capital', pl.capital, 'fecha_inicio', pl.fecha_inicio)
     from public.plan_de_cuotas pl
    where pl.id = '11111111-1111-4111-8111-111111111111'::uuid),
  '{"origen":"saldo_inicial","sistema":"sin_calendario","capital":200000,"fecha_inicio":"2026-11-15"}'::jsonb,
  'subir el saldo inserta un plan saldo_inicial sin calendario (C4)'
);

-- 29-31. C4: bajar recorta el plan más nuevo y luego el saldo inicial; cero elimina.
do $$
begin
  perform set_config('prueba.r_down', public.actualizar_saldo_pasivo(
    current_setting('prueba.saldo_id')::uuid, 1200000, 900000, null, '2026-11-20')::text, true);
end;
$$;
select is(
  (current_setting('prueba.r_down')::jsonb ->> 'saldo')::bigint,
  900000::bigint,
  'actualizar_saldo_pasivo baja el saldo al objetivo (C4)'
);
select is(
  (select jsonb_build_object('eliminado', pl.eliminado_en is not null)
     from public.plan_de_cuotas pl
    where pl.id = '11111111-1111-4111-8111-111111111111'::uuid),
  '{"eliminado":true}'::jsonb,
  'bajar el saldo elimina primero el plan más nuevo (C4)'
);
select is(
  (select jsonb_build_object('visibles', count(*) filter (where eliminado_en is null),
                             'capital', max(capital) filter (where eliminado_en is null))
     from public.plan_de_cuotas
    where pasivo_id = current_setting('prueba.saldo_id')::uuid),
  '{"visibles":1,"capital":900000}'::jsonb,
  'bajar el saldo recorta el saldo inicial restante (C4)'
);

do $$
begin
  perform set_config('prueba.r_zero', public.actualizar_saldo_pasivo(
    current_setting('prueba.saldo_id')::uuid, 900000, 0, null, '2026-11-20')::text, true);
end;
$$;
select is(
  (select jsonb_build_object('saldo', (current_setting('prueba.r_zero')::jsonb ->> 'saldo')::bigint,
                             'planes', count(*) filter (where eliminado_en is null))
     from public.plan_de_cuotas
    where pasivo_id = current_setting('prueba.saldo_id')::uuid),
  '{"saldo":0,"planes":0}'::jsonb,
  'bajar a cero elimina (tombstone) el plan saldo_inicial (C4)'
);

-- 32-34. C4: saldo visto viejo, fecha futura y objetivo negativo.
select throws_ok(
  $$ select public.actualizar_saldo_pasivo(
       current_setting('prueba.saldo_id')::uuid, 500, 0, null, '2026-11-20') $$,
  'PT409', null,
  'actualizar_saldo_pasivo rechaza un p_saldo_visto viejo con PT409 (C4)'
);
select throws_ok(
  $$ select public.actualizar_saldo_pasivo(
       current_setting('prueba.saldo_id')::uuid, 0, 100000,
       gen_random_uuid(), '2099-01-01') $$,
  '22023', null,
  'actualizar_saldo_pasivo rechaza una fecha futura (C4)'
);
select throws_ok(
  $$ select public.actualizar_saldo_pasivo(
       current_setting('prueba.saldo_id')::uuid, 0, -1,
       gen_random_uuid(), '2026-11-20') $$,
  '22023', null,
  'actualizar_saldo_pasivo rechaza un saldo objetivo negativo (C4)'
);

-- C13: subir con un saldo a favor no aplicado termina en el objetivo.
do $$
begin
  perform set_config('prueba.r_cierre', public.actualizar_saldo_pasivo(
    current_setting('prueba.cierre_id')::uuid, 0, 300,
    '33333333-3333-4333-8333-333333333333'::uuid, '2024-11-10')::text, true);
end;
$$;
select is(
  (current_setting('prueba.r_cierre')::jsonb ->> 'saldo')::bigint,
  300::bigint,
  'subir con saldo a favor no aplicado inserta el neto bruto y devuelve el objetivo (C13)'
);
select lives_ok(
  $$ select public.actualizar_saldo_pasivo(
       current_setting('prueba.cierre_id')::uuid, 300, 300, null, '2024-11-10') $$,
  'la recorrida después de subir coincide con el objetivo y no hay un saldo falso (C13)'
);

-- C13: un saldo a favor con la fecha del ajuste no puede cubrirlo.
select throws_ok(
  $$ select public.actualizar_saldo_pasivo(
       current_setting('prueba.mismo_id')::uuid, 0, 300,
       gen_random_uuid(), '2024-10-10') $$,
  '22023', null,
  'un saldo a favor del mismo día impide alcanzar el objetivo y se rechaza (C13)'
);

-- C13/C12: un p_fecha pasado sube el saldo y la deuda posterior lo absorbe.
do $$
begin
  perform set_config('prueba.r_pasado', public.actualizar_saldo_pasivo(
    current_setting('prueba.pasado_id')::uuid, 1000, 1300,
    '44444444-4444-4444-8444-444444444444'::uuid, '2024-11-02')::text, true);
end;
$$;
select is(
  (select jsonb_build_object(
     'saldo', (current_setting('prueba.r_pasado')::jsonb ->> 'saldo')::bigint,
     'fecha', pl.fecha_inicio)
    from public.plan_de_cuotas pl
   where pl.id = '44444444-4444-4444-8444-444444444444'::uuid),
  '{"saldo":1300,"fecha":"2024-11-02"}'::jsonb,
  'el ajuste con fecha pasada se registra en su fecha y sube el saldo (C13)'
);

do $$
begin
  perform set_config('prueba.r_pasado_pago', pg_temp.pago(
    gen_random_uuid(), current_setting('prueba.pasado_id')::uuid, 300, '2024-11-02', null), true);
  perform set_config('prueba.r_pasado_final', public.actualizar_saldo_pasivo(
    current_setting('prueba.pasado_id')::uuid, 1000, 1000, null, '2024-11-02')::text, true);
end;
$$;
select is(
  (current_setting('prueba.r_pasado_final')::jsonb ->> 'saldo')::bigint,
  1000::bigint,
  'el pago en la fecha ajustada deja el saldo final como estaba (C12)'
);

-- 35-36. C4: una historia que quedaría con el pago por encima del saldo se rechaza.
select throws_ok(
  $$ select public.actualizar_saldo_pasivo(
       current_setting('prueba.hist_id')::uuid, 600000, 0,
       gen_random_uuid(), '2026-11-20') $$,
  '23514', null,
  'actualizar_saldo_pasivo rechaza una historia que quedaría negativa (C4)'
);
select is(
  (select sum(capital)::bigint from public.plan_de_cuotas
    where pasivo_id = current_setting('prueba.hist_id')::uuid
      and origen = 'saldo_inicial' and eliminado_en is null),
  1000000::bigint,
  'el rechazo de la historia negativa no deja el plan recortado (C4)'
);

-- 37-38. C6: compra en tarjeta libre con plan sin calendario, sin cuotas ni costos.
do $$
declare
  v_compra uuid := gen_random_uuid();
  v_plan uuid := gen_random_uuid();
begin
  perform set_config('prueba.compra_id', v_compra::text, true);
  perform set_config('prueba.compra_plan_id', v_plan::text, true);
  perform set_config('prueba.r_compra', pg_temp.compra(
    v_compra, v_plan, current_setting('prueba.libre_id')::uuid, 200000, '2026-11-20'), true);
end;
$$;
select is(
  (select jsonb_build_object(
     'estado', current_setting('prueba.r_compra'),
     'sistema', pl.sistema, 'origen', pl.origen,
     'n_cuotas', pl.n_cuotas, 'primera', pl.fecha_primera_cuota,
     'cuotas', (select count(*)::int from public.cuota c where c.plan_id = pl.id),
     'costos', (select count(*)::int from public.costo_financiero k where k.pasivo_id = pl.pasivo_id))
   from public.plan_de_cuotas pl
  where pl.id = current_setting('prueba.compra_plan_id')::uuid),
  '{"estado":"aplicado","sistema":"sin_calendario","origen":"compra","n_cuotas":null,"primera":null,"cuotas":0,"costos":0}'::jsonb,
  'una compra en tarjeta libre se acepta con plan sin calendario sin cuotas ni costos (C6)'
);
select is(
  (public.actualizar_saldo_pasivo(
     current_setting('prueba.libre_id')::uuid, 200000, 200000, null, '2026-11-20') ->> 'saldo')::bigint,
  200000::bigint,
  'la compra sube el saldo de la tarjeta libre sin registrar cuotas (C6)'
);

-- 39. C4: bajar sin saldo_inicial suficiente se rechaza.
select throws_ok(
  $$ select public.actualizar_saldo_pasivo(
       current_setting('prueba.libre_id')::uuid, 200000, 0, null, '2026-11-20') $$,
  '22023', null,
  'actualizar_saldo_pasivo exige saldo_inicial suficiente para bajar (C4)'
);

-- 40. C4: saldo igual no escribe.
select is(
  (select jsonb_build_object(
     'saldo', (public.actualizar_saldo_pasivo(
        current_setting('prueba.libre_id')::uuid, 200000, 200000, null, '2026-11-20') ->> 'saldo')::bigint,
     'planes', (select count(*)::int from public.plan_de_cuotas
                 where pasivo_id = current_setting('prueba.libre_id')::uuid
                   and eliminado_en is null))
  ),
  '{"saldo":200000,"planes":1}'::jsonb,
  'un saldo igual no escribe planes (C4)'
);

-- 41. Anular la compra libre antes de cualquier pago: plan y compra se eliminan.
do $$
begin
  perform set_config('prueba.r_anular1', public.anular_compra(
    current_setting('prueba.compra_id')::uuid)::text, true);
end;
$$;
select is(
  (select jsonb_build_object(
     'anulada', current_setting('prueba.r_anular1')::jsonb ->> 'anulada',
     'compra', c.eliminado_en is not null,
     'plan', pl.eliminado_en is not null)
   from public.compra c
   join public.plan_de_cuotas pl on pl.compra_id = c.id
  where c.id = current_setting('prueba.compra_id')::uuid),
  '{"anulada":"true","compra":true,"plan":true}'::jsonb,
  'anular una compra libre sin pagos elimina compra y plan (S9)'
);

-- 42-45. C14: anular una compra sin calendario revalida el libro; con cuotas,
-- el comportamiento anterior no cambia.
do $$
declare
  v_compra uuid := gen_random_uuid();
  v_plan uuid := gen_random_uuid();
begin
  perform set_config('prueba.compra2_id', v_compra::text, true);
  perform set_config('prueba.r_compra2', pg_temp.compra(
    v_compra, v_plan, current_setting('prueba.libre_id')::uuid, 200000, '2026-11-22'), true);
  perform set_config('prueba.r_pago_libre', pg_temp.pago(
    gen_random_uuid(), current_setting('prueba.libre_id')::uuid, 50000, '2026-11-23', '2026-11'), true);
end;
$$;
select throws_ok(
  $$ select public.anular_compra(current_setting('prueba.compra2_id')::uuid) $$,
  '23514', null,
  'anular tras un abono que excede la deuda restante se rechaza (C14)'
);
select is(
  (select jsonb_build_object(
     'compra', c.eliminado_en is null,
     'plan', pl.eliminado_en is null,
     'pago', g.eliminado_en is null)
   from public.compra c
   join public.plan_de_cuotas pl on pl.compra_id = c.id
   cross join public.pago_de_deuda g
  where c.id = current_setting('prueba.compra2_id')::uuid
    and g.pasivo_id = pl.pasivo_id
    and g.monto = 50000),
  '{"compra":true,"plan":true,"pago":true}'::jsonb,
  'el rechazo de anular no cambia compra, plan ni pago (C14)'
);

-- Con otra deuda que aún cubre el abono, anular sí procede.
do $$
declare
  v_compra uuid := gen_random_uuid();
  v_plan uuid := gen_random_uuid();
begin
  perform set_config('prueba.compra3_id', v_compra::text, true);
  perform set_config('prueba.r_compra3', pg_temp.compra(
    v_compra, v_plan, current_setting('prueba.libre_id')::uuid, 200000, '2026-11-20'), true);
  perform set_config('prueba.r_compra4', pg_temp.compra(
    gen_random_uuid(), gen_random_uuid(), current_setting('prueba.libre_id')::uuid,
    100000, '2026-11-21'), true);
  perform set_config('prueba.r_anular3', public.anular_compra(v_compra)::text, true);
end;
$$;
select is(
  (select jsonb_build_object(
     'anulada', current_setting('prueba.r_anular3')::jsonb ->> 'anulada',
     'plan', pl.eliminado_en is not null,
     'pago_vivo', g.eliminado_en is null)
   from public.plan_de_cuotas pl, public.pago_de_deuda g
  where pl.compra_id = current_setting('prueba.compra3_id')::uuid
    and g.pasivo_id = current_setting('prueba.libre_id')::uuid
    and g.monto = 50000),
  '{"anulada":"true","plan":true,"pago_vivo":true}'::jsonb,
  'anular una compra cuando la deuda restante cubre los pagos funciona (C14)'
);

-- Una compra con cuotas conserva su regla: con pagos, anular se rechaza.
do $$
declare
  v_compra uuid := gen_random_uuid();
  v_plan uuid := gen_random_uuid();
  v_cuota uuid;
begin
  perform set_config('prueba.r_cuotas', pg_temp.compra_cuotas(
    v_compra, v_plan, current_setting('prueba.visa_id')::uuid, 200000,
    '2026-11-05', '2026-12-01'), true);
  select id into v_cuota from public.cuota where plan_id = v_plan and numero = 1;
  perform set_config('prueba.cuotas_compra_id', v_compra::text, true);
  perform set_config('prueba.r_pago_cuota', pg_temp.pago_cuota(
    gen_random_uuid(), current_setting('prueba.visa_id')::uuid, 100000, '2026-12-01', v_cuota), true);
end;
$$;
select throws_ok(
  $$ select public.anular_compra(current_setting('prueba.cuotas_compra_id')::uuid) $$,
  '23514', null,
  'una compra con cuotas y pagos sigue rechazando su anulación (C14)'
);
select is(
  (select jsonb_build_object('estado', current_setting('prueba.r_cuotas'),
                             'compra', c.eliminado_en is null)
    from public.compra c
   where c.id = current_setting('prueba.cuotas_compra_id')::uuid),
  '{"estado":"aplicado","compra":true}'::jsonb,
  'el rechazo de la compra con cuotas no la elimina (C14)'
);

select * from finish();
rollback;
