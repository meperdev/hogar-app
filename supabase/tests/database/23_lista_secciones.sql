-- Secciones de la lista de mercado (S3): columna `item_lista.seccion` con los
-- ids de S2, alta con `seccion` opcional y el tipo de lote `item_lista_seccion`
-- ({id, seccion, base_seq}) con el mismo conflicto de versión que el tombstone:
-- lock del carril del hogar antes de validar y rechazo del lote completo con
-- `conflicto` si alguna fila no existe viva con el `seq` observado. Todo se
-- observa por la interfaz pública (resultado jsonb, filas y columnas
-- persistidas, recibo en `lote_aplicado`); termina en rollback.
-- Actores: Ana (admin hogar A), Beto (miembro A), Caro (admin hogar B).
-- Fixtures (prefijo ee): hogar A ...000000000001 · hogar B ...000000000002 ·
-- Ana ...000000000101 · Beto ...000000000102 · Caro ...000000000103 ·
-- Mercado A ...000000000201 · Efectivo Ana ...000000000301 ·
-- Arroz ...000000000401 · ítems ...000000002001..000000002150 ·
-- auth: ...00000a101/b102/c103
begin;
set search_path = public, extensions;
select plan(46);

create function pg_temp.fx(p_sufijo text) returns uuid language sql immutable as $$
  select ('eeeeeeee-eeee-4eee-8eee-' || lpad(p_sufijo, 12, '0'))::uuid;
$$;

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

-- Un lote de lista (alta, eliminación o cambio de sección) del hogar indicado.
create function pg_temp.lote_lista(p_hogar uuid, p_lote uuid, p_tipo text, p_filas jsonb)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', p_tipo,
    'filas', jsonb_build_object('item_lista', p_filas));
$$;

-- Altas de volumen sin sección: ids ...000000002<p> con p en [p_desde, p_hasta].
create function pg_temp.filas_alta(p_desde int, p_hasta int) returns jsonb language sql immutable as $$
  select pg_catalog.jsonb_agg(jsonb_build_object(
           'id', pg_temp.fx((2000 + i)::text),
           'nombre', 'Ítem ' || i,
           'cantidad', null,
           'item_despensa_id', null,
           'base_seq', null))
    from generate_series(p_desde, p_hasta) i;
$$;

-- Un alta con una fila por cada sección de S2 (ids 2001..2010, en ese orden).
create function pg_temp.filas_alta_secciones() returns jsonb language sql immutable as $$
  select pg_catalog.jsonb_agg(jsonb_build_object(
           'id', pg_temp.fx((2000 + i)::text),
           'nombre', 'Sección ' || i,
           'cantidad', null,
           'item_despensa_id', null,
           'seccion', s.seccion,
           'base_seq', null))
    from unnest(array['frutas_verduras', 'carnes', 'lacteos', 'panaderia', 'despensa',
                      'bebidas', 'aseo_hogar', 'cuidado_personal', 'mascotas', 'otros'])
         with ordinality as s(seccion, i);
$$;

-- Filas de cambio de sección con el mismo `base_seq` para todas.
create function pg_temp.filas_seccion(p_desde int, p_hasta int, p_seccion text, p_base bigint)
returns jsonb language sql immutable as $$
  select pg_catalog.jsonb_agg(jsonb_build_object(
           'id', pg_temp.fx((2000 + i)::text),
           'seccion', p_seccion,
           'base_seq', p_base))
    from generate_series(p_desde, p_hasta) i;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('eeeeeeee-eeee-4eee-8eee-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@secciones.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('eeeeeeee-eeee-4eee-8eee-00000000b102', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'beto@secciones.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('eeeeeeee-eeee-4eee-8eee-00000000c103', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'caro@secciones.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

insert into public.hogar (id, nombre, actualizado_por, creado_en, actualizado_en) values
  (pg_temp.fx('1'), 'Hogar A', pg_temp.fx('101'), now(), now()),
  (pg_temp.fx('2'), 'Hogar B', pg_temp.fx('103'), now(), now());

insert into public.miembro (id, hogar_id, nombre, usuario_id, rol, activo, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('101'), pg_temp.fx('1'), 'Ana', 'eeeeeeee-eeee-4eee-8eee-00000000a101', 'admin', true, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('102'), pg_temp.fx('1'), 'Beto', 'eeeeeeee-eeee-4eee-8eee-00000000b102', 'miembro', true, now(), now(), pg_temp.fx('102')),
  (pg_temp.fx('103'), pg_temp.fx('2'), 'Caro', 'eeeeeeee-eeee-4eee-8eee-00000000c103', 'admin', true, now(), now(), pg_temp.fx('103'));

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
  (pg_temp.fx('401'), pg_temp.fx('1'), 'Arroz', 'comida', pg_temp.fx('201'), true, now(), now(), pg_temp.fx('101'));

-- 1-4. Columna y CHECK
select has_column('public', 'item_lista', 'seccion', 'existe public.item_lista.seccion');
select is(
  (select c.data_type from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'item_lista'
      and c.column_name = 'seccion'),
  'text',
  'la sección es texto');
select is(
  (select c.is_nullable from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'item_lista'
      and c.column_name = 'seccion'),
  'YES',
  'la sección admite nulos (legado sin sección)');
select ok(
  exists (
    select 1 from pg_catalog.pg_constraint c
     where c.conrelid = 'public.item_lista'::regclass
       and c.conname = 'item_lista_seccion_check'
       and c.contype = 'c'
       and c.convalidated),
  'el CHECK de sección existe y queda validado');

-- 5-10. Alta con `seccion` opcional
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');

create temp table pg_temp.r_altas as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9001'), 'item_lista_alta',
    pg_temp.filas_alta_secciones())) as r;
select is((select r ->> 'estado' from pg_temp.r_altas), 'aplicado',
          'un alta con una fila por sección se aplica');
select is(
  (select pg_catalog.array_to_string(pg_catalog.array_agg(seccion order by id), ',')
     from public.item_lista
    where hogar_id = pg_temp.fx('1')
      and id in (select pg_temp.fx((2000 + i)::text) from generate_series(1, 10) i)),
  'frutas_verduras,carnes,lacteos,panaderia,despensa,bebidas,aseo_hogar,cuidado_personal,mascotas,otros',
  'el alta guarda cada una de las diez secciones de S2');

select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9002'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2011'), 'nombre', 'Sin sección', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'un alta sin la llave seccion se aplica');
select is((select seccion from public.item_lista where id = pg_temp.fx('2011')), null::text,
          'un alta sin sección deja la columna nula');

select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9003'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2012'), 'nombre', 'Sección inválida', 'cantidad', null,
      'item_despensa_id', null, 'seccion', 'juguetes', 'base_seq', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"item_lista_seccion_check"}'::jsonb,
  'una sección desconocida en el alta se rechaza con el CHECK');
select is(
  (select count(*) from public.item_lista where id = pg_temp.fx('2012')),
  0::bigint,
  'el alta con sección inválida no inserta el ítem');

-- 11-18. Lote `item_lista_seccion`: sección aplicada, seq y recibo
create temp table pg_temp.base_2001 as
  select seq as base from public.item_lista where id = pg_temp.fx('2001');
create temp table pg_temp.r_seccion as
  select public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9101'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2001'), 'seccion', 'bebidas',
      'base_seq', (select base from pg_temp.base_2001))))) as r;
create temp table pg_temp.sello_2001 as
  select seq from public.item_lista where id = pg_temp.fx('2001');

select is((select r ->> 'estado' from pg_temp.r_seccion), 'aplicado',
          'el cambio de sección con base_seq vigente se aplica');
select is((select seccion from public.item_lista where id = pg_temp.fx('2001')), 'bebidas',
          'el ítem guarda la sección nueva');
select ok(
  (select seq from pg_temp.sello_2001) > (select base from pg_temp.base_2001),
  'el cambio de sección avanza el seq del ítem');
select is((select actualizado_por from public.item_lista where id = pg_temp.fx('2001')), pg_temp.fx('101'),
          'el cambio de sección registra al actor');
select is((select nombre from public.item_lista where id = pg_temp.fx('2001')), 'Sección 1',
          'el cambio de sección no toca el nombre del ítem');
select is(
  (select r -> 'filas' from pg_temp.r_seccion),
  jsonb_build_array(jsonb_build_object(
    'tabla', 'item_lista', 'id', pg_temp.fx('2001'),
    'seq', (select seq from pg_temp.sello_2001))),
  'el resultado incluye la fila item_lista con su seq nuevo');
reset role;
select is(
  (select la.rpc from public.lote_aplicado la where la.lote_id = pg_temp.fx('9101')),
  'sync_push_lista',
  'el recibo del cambio de sección queda con rpc sync_push_lista');
select is(
  (select la.resultado from public.lote_aplicado la where la.lote_id = pg_temp.fx('9101')),
  (select r from pg_temp.r_seccion),
  'el recibo guardado es el resultado devuelto');
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');

-- 19-20. Reintento del mismo lote: recibo guardado, sin reaplicar
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9101'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2001'), 'seccion', 'bebidas',
      'base_seq', (select base from pg_temp.base_2001))))),
  (select r from pg_temp.r_seccion),
  'el reintento del cambio de sección devuelve el recibo guardado');
select is(
  (select seq from public.item_lista where id = pg_temp.fx('2001')),
  (select seq from pg_temp.sello_2001),
  'el reintento no vuelve a avanzar el seq');

-- 21-22. `seccion` nula en el cambio: el ítem vuelve al legado "otros"
create temp table pg_temp.base_2002 as
  select seq as base from public.item_lista where id = pg_temp.fx('2002');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9102'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2002'), 'seccion', null,
      'base_seq', (select base from pg_temp.base_2002))))) ->> 'estado'),
  'aplicado',
  'un cambio de sección a nulo se aplica');
select is((select seccion from public.item_lista where id = pg_temp.fx('2002')), null::text,
          'la sección nula queda guardada como nula');

-- 23-24. Sección desconocida en el cambio: invalido y sin cambios
create temp table pg_temp.base_2003 as
  select seq as base from public.item_lista where id = pg_temp.fx('2003');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9110'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2003'), 'seccion', 'juguetes',
      'base_seq', (select base from pg_temp.base_2003))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"item_lista_seccion_check"}'::jsonb,
  'una sección desconocida en el cambio se rechaza con el CHECK');
select is(
  (select seccion || ':' || seq::text from public.item_lista where id = pg_temp.fx('2003')),
  'lacteos:' || (select base::text from pg_temp.base_2003),
  'el rechazo por sección deja la fila intacta');

-- 25-27. base_seq vencido: conflicto, sin cambios y sin recibo
create temp table pg_temp.base_2004 as
  select seq as base from public.item_lista where id = pg_temp.fx('2004');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9111'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2004'), 'seccion', 'bebidas',
      'base_seq', (select base - 1 from pg_temp.base_2004))))),
  '{"estado":"rechazado","motivo":"conflicto","detalle":"el ítem de la lista cambió en el servidor"}'::jsonb,
  'un base_seq vencido responde conflicto');
select is(
  (select seccion || ':' || seq::text from public.item_lista where id = pg_temp.fx('2004')),
  'panaderia:' || (select base::text from pg_temp.base_2004),
  'el conflicto no cambia la sección ni el seq');
reset role;
select is(
  (select count(*) from public.lote_aplicado where lote_id = pg_temp.fx('9111')),
  0::bigint,
  'el lote en conflicto no guarda recibo');

-- 28-29. base_seq nulo o ausente: invalido antes de tocar filas
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9112'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2005'), 'seccion', 'bebidas', 'base_seq', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"el cambio de sección exige base_seq"}'::jsonb,
  'un cambio de sección con base_seq nulo se rechaza');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9113'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2006'), 'seccion', 'bebidas')))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"el cambio de sección exige base_seq"}'::jsonb,
  'un cambio de sección sin la llave base_seq se rechaza');

-- 30. Un ítem repetido en el lote
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9114'), 'item_lista_seccion',
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.fx('2006'), 'seccion', 'bebidas',
                         'base_seq', (select seq from public.item_lista where id = pg_temp.fx('2006'))),
      jsonb_build_object('id', pg_temp.fx('2006'), 'seccion', 'despensa',
                         'base_seq', (select seq from public.item_lista where id = pg_temp.fx('2006')))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"un ítem aparece dos veces en el lote"}'::jsonb,
  'un ítem repetido en el lote de sección se rechaza');

-- 31-32. Ítem de otro hogar y ítem eliminado: conflicto
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c103');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('2'), pg_temp.fx('9120'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('3001'), 'nombre', 'Leche B', 'cantidad', null,
      'item_despensa_id', null, 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'el otro hogar crea su propio ítem');
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9121'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('3001'), 'seccion', 'bebidas', 'base_seq', 1)))) ->> 'motivo'),
  'conflicto',
  'un ítem de otro hogar responde conflicto');

create temp table pg_temp.base_2008 as
  select seq as base from public.item_lista where id = pg_temp.fx('2008');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9122'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2008'),
      'base_seq', (select base from pg_temp.base_2008))))) ->> 'estado'),
  'aplicado',
  'el ítem de referencia de la eliminación se borra');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9123'), 'item_lista_seccion',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2008'), 'seccion', 'bebidas',
      'base_seq', (select base from pg_temp.base_2008))))) ->> 'motivo'),
  'conflicto',
  'un ítem eliminado responde conflicto');

-- 33-34. Atomicidad: una fila vencida rechaza el lote completo
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9124'), 'item_lista_seccion',
    jsonb_build_array(
      jsonb_build_object('id', pg_temp.fx('2009'), 'seccion', 'bebidas',
                         'base_seq', (select seq from public.item_lista where id = pg_temp.fx('2009'))),
      jsonb_build_object('id', pg_temp.fx('2004'), 'seccion', 'bebidas',
                         'base_seq', (select base - 1 from pg_temp.base_2004))))) ->> 'motivo'),
  'conflicto',
  'una fila vencida rechaza el lote completo');
select is(
  (select seccion from public.item_lista where id = pg_temp.fx('2009')),
  'mascotas',
  'la fila válida del lote rechazado no cambia');

-- 35-36. Tamaño del lote: 0 y 51 filas se rechazan
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9130'), 'item_lista_seccion', '[]'::jsonb)),
  '{"estado":"rechazado","motivo":"invalido","detalle":"un lote de lista lleva entre 1 y 50 filas"}'::jsonb,
  'un lote de sección sin filas se rechaza');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9131'), 'item_lista_seccion',
    pg_temp.filas_seccion(301, 351, 'bebidas', 1))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"un lote de lista lleva entre 1 y 50 filas"}'::jsonb,
  'un lote de sección con 51 filas se rechaza');

-- 37-39. Un lote de 50 cambios de sección se aplica completo
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9132'), 'item_lista_alta',
    pg_temp.filas_alta(101, 150))) ->> 'estado'),
  'aplicado',
  'el alta de 50 ítems de volumen se aplica');
create temp table pg_temp.s50 as
  select pg_catalog.jsonb_agg(jsonb_build_object(
           'id', il.id, 'seccion', 'bebidas', 'base_seq', il.seq)) as filas
    from public.item_lista il
   where il.hogar_id = pg_temp.fx('1')
     and il.id in (select pg_temp.fx((2000 + i)::text) from generate_series(101, 150) i);
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9133'), 'item_lista_seccion',
    (select filas from pg_temp.s50))) ->> 'estado'),
  'aplicado',
  'un lote de 50 cambios de sección se aplica');
select is(
  (select count(*) from public.item_lista
    where hogar_id = pg_temp.fx('1') and seccion = 'bebidas'
      and id in (select pg_temp.fx((2000 + i)::text) from generate_series(101, 150) i)),
  50::bigint,
  'los 50 ítems quedan en la sección nueva');

-- 40-44. Regresión: el alta y el tombstone siguen como antes
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9201'), 'item_lista_alta',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2013'), 'nombre', 'Regresión', 'cantidad', '1 kg',
      'item_despensa_id', pg_temp.fx('401'), 'base_seq', null)))) ->> 'estado'),
  'aplicado',
  'el alta con insumo sigue aplicándose');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9202'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2013'),
      'base_seq', (select seq from public.item_lista where id = pg_temp.fx('2013')))))) ->> 'estado'),
  'aplicado',
  'la eliminación con base_seq vigente sigue aplicándose');
select is(
  (select eliminado_en is not null from public.item_lista where id = pg_temp.fx('2013')),
  true,
  'la eliminación deja el tombstone');
select is(
  (public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9203'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('2010'),
      'base_seq', (select seq + 1 from public.item_lista where id = pg_temp.fx('2010')))))) ->> 'motivo'),
  'conflicto',
  'una eliminación con base_seq vencido sigue respondiendo conflicto');
select is(
  public.sync_push_lista(pg_temp.lote_lista(
    pg_temp.fx('1'), pg_temp.fx('9204'), 'item_lista_eliminar',
    jsonb_build_array(jsonb_build_object('id', pg_temp.fx('2011'), 'base_seq', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"la eliminación exige base_seq"}'::jsonb,
  'una eliminación sin base_seq sigue rechazándose');

select * from finish();
rollback;
