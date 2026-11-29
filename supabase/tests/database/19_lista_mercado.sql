-- Lista de mercado (S5, S6, S8): tablas `item_lista` y `compra_item_lista`,
-- RLS por hogar, RPC `sync_push_lista` (altas y tombstones con conflicto de
-- versión) y extensión aditiva de `sync_push` para los vínculos de la compra.
-- Invariantes L1..L5 del diseño. Termina en rollback.
-- Actores: Ana (admin hogar A), Beto (miembro A), Caro (admin hogar B).
-- Fixtures (prefijo bb): hogar A ...000000000001 · hogar B ...000000000002 ·
-- Ana ...000000000101 · Beto ...000000000102 · Caro ...000000000103 ·
-- Mercado A ...000000000201 · Mercado B ...000000000202 ·
-- Efectivo Ana ...000000000301 · Arroz ...000000000401 · Arroz B ...000000000402 ·
-- Insumo borrado ...000000000403 · auth: ...00000000a101/b102/c103
begin;
set search_path = public, extensions;
select plan(67);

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

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@lista.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-00000000b102', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'beto@lista.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-00000000c103', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'caro@lista.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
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

insert into public.item_despensa (id, hogar_id, nombre, tipo, categoria_id, activo, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('401'), pg_temp.fx('1'), 'Arroz', 'comida', pg_temp.fx('201'), true, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('402'), pg_temp.fx('2'), 'Arroz B', 'comida', pg_temp.fx('202'), true, now(), now(), pg_temp.fx('103')),
  (pg_temp.fx('403'), pg_temp.fx('1'), 'Insumo borrado', 'comida', pg_temp.fx('201'), true, now(), now(), pg_temp.fx('101'));

update public.item_despensa set eliminado_en = now(), actualizado_por = pg_temp.fx('101')
 where id = pg_temp.fx('403');

-- 1-12. Tablas, RLS y privilegios
select has_table('public', 'item_lista', 'existe public.item_lista');
select has_table('public', 'compra_item_lista', 'existe public.compra_item_lista');
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('item_lista', 'compra_item_lista')
      and c.relrowsecurity),
  2::bigint,
  'RLS habilitado en item_lista y compra_item_lista'
);
select is(has_table_privilege('anon', 'public.item_lista', 'SELECT'), false, 'anon no lee item_lista');
select is(has_table_privilege('anon', 'public.compra_item_lista', 'SELECT'), false, 'anon no lee compra_item_lista');
select is(has_table_privilege('authenticated', 'public.item_lista', 'SELECT'), true, 'authenticated lee item_lista');
select is(has_table_privilege('authenticated', 'public.compra_item_lista', 'SELECT'), true, 'authenticated lee compra_item_lista');
select is(has_table_privilege('authenticated', 'public.item_lista', 'INSERT'), false, 'authenticated no inserta directo en item_lista');
select is(has_table_privilege('authenticated', 'public.compra_item_lista', 'INSERT'), false, 'authenticated no inserta directo en compra_item_lista');
select has_function('public', 'sync_push_lista', array['jsonb'], 'existe public.sync_push_lista(jsonb)');
select is(has_function_privilege('authenticated', 'public.sync_push_lista(jsonb)', 'EXECUTE'), true, 'authenticated ejecuta sync_push_lista');
select is(has_function_privilege('anon', 'public.sync_push_lista(jsonb)', 'EXECUTE'), false, 'anon no ejecuta sync_push_lista');

-- 13-23. sync_push_lista: altas y validaciones
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');

create temp table pg_temp.r_alta as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9001'), 'item_lista_alta',
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.fx('501'), 'nombre', 'Leche', 'cantidad', '2 L',
                         'item_despensa_id', null, 'base_seq', null),
      jsonb_build_object('id', pg_temp.fx('502'), 'nombre', 'Arroz', 'cantidad', null,
                         'item_despensa_id', pg_temp.fx('401'), 'base_seq', null))
  )) as r;

select is((select r ->> 'estado' from pg_temp.r_alta), 'aplicado', 'alta de dos ítems aplicada');
select is((select nombre from public.item_lista where id = pg_temp.fx('501')), 'Leche', 'el ítem guarda el nombre');
select is((select cantidad from public.item_lista where id = pg_temp.fx('501')), '2 L', 'el ítem guarda la cantidad libre');
select is((select item_despensa_id from public.item_lista where id = pg_temp.fx('502')), pg_temp.fx('401'), 'el ítem guarda el insumo vinculado');
select is((select actualizado_por from public.item_lista where id = pg_temp.fx('501')), pg_temp.fx('101'), 'el alta registra al actor');

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9001'), 'item_lista_alta',
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.fx('501'), 'nombre', 'Leche', 'cantidad', '2 L',
                         'item_despensa_id', null, 'base_seq', null),
      jsonb_build_object('id', pg_temp.fx('502'), 'nombre', 'Arroz', 'cantidad', null,
                         'item_despensa_id', pg_temp.fx('401'), 'base_seq', null))
  ))) ->> 'estado',
  'aplicado',
  'reintento del mismo lote devuelve aplicado'
);
select is((select count(*) from public.item_lista where hogar_id = pg_temp.fx('1')), 2::bigint,
          'el reintento no duplica ítems');

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9002'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('511'), 'nombre', 'Insumo ajeno', 'cantidad', null,
      'item_despensa_id', pg_temp.fx('402'), 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'insumo de despensa de otro hogar rechazado'
);

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9003'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('512'), 'nombre', 'Insumo borrado', 'cantidad', null,
      'item_despensa_id', pg_temp.fx('403'), 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'insumo de despensa eliminado rechazado'
);

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9004'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('513'), 'nombre', 'Cantidad larga',
      'cantidad', repeat('x', 41), 'item_despensa_id', null, 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'cantidad de más de 40 caracteres rechazada'
);

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9005'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('514'), 'nombre', 'Con base', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', 3))
  ))) ->> 'motivo',
  'invalido',
  'un alta con base_seq no nulo se rechaza'
);

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9006'), 'item_lista_alta', '[]'::jsonb))) ->> 'motivo',
  'invalido',
  'un lote de lista sin filas se rechaza'
);

-- 24-26. RLS: lista compartida del hogar, invisible para otro hogar
select is((select count(*) from public.item_lista where hogar_id = pg_temp.fx('1')), 2::bigint,
          'la dueña ve los ítems de su hogar');
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000b102');
select is((select count(*) from public.item_lista where hogar_id = pg_temp.fx('1')), 2::bigint,
          'otro miembro ve la misma lista del hogar');
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000c103');
select is((select count(*) from public.item_lista where hogar_id = pg_temp.fx('1')), 0::bigint,
          'otro hogar no ve la lista ajena');

-- 27-42. sync_push: compra con vínculos a la lista (L1, L3, L4, L5)
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');

create temp table pg_temp.r_compra as
  select public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9010'), pg_temp.fx('601'), 'hogar', null,
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.fx('701'), 'compra_id', pg_temp.fx('601'),
                         'item_lista_id', pg_temp.fx('501'), 'precio_referencia', null,
                         'base_seq', null),
      jsonb_build_object('id', pg_temp.fx('702'), 'compra_id', pg_temp.fx('601'),
                         'item_lista_id', pg_temp.fx('502'), 'precio_referencia', 4500,
                         'base_seq', null))
  )) as r;

select is((select r ->> 'estado' from pg_temp.r_compra), 'aplicado', 'compra con dos vínculos aplicada');
select is((select count(*) from public.compra_item_lista where hogar_id = pg_temp.fx('1')), 2::bigint,
          'se insertaron los dos vínculos');
select is(
  (select count(*) from jsonb_array_elements((select r -> 'filas' from pg_temp.r_compra)) e
    where e ->> 'tabla' = 'compra_item_lista'),
  2::bigint,
  'el resultado incluye las filas compra_item_lista'
);
select is((select count(*) from public.compra_item_lista
            where id = pg_temp.fx('701') and item_lista_id = pg_temp.fx('501')
              and precio_referencia is null),
          1::bigint,
          'el vínculo sin precio de referencia se guarda sin precio');
select is((select precio_referencia from public.compra_item_lista where id = pg_temp.fx('702')),
          4500::bigint,
          'el precio de referencia se guarda como informativo');
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000c103');
select is((select count(*) from public.compra_item_lista where hogar_id = pg_temp.fx('1')), 0::bigint,
          'otro hogar no ve los vínculos ajenos');

-- L4: dos compras distintas con el mismo ítem son válidas
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9011'), pg_temp.fx('602'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('703'), 'compra_id', pg_temp.fx('602'),
      'item_lista_id', pg_temp.fx('501'), 'precio_referencia', 3800, 'base_seq', null))
  ))) ->> 'estado',
  'aplicado',
  'L4: otra compra puede vincular el mismo ítem'
);
select is((select count(*) from public.compra_item_lista where item_lista_id = pg_temp.fx('501')),
          2::bigint,
          'L4: el mismo ítem queda en dos compras');

-- L3: una compra personal no admite vínculos
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9012'), pg_temp.fx('603'), 'personal', pg_temp.fx('101'),
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('704'), 'compra_id', pg_temp.fx('603'),
      'item_lista_id', pg_temp.fx('501'), 'precio_referencia', null, 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'L3: una compra personal no admite vínculos de lista'
);

-- L5: el ítem debe ser del mismo hogar
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000c103');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('2'), pg_temp.fx('9020'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('504'), 'nombre', 'Leche B', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null))
  ))) ->> 'estado',
  'aplicado',
  'el otro hogar crea su propio ítem'
);
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9013'), pg_temp.fx('604'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('705'), 'compra_id', pg_temp.fx('604'),
      'item_lista_id', pg_temp.fx('504'), 'precio_referencia', null, 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'L5: un vínculo no puede apuntar a un ítem de otro hogar'
);

-- Un ítem eliminado en otro dispositivo sale del lote
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
create temp table pg_temp.r_borrar as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9021'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('505'), 'nombre', 'Panela', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null))
  )) as r;
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9022'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('505'),
      'base_seq', (select seq from public.item_lista where id = pg_temp.fx('505'))))
  ))) ->> 'estado',
  'aplicado',
  'el ítem se elimina con el base_seq vigente'
);
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9014'), pg_temp.fx('605'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('706'), 'compra_id', pg_temp.fx('605'),
      'item_lista_id', pg_temp.fx('505'), 'precio_referencia', null, 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'un vínculo a un ítem eliminado se rechaza'
);

-- Reglas del lote de vínculos
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9015'), pg_temp.fx('606'), 'hogar', null,
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.fx('707'), 'compra_id', pg_temp.fx('606'),
                         'item_lista_id', pg_temp.fx('502'), 'precio_referencia', null,
                         'base_seq', null),
      jsonb_build_object('id', pg_temp.fx('708'), 'compra_id', pg_temp.fx('606'),
                         'item_lista_id', pg_temp.fx('502'), 'precio_referencia', null,
                         'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'un ítem repetido en el lote se rechaza'
);
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9016'), pg_temp.fx('607'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('709'), 'compra_id', pg_temp.fx('699'),
      'item_lista_id', pg_temp.fx('502'), 'precio_referencia', null, 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'un vínculo de otra compra se rechaza'
);
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9017'), pg_temp.fx('608'), 'hogar', null,
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('710'), 'compra_id', pg_temp.fx('608'),
      'item_lista_id', pg_temp.fx('502'), 'precio_referencia', 0, 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'un precio de referencia no positivo se rechaza'
);

-- L2/L3 directos: el vínculo es de solo inserción y solo para compras del hogar
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9018'), pg_temp.fx('609'), 'personal', pg_temp.fx('101'),
    null
  ))) ->> 'estado',
  'aplicado',
  'compra personal sin vínculos se aplica'
);
reset role;
select throws_ok(
  $$
  insert into public.compra_item_lista (
    id, hogar_id, compra_id, item_lista_id, precio_referencia, actualizado_por
  ) values (
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000711', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',
    'bbbbbbbb-bbbb-4bbb-8bbb-000000000609', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000501',
    2500, 'bbbbbbbb-bbbb-4bbb-8bbb-000000000101'
  );
  set constraints all immediate;
  $$,
  '23514',
  null,
  'L3: el trigger diferido rechaza un vínculo con compra personal'
);
select throws_ok(
  $$
  update public.compra_item_lista
     set precio_referencia = 999
   where id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000701';
  $$,
  '23514',
  null,
  'L2: un vínculo insertado no se puede actualizar'
);

-- 43-49. sync_push_lista: eliminación con conflicto de versión
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
create temp table pg_temp.r_eliminar as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9030'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('503'), 'nombre', 'Café', 'cantidad', '500 g',
      'item_despensa_id', null, 'base_seq', null))
  )) as r;
select is((select r ->> 'estado' from pg_temp.r_eliminar), 'aplicado', 'alta previa a la eliminación');

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9031'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('503'),
      'base_seq', (select seq from public.item_lista where id = pg_temp.fx('503'))))
  ))) ->> 'estado',
  'aplicado',
  'eliminar con base_seq vigente se aplica'
);
select is((select eliminado_en is not null from public.item_lista where id = pg_temp.fx('503')), true,
          'el ítem queda con tombstone');

create temp table pg_temp.r_conflicto as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9032'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('503'), 'base_seq', 1))
  )) as r;
select is((select r ->> 'estado' from pg_temp.r_conflicto), 'rechazado', 'base_seq vencido se rechaza');
select is((select r ->> 'motivo' from pg_temp.r_conflicto), 'conflicto', 'base_seq vencido responde conflicto');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9033'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('599'), 'base_seq', 1))
  ))) ->> 'motivo',
  'conflicto',
  'eliminar un ítem inexistente responde conflicto'
);
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9034'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('501'), 'base_seq', null))
  ))) ->> 'motivo',
  'invalido',
  'una eliminación sin base_seq se rechaza'
);
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000c103');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9035'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('502'), 'base_seq', 1))
  ))) ->> 'motivo',
  'no_autorizado',
  'un miembro de otro hogar no elimina ítems ajenos'
);

-- 50-52. Regresión: un lote de compra sin el arreglo nuevo se comporta igual
select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
create temp table pg_temp.r_regresion as
  select public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9040'), pg_temp.fx('610'), 'hogar', null, null)) as r;
select is((select r ->> 'estado' from pg_temp.r_regresion), 'aplicado',
          'un lote sin compra_item_lista sigue aplicándose');
select is(
  (select count(*) from jsonb_array_elements((select r -> 'filas' from pg_temp.r_regresion)) e),
  1::bigint,
  'el resultado sin vínculos trae solo la compra'
);
select is(
  (public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9010'), pg_temp.fx('601'), 'hogar', null,
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.fx('701'), 'compra_id', pg_temp.fx('601'),
                         'item_lista_id', pg_temp.fx('501'), 'precio_referencia', null,
                         'base_seq', null),
      jsonb_build_object('id', pg_temp.fx('702'), 'compra_id', pg_temp.fx('601'),
                         'item_lista_id', pg_temp.fx('502'), 'precio_referencia', 4500,
                         'base_seq', null))
  ))) ->> 'estado',
  'aplicado',
  'el reintento de un lote con vínculos devuelve el resultado guardado'
);

-- 58-64. Probes del verificador: solo inserción, L3 al editar la compra,
-- tombstone atómico y bordes de anulación/ámbito
reset role;
select throws_ok(
  $$update public.compra_item_lista set eliminado_en = now() where id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000701'$$,
  '23514', null, 'un vínculo vivo no se puede marcar eliminado');
select throws_ok(
  $$delete from public.compra_item_lista where id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000701'$$,
  '23514', null, 'un vínculo vivo no se puede borrar');
select throws_ok(
  $$update public.compra set ambito = 'personal', miembro_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000101'
     where id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000601';
    set constraints all immediate$$,
  '23514', null, 'una compra con vínculos no puede volverse personal');
select lives_ok(
  $$update public.compra set ambito = 'personal', miembro_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000101'
     where id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000610'$$,
  'una compra sin vínculos puede cambiar de ámbito');

select pg_temp.como('bbbbbbbb-bbbb-4bbb-8bbb-00000000a101');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9050'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('501'))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"la eliminación exige base_seq"}'::jsonb,
  'eliminar sin base_seq es inválido');
select is(
  (public.anular_compra(pg_temp.fx('601'))) ->> 'anulada',
  'true',
  'anular una compra con vínculos sigue funcionando');
select is(
  (select eliminado_en is null from public.compra_item_lista where id = pg_temp.fx('701')),
  true,
  'anular la compra deja vivo el vínculo'
);

-- 65-67. `lote_aplicado` es compartido: un recibo de otra RPC con el mismo
-- `lote_id` no se devuelve como éxito ni aplica nada.
select is(
  public.sync_push(pg_temp.lote_compra(
    pg_temp.fx('1'), pg_temp.fx('9001'), pg_temp.fx('611'), 'hogar', null, null)),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push no confirma una compra con el recibo de un lote de lista');
select is(
  (select count(*)::int from public.compra where id = pg_temp.fx('611')),
  0,
  'el recibo ajeno no deja una compra registrada');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9010'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('599'), 'nombre', 'Pan',
                                         'cantidad', null, 'item_despensa_id', null,
                                         'base_seq', null)))),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  'sync_push_lista no confirma un alta con el recibo de una compra');

select * from finish();
rollback;
