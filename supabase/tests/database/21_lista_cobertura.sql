-- Cobertura de lista de mercado (S12): límites 50/51 ítems y 200/201 vínculos,
-- ramas que no son de filas (`schema_version`, tipo, llave de `filas`, elemento
-- no objeto), índice único parcial de vínculos vigentes, carril de eliminación
-- (reintento con recibo guardado y conflicto reevaluado), tombstone de un ítem
-- que ya tiene un vínculo vivo, bordes de `cantidad` y `nombre`, y reintento
-- exacto de ambas RPC. Todo se observa por la interfaz pública (resultado jsonb,
-- filas y columnas persistidas); termina en rollback.
-- Actores: Ana (admin hogar A), Beto (miembro A), Caro (admin hogar B).
-- Fixtures (prefijo bb): mismos ids que 19_lista_mercado.sql ·
-- hogar A ...000000000001 · hogar B ...000000000002 · Ana ...000000000101 ·
-- Beto ...000000000102 · Caro ...000000000103 · Mercado A ...000000000201 ·
-- Efectivo Ana ...000000000301 · ítems de volumen ...000000001001..100000001250
-- · auth: ...00000000a101/b102/c103
begin;
set search_path = public, extensions;
select plan(59);

create function pg_temp.fx(p_sufijo text) returns uuid language sql immutable as $$
  select ('bbbbbbbb-bbbb-4bbb-8bbb-' || lpad(p_sufijo, 12, '0'))::uuid;
$$;

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

-- Un lote de lista (alta o eliminación) para el hogar indicado.
create function pg_temp.lote_lista(p_hogar uuid, p_lote uuid, p_tipo text, p_filas jsonb)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', p_tipo,
    'filas', jsonb_build_object('item_lista', p_filas));
$$;

-- Un lote con la forma de `filas` armada a mano (ramas mal formadas).
create function pg_temp.lote_crudo(p_hogar uuid, p_lote uuid, p_tipo text, p_filas jsonb)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', p_tipo,
    'filas', p_filas);
$$;

-- Un lote de compra con vínculos opcionales a la lista.
create function pg_temp.lote_compra(
  p_hogar uuid, p_lote uuid, p_compra uuid, p_ambito text, p_miembro uuid, p_links jsonb)
returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1,
    'filas', jsonb_strip_nulls(jsonb_build_object(
      'compra', jsonb_build_array(jsonb_build_object(
        'id', p_compra, 'fecha', '2026-11-29', 'descripcion', 'Mercado',
        'monto_total', 120000, 'categoria_id', pg_temp.fx('201'),
        'ambito', p_ambito, 'miembro_id', p_miembro, 'pago_tipo', 'contado',
        'medio_de_pago_id', pg_temp.fx('301'), 'origen', 'manual')),
      'compra_item_lista', p_links))));
$$;

-- Altas de volumen: los ítems viven en ...000000001<p> (1001..1250).
create function pg_temp.filas_alta(p_desde int, p_hasta int) returns jsonb language sql immutable as $$
  select jsonb_agg(jsonb_build_object(
           'id', pg_temp.fx((1000 + i)::text),
           'nombre', 'Ítem ' || i,
           'cantidad', null,
           'item_despensa_id', null,
           'base_seq', null))
    from generate_series(p_desde, p_hasta) i;
$$;

-- Vínculos de la compra indicada a los ítems 1001..1250.
create function pg_temp.filas_vinculos(p_compra uuid, p_desde int, p_hasta int)
returns jsonb language sql immutable as $$
  select jsonb_agg(jsonb_build_object(
           'id', pg_temp.fx((5000 + i)::text),
           'compra_id', p_compra,
           'item_lista_id', pg_temp.fx((1000 + i)::text),
           'precio_referencia', null,
           'base_seq', null))
    from generate_series(p_desde, p_hasta) i;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@cobertura.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-00000000b102', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'beto@cobertura.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-00000000c103', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'caro@cobertura.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

insert into public.hogar (id, nombre, actualizado_por, creado_en, actualizado_en) values
  (pg_temp.fx('1'), 'Hogar A', pg_temp.fx('101'), now(), now()),
  (pg_temp.fx('2'), 'Hogar B', pg_temp.fx('103'), now(), now());

insert into public.miembro (id, hogar_id, nombre, usuario_id, rol, activo, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('101'), pg_temp.fx('1'), 'Ana', 'bbbbbbbb-bbbb-4bbb-8bbb-00000000a101', 'admin', true, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('102'), pg_temp.fx('1'), 'Beto', 'bbbbbbbb-bbbb-4bbb-8bbb-00000000b102', 'miembro', true, now(), now(), pg_temp.fx('102')),
  (pg_temp.fx('103'), pg_temp.fx('2'), 'Caro', 'bbbbbbbb-bbbb-4bbb-8bbb-00000000c103', 'admin', true, now(), now(), pg_temp.fx('103'));

insert into public.personal_seq (hogar_id, miembro_id, ultimo_seq) values
  (pg_temp.fx('1'), pg_temp.fx('101'), 0),
  (pg_temp.fx('1'), pg_temp.fx('102'), 0),
  (pg_temp.fx('2'), pg_temp.fx('103'), 0);

insert into public.categoria (id, hogar_id, nombre, orden, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('201'), pg_temp.fx('1'), 'Mercado', 1, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('202'), pg_temp.fx('2'), 'Mercado', 1, now(), now(), pg_temp.fx('103'));

insert into public.medio_de_pago (id, hogar_id, nombre, tipo, owner_tipo, owner_miembro_id, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('301'), pg_temp.fx('1'), 'Efectivo Ana', 'efectivo', 'miembro', pg_temp.fx('101'), now(), now(), pg_temp.fx('101'));

-- ---------------------------------------------------------------------------
-- 1. Límites de tamaño de lote: 50/51 ítems y 200/201 vínculos.
-- ---------------------------------------------------------------------------
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9101'), 'item_lista_alta',
    pg_temp.filas_alta(1, 51))) ->> 'motivo'),
  'invalido',
  'un alta de lista con 51 filas se rechaza'
);
select is(
  (select count(*) from public.item_lista where hogar_id = pg_temp.fx('1')),
  0::bigint,
  'el alta rechazada de 51 filas no inserta ítems'
);

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9102'), 'item_lista_alta',
    pg_temp.filas_alta(1, 50))) ->> 'estado'),
  'aplicado',
  'un alta de lista con 50 filas se aplica'
);
select is(
  (select count(*) from public.item_lista where hogar_id = pg_temp.fx('1')),
  50::bigint,
  'el alta de 50 filas inserta los 50 ítems'
);

create temp table pg_temp.r_volumen as
  select public.sync_push_lista(pg_temp.lote_lista(
           pg_temp.fx('1'), pg_temp.fx((9110 + n)::text), 'item_lista_alta',
           pg_temp.filas_alta(50 * n + 1, 50 * n + 50))) as r
    from generate_series(1, 4) n;
select is(
  (select count(*) from pg_temp.r_volumen where r ->> 'estado' = 'aplicado'),
  4::bigint,
  'cuatro lotes de 50 filas se aplican para completar el volumen'
);
select is(
  (select count(*) from public.item_lista where hogar_id = pg_temp.fx('1')),
  250::bigint,
  'la lista del hogar queda con 250 ítems vivos'
);

select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9121'), pg_temp.fx('601'), 'hogar', null,
    pg_temp.filas_vinculos(pg_temp.fx('601'), 1, 201))) ->> 'motivo'),
  'invalido',
  'un lote con 201 vínculos de lista se rechaza'
);
select is(
  (select count(*) from public.compra where id = pg_temp.fx('601')),
  0::bigint,
  'el lote rechazado de 201 vínculos no deja compra'
);
select is(
  (select count(*) from public.compra_item_lista where hogar_id = pg_temp.fx('1')),
  0::bigint,
  'el lote rechazado de 201 vínculos no deja vínculos'
);

create temp table pg_temp.r_vinculos_200 as
  select public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9122'), pg_temp.fx('601'), 'hogar', null,
    pg_temp.filas_vinculos(pg_temp.fx('601'), 1, 200))) as r;
select is((select r ->> 'estado' from pg_temp.r_vinculos_200), 'aplicado',
          'un lote con 200 vínculos de lista se aplica');
select is(
  (select count(*) from public.compra_item_lista where compra_id = pg_temp.fx('601')),
  200::bigint,
  'el lote de 200 vínculos inserta los 200 vínculos'
);
select is(
  (select count(*) from jsonb_array_elements((select r -> 'filas' from pg_temp.r_vinculos_200)) e
    where e ->> 'tabla' = 'compra_item_lista'),
  200::bigint,
  'el resultado del lote de 200 vínculos devuelve las 200 filas'
);

-- ---------------------------------------------------------------------------
-- 2. Ramas que no son de filas: versión, tipo, llave y forma de `filas`.
-- ---------------------------------------------------------------------------
reset role;
create temp table pg_temp.cuenta_previa as
  select (select count(*) from public.item_lista) as items,
         (select count(*) from public.lote_aplicado) as recibos;
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');

select is(
  public.sync_push_lista(
    pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9131'), 'item_lista_alta',
                       pg_temp.filas_alta(1, 1))
    || '{"schema_version": 2}'::jsonb),
  '{"estado":"rechazado","motivo":"actualizar_app"}'::jsonb,
  'un esquema desconocido pide actualizar la app'
);
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9132'), 'item_lista_desconocido',
    pg_temp.filas_alta(1, 1))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"tipo de lote no admitido"}'::jsonb,
  'un tipo de lote desconocido se rechaza como inválido'
);
select is(
  public.sync_push_lista(pg_temp.lote_crudo(
    pg_temp.fx('1'), pg_temp.fx('9133'), 'item_lista_alta',
    jsonb_build_object('mascota', pg_temp.filas_alta(1, 1)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"tabla no admitida para este lote: mascota"}'::jsonb,
  'una llave de filas distinta de item_lista se rechaza como inválida'
);
select is(
  public.sync_push_lista(pg_temp.lote_crudo(
    pg_temp.fx('1'), pg_temp.fx('9134'), 'item_lista_alta',
    jsonb_build_object('item_lista', jsonb_build_array(1)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"fila mal formada en el lote"}'::jsonb,
  'un elemento que no es objeto se rechaza como inválido'
);

reset role;
select is(
  (select count(*) from public.item_lista),
  (select items from pg_temp.cuenta_previa),
  'las ramas mal formadas no insertan ítems'
);
select is(
  (select count(*) from public.lote_aplicado),
  (select recibos from pg_temp.cuenta_previa),
  'las ramas mal formadas no guardan recibo'
);

-- ---------------------------------------------------------------------------
-- 3. Índice único parcial de vínculos vigentes (compra, ítem).
-- `sync_push` exige que `compra_id` sea la compra nueva del lote, y esa compra
-- es única por PK: el re-vínculo de la misma (compra, ítem) no se alcanza por
-- RPC. Por eso el índice se sondea directo como dueño de las tablas, y aparte
-- se fija el camino de duplicado que la RPC sí puede recorrer (id de compra
-- repetido), comprobando que no queda compra ni vínculo de más.
-- ---------------------------------------------------------------------------
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9141'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1301'), 'nombre', 'Ítem del índice', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'el ítem de referencia del índice se crea'
);
create temp table pg_temp.r_vinculo_uno as
  select public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9142'), pg_temp.fx('602'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('5301'), 'compra_id', pg_temp.fx('602'),
      'item_lista_id', pg_temp.fx('1301'), 'precio_referencia', null,
      'base_seq', null)))) as r;
select is((select r ->> 'estado' from pg_temp.r_vinculo_uno), 'aplicado',
          'la compra de referencia con su vínculo se aplica');

reset role;
select throws_ok(
  $$
  insert into public.compra_item_lista (
    id, hogar_id, compra_id, item_lista_id, precio_referencia, actualizado_por
  ) values (
    'bbbbbbbb-bbbb-4bbb-8bbb-000000005302', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000602', 'bbbbbbbb-bbbb-4bbb-8bbb-000000001301',
    null, 'bbbbbbbb-bbbb-4bbb-8bbb-000000000101'
  );
  $$,
  '23505',
  null,
  'un segundo vínculo vivo de la misma (compra, ítem) choca con el índice único parcial'
);

select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9143'), pg_temp.fx('602'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('5303'), 'compra_id', pg_temp.fx('602'),
      'item_lista_id', pg_temp.fx('1301'), 'precio_referencia', null,
      'base_seq', null)))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"compra_pkey"}'::jsonb,
  'un lote que repite el id de la compra responde duplicado'
);
select is(
  (select count(*) from public.compra where id = pg_temp.fx('602')),
  1::bigint,
  'el lote duplicado deja una sola compra'
);
select is(
  (select count(*) from public.compra_item_lista where compra_id = pg_temp.fx('602')),
  1::bigint,
  'el lote duplicado no agrega vínculos'
);

-- ---------------------------------------------------------------------------
-- 4. Carril de eliminación: recibo guardado y conflicto reevaluado.
-- ---------------------------------------------------------------------------
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9151'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1302'), 'nombre', 'Se borra', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'el ítem a eliminar se crea'
);
create temp table pg_temp.base_eliminar as
  select seq as base from public.item_lista where id = pg_temp.fx('1302');
create temp table pg_temp.r_eliminar as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9152'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1302'),
      'base_seq', (select base from pg_temp.base_eliminar))))) as r;
select is((select r ->> 'estado' from pg_temp.r_eliminar), 'aplicado',
          'la eliminación con el base_seq vigente se aplica');

create temp table pg_temp.estado_eliminado as
  select seq, eliminado_en from public.item_lista where id = pg_temp.fx('1302');

select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9152'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1302'),
      'base_seq', (select base from pg_temp.base_eliminar))))),
  (select r from pg_temp.r_eliminar),
  'el reintento del mismo lote de eliminación devuelve el recibo guardado'
);
select is(
  (select seq from public.item_lista where id = pg_temp.fx('1302')),
  (select seq from pg_temp.estado_eliminado),
  'el reintento no vuelve a sellar el tombstone: el seq no cambia'
);
select is(
  (select eliminado_en from public.item_lista where id = pg_temp.fx('1302')),
  (select eliminado_en from pg_temp.estado_eliminado),
  'el reintento no reescribe eliminado_en'
);
reset role;
select is(
  (select count(*) from public.lote_aplicado where lote_id = pg_temp.fx('9152')),
  1::bigint,
  'el lote de eliminación guarda un solo recibo'
);

-- Conflicto: sin recibo, el lote se reevalúa al reintentarse.
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9153'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1303'), 'nombre', 'Se reintenta', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'el ítem del conflicto se crea'
);
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9154'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1303'),
      'base_seq', (select seq + 1 from public.item_lista where id = pg_temp.fx('1303'))))))
   ->> 'motivo'),
  'conflicto',
  'un base_seq vencido responde conflicto'
);
reset role;
select is(
  (select count(*) from public.lote_aplicado where lote_id = pg_temp.fx('9154')),
  0::bigint,
  'el lote en conflicto no guarda recibo'
);
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (select eliminado_en is null from public.item_lista where id = pg_temp.fx('1303')),
  true,
  'el lote en conflicto no elimina el ítem'
);
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9154'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1303'),
      'base_seq', (select seq from public.item_lista where id = pg_temp.fx('1303'))))))
   ->> 'estado'),
  'aplicado',
  'el mismo lote_id se reevalúa y se aplica con el base_seq vigente'
);
select is(
  (select eliminado_en is not null from public.item_lista where id = pg_temp.fx('1303')),
  true,
  'el lote reevaluado deja el tombstone'
);
reset role;
select is(
  (select count(*) from public.lote_aplicado where lote_id = pg_temp.fx('9154')),
  1::bigint,
  'el lote reevaluado guarda ahora su recibo'
);

-- ---------------------------------------------------------------------------
-- 5. Tombstone de un ítem que ya tiene un vínculo vivo.
-- La RPC de eliminación solo marca el ítem: no inspecciona ni toca los
-- vínculos, que siguen siendo de solo inserción (L2).
-- ---------------------------------------------------------------------------
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9161'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1304'), 'nombre', 'Con vínculo vivo', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'el ítem con vínculo se crea'
);
create temp table pg_temp.r_vinculo_vivo as
  select public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9162'), pg_temp.fx('603'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('5401'), 'compra_id', pg_temp.fx('603'),
      'item_lista_id', pg_temp.fx('1304'), 'precio_referencia', 7800,
      'base_seq', null)))) as r;
select is((select r ->> 'estado' from pg_temp.r_vinculo_vivo), 'aplicado',
          'la compra con el vínculo vivo se aplica');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9163'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1304'),
      'base_seq', (select seq from public.item_lista where id = pg_temp.fx('1304'))))))
   ->> 'estado'),
  'aplicado',
  'el ítem se elimina aunque ya tenga un vínculo vivo'
);
select is(
  (select eliminado_en is not null from public.item_lista where id = pg_temp.fx('1304')),
  true,
  'el ítem con vínculo queda con tombstone'
);
select is(
  (select eliminado_en is null from public.compra_item_lista where id = pg_temp.fx('5401')),
  true,
  'el vínculo vivo sobrevive al tombstone del ítem'
);
reset role;
select throws_ok(
  $$update public.compra_item_lista set precio_referencia = 1234
     where id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000005401'$$,
  '23514',
  null,
  'el vínculo sigue siendo de solo inserción tras el tombstone del ítem'
);

-- ---------------------------------------------------------------------------
-- 6. Bordes de `cantidad` y `nombre`.
-- ---------------------------------------------------------------------------
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9171'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1305'), 'nombre', 'Cantidad de 40', 'cantidad', repeat('x', 40),
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'una cantidad de exactamente 40 caracteres se acepta'
);
select is(
  (select pg_catalog.char_length(cantidad) from public.item_lista where id = pg_temp.fx('1305')),
  40::int,
  'la cantidad de 40 caracteres se guarda completa'
);
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9172'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1306'), 'nombre', 'Cantidad en blanco', 'cantidad', '   ',
      'item_despensa_id', null, 'base_seq', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"item_lista_cantidad_check"}'::jsonb,
  'una cantidad de solo espacios se rechaza'
);
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9173'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1307'), 'nombre', 'Cantidad en blanco 2', 'cantidad', E'\t \n',
      'item_despensa_id', null, 'base_seq', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"item_lista_cantidad_check"}'::jsonb,
  'una cantidad de solo espacios en blanco se rechaza'
);
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9174'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1308'), 'nombre', repeat('a', 80), 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'un nombre de exactamente 80 caracteres se acepta'
);
select is(
  (select pg_catalog.char_length(nombre) from public.item_lista where id = pg_temp.fx('1308')),
  80::int,
  'el nombre de 80 caracteres se guarda completo'
);
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9175'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1309'), 'nombre', repeat('a', 81), 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"item_lista_nombre_check"}'::jsonb,
  'un nombre de 81 caracteres se rechaza'
);
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9176'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1310'), 'nombre', '   ', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"item_lista_nombre_check"}'::jsonb,
  'un nombre de solo espacios se rechaza'
);

-- ---------------------------------------------------------------------------
-- 7. Reintento positivo: ambas RPC devuelven el recibo exacto que guardaron.
-- ---------------------------------------------------------------------------
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9181'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1311'), 'nombre', 'Reintento', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'el alta de referencia del reintento se aplica'
);
create temp table pg_temp.r_reintento_alta as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9182'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1312'), 'nombre', 'Reintento exacto', 'cantidad', '1 kg',
      'item_despensa_id', null, 'base_seq', null)))) as r;
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9182'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('1312'), 'nombre', 'Reintento exacto', 'cantidad', '1 kg',
      'item_despensa_id', null, 'base_seq', null)))),
  (select r from pg_temp.r_reintento_alta),
  'el reintento del alta devuelve el mismo resultado que el envío original'
);
reset role;
select is(
  (select resultado from public.lote_aplicado where lote_id = pg_temp.fx('9182')),
  (select r from pg_temp.r_reintento_alta),
  'el resultado del alta coincide con el recibo guardado en lote_aplicado'
);
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (select count(*) from public.item_lista where id = pg_temp.fx('1312')),
  1::bigint,
  'el reintento del alta no duplica el ítem'
);

create temp table pg_temp.r_reintento_compra as
  select public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9183'), pg_temp.fx('604'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('5501'), 'compra_id', pg_temp.fx('604'),
      'item_lista_id', pg_temp.fx('1311'), 'precio_referencia', 2500,
      'base_seq', null)))) as r;
select is((select r ->> 'estado' from pg_temp.r_reintento_compra), 'aplicado',
          'la compra con vínculos de referencia se aplica');
select is(
  public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9183'), pg_temp.fx('604'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('5501'), 'compra_id', pg_temp.fx('604'),
      'item_lista_id', pg_temp.fx('1311'), 'precio_referencia', 2500,
      'base_seq', null)))),
  (select r from pg_temp.r_reintento_compra),
  'el reintento de la compra devuelve el mismo resultado que el envío original'
);
reset role;
select is(
  (select resultado from public.lote_aplicado where lote_id = pg_temp.fx('9183')),
  (select r from pg_temp.r_reintento_compra),
  'el resultado de la compra coincide con el recibo guardado en lote_aplicado'
);
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (select count(*) from public.compra_item_lista where compra_id = pg_temp.fx('604')),
  1::bigint,
  'el reintento de la compra no duplica el vínculo'
);

select * from finish();
rollback;
