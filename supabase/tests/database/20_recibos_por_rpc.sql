-- Recibos por RPC (S10, S11): `public.lote_aplicado` se comparte entre todas las
-- RPC `sync_push*`, así que cada una acepta como reintento solo un recibo que
-- ella misma escribió. La columna `rpc` dice qué RPC lo escribió; un recibo de
-- otra operación con el mismo `(hogar, autor, lote_id)` responde
-- `duplicado / lote_id usado por otra operación` y no aplica nada. Los recibos
-- anteriores a `rpc` (nulos) se distinguen por su forma —cada tabla del
-- conjunto y su ancla— y, entre las RPC que escriben una `compra`, por un hecho
-- guardado: `compra.obligacion_id` nulo es de `sync_push` y no nulo, de
-- `sync_push_obligaciones` (pago de una obligación).
--
-- S11: `sync_push_lista` valida el insumo de despensa referido después del
-- pre-lock del carril del hogar. Aquí solo se comprueba que la validación
-- sigue rechazando un insumo eliminado o inactivo; la carrera real entre dos
-- sesiones la cubre 22_concurrencia_lotes.sql.
--
-- Actores: Ana (admin hogar A) y Beto (miembro A).
-- Fixtures (prefijo cc): hogar A ...000000000001 · Ana ...000000000101 ·
-- Beto ...000000000102 · Mercado ...000000000201 · Efectivo Ana ...000000000301 ·
-- Cuenta hogar ...000000000302 · Arroz ...000000000401 · Arroz eliminado
-- ...000000000402 · Arroz inactivo ...000000000403 · auth: ...00000a101/b102.
-- Termina en rollback.
begin;
set search_path = public, extensions;
select plan(83);

create function pg_temp.fx(p_sufijo text) returns uuid language sql immutable as $$
  select ('cccccccc-cccc-4ccc-8ccc-' || lpad(p_sufijo, 12, '0'))::uuid;
$$;

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

-- Una fila de resultado de `lote_aplicado` (tabla, id y seq mínimos).
create function pg_temp.fila(p_tabla text, p_id uuid) returns jsonb language sql immutable as $$
  select jsonb_build_object('tabla', p_tabla, 'id', p_id, 'seq', 1);
$$;

-- Un recibo aplicado ya guardado: de otra RPC (`p_rpc` con nombre) o anterior a
-- la columna `rpc` (nulo).
create function pg_temp.recibo(
  p_hogar uuid, p_autor uuid, p_lote uuid, p_filas jsonb, p_rpc text)
returns void language sql as $$
  insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
  values (p_hogar, p_autor, p_lote,
          jsonb_build_object('estado', 'aplicado', 'filas', p_filas), p_rpc);
$$;

-- Lote de compra (`sync_push`).
create function pg_temp.lote_compra(p_hogar uuid, p_lote uuid, p_compra uuid)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1,
    'filas', jsonb_build_object('compra', jsonb_build_array(jsonb_build_object(
      'id', p_compra, 'fecha', '2026-11-29', 'descripcion', 'Mercado',
      'monto_total', 120000, 'categoria_id', pg_temp.fx('0201'),
      'ambito', 'hogar', 'pago_tipo', 'contado',
      'medio_de_pago_id', pg_temp.fx('0301'), 'origen', 'manual'))));
$$;

-- Lote de lista (`sync_push_lista`).
create function pg_temp.lote_lista(
  p_hogar uuid, p_lote uuid, p_tipo text, p_item uuid, p_insumo uuid)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', p_tipo,
    'filas', jsonb_build_object('item_lista', jsonb_build_array(jsonb_build_object(
      'id', p_item, 'nombre', 'Leche', 'cantidad', null,
      'item_despensa_id', p_insumo, 'base_seq', null))));
$$;

-- Lote de obligación (`sync_push_obligaciones`).
create function pg_temp.lote_obligacion(p_hogar uuid, p_lote uuid, p_obligacion uuid)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', 'obligacion',
    'filas', jsonb_build_object('obligacion', jsonb_build_array(jsonb_build_object(
      'id', p_obligacion, 'nombre', 'Arriendo', 'categoria_id', pg_temp.fx('0201'),
      'monto_estimado', 900000, 'dia_vencimiento', 5, 'periodicidad', 'mensual',
      'mes_inicio', '2026-01', 'medio_sugerido_id', null, 'activa', true))));
$$;

-- Lote de aporte (`sync_push_balance`).
create function pg_temp.lote_aporte(p_hogar uuid, p_lote uuid, p_aporte uuid)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', 'aporte',
    'filas', jsonb_build_object('aporte', jsonb_build_array(jsonb_build_object(
      'id', p_aporte, 'medio_origen_id', pg_temp.fx('0301'),
      'medio_destino_id', pg_temp.fx('0302'), 'monto', 50000,
      'fecha', '2026-11-29', 'nota', null))));
$$;

-- Lote de mascota (`sync_push_mascotas`).
create function pg_temp.lote_mascota(p_hogar uuid, p_lote uuid, p_mascota uuid)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', 'mascota',
    'filas', jsonb_build_object('mascota', jsonb_build_array(jsonb_build_object(
      'id', p_mascota, 'nombre', 'Luna', 'especie', 'perro',
      'fecha_nacimiento', null, 'activa', true))));
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('cccccccc-cccc-4ccc-8ccc-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@recibos.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('cccccccc-cccc-4ccc-8ccc-00000000b102', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'beto@recibos.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

insert into public.hogar (id, nombre, actualizado_por, creado_en, actualizado_en) values
  (pg_temp.fx('1'), 'Hogar A', pg_temp.fx('101'), now(), now());

insert into public.miembro (id, hogar_id, nombre, usuario_id, rol, activo, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('101'), pg_temp.fx('1'), 'Ana', 'cccccccc-cccc-4ccc-8ccc-00000000a101', 'admin', true, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('102'), pg_temp.fx('1'), 'Beto', 'cccccccc-cccc-4ccc-8ccc-00000000b102', 'miembro', true, now(), now(), pg_temp.fx('102'));

insert into public.personal_seq (hogar_id, miembro_id, ultimo_seq) values
  (pg_temp.fx('1'), pg_temp.fx('101'), 0),
  (pg_temp.fx('1'), pg_temp.fx('102'), 0);

insert into public.categoria (id, hogar_id, nombre, orden, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('0201'), pg_temp.fx('1'), 'Mercado', 1, now(), now(), pg_temp.fx('101'));

insert into public.medio_de_pago (id, hogar_id, nombre, tipo, owner_tipo, owner_miembro_id,
                                  creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('0301'), pg_temp.fx('1'), 'Efectivo Ana', 'efectivo', 'miembro', pg_temp.fx('101'), now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('0302'), pg_temp.fx('1'), 'Cuenta hogar', 'cuenta', 'hogar', null, now(), now(), pg_temp.fx('101'));

insert into public.item_despensa (id, hogar_id, nombre, tipo, categoria_id, activo,
                                  creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('0401'), pg_temp.fx('1'), 'Arroz', 'comida', pg_temp.fx('0201'), true, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('0402'), pg_temp.fx('1'), 'Arroz eliminado', 'comida', pg_temp.fx('0201'), true, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('0403'), pg_temp.fx('1'), 'Arroz inactivo', 'comida', pg_temp.fx('0201'), false, now(), now(), pg_temp.fx('101'));

update public.item_despensa set eliminado_en = now(), actualizado_por = pg_temp.fx('101')
 where id = pg_temp.fx('0402');

-- ---------------------------------------------------------------------------
-- `sync_push`: reintento propio, recibo de otra RPC (incluido el caso ambiguo
-- de solo `compra`) y recibos anteriores a `rpc` con tabla fuera de su conjunto.
-- ---------------------------------------------------------------------------

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');

create temp table pg_temp.r_compra as
  select public.sync_push(pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9101'), pg_temp.fx('6101'))) as r;

select is((select r ->> 'estado' from pg_temp.r_compra), 'aplicado', 'sync_push aplica la compra del lote');
select is((select c.monto_total from public.compra c where c.id = pg_temp.fx('6101')), 120000::bigint,
          'sync_push guarda la compra');
reset role;
select is(
  (select la.rpc from public.lote_aplicado la where la.lote_id = pg_temp.fx('9101')),
  'sync_push',
  'sync_push marca el recibo con su nombre'
);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push(pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9101'), pg_temp.fx('6101'))),
  (select r from pg_temp.r_compra),
  'sync_push: el reintento devuelve el mismo recibo'
);
reset role;
select is(
  (select la.resultado from public.lote_aplicado la
    where la.hogar_id = pg_temp.fx('1') and la.autor_miembro_id = pg_temp.fx('101')
      and la.lote_id = pg_temp.fx('9101')),
  (select r from pg_temp.r_compra),
  'sync_push: el recibo guardado no cambia con el reintento'
);
select is((select count(*)::bigint from public.compra where id = pg_temp.fx('6101')), 1::bigint,
          'sync_push: el reintento no duplica la compra');

-- Recibo de pago de obligación: solo `compra`, indistinguible por forma, pero
-- `rpc` dice que lo escribió `sync_push_obligaciones`.
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9102'),
                      jsonb_build_array(pg_temp.fila('compra', pg_temp.fx('6198'))),
                      'sync_push_obligaciones');
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push(pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9102'), pg_temp.fx('6102'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push rechaza un recibo de pago de obligación con solo compra'
);
select is((select count(*)::bigint from public.compra where id = pg_temp.fx('6102')), 0::bigint,
          'sync_push no aplica nada con el recibo de otra RPC');
reset role;
select is(
  (select count(*)::bigint from public.lote_aplicado where lote_id = pg_temp.fx('9102')),
  1::bigint,
  'sync_push deja intacto el recibo ajeno'
);

-- Recibo de recompra de mascotas: `compra` con `nivel_despensa`.
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9103'),
                      jsonb_build_array(pg_temp.fila('compra', pg_temp.fx('6197')),
                                        pg_temp.fila('nivel_despensa', pg_temp.fx('7197'))),
                      'sync_push_mascotas');
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push(pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9103'), pg_temp.fx('6103'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push rechaza un recibo de recompra de mascotas'
);

-- Recibos anteriores a `rpc` (nulos): la forma debe ser la de `sync_push`.
reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9104'),
                      jsonb_build_array(pg_temp.fila('compra', pg_temp.fx('6196')),
                                        pg_temp.fila('nivel_despensa', pg_temp.fx('7196'))),
                      null);
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9105'),
                      jsonb_build_array(pg_temp.fila('item_lista', pg_temp.fx('5196'))),
                      null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push(pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9104'), pg_temp.fx('6104'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push rechaza un recibo anterior a rpc con una tabla fuera de su conjunto'
);
select is(
  public.sync_push(pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9105'), pg_temp.fx('6105'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push rechaza un recibo anterior a rpc sin ancla de compra'
);

-- ---------------------------------------------------------------------------
-- `sync_push_obligaciones`: reintento propio y recibo de `sync_push`.
-- ---------------------------------------------------------------------------

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');

create temp table pg_temp.r_obligacion as
  select public.sync_push_obligaciones(
    pg_temp.lote_obligacion(pg_temp.fx('1'), pg_temp.fx('9201'), pg_temp.fx('6201'))) as r;

select is((select r ->> 'estado' from pg_temp.r_obligacion), 'aplicado',
          'sync_push_obligaciones aplica la obligación del lote');
select is((select o.nombre from public.obligacion o where o.id = pg_temp.fx('6201')), 'Arriendo',
          'sync_push_obligaciones guarda la obligación');
reset role;
select is(
  (select la.rpc from public.lote_aplicado la where la.lote_id = pg_temp.fx('9201')),
  'sync_push_obligaciones',
  'sync_push_obligaciones marca el recibo con su nombre'
);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_obligaciones(
    pg_temp.lote_obligacion(pg_temp.fx('1'), pg_temp.fx('9201'), pg_temp.fx('6201'))),
  (select r from pg_temp.r_obligacion),
  'sync_push_obligaciones: el reintento devuelve el mismo recibo'
);
select is((select count(*)::bigint from public.obligacion where id = pg_temp.fx('6201')), 1::bigint,
          'sync_push_obligaciones: el reintento no duplica la obligación');

reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9202'),
                      jsonb_build_array(
                        pg_temp.fila('compra', pg_temp.fx('6298')),
                        pg_temp.fila('compra_item_lista', pg_temp.fx('7298'))),
                      'sync_push');
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_obligaciones(
    pg_temp.lote_obligacion(pg_temp.fx('1'), pg_temp.fx('9202'), pg_temp.fx('6202'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_obligaciones rechaza un recibo escrito por sync_push'
);
select is((select count(*)::bigint from public.obligacion where id = pg_temp.fx('6202')), 0::bigint,
          'sync_push_obligaciones no aplica nada con un recibo ajeno');
reset role;
select is(
  (select count(*)::bigint from public.lote_aplicado where lote_id = pg_temp.fx('9202')),
  1::bigint,
  'sync_push_obligaciones deja intacto el recibo ajeno'
);

reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9203'),
                      jsonb_build_array(pg_temp.fila('item_lista', pg_temp.fx('5298'))), null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_obligaciones(
    pg_temp.lote_obligacion(pg_temp.fx('1'), pg_temp.fx('9203'), pg_temp.fx('6203'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_obligaciones rechaza un recibo anterior a rpc con tabla fuera de su conjunto'
);
select is((select count(*)::bigint from public.obligacion where id = pg_temp.fx('6203')), 0::bigint,
          'sync_push_obligaciones no aplica nada con un recibo anterior ajeno');

-- ---------------------------------------------------------------------------
-- `sync_push_balance`: reintento propio y recibo de `sync_push_obligaciones`.
-- ---------------------------------------------------------------------------

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');

create temp table pg_temp.r_aporte as
  select public.sync_push_balance(
    pg_temp.lote_aporte(pg_temp.fx('1'), pg_temp.fx('9301'), pg_temp.fx('6301'))) as r;

select is((select r ->> 'estado' from pg_temp.r_aporte), 'aplicado',
          'sync_push_balance aplica el aporte del lote');
select is((select a.monto from public.aporte a where a.id = pg_temp.fx('6301')), 50000::bigint,
          'sync_push_balance guarda el aporte');
reset role;
select is(
  (select la.rpc from public.lote_aplicado la where la.lote_id = pg_temp.fx('9301')),
  'sync_push_balance',
  'sync_push_balance marca el recibo con su nombre'
);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_balance(
    pg_temp.lote_aporte(pg_temp.fx('1'), pg_temp.fx('9301'), pg_temp.fx('6301'))),
  (select r from pg_temp.r_aporte),
  'sync_push_balance: el reintento devuelve el mismo recibo'
);
select is((select count(*)::bigint from public.aporte where id = pg_temp.fx('6301')), 1::bigint,
          'sync_push_balance: el reintento no duplica el aporte');

reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9302'),
                      jsonb_build_array(
                        pg_temp.fila('pago_de_deuda', pg_temp.fx('6398')),
                        pg_temp.fila('costo_financiero', pg_temp.fx('7398'))),
                      'sync_push_obligaciones');
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_balance(
    pg_temp.lote_aporte(pg_temp.fx('1'), pg_temp.fx('9302'), pg_temp.fx('6302'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_balance rechaza un recibo escrito por sync_push_obligaciones'
);
select is((select count(*)::bigint from public.aporte where id = pg_temp.fx('6302')), 0::bigint,
          'sync_push_balance no aplica nada con un recibo ajeno');
reset role;
select is(
  (select count(*)::bigint from public.lote_aplicado where lote_id = pg_temp.fx('9302')),
  1::bigint,
  'sync_push_balance deja intacto el recibo ajeno'
);

reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9303'),
                      jsonb_build_array(pg_temp.fila('pasivo', pg_temp.fx('6397')),
                                        pg_temp.fila('cuota', pg_temp.fx('7397'))), null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_balance(
    pg_temp.lote_aporte(pg_temp.fx('1'), pg_temp.fx('9303'), pg_temp.fx('6303'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_balance rechaza un recibo anterior a rpc con tabla fuera de su conjunto'
);
select is((select count(*)::bigint from public.aporte where id = pg_temp.fx('6303')), 0::bigint,
          'sync_push_balance no aplica nada con un recibo anterior ajeno');

-- Un recibo anterior a `rpc` con la forma de su propia RPC sigue siendo reintento.
reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9304'),
                      jsonb_build_array(pg_temp.fila('aporte', pg_temp.fx('6304'))), null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
create temp table pg_temp.r_balance_legado as
  select public.sync_push_balance(
    pg_temp.lote_aporte(pg_temp.fx('1'), pg_temp.fx('9304'), pg_temp.fx('6304'))) as r;
select is((select r ->> 'estado' from pg_temp.r_balance_legado), 'aplicado',
          'sync_push_balance devuelve un recibo anterior con su propia forma');
select is((select r -> 'filas' -> 0 ->> 'id' from pg_temp.r_balance_legado),
          pg_temp.fx('6304')::text,
          'el recibo anterior de balance se devuelve tal cual, sin aplicar el aporte');
select is((select count(*)::bigint from public.aporte where id = pg_temp.fx('6304')), 0::bigint,
          'el reintento de un recibo anterior de balance no aplica filas');

-- ---------------------------------------------------------------------------
-- `sync_push_mascotas`: reintento propio, recibo de `sync_push`, recibo
-- anterior a `rpc` con forma de compra y recibo anterior de su propia forma.
-- ---------------------------------------------------------------------------

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');

create temp table pg_temp.r_mascota as
  select public.sync_push_mascotas(
    pg_temp.lote_mascota(pg_temp.fx('1'), pg_temp.fx('9401'), pg_temp.fx('6401'))) as r;

select is((select r ->> 'estado' from pg_temp.r_mascota), 'aplicado',
          'sync_push_mascotas aplica la mascota del lote');
select is((select m.nombre from public.mascota m where m.id = pg_temp.fx('6401')), 'Luna',
          'sync_push_mascotas guarda la mascota');
reset role;
select is(
  (select la.rpc from public.lote_aplicado la where la.lote_id = pg_temp.fx('9401')),
  'sync_push_mascotas',
  'sync_push_mascotas marca el recibo con su nombre'
);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_mascotas(
    pg_temp.lote_mascota(pg_temp.fx('1'), pg_temp.fx('9401'), pg_temp.fx('6401'))),
  (select r from pg_temp.r_mascota),
  'sync_push_mascotas: el reintento devuelve el mismo recibo'
);
select is((select count(*)::bigint from public.mascota where id = pg_temp.fx('6401')), 1::bigint,
          'sync_push_mascotas: el reintento no duplica la mascota');

reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9402'),
                      jsonb_build_array(
                        pg_temp.fila('compra', pg_temp.fx('6498')),
                        pg_temp.fila('compra_item_lista', pg_temp.fx('7498'))),
                      'sync_push');
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9403'),
                      jsonb_build_array(
                        pg_temp.fila('compra', pg_temp.fx('6497')),
                        pg_temp.fila('plan_de_cuotas', pg_temp.fx('7497')),
                        pg_temp.fila('cuota', pg_temp.fx('7496'))),
                      null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_mascotas(
    pg_temp.lote_mascota(pg_temp.fx('1'), pg_temp.fx('9402'), pg_temp.fx('6402'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_mascotas rechaza un recibo escrito por sync_push'
);
select is(
  public.sync_push_mascotas(
    pg_temp.lote_mascota(pg_temp.fx('1'), pg_temp.fx('9403'), pg_temp.fx('6403'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_mascotas rechaza un recibo anterior a rpc sin ancla propia'
);
select is((select count(*)::bigint from public.mascota
            where id in (pg_temp.fx('6402'), pg_temp.fx('6403'))), 0::bigint,
          'sync_push_mascotas no aplica nada con un recibo ajeno');

-- Un recibo anterior a `rpc` con la forma de su propia RPC sigue siendo reintento.
reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9404'),
                      jsonb_build_array(pg_temp.fila('mascota', pg_temp.fx('6406'))), null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
create temp table pg_temp.r_legado as
  select public.sync_push_mascotas(
    pg_temp.lote_mascota(pg_temp.fx('1'), pg_temp.fx('9404'), pg_temp.fx('6406'))) as r;
select is((select r ->> 'estado' from pg_temp.r_legado), 'aplicado',
          'sync_push_mascotas devuelve un recibo anterior con su propia forma');
select is((select r -> 'filas' -> 0 ->> 'id' from pg_temp.r_legado), pg_temp.fx('6406')::text,
          'el recibo anterior se devuelve tal cual, sin aplicar la mascota');
select is((select count(*)::bigint from public.mascota where id = pg_temp.fx('6406')), 0::bigint,
          'el reintento de un recibo anterior no aplica filas');

-- ---------------------------------------------------------------------------
-- `sync_push_lista`: reintento propio y recibo de `sync_push_balance`.
-- ---------------------------------------------------------------------------

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');

create temp table pg_temp.r_lista as
  select public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9501'), 'item_lista_alta',
                       pg_temp.fx('6501'), null)) as r;

select is((select r ->> 'estado' from pg_temp.r_lista), 'aplicado',
          'sync_push_lista aplica el alta del lote');
select is((select il.nombre from public.item_lista il where il.id = pg_temp.fx('6501')), 'Leche',
          'sync_push_lista guarda el ítem');
reset role;
select is(
  (select la.rpc from public.lote_aplicado la where la.lote_id = pg_temp.fx('9501')),
  'sync_push_lista',
  'sync_push_lista marca el recibo con su nombre'
);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9501'), 'item_lista_alta',
                       pg_temp.fx('6501'), null)),
  (select r from pg_temp.r_lista),
  'sync_push_lista: el reintento devuelve el mismo recibo'
);
select is((select count(*)::bigint from public.item_lista where id = pg_temp.fx('6501')), 1::bigint,
          'sync_push_lista: el reintento no duplica el ítem');

reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9502'),
                      jsonb_build_array(pg_temp.fila('aporte', pg_temp.fx('6598'))),
                      'sync_push_balance');
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9502'), 'item_lista_alta',
                       pg_temp.fx('6502'), null)),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_lista rechaza un recibo escrito por sync_push_balance'
);
select is((select count(*)::bigint from public.item_lista where id = pg_temp.fx('6502')), 0::bigint,
          'sync_push_lista no aplica nada con un recibo ajeno');
reset role;
select is(
  (select count(*)::bigint from public.lote_aplicado where lote_id = pg_temp.fx('9502')),
  1::bigint,
  'sync_push_lista deja intacto el recibo ajeno'
);

reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9503'),
                      jsonb_build_array(pg_temp.fila('compra', pg_temp.fx('6597'))), null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9503'), 'item_lista_alta',
                       pg_temp.fx('6503'), null)),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_lista rechaza un recibo anterior a rpc con tabla fuera de su conjunto'
);
select is((select count(*)::bigint from public.item_lista where id = pg_temp.fx('6503')), 0::bigint,
          'sync_push_lista no aplica nada con un recibo anterior ajeno');

-- Un recibo anterior a `rpc` con la forma de `sync_push_lista` sigue siendo
-- reintento propio y no aplica el alta.
reset role;
select pg_temp.recibo(pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9504'),
                      jsonb_build_array(pg_temp.fila('item_lista', pg_temp.fx('6504'))), null);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
create temp table pg_temp.r_lista_legado as
  select public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9504'), 'item_lista_alta',
                       pg_temp.fx('6504'), null)) as r;
select is((select r ->> 'estado' from pg_temp.r_lista_legado), 'aplicado',
          'sync_push_lista devuelve un recibo anterior con su propia forma');
select is((select r -> 'filas' -> 0 ->> 'id' from pg_temp.r_lista_legado),
          pg_temp.fx('6504')::text,
          'el recibo anterior de lista se devuelve tal cual, sin aplicar el alta');
select is((select count(*)::bigint from public.item_lista where id = pg_temp.fx('6504')), 0::bigint,
          'el reintento de un recibo anterior de lista no aplica filas');

-- ---------------------------------------------------------------------------
-- S11: la validación del insumo sigue rechazando uno eliminado o inactivo
-- (ahora después del pre-lock del carril del hogar) y acepta uno vigente.
-- ---------------------------------------------------------------------------

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9510'), 'item_lista_alta',
                       pg_temp.fx('6510'), pg_temp.fx('0402'))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"insumo de despensa inexistente"}'::jsonb,
  'S11: un insumo de despensa eliminado sigue rechazándose'
);
select is(
  public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9511'), 'item_lista_alta',
                       pg_temp.fx('6511'), pg_temp.fx('0403'))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"insumo de despensa inexistente"}'::jsonb,
  'S11: un insumo de despensa inactivo sigue rechazándose'
);
select is((select count(*)::bigint from public.item_lista
            where id in (pg_temp.fx('6510'), pg_temp.fx('6511'))), 0::bigint,
          'S11: el rechazo del insumo no deja ítems de lista');
select is(
  public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9512'), 'item_lista_alta',
                       pg_temp.fx('6512'), pg_temp.fx('0401'))) ->> 'estado',
  'aplicado',
  'S11: un insumo de despensa vigente sigue aplicándose'
);

-- ---------------------------------------------------------------------------
-- `lote_aplicado` sigue siendo solo del servidor y las funciones reemplazadas
-- conservan firma y permisos.
-- ---------------------------------------------------------------------------

select is(has_table_privilege('authenticated', 'public.lote_aplicado', 'SELECT'), false,
          'authenticated no lee lote_aplicado, ni su columna rpc');
select is(has_function_privilege(
  'authenticated', 'public.sync_push(jsonb)', 'EXECUTE'), true,
  'authenticated ejecuta sync_push');
select is(has_function_privilege(
  'authenticated', 'public.sync_push_lista(jsonb)', 'EXECUTE'), true,
  'authenticated ejecuta sync_push_lista');
select is(has_function_privilege(
  'authenticated', 'public.sync_push_obligaciones(jsonb)', 'EXECUTE'), true,
  'authenticated ejecuta sync_push_obligaciones');
select is(has_function_privilege(
  'anon', 'public.sync_push_obligaciones(jsonb)', 'EXECUTE'), false,
  'anon no ejecuta sync_push_obligaciones');
select is(has_function_privilege(
  'authenticated', 'public.sync_push_balance(jsonb)', 'EXECUTE'), true,
  'authenticated ejecuta sync_push_balance');
select is(has_function_privilege(
  'anon', 'public.sync_push_balance(jsonb)', 'EXECUTE'), false,
  'anon no ejecuta sync_push_balance');
select is(has_function_privilege(
  'authenticated', 'public.sync_push_mascotas(jsonb)', 'EXECUTE'), true,
  'authenticated ejecuta sync_push_mascotas');
select is(has_function_privilege(
  'anon', 'public.sync_push_mascotas(jsonb)', 'EXECUTE'), false,
  'anon no ejecuta sync_push_mascotas');

-- El CHECK de `rpc` queda validado y rechaza un valor fuera del conjunto: el
-- dueño de la tabla no puede escribir un recibo con una RPC desconocida.
reset role;
select is(
  (select c.convalidated
     from pg_catalog.pg_constraint c
    where c.conrelid = 'public.lote_aplicado'::regclass
      and c.conname = 'lote_aplicado_rpc_check'),
  true,
  'el CHECK de rpc queda validado sobre las filas existentes'
);
select throws_ok(
  $q$insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
     values (pg_temp.fx('1'), pg_temp.fx('101'), pg_temp.fx('9601'), '{}'::jsonb, 'sync_push_otra')$q$,
  '23514',
  'new row for relation "lote_aplicado" violates check constraint "lote_aplicado_rpc_check"',
  'un recibo con una rpc fuera del conjunto viola el CHECK'
);

-- ---------------------------------------------------------------------------
-- S10 (verificador): un recibo anterior a `rpc` con una `compra` se distingue
-- por un hecho guardado, no por el lote que llega: el pago de una obligación
-- tiene `compra.obligacion_id` no nulo y la compra de `sync_push` lo tiene nulo.
-- ---------------------------------------------------------------------------

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push_obligaciones(
    pg_temp.lote_obligacion(pg_temp.fx('1'), pg_temp.fx('9911'), pg_temp.fx('6911'))) ->> 'estado',
  'aplicado',
  'S10: el alta de la obligación del pago se aplica'
);
create temp table pg_temp.s10_pago as
select public.sync_push_obligaciones(jsonb_build_object(
  'schema_version', 1, 'tipo', 'pago_obligacion', 'hogar_id', pg_temp.fx('1'),
  'lote_id', pg_temp.fx('9912'), 'filas', jsonb_build_object('compra',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('6912'),
      'fecha', '2026-11-29', 'descripcion', 'Arriendo', 'ambito', 'hogar',
      'monto_total', 900000, 'categoria_id', pg_temp.fx('0201'),
      'medio_de_pago_id', pg_temp.fx('0301'), 'obligacion_id', pg_temp.fx('6911'),
      'periodo', '2026-11'))))) as r;
select is((select r ->> 'estado' from pg_temp.s10_pago), 'aplicado',
          'S10: el pago real de obligación se aplica');

-- Los dos recibos pasan a ser anteriores a `rpc` (nulos).
reset role;
update public.lote_aplicado set rpc = null
 where lote_id in (pg_temp.fx('9101'), pg_temp.fx('9912'));
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
select is(
  public.sync_push(pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9912'), pg_temp.fx('6914'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'S10: compra no acepta el recibo legado de pago de obligación'
);
select is(
  public.sync_push_obligaciones(
    pg_temp.lote_obligacion(pg_temp.fx('1'), pg_temp.fx('9101'), pg_temp.fx('6915'))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'S10: obligaciones no acepta el recibo legado de compra'
);

-- Cada RPC sigue devolviendo su propio recibo legado, sin aplicar nada.
create temp table pg_temp.s10_legado_compra as
  select public.sync_push(
    pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9101'), pg_temp.fx('6101'))) as r;
reset role;
select is(
  (select r from pg_temp.s10_legado_compra),
  (select la.resultado from public.lote_aplicado la where la.lote_id = pg_temp.fx('9101')),
  'S10: sync_push devuelve su propio recibo legado'
);
select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');
create temp table pg_temp.s10_legado_pago as
  select public.sync_push_obligaciones(
    pg_temp.lote_obligacion(pg_temp.fx('1'), pg_temp.fx('9912'), pg_temp.fx('6916'))) as r;
reset role;
select is(
  (select r from pg_temp.s10_legado_pago),
  (select la.resultado from public.lote_aplicado la where la.lote_id = pg_temp.fx('9912')),
  'S10: sync_push_obligaciones devuelve su propio recibo legado'
);

-- Una sola sesión no puede mostrar el cruce de dos RPC, pero sí que las cinco
-- toman el mismo lock por (hogar, autor, lote), que es lo que las serializa.
select is(
  (select count(*)::bigint
     from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::pg_catalog.regnamespace
      and p.proname in ('sync_push', 'sync_push_lista', 'sync_push_obligaciones',
                        'sync_push_balance', 'sync_push_mascotas')
      and p.prosrc like '%''lote_aplicado:'' ||%'),
  5::bigint,
  'las cinco RPC serializan el lote con el mismo lock de lote_aplicado'
);
select is(
  (select count(*)::bigint
     from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::pg_catalog.regnamespace
      and p.proname in ('sync_push', 'sync_push_lista', 'sync_push_obligaciones',
                        'sync_push_balance', 'sync_push_mascotas')
      and (p.prosrc like '%''sync_push:'' ||%'
           or p.prosrc like '%''sync_push_lista:'' ||%'
           or p.prosrc like '%''sync_push_mascotas:'' ||%')),
  0::bigint,
  'ninguna RPC conserva un lock de lote con namespace propio'
);

reset role;
select ok(
  not p.prosecdef
  and coalesce(p.proconfig @> array['search_path=""'], false)
  and not has_function_privilege('anon', p.oid, 'EXECUTE')
  and not has_function_privilege('authenticated', p.oid, 'EXECUTE'),
  'el helper del recibo ajeno es invoker, con search_path vacío y sin permisos de cliente'
)
from pg_catalog.pg_proc p
where p.oid = to_regprocedure('private.rechazo_lote_ajeno(text,uuid,uuid,uuid,text)');

select * from finish();
rollback;
