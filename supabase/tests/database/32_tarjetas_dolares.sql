-- Tarjetas con deuda en dólares (S1-S9, contrato E1-E7). Todo se mira por la
-- interfaz pública (columnas, RPCs, filas persistidas y resultado jsonb); las
-- escrituras directas solo se usan para probar que están bloqueadas y para
-- provocar un desajuste de dueño que ningún RPC permite. Termina en rollback.
--
-- E1: columna `tarjeta.dolares` y su llave en `editar_pasivo`.
-- E2/E3: tabla `movimiento_divisa`, su forma por tipo y el libro en dólares.
-- E4: compra en dólares y `private.validar_compra`.
-- E5: los dos lotes aceptan la tabla y los recibos la reconocen.
-- E6: `actualizar_saldo_divisa`, `editar_pago_divisa`, `eliminar_pago_divisa`.
-- E7: anular, eliminar/archivar, exportación y aislamiento.
begin;
set search_path = public, extensions;
select plan(97);

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

-- Alta de pasivo con su subtipo, un plan opcional y un ajuste de saldo en
-- dólares opcional. Falla el archivo si el lote no se aplica.
create function pg_temp.alta_pasivo(
  p_id uuid, p_tipo text, p_nombre text, p_ambito text, p_owner uuid,
  p_tasa_tipo text, p_tasa_ppm integer, p_sub jsonb, p_plan jsonb,
  p_saldo bigint default null, p_saldo_fecha date default '2026-11-01'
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
      end,
      'movimiento_divisa', case
        when p_saldo is null then '[]'::jsonb
        else jsonb_build_array(jsonb_build_object(
          'id', gen_random_uuid(), 'tipo', 'saldo', 'fecha', p_saldo_fecha,
          'centavos', p_saldo))
      end
    )));
  if v_res ->> 'estado' is distinct from 'aplicado' then
    raise exception 'alta de % falló: %', p_nombre, v_res;
  end if;
end;
$$;

-- Lote de alta de compra en dólares. `p_monto_total` y `p_mov_fecha` permiten
-- provocar un desajuste con el movimiento.
create function pg_temp.compra_divisa(
  p_lote uuid, p_compra uuid, p_pasivo uuid, p_mov uuid, p_fecha date,
  p_centavos bigint, p_monto_cop bigint, p_ambito text default 'hogar',
  p_miembro uuid default null, p_monto_total bigint default null,
  p_mov_fecha date default null
) returns jsonb language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push(jsonb_build_object(
    'lote_id', p_lote,
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'filas', jsonb_build_object(
      'compra', jsonb_build_array(jsonb_build_object(
        'id', p_compra, 'fecha', p_fecha, 'descripcion', 'Compra en dólares',
        'monto_total', coalesce(p_monto_total, p_monto_cop),
        'categoria_id', current_setting('prueba.cat_id')::uuid,
        'ambito', p_ambito, 'miembro_id', p_miembro,
        'pago_tipo', 'financiado')),
      'movimiento_divisa', jsonb_build_array(jsonb_build_object(
        'id', p_mov, 'pasivo_id', p_pasivo, 'tipo', 'compra',
        'fecha', coalesce(p_mov_fecha, p_fecha), 'centavos', p_centavos,
        'monto_cop', p_monto_cop, 'compra_id', p_compra))
    )));
  return v_res;
end;
$$;

-- Lote de pago: pesos y/o dólares, con ids nulos para omitir cada parte.
create function pg_temp.pago(
  p_lote uuid, p_pago uuid, p_mov uuid, p_pasivo uuid, p_monto bigint,
  p_fecha date, p_centavos bigint, p_monto_cop bigint
) returns jsonb language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push_obligaciones(jsonb_build_object(
    'lote_id', p_lote,
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'tipo', 'pago',
    'filas', jsonb_build_object(
      'pago_de_deuda', case when p_pago is null then '[]'::jsonb else jsonb_build_array(
        jsonb_build_object('id', p_pago, 'pasivo_id', p_pasivo, 'tipo', 'abono',
          'medio_de_pago_id', current_setting('prueba.medio_id')::uuid,
          'monto', p_monto, 'fecha', p_fecha)) end,
      'movimiento_divisa', case when p_mov is null then '[]'::jsonb else jsonb_build_array(
        jsonb_build_object('id', p_mov, 'pasivo_id', p_pasivo, 'tipo', 'pago',
          'fecha', p_fecha, 'centavos', p_centavos, 'monto_cop', p_monto_cop,
          'medio_de_pago_id', current_setting('prueba.medio_id')::uuid)) end
    )));
  return v_res;
end;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('eeeeeeee-eeee-4eee-8eee-00000000c101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'santiago@divisas.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('eeeeeeee-eeee-4eee-8eee-00000000c202', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'sofia@divisas.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('eeeeeeee-eeee-4eee-8eee-00000000c303', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'carlos@divisas.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('eeeeeeee-eeee-4eee-8eee-00000000c404', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'dora@divisas.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

-- Hogar 2 (Carlos), para el aislamiento entre hogares.
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c303');
do $$
declare
  v_alta jsonb;
  v_medio jsonb;
  v_cat uuid;
begin
  v_alta := public.crear_hogar('Casa Carlos', 'Carlos');
  perform set_config('prueba.hogar2_id', v_alta ->> 'hogar_id', true);
  -- El ayudante de alta lee `prueba.hogar_id`; aquí apunta al hogar 2.
  perform set_config('prueba.hogar_id', v_alta ->> 'hogar_id', true);
  select id into v_cat from public.categoria
   where hogar_id = (v_alta ->> 'hogar_id')::uuid and nombre = 'Otros' limit 1;
  perform set_config('prueba.cat2_id', v_cat::text, true);
  v_medio := public.crear_medio_de_pago('Banco Carlos', 'cuenta', 'miembro');
  perform set_config('prueba.medio2_id', v_medio ->> 'id', true);
  perform pg_temp.alta_pasivo(gen_random_uuid(), 'tarjeta', 'Tarjeta Carlos', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 8, 'dia_pago', 12, 'dolares', true,
      'pago_libre_desde', '2026-10-01'),
    null, 7000, '2026-11-03');
  perform set_config('prueba.otro_id',
    (select pasivo_id::text from public.tarjeta
      where hogar_id = (v_alta ->> 'hogar_id')::uuid), true);
end;
$$;

-- Hogar 1: Santiago crea las tarjetas y los libros.
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c101');
do $$
declare
  v_alta jsonb;
  v_inv jsonb;
  v_medio jsonb;
  v_cat uuid;
  v_dol uuid := gen_random_uuid();
  v_mix uuid := gen_random_uuid();
  v_sin uuid := gen_random_uuid();
  v_pers uuid := gen_random_uuid();
  v_back uuid := gen_random_uuid();
  v_void uuid := gen_random_uuid();
  v_del uuid := gen_random_uuid();
  v_arch uuid := gen_random_uuid();
  v_libre uuid := gen_random_uuid();
  v_apagada uuid := gen_random_uuid();
  v_res jsonb;
begin
  v_alta := public.crear_hogar('Casa Divisas', 'Santiago');
  perform set_config('prueba.hogar_id', v_alta ->> 'hogar_id', true);
  perform set_config('prueba.santiago_id', v_alta ->> 'miembro_id', true);

  select id into v_cat from public.categoria
   where hogar_id = (v_alta ->> 'hogar_id')::uuid and nombre = 'Otros' limit 1;
  perform set_config('prueba.cat_id', v_cat::text, true);

  v_inv := public.crear_invitacion(null, null);
  perform set_config('prueba.inv_tok', v_inv ->> 'token', true);

  v_medio := public.crear_medio_de_pago('Nequi', 'cuenta', 'miembro');
  perform set_config('prueba.medio_id', v_medio ->> 'id', true);

  -- Tarjeta solo de dólares.
  perform pg_temp.alta_pasivo(v_dol, 'tarjeta', 'Visa dólares', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 15, 'dia_pago', 20, 'dolares', true,
      'pago_libre_desde', '2026-10-01'), null);
  perform set_config('prueba.dol_id', v_dol::text, true);

  -- Tarjeta mixta: deuda en pesos (saldo inicial) y ajuste en dólares.
  perform pg_temp.alta_pasivo(v_mix, 'tarjeta', 'Visa mixta', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 10, 'dia_pago', 15, 'dolares', true,
      'pago_libre_desde', '2026-10-01'),
    jsonb_build_object('id', gen_random_uuid(), 'origen', 'saldo_inicial',
      'fecha_inicio', '2026-11-01', 'capital', 500000, 'sistema', 'sin_calendario'),
    10000, '2026-11-02');
  perform set_config('prueba.mix_id', v_mix::text, true);

  -- Alta vieja, sin la clave `dolares`.
  perform pg_temp.alta_pasivo(v_sin, 'tarjeta', 'Visa vieja', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 5, 'dia_pago', 10), null);
  perform set_config('prueba.sin_id', v_sin::text, true);

  -- Tarjeta personal de Santiago y libro para fechas atrasadas.
  perform pg_temp.alta_pasivo(v_pers, 'tarjeta', 'Visa personal', 'personal',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 12, 'dia_pago', 18, 'dolares', true,
      'pago_libre_desde', '2026-10-01'),
    null, 5000, '2026-11-07');
  perform set_config('prueba.pers_id', v_pers::text, true);

  perform pg_temp.alta_pasivo(v_back, 'tarjeta', 'Visa atrasada', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 9, 'dia_pago', 14, 'dolares', true,
      'pago_libre_desde', '2026-10-01'),
    null, 10000, '2026-11-10');
  perform set_config('prueba.back_id', v_back::text, true);

  -- Libros de anular, eliminar y archivar.
  perform pg_temp.alta_pasivo(v_void, 'tarjeta', 'Visa anular', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 11, 'dia_pago', 16, 'dolares', true,
      'pago_libre_desde', '2026-10-01'), null);
  perform set_config('prueba.void_id', v_void::text, true);

  perform pg_temp.alta_pasivo(v_del, 'tarjeta', 'Visa borrar', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 13, 'dia_pago', 19, 'dolares', true,
      'pago_libre_desde', '2026-10-01'),
    null, 9000, '2026-11-04');
  perform set_config('prueba.del_id', v_del::text, true);

  perform pg_temp.alta_pasivo(v_arch, 'tarjeta', 'Visa archivar', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 14, 'dia_pago', 21, 'dolares', true,
      'pago_libre_desde', '2026-10-01'), null);
  perform set_config('prueba.arch_id', v_arch::text, true);

  -- Una compra en dólares en la tarjeta que se archiva.
  v_res := pg_temp.compra_divisa(gen_random_uuid(), gen_random_uuid(), v_arch,
    gen_random_uuid(), '2026-11-06', 8000, 320000);
  if v_res ->> 'estado' is distinct from 'aplicado' then
    raise exception 'la compra de la tarjeta a archivar falló: %', v_res;
  end if;

  -- Tarjeta en pago libre con dólares, sin deuda: solo para las reglas de
  -- encendido y apagado.
  perform pg_temp.alta_pasivo(v_libre, 'tarjeta', 'Visa libre', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 16, 'dia_pago', 22, 'dolares', true,
      'pago_libre_desde', '2026-10-01'), null);
  perform set_config('prueba.libre_id', v_libre::text, true);

  -- Deuda en dólares liquidada y luego apagada: borrar su pago no puede
  -- dejar una deuda invisible.
  perform pg_temp.alta_pasivo(v_apagada, 'tarjeta', 'Visa apagada', 'hogar',
    (v_alta ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 17, 'dia_pago', 23, 'dolares', true,
      'pago_libre_desde', '2026-10-01'), null);
  perform set_config('prueba.apagada_id', v_apagada::text, true);
  v_res := pg_temp.compra_divisa(gen_random_uuid(), gen_random_uuid(), v_apagada,
    gen_random_uuid(), '2026-11-08', 10000, 400000);
  if v_res ->> 'estado' is distinct from 'aplicado' then
    raise exception 'la compra de la tarjeta apagada falló: %', v_res;
  end if;
  perform set_config('prueba.apagada_pago', gen_random_uuid()::text, true);
  if pg_temp.pago(gen_random_uuid(), null,
       current_setting('prueba.apagada_pago')::uuid, v_apagada,
       0, '2026-11-09', 10000, 400000) ->> 'estado' is distinct from 'aplicado' then
    raise exception 'el pago que liquida la tarjeta apagada falló';
  end if;
end;
$$;

-- Sofía entra al hogar y crea su tarjeta personal con un ajuste en dólares.
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c202');
do $$
declare
  v_canje jsonb;
  v_persb uuid := gen_random_uuid();
begin
  v_canje := public.canjear_invitacion(current_setting('prueba.inv_tok'), 'Sofía');
  perform set_config('prueba.sofia_id', v_canje ->> 'miembro_id', true);
  perform pg_temp.alta_pasivo(v_persb, 'tarjeta', 'Visa Sofía', 'personal',
    (v_canje ->> 'miembro_id')::uuid, null, null,
    jsonb_build_object('dia_corte', 6, 'dia_pago', 9, 'dolares', true,
      'pago_libre_desde', '2026-10-01'),
    null, 5000, '2026-11-05');
  perform set_config('prueba.persb_id', v_persb::text, true);

  -- Pago en dólares del libro personal de Sofía, para el aislamiento.
  perform set_config('prueba.persb_pago', gen_random_uuid()::text, true);
  if pg_temp.pago(gen_random_uuid(), null,
       current_setting('prueba.persb_pago')::uuid, v_persb,
       0, '2026-11-06', 1000, 40000) ->> 'estado' is distinct from 'aplicado' then
    raise exception 'el pago personal de Sofía no se aplicó';
  end if;
end;
$$;

-- Miembro inactivo del hogar 1 (Dora) para probar el rechazo del actor.
reset role;
do $$
begin
  insert into public.miembro (id, hogar_id, nombre, usuario_id, rol, activo, actualizado_por)
  values ('eeeeeeee-eeee-4eee-8eee-00000000c4f4',
          current_setting('prueba.hogar_id')::uuid, 'Dora',
          'eeeeeeee-eeee-4eee-8eee-00000000c404', 'miembro', false,
          current_setting('prueba.santiago_id')::uuid);
end;
$$;

select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c101');

-- ---------------------------------------------------------------------------
-- 1. Estructura y altas viejas (S1, S9)
-- ---------------------------------------------------------------------------

select has_column('public', 'tarjeta', 'dolares',
  'tarjeta tiene la columna dolares (E1)');
select has_table('public', 'movimiento_divisa',
  'existe la tabla movimiento_divisa (E2)');
select is(
  (select jsonb_build_object(
     'nueva', (select dolares from public.tarjeta
                where pasivo_id = current_setting('prueba.dol_id')::uuid),
     'vieja', (select dolares from public.tarjeta
                where pasivo_id = current_setting('prueba.sin_id')::uuid))),
  '{"nueva":true,"vieja":false}'::jsonb,
  'el alta nueva enciende dolares y la vieja lo deja apagado (E1, S9)'
);

-- Un lote de pago viejo (solo pesos) sigue funcionando igual y no escribe
-- movimientos en dólares.
select is(
  pg_temp.pago(gen_random_uuid(), gen_random_uuid(), null,
    current_setting('prueba.mix_id')::uuid, 100000, '2026-11-05', null, null) ->> 'estado',
  'aplicado',
  'un lote de pago sin la clave nueva se aplica igual (E5)'
);
select is(
  (select jsonb_build_object(
     'pagos', (select count(*) from public.pago_de_deuda
                where pasivo_id = current_setting('prueba.mix_id')::uuid),
     'movs', (select count(*) from public.movimiento_divisa
               where pasivo_id = current_setting('prueba.mix_id')::uuid
                 and tipo = 'pago'))),
  '{"pagos":1,"movs":0}'::jsonb,
  'el lote viejo no crea movimientos en dólares (E5)'
);

-- ---------------------------------------------------------------------------
-- 2. Compra en dólares (S4, E4)
-- ---------------------------------------------------------------------------

select set_config('prueba.compra_dol', gen_random_uuid()::text, true);
select set_config('prueba.mov_dol', gen_random_uuid()::text, true);
do $$
declare
  v_res jsonb;
begin
  v_res := pg_temp.compra_divisa(gen_random_uuid(),
    current_setting('prueba.compra_dol')::uuid,
    current_setting('prueba.dol_id')::uuid,
    current_setting('prueba.mov_dol')::uuid,
    '2026-11-10', 35000, 1400000);
  perform set_config('prueba.r_compra_dol', v_res ->> 'estado', true);
end;
$$;
select is(current_setting('prueba.r_compra_dol'), 'aplicado',
  'una compra en dólares se acepta (S4)');
select is(
  (select jsonb_build_object('n', count(*), 'tipo', min(pago_tipo), 'total', min(monto_total))
     from public.compra
    where id = current_setting('prueba.compra_dol')::uuid),
  '{"n":1,"tipo":"financiado","total":1400000}'::jsonb,
  'la compra queda una sola vez, financiada, en COP (S4)'
);
select is(
  (select count(*)::int from public.plan_de_cuotas
    where pasivo_id = current_setting('prueba.dol_id')::uuid),
  0,
  'una compra en dólares no crea plan de cuotas (S4)'
);
select is(
  (select jsonb_build_object('centavos', centavos, 'monto_cop', monto_cop)
     from public.movimiento_divisa
    where id = current_setting('prueba.mov_dol')::uuid),
  '{"centavos":35000,"monto_cop":1400000}'::jsonb,
  'el movimiento guarda los dos números de la compra (E2)'
);
select is(
  public.actualizar_saldo_pasivo(current_setting('prueba.dol_id')::uuid, 0, 0, null, '2026-11-30')
    ->> 'saldo',
  '0',
  'la compra en dólares no cambia la deuda en pesos (S3)'
);
select is(
  public.actualizar_saldo_divisa(current_setting('prueba.dol_id')::uuid, 35000, 35000, null,
    '2026-11-30') ->> 'saldo',
  '35000',
  'el saldo en dólares es el de la compra (E3)'
);

-- ---------------------------------------------------------------------------
-- 3. Rechazos de la compra en dólares (E4)
-- ---------------------------------------------------------------------------

select is(
  pg_temp.compra_divisa(gen_random_uuid(), gen_random_uuid(),
    current_setting('prueba.dol_id')::uuid, gen_random_uuid(),
    '2026-11-11', 1000, 30000, 'hogar', null, 40000) ->> 'estado',
  'rechazado',
  'un valor en COP distinto del total de la compra se rechaza (E4)'
);
select is(
  (select count(*)::int from public.compra
    where fecha = '2026-11-11' and descripcion = 'Compra en dólares'),
  0,
  'el lote rechazado no deja compra (E4)'
);
select is(
  pg_temp.compra_divisa(gen_random_uuid(), gen_random_uuid(),
    current_setting('prueba.dol_id')::uuid, gen_random_uuid(),
    '2026-11-12', 1000, 30000, 'hogar', null, 30000, '2026-11-13') ->> 'estado',
  'rechazado',
  'una fecha distinta de la compra se rechaza (E4)'
);
select is(
  pg_temp.compra_divisa(gen_random_uuid(), gen_random_uuid(),
    current_setting('prueba.dol_id')::uuid, gen_random_uuid(),
    '2026-11-12', 1000, 30000, 'personal',
    current_setting('prueba.santiago_id')::uuid, 30000) ->> 'estado',
  'rechazado',
  'un movimiento de un libro y una compra de otro ámbito se rechaza (E4)'
);
reset role;
select throws_ok($$
  do $b$
  declare
    v_compra uuid := gen_random_uuid();
  begin
    insert into public.compra (
      id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito, miembro_id,
      pago_tipo, registrado_por, actualizado_por)
    values (v_compra, current_setting('prueba.hogar_id')::uuid, '2026-11-12',
      'Compra personal de Sofía', 100000, current_setting('prueba.cat_id')::uuid,
      'personal', current_setting('prueba.sofia_id')::uuid, 'financiado',
      current_setting('prueba.santiago_id')::uuid,
      current_setting('prueba.santiago_id')::uuid);
    insert into public.movimiento_divisa (
      id, hogar_id, pasivo_id, tipo, fecha, centavos, monto_cop, compra_id,
      registrado_por, actualizado_por)
    values (gen_random_uuid(), current_setting('prueba.hogar_id')::uuid,
      current_setting('prueba.pers_id')::uuid, 'compra', '2026-11-12',
      1000, 100000, v_compra,
      current_setting('prueba.santiago_id')::uuid,
      current_setting('prueba.santiago_id')::uuid);
    set constraints all immediate;
  end $b$;
$$, '23514', null,
  'un movimiento de una compra de otro miembro se rechaza (E4)');
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c101');

select is(
  (select jsonb_build_object(
     'estado', (pg_temp.compra_divisa(gen_random_uuid(), gen_random_uuid(),
       current_setting('prueba.sin_id')::uuid, gen_random_uuid(),
       '2026-11-14', 1000, 30000)) ->> 'estado')),
  '{"estado":"rechazado"}'::jsonb,
  'una tarjeta sin dolares rechaza el movimiento (E2)'
);

-- Compra financiada con plan y movimiento a la vez, y sin ninguno.
reset role;
select throws_ok($$
  do $b$
  declare
    v_compra uuid := gen_random_uuid();
  begin
    insert into public.compra (
      id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito,
      pago_tipo, registrado_por, actualizado_por)
    values (v_compra, current_setting('prueba.hogar_id')::uuid, '2026-11-15',
      'Compra con plan y dólares', 100000, current_setting('prueba.cat_id')::uuid,
      'hogar', 'financiado', current_setting('prueba.santiago_id')::uuid,
      current_setting('prueba.santiago_id')::uuid);
    insert into public.plan_de_cuotas (
      id, hogar_id, pasivo_id, origen, compra_id, fecha_inicio, capital, sistema,
      actualizado_por)
    values (gen_random_uuid(), current_setting('prueba.hogar_id')::uuid,
      current_setting('prueba.dol_id')::uuid, 'compra', v_compra, '2026-11-15',
      100000, 'sin_calendario', current_setting('prueba.santiago_id')::uuid);
    insert into public.movimiento_divisa (
      id, hogar_id, pasivo_id, tipo, fecha, centavos, monto_cop, compra_id,
      registrado_por, actualizado_por)
    values (gen_random_uuid(), current_setting('prueba.hogar_id')::uuid,
      current_setting('prueba.dol_id')::uuid, 'compra', '2026-11-15', 1000, 100000,
      v_compra, current_setting('prueba.santiago_id')::uuid,
      current_setting('prueba.santiago_id')::uuid);
    set constraints all immediate;
  end $b$;
$$, '23514', null,
  'una compra financiada con plan y movimiento se rechaza (E4)');
select throws_ok($$
  do $b$
  begin
    insert into public.compra (
      id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito,
      pago_tipo, registrado_por, actualizado_por)
    values (gen_random_uuid(), current_setting('prueba.hogar_id')::uuid, '2026-11-16',
      'Compra financiada sin nada', 100000, current_setting('prueba.cat_id')::uuid,
      'hogar', 'financiado', current_setting('prueba.santiago_id')::uuid,
      current_setting('prueba.santiago_id')::uuid);
    set constraints all immediate;
  end $b$;
$$, '23514', null,
  'una compra financiada sin plan ni movimiento se rechaza (E4)');
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c101');

-- ---------------------------------------------------------------------------
-- 4. Pagos en dólares (S2, S5, S7, E3)
-- ---------------------------------------------------------------------------

-- Solo dólares, en la fecha del ajuste de saldo.
select is(
  pg_temp.pago(gen_random_uuid(), null, gen_random_uuid(),
    current_setting('prueba.back_id')::uuid, 0, '2026-11-10', 4000, 160000)
    ->> 'estado',
  'aplicado',
  'un pago solo en dólares se acepta (S7)'
);
select is(
  (select jsonb_build_object(
     'pagos', (select count(*) from public.pago_de_deuda
                where pasivo_id = current_setting('prueba.back_id')::uuid),
     'movs', (select count(*) from public.movimiento_divisa
               where pasivo_id = current_setting('prueba.back_id')::uuid))),
  '{"pagos":0,"movs":2}'::jsonb,
  'el pago solo en dólares no crea pago de pesos (S7)'
);
select is(
  pg_temp.pago(gen_random_uuid(), null, gen_random_uuid(),
    current_setting('prueba.back_id')::uuid, 0, '2026-11-05', 4000, 160000)
    ->> 'estado',
  'rechazado',
  'un pago anterior al saldo en dólares se rechaza (E3)'
);

-- Pago mixto y su reintento con el mismo lote.
select set_config('prueba.lote_mix', gen_random_uuid()::text, true);
select is(
  pg_temp.pago(current_setting('prueba.lote_mix')::uuid, gen_random_uuid(),
    gen_random_uuid(), current_setting('prueba.mix_id')::uuid, 200000, '2026-11-21',
    5000, 200000) ->> 'estado',
  'aplicado',
  'un pago con pesos y dólares en un solo guardado se acepta (S7)'
);
select is(
  pg_temp.pago(current_setting('prueba.lote_mix')::uuid, gen_random_uuid(),
    gen_random_uuid(), current_setting('prueba.mix_id')::uuid, 200000, '2026-11-21',
    5000, 200000) ->> 'estado',
  'aplicado',
  'el reintento del mismo lote no vuelve a evaluar (E5)'
);
select is(
  (select jsonb_build_object(
     'pagos', (select count(*) from public.pago_de_deuda
                where pasivo_id = current_setting('prueba.mix_id')::uuid),
     'movs', (select count(*) from public.movimiento_divisa
               where pasivo_id = current_setting('prueba.mix_id')::uuid))),
  '{"pagos":2,"movs":2}'::jsonb,
  'el reintento no duplica ninguna de las dos partes (E5)'
);

-- Un pago en dólares por encima de la deuda de su fecha rechaza el lote
-- completo, también su parte en pesos.
select set_config('prueba.pago_fallido', gen_random_uuid()::text, true);
select set_config('prueba.mov_fallido', gen_random_uuid()::text, true);
select is(
  pg_temp.pago(gen_random_uuid(), current_setting('prueba.pago_fallido')::uuid,
    current_setting('prueba.mov_fallido')::uuid,
    current_setting('prueba.mix_id')::uuid, 100000, '2026-11-20', 15000, 600000)
    ->> 'estado',
  'rechazado',
  'un pago por encima de la deuda en dólares de su fecha se rechaza (E3)'
);
select is(
  (select jsonb_build_object(
     'pago', (select count(*) from public.pago_de_deuda
               where id = current_setting('prueba.pago_fallido')::uuid),
     'mov', (select count(*) from public.movimiento_divisa
              where id = current_setting('prueba.mov_fallido')::uuid))),
  '{"pago":0,"mov":0}'::jsonb,
  'el rechazo en dólares no deja la parte en pesos (S7)'
);
select is(
  (select count(*)::int from public.pago_de_deuda
    where pasivo_id = current_setting('prueba.mix_id')::uuid),
  2,
  'la deuda en pesos del libro mixto no cambió con el rechazo (S7)'
);

-- ---------------------------------------------------------------------------
-- 5. Actualizar saldo en dólares (S8, E6)
-- ---------------------------------------------------------------------------

select set_config('prueba.mov_saldo', gen_random_uuid()::text, true);
select is(
  public.actualizar_saldo_divisa(
    current_setting('prueba.dol_id')::uuid, 35000, 40000,
    current_setting('prueba.mov_saldo')::uuid, '2026-11-25') ->> 'saldo',
  '40000',
  'actualizar el saldo en dólares hacia arriba escribe la diferencia (E6)'
);
select is(
  (select jsonb_build_object('tipo', tipo, 'centavos', centavos)
     from public.movimiento_divisa
    where id = current_setting('prueba.mov_saldo')::uuid),
  '{"tipo":"saldo","centavos":5000}'::jsonb,
  'el ajuste guarda un movimiento saldo con la diferencia (E6)'
);
select is(
  public.actualizar_saldo_divisa(
    current_setting('prueba.dol_id')::uuid, 40000, 40000, gen_random_uuid(), '2026-11-26')
    ->> 'saldo',
  '40000',
  'un ajuste igual no cambia el saldo (E6)'
);
select is(
  (select count(*)::int from public.movimiento_divisa
    where pasivo_id = current_setting('prueba.dol_id')::uuid and tipo = 'saldo'),
  1,
  'un ajuste igual no escribe otro movimiento (E6)'
);
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.dol_id')::uuid, 35000, 41000, gen_random_uuid(), '2026-11-26') $$,
  'PT409', null,
  'un saldo visto viejo responde PT409 (E6)'
);
select is(
  public.actualizar_saldo_divisa(
    current_setting('prueba.dol_id')::uuid, 40000, 30000, gen_random_uuid(), '2026-11-27')
    ->> 'saldo',
  '30000',
  'actualizar el saldo en dólares hacia abajo se acepta (E6)'
);
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.dol_id')::uuid, 30000, 30000, gen_random_uuid(), '2099-01-01') $$,
  '22023', null,
  'una fecha futura del ajuste en dólares se rechaza (E6)'
);
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.dol_id')::uuid, 30000, -1, gen_random_uuid(), '2026-11-27') $$,
  '22023', null,
  'un saldo en dólares negativo se rechaza (E6)'
);
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.sin_id')::uuid, 0, 1000, gen_random_uuid(), '2026-11-27') $$,
  '22023', null,
  'una tarjeta sin dolares no ajusta saldo en dólares (E2)'
);

-- ---------------------------------------------------------------------------
-- 6. Editar y eliminar un pago en dólares (E6)
-- ---------------------------------------------------------------------------

select set_config('prueba.pago_edit', (
  select id::text from public.movimiento_divisa
   where pasivo_id = current_setting('prueba.back_id')::uuid and tipo = 'pago'
     and eliminado_en is null limit 1), true);
select is(
  public.editar_pago_divisa(
    current_setting('prueba.pago_edit')::uuid,
    (select seq from public.movimiento_divisa
      where id = current_setting('prueba.pago_edit')::uuid),
    '{"centavos": 3500, "monto_cop": 150000, "nota": "ajustado", "periodo_cubierto": "2026-11"}'
  ) ? 'id',
  true,
  'editar un pago en dólares responde su id (E6)'
);
select is(
  (select jsonb_build_object('centavos', centavos, 'monto_cop', monto_cop,
                             'nota', nota, 'periodo', periodo_cubierto)
     from public.movimiento_divisa
    where id = current_setting('prueba.pago_edit')::uuid),
  '{"centavos":3500,"monto_cop":150000,"nota":"ajustado","periodo":"2026-11"}'::jsonb,
  'la edición guarda los valores nuevos y conserva la forma de pago (E6)'
);
select throws_ok(
  $$ select public.editar_pago_divisa(
       current_setting('prueba.pago_edit')::uuid, 1, '{"centavos": 3500}') $$,
  'PT409', null,
  'un seq viejo del pago responde PT409 (E6)'
);
select throws_ok(
  $$ select public.editar_pago_divisa(
       current_setting('prueba.pago_edit')::uuid,
       (select seq from public.movimiento_divisa
         where id = current_setting('prueba.pago_edit')::uuid),
       '{"moneda": "USD"}') $$,
  '22023', null,
  'una clave desconocida del pago se rechaza (E6)'
);
select throws_ok(
  $$ select public.editar_pago_divisa(
       current_setting('prueba.pago_edit')::uuid,
       (select seq from public.movimiento_divisa
         where id = current_setting('prueba.pago_edit')::uuid),
       '{"centavos": null}') $$,
  '22023', null,
  'un nulo explícito en una columna obligatoria se rechaza (E6)'
);
select is(
  public.eliminar_pago_divisa(current_setting('prueba.pago_edit')::uuid) ->> 'eliminado',
  'true',
  'eliminar un pago en dólares deja tombstone (E6)'
);
select is(
  (select jsonb_build_object(
     'activo', (select count(*) from public.movimiento_divisa
                 where id = current_setting('prueba.pago_edit')::uuid
                   and eliminado_en is null),
     'saldo', public.actualizar_saldo_divisa(
       current_setting('prueba.back_id')::uuid, 10000, 10000, null, '2026-11-28') ->> 'saldo')),
  '{"activo":0,"saldo":"10000"}'::jsonb,
  'el pago eliminado deja de contar en el libro (E6)'
);
select throws_ok(
  $$ select public.editar_pago_divisa(
       current_setting('prueba.persb_pago')::uuid, 1, '{"centavos": 100}') $$,
  '22023', null,
  'editar el pago del libro personal de otra persona se rechaza (E6)'
);

-- ---------------------------------------------------------------------------
-- 7. Anular una compra en dólares (E7)
-- ---------------------------------------------------------------------------

select set_config('prueba.compra_void', gen_random_uuid()::text, true);
select is(
  pg_temp.compra_divisa(gen_random_uuid(),
    current_setting('prueba.compra_void')::uuid,
    current_setting('prueba.void_id')::uuid, gen_random_uuid(),
    '2026-11-10', 10000, 400000) ->> 'estado',
  'aplicado',
  'la compra de prueba para anular se acepta (E7)'
);
select is(
  public.anular_compra(current_setting('prueba.compra_void')::uuid) ->> 'anulada',
  'true',
  'anular una compra en dólares sin pagos se acepta (E7)'
);
select is(
  (select jsonb_build_object(
     'compra', (select count(*) from public.compra
                 where id = current_setting('prueba.compra_void')::uuid
                   and eliminado_en is null),
     'mov', (select count(*) from public.movimiento_divisa
              where compra_id = current_setting('prueba.compra_void')::uuid
                and eliminado_en is null),
     'saldo', public.actualizar_saldo_divisa(
       current_setting('prueba.void_id')::uuid, 0, 0, null, '2026-11-28') ->> 'saldo')),
  '{"compra":0,"mov":0,"saldo":"0"}'::jsonb,
  'anular la compra borra su movimiento y el libro vuelve a cero (E7)'
);

-- Compra pagada: no se puede anular hasta eliminar el pago.
select set_config('prueba.compra_pagada', gen_random_uuid()::text, true);
select set_config('prueba.pago_void', gen_random_uuid()::text, true);
select is(
  pg_temp.compra_divisa(gen_random_uuid(),
    current_setting('prueba.compra_pagada')::uuid,
    current_setting('prueba.void_id')::uuid, gen_random_uuid(),
    '2026-11-12', 10000, 400000) ->> 'estado',
  'aplicado',
  'la compra pagada se registra (E7)'
);
select is(
  pg_temp.pago(gen_random_uuid(), null, current_setting('prueba.pago_void')::uuid,
    current_setting('prueba.void_id')::uuid, 0, '2026-11-15', 4000, 160000) ->> 'estado',
  'aplicado',
  'su pago en dólares se registra (E7)'
);
select throws_ok(
  $$ select public.anular_compra(current_setting('prueba.compra_pagada')::uuid) $$,
  '23514', 'el pago supera la deuda en dólares de su fecha',
  'anular una compra ya pagada se rechaza (E7)'
);
select is(
  (select eliminado_en is null from public.compra
    where id = current_setting('prueba.compra_pagada')::uuid),
  true,
  'el rechazo de anulación deja la compra viva (E7)'
);
select is(
  (select jsonb_build_object(
     'eliminado', public.eliminar_pago_divisa(
       current_setting('prueba.pago_void')::uuid) ->> 'eliminado',
     'anulada', public.anular_compra(
       current_setting('prueba.compra_pagada')::uuid) ->> 'anulada')),
  '{"eliminado":"true","anulada":"true"}'::jsonb,
  'sin el pago, la compra en dólares se anula (E7)'
);

-- ---------------------------------------------------------------------------
-- 8. Eliminar y archivar una tarjeta (E7)
-- ---------------------------------------------------------------------------

select is(
  public.eliminar_pasivo(current_setting('prueba.del_id')::uuid) ->> 'accion',
  'eliminado',
  'una tarjeta sin compras en dólares se elimina (E7)'
);
select is(
  (select count(*)::int from public.movimiento_divisa
    where pasivo_id = current_setting('prueba.del_id')::uuid and eliminado_en is null),
  0,
  'eliminar la tarjeta deja sus movimientos con tombstone (E7)'
);
select is(
  public.eliminar_pasivo(current_setting('prueba.arch_id')::uuid) ->> 'accion',
  'archivado',
  'una tarjeta con compras en dólares se archiva (E7)'
);
select is(
  (select jsonb_build_object(
     'activo', p.activo, 'eliminado', p.eliminado_en is null,
     'compra', (select count(*) from public.compra c
                 join public.movimiento_divisa m on m.compra_id = c.id
                where m.pasivo_id = p.id and m.eliminado_en is null
                  and c.eliminado_en is null))
     from public.pasivo p where p.id = current_setting('prueba.arch_id')::uuid),
  '{"activo":false,"eliminado":true,"compra":1}'::jsonb,
  'archivar conserva el pasivo y la compra en dólares (E7)'
);

-- ---------------------------------------------------------------------------
-- 9. Aislamiento: libro personal ajeno, otro hogar, inactivo, anon y escrituras
--    directas (E2, E6)
-- ---------------------------------------------------------------------------

select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c202');
select is(
  (select count(*)::int from public.movimiento_divisa
    where pasivo_id = current_setting('prueba.pers_id')::uuid),
  0,
  'Sofía no ve los movimientos del libro personal de Santiago (E2)'
);
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.pers_id')::uuid, 0, 1000, gen_random_uuid(), '2026-11-27') $$,
  '22023', null,
  'Sofía no ajusta el libro personal de Santiago (E6)'
);

reset role;
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c303');
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.dol_id')::uuid, 30000, 30000, gen_random_uuid(), '2026-11-27') $$,
  '22023', null,
  'otro hogar no ajusta el libro ajeno (E6)'
);

reset role;
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c404');
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.dol_id')::uuid, 30000, 30000, gen_random_uuid(), '2026-11-27') $$,
  '42501', null,
  'un miembro inactivo no llama las RPCs de dólares (E6)'
);

reset role;
set local role anon;
select throws_ok(
  $$ select count(*) from public.movimiento_divisa $$,
  '42501', null,
  'anon no lee la tabla de movimientos en dólares (E2)'
);
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.dol_id')::uuid, 30000, 30000, gen_random_uuid(), '2026-11-27') $$,
  '42501', null,
  'anon no ejecuta las RPCs de dólares (E2)'
);
reset role;
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c101');
select throws_ok(
  $$ insert into public.movimiento_divisa (
       id, hogar_id, pasivo_id, tipo, fecha, centavos, registrado_por, actualizado_por)
     values (gen_random_uuid(), current_setting('prueba.hogar_id')::uuid,
       current_setting('prueba.dol_id')::uuid, 'saldo', '2026-11-27', 1,
       current_setting('prueba.santiago_id')::uuid,
       current_setting('prueba.santiago_id')::uuid) $$,
  '42501', null,
  'authenticated no escribe la tabla directamente (E2)'
);
select throws_ok(
  $$ select private.saldo_divisa(current_setting('prueba.dol_id')::uuid) $$,
  '42501', null,
  'authenticated no llama los ayudantes privados (E3)'
);

-- ---------------------------------------------------------------------------
-- 10. Exportación por alcance (E7)
-- ---------------------------------------------------------------------------

select is(
  (select jsonb_build_object(
     'hogar', exists (
       select 1 from jsonb_array_elements(
         public.exportar_hogar(current_setting('prueba.hogar_id')::uuid, '2026-11-30')
           -> 'tablas' -> 'movimiento_divisa') m
        where m ->> 'pasivo_id' = current_setting('prueba.dol_id')),
     'personal', exists (
       select 1 from jsonb_array_elements(
         public.exportar_hogar(current_setting('prueba.hogar_id')::uuid, '2026-11-30')
           -> 'tablas' -> 'movimiento_divisa') m
        where m ->> 'pasivo_id' = current_setting('prueba.pers_id')))),
  '{"hogar":true,"personal":false}'::jsonb,
  'la exportación del hogar incluye los movimientos del hogar y no los personales (E7)'
);
select is(
  (select jsonb_build_object(
     'propio', exists (
       select 1 from jsonb_array_elements(
         public.exportar_personal(current_setting('prueba.hogar_id')::uuid, '2026-11-30')
           -> 'tablas' -> 'movimiento_divisa') m
        where m ->> 'pasivo_id' = current_setting('prueba.pers_id')),
     'hogar', exists (
       select 1 from jsonb_array_elements(
         public.exportar_personal(current_setting('prueba.hogar_id')::uuid, '2026-11-30')
           -> 'tablas' -> 'movimiento_divisa') m
        where m ->> 'pasivo_id' = current_setting('prueba.dol_id')))),
  '{"propio":true,"hogar":false}'::jsonb,
  'la exportación personal incluye solo su libro (E7)'
);

-- ---------------------------------------------------------------------------
-- 11. La deuda en pesos de la misma tarjeta nunca cambia por un movimiento en
--     dólares (S3, S9)
-- ---------------------------------------------------------------------------

select is(
  public.actualizar_saldo_pasivo(current_setting('prueba.dol_id')::uuid, 0, 0, null, '2026-11-30')
    ->> 'saldo',
  '0',
  'la deuda en pesos de la tarjeta en dólares sigue en cero (S3)'
);
select is(
  (select coalesce(sum(pl.capital), 0)::text
     from public.plan_de_cuotas pl
    where pl.pasivo_id = current_setting('prueba.dol_id')::uuid and pl.eliminado_en is null),
  '0',
  'ningún movimiento en dólares creó capital en pesos (S3)'
);

-- ---------------------------------------------------------------------------
-- 12. Encender y apagar la deuda en dólares (E1, regla L6: solo con pago libre)
-- ---------------------------------------------------------------------------

-- El pago libre es obligatorio: la tabla lo exige como respaldo.
reset role;
select throws_ok(
  $$ update public.tarjeta set dolares = true
      where pasivo_id = current_setting('prueba.sin_id')::uuid $$,
  '23514', null,
  'la tabla rechaza dolares sin pago libre (respaldo de L6)'
);
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c101');

select throws_ok(
  $$ select public.editar_pasivo(current_setting('prueba.libre_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.libre_id')::uuid),
       '{"pago_libre": false}') $$,
  '22023', 'apaga primero la deuda en dólares',
  'apagar el pago libre con dólares encendidos se rechaza (L6)'
);
select throws_ok(
  $$ select public.editar_pasivo(current_setting('prueba.sin_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.sin_id')::uuid),
       '{"dolares": true}') $$,
  '22023', 'activa primero el pago libre',
  'encender dólares sin pago libre se rechaza (L6)'
);
select is(
  public.editar_pasivo(current_setting('prueba.sin_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.sin_id')::uuid),
    '{"pago_libre": true, "dolares": true}') ? 'id',
  true,
  'encender pago libre y dólares a la vez se acepta (L6)'
);
select is(
  (select dolares and pago_libre_desde is not null from public.tarjeta
    where pasivo_id = current_setting('prueba.sin_id')::uuid),
  true,
  'la tarjeta queda con pago libre y con dólares (L6)'
);
select throws_ok(
  $$ select public.editar_pasivo(current_setting('prueba.sin_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.sin_id')::uuid),
       '{"pago_libre": false, "dolares": true}') $$,
  '22023', 'apaga primero la deuda en dólares',
  'una llamada con las dos claves se juzga por el resultado final (L6)'
);
select is(
  public.editar_pasivo(current_setting('prueba.sin_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.sin_id')::uuid),
    '{"pago_libre": false, "dolares": false}') ? 'id',
  true,
  'apagar pago libre y dólares a la vez se acepta (L6)'
);
select is(
  (select dolares or pago_libre_desde is not null from public.tarjeta
    where pasivo_id = current_setting('prueba.sin_id')::uuid),
  false,
  'la tarjeta queda sin pago libre y sin dólares (L6)'
);

-- Un alta con la clave nueva y sin pago libre se rechaza completa.
with ids as (select gen_random_uuid() as p)
select is(
  (select public.sync_push_obligaciones(jsonb_build_object(
     'lote_id', gen_random_uuid(),
     'hogar_id', current_setting('prueba.hogar_id')::uuid,
     'schema_version', 1, 'tipo', 'pasivo',
     'filas', jsonb_build_object(
       'pasivo', jsonb_build_array(jsonb_build_object(
         'id', (select p from ids), 'tipo', 'tarjeta', 'nombre', 'Visa sin libre',
         'ambito', 'hogar', 'owner_tipo', 'miembro',
         'owner_miembro_id', current_setting('prueba.santiago_id')::uuid)),
       'tarjeta', jsonb_build_array(jsonb_build_object(
         'pasivo_id', (select p from ids), 'dia_corte', 3, 'dia_pago', 6,
         'dolares', true)))))
   ->> 'motivo'),
  'invalido',
  'un alta con dolares y sin pago libre se rechaza como inválida (L6)'
);

-- Las tarjetas sin dólares conservan el comportamiento de siempre.
select is(
  public.editar_pasivo(current_setting('prueba.sin_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.sin_id')::uuid),
    '{"pago_libre": true}') ? 'id',
  true,
  'una tarjeta sin dólares sigue pudiendo activar el pago libre (L6)'
);
select is(
  public.editar_pasivo(current_setting('prueba.sin_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.sin_id')::uuid),
    '{"pago_libre": false}') ? 'id',
  true,
  'una tarjeta sin dólares sigue pudiendo apagar el pago libre (L6)'
);
select throws_ok(
  $$ select public.editar_pasivo(current_setting('prueba.dol_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.dol_id')::uuid),
       '{"dolares": false}') $$,
  '22023', 'la deuda en dólares no está en cero',
  'apagar la deuda en dólares con saldo distinto de cero se rechaza (E1)'
);
select is(
  public.actualizar_saldo_divisa(
    current_setting('prueba.dol_id')::uuid, 30000, 0, gen_random_uuid(), '2026-11-29')
    ->> 'saldo',
  '0',
  'el ajuste deja la deuda en dólares en cero (E6)'
);
select is(
  public.editar_pasivo(current_setting('prueba.dol_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.dol_id')::uuid),
    '{"dolares": false}') ? 'id',
  true,
  'con el saldo en cero la deuda en dólares se puede apagar (E1)'
);
select is(
  (select dolares from public.tarjeta
    where pasivo_id = current_setting('prueba.dol_id')::uuid),
  false,
  'la tarjeta queda sin deuda en dólares (E1)'
);
select throws_ok(
  $$ select public.editar_pasivo(current_setting('prueba.sin_id')::uuid,
       (select seq from public.pasivo where id = current_setting('prueba.sin_id')::uuid),
       '{"dolares": null}') $$,
  '22023', null,
  'un nulo explícito en dolares se rechaza (E1)'
);
select throws_ok(
  $$ select public.actualizar_saldo_divisa(
       current_setting('prueba.dol_id')::uuid, 0, 1000, gen_random_uuid(), '2026-11-29') $$,
  '22023', null,
  'una tarjeta con dolares apagados ya no ajusta su saldo en dólares (E1)'
);

-- ---------------------------------------------------------------------------
-- 13. Borrar o editar pagos no puede esconder deuda en una tarjeta apagada, y
--     la edición del pago conserva la categoría y responde 22023 (E1, E6)
-- ---------------------------------------------------------------------------

select is(
  public.editar_pasivo(current_setting('prueba.apagada_id')::uuid,
    (select seq from public.pasivo where id = current_setting('prueba.apagada_id')::uuid),
    '{"dolares": false}') ? 'id',
  true,
  'una tarjeta con la deuda liquidada se puede apagar (E1)'
);
select throws_ok(
  $$ select public.eliminar_pago_divisa(
       current_setting('prueba.apagada_pago')::uuid) $$,
  '22023', 'la tarjeta no tiene deuda en dólares',
  'borrar el pago no puede dejar deuda en una tarjeta sin dólares (E1)'
);
select is(
  (select eliminado_en is null from public.movimiento_divisa
    where id = current_setting('prueba.apagada_pago')::uuid),
  true,
  'el pago rechazado sigue vigente (E1)'
);
select throws_ok(
  $$ select public.editar_pago_divisa(
       current_setting('prueba.apagada_pago')::uuid,
       (select seq from public.movimiento_divisa
         where id = current_setting('prueba.apagada_pago')::uuid),
       '{"centavos": 5000}') $$,
  '22023', 'la tarjeta no tiene deuda en dólares',
  'bajar el pago tampoco puede dejar deuda en una tarjeta sin dólares (E1)'
);
select throws_ok(
  $$ select public.anular_compra(
       (select compra_id from public.movimiento_divisa
         where pasivo_id = current_setting('prueba.apagada_id')::uuid
           and tipo = 'compra' and eliminado_en is null)) $$,
  '22023', 'la tarjeta no tiene deuda en dólares',
  'anular la compra de una tarjeta sin dólares también se rechaza (E1)'
);

select set_config('prueba.pago_mix', (
  select id::text from public.movimiento_divisa
   where pasivo_id = current_setting('prueba.mix_id')::uuid and tipo = 'pago'
     and eliminado_en is null limit 1), true);
select is(
  public.editar_pago_divisa(
    current_setting('prueba.pago_mix')::uuid,
    (select seq from public.movimiento_divisa
      where id = current_setting('prueba.pago_mix')::uuid),
    jsonb_build_object('incluir_en_gastos', true,
      'categoria_gasto_id', current_setting('prueba.cat_id'))) ? 'id',
  true,
  'marcar el pago en dólares como gasto con categoría se acepta (S5)'
);
select is(
  public.editar_pago_divisa(
    current_setting('prueba.pago_mix')::uuid,
    (select seq from public.movimiento_divisa
      where id = current_setting('prueba.pago_mix')::uuid),
    '{"incluir_en_gastos": true}') ? 'id',
  true,
  'enviar solo incluir_en_gastos se acepta y conserva la categoría (E6)'
);
select is(
  (select categoria_gasto_id from public.movimiento_divisa
    where id = current_setting('prueba.pago_mix')::uuid),
  current_setting('prueba.cat_id')::uuid,
  'la categoría guardada del pago no se pierde (E6)'
);
select throws_ok(
  $$ select public.editar_pago_divisa(
       current_setting('prueba.pago_mix')::uuid,
       (select seq from public.movimiento_divisa
         where id = current_setting('prueba.pago_mix')::uuid),
       '{"periodo_cubierto": "2026-13"}') $$,
  '22023', 'datos inválidos para editar el pago en dólares',
  'un período inválido responde 22023 (E6)'
);
select throws_ok(
  $$ select public.editar_pago_divisa(
       current_setting('prueba.pago_mix')::uuid,
       (select seq from public.movimiento_divisa
         where id = current_setting('prueba.pago_mix')::uuid),
       '{"fecha": "no-es-fecha"}') $$,
  '22023', 'datos inválidos para editar el pago en dólares',
  'una fecha inválida responde 22023 (E6)'
);
select is(
  public.editar_pago_divisa(
    current_setting('prueba.pago_mix')::uuid,
    (select seq from public.movimiento_divisa
      where id = current_setting('prueba.pago_mix')::uuid),
    '{"fecha": "2099-01-01"}') ? 'id',
  true,
  'una fecha futura se acepta igual que en editar_pago_de_deuda (E6)'
);

select * from finish();
rollback;
