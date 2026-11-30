-- Colores múltiples y eliminación de mascotas: `mascota.colores` con CHECK de
-- catálogo y máximo tres; alta/edición aceptan `colores` y el `color` legado;
-- `mascota_eliminar` exige `base_seq`, hace soft delete y limpia la pertenencia
-- de los insumos. Todo se observa por la interfaz pública y termina en
-- rollback.
-- Actores: Ana (admin hogar A), Caro (admin hogar B).
begin;
set search_path = public, extensions;
select plan(23);

create function pg_temp.fx(p_sufijo text) returns uuid language sql immutable as $$
  select ('eeeeeeee-eeee-4eee-8eee-' || lpad(p_sufijo, 12, '0'))::uuid;
$$;

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

create function pg_temp.lote_mascotas(p_hogar uuid, p_lote uuid, p_tipo text, p_filas jsonb)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', p_tipo,
    'filas', jsonb_build_object('mascota', p_filas));
$$;

create function pg_temp.fila_mascota(
  p_id uuid, p_nombre text, p_especie text, p_color text, p_colores text[])
returns jsonb language sql immutable as $$
  select pg_catalog.jsonb_strip_nulls(jsonb_build_object(
    'id', p_id, 'nombre', p_nombre, 'especie', p_especie,
    'fecha_nacimiento', null, 'color', p_color,
    'colores', pg_catalog.to_jsonb(p_colores), 'activa', true));
$$;

create function pg_temp.fila_editar(
  p_id uuid, p_nombre text, p_especie text, p_color text, p_colores text[], p_base bigint)
returns jsonb language sql immutable as $$
  select pg_catalog.jsonb_strip_nulls(jsonb_build_object(
    'id', p_id, 'nombre', p_nombre, 'especie', p_especie,
    'color', p_color, 'colores', pg_catalog.to_jsonb(p_colores), 'base_seq', p_base));
$$;

create function pg_temp.fila_eliminar(p_id uuid, p_base bigint)
returns jsonb language sql immutable as $$
  select jsonb_build_object('id', p_id, 'base_seq', p_base);
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('eeeeeeee-eeee-4eee-8eee-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@mascota-colores.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('eeeeeeee-eeee-4eee-8eee-00000000c103', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'caro@mascota-colores.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

-- 1. anon no puede usar la RPC
set local role anon;
select throws_ok(
  $$ select public.sync_push_mascotas('{}'::jsonb) $$,
  '42501', null,
  'anon no puede sincronizar mascotas'
);
reset role;

-- 2-3. Hogar de Ana
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');
do $$
declare
  v_alta jsonb;
  v_cat record;
begin
  v_alta := public.crear_hogar('Casa Colores', 'Ana');
  perform set_config('prueba.hogar', v_alta ->> 'hogar_id', true);
  perform set_config('prueba.actor', v_alta ->> 'miembro_id', true);

  select id, icono into v_cat from public.categoria
   where hogar_id = current_setting('prueba.hogar')::uuid
     and nombre = 'Mascotas' limit 1;
  perform set_config('prueba.categoria', v_cat.id::text, true);
end;
$$;

select ok(current_setting('prueba.hogar') is not null, 'el hogar de prueba existe');

-- 4-7. Alta con perfil de dos colores; la columna color legada queda en el primero
do $$
begin
  perform public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9001'), 'mascota',
    jsonb_build_array(pg_temp.fila_mascota(
      pg_temp.fx('501'), 'Kiroi', 'gato', 'gris', array['gris', 'blanco']))));
end;
$$;

select is(
  (select colores from public.mascota where id = pg_temp.fx('501')),
  array['gris', 'blanco']::text[],
  'el alta guarda el perfil de dos colores en orden'
);
select is(
  (select color from public.mascota where id = pg_temp.fx('501')),
  'gris',
  'el alta deja color legado con el primer color'
);

-- 8-9. Límites y valores del catálogo
create temp table pg_temp.r_cuatro as
  select public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9002'), 'mascota',
    jsonb_build_array(pg_temp.fila_mascota(
      pg_temp.fx('502'), 'Cuatro', 'gato', 'rojo',
      array['rojo', 'verde', 'azul', 'negro'])))) as r;

select is(
  (select r ->> 'motivo' from pg_temp.r_cuatro),
  'invalido',
  'rechaza más de tres colores'
);
select is(
  (select count(*)::int from public.mascota where id = pg_temp.fx('502')),
  0,
  'el rechazo no deja la mascota a medio crear'
);

-- 10-11. Cliente anterior: solo manda color
do $$
begin
  perform public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9003'), 'mascota',
    jsonb_build_array(pg_temp.fila_mascota(
      pg_temp.fx('503'), 'Negra', 'gato', 'negro', null))));
end;
$$;

select is(
  (select colores from public.mascota where id = pg_temp.fx('503')),
  array['negro']::text[],
  'un alta con color legado se normaliza a un perfil de un color'
);
select is(
  (select color from public.mascota where id = pg_temp.fx('503')),
  'negro',
  'el color legado sigue siendo legible'
);

-- 12-14. Edición con perfil nuevo y conflicto de versión
create temp table pg_temp.base_kiroi as
  select seq as base from public.mascota where id = pg_temp.fx('501');

select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9004'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('501'), 'Kiroi', 'gato', 'cafe',
      array['cafe', 'negro', 'blanco'],
      (select base from pg_temp.base_kiroi))))) ->> 'estado'),
  'aplicado',
  'la edición con perfil de tres colores se aplica'
);
select is(
  (select colores from public.mascota where id = pg_temp.fx('501')),
  array['cafe', 'negro', 'blanco']::text[],
  'la edición guarda los tres colores'
);
select is(
  (select color from public.mascota where id = pg_temp.fx('501')),
  'cafe',
  'la edición actualiza el color legado al primer color'
);
select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9005'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('501'), 'Kiroi', 'gato', 'cafe',
      array['cafe', 'negro', 'blanco'],
      (select base from pg_temp.base_kiroi))))) ->> 'motivo'),
  'conflicto',
  'una edición con base_seq viejo se rechaza'
);

-- 15-16. Insumo compartido por Kiroi y Negra
do $$
declare
  v_item public.item_despensa;
begin
  perform public.sync_push_mascotas(jsonb_build_object(
    'lote_id', pg_temp.fx('9006'),
    'hogar_id', current_setting('prueba.hogar')::uuid,
    'schema_version', 1,
    'tipo', 'item_despensa',
    'filas', jsonb_build_object('item_despensa', jsonb_build_array(
      jsonb_build_object(
        'id', pg_temp.fx('601'),
        'mascota_ids', jsonb_build_array(pg_temp.fx('501'), pg_temp.fx('503')),
        'nombre', 'Arena',
        'tipo', 'higiene',
        'categoria_id', current_setting('prueba.categoria')::uuid,
        'frecuencia_dias', 30,
        'umbral_alerta_pct', 20,
        'monto_habitual', 45000,
        'activo', true)))));

  select * into v_item from public.item_despensa where id = pg_temp.fx('601');
  perform set_config('prueba.item_ids', array_to_string(v_item.mascota_ids, ','), true);
end;
$$;

select is(
  (select mascota_ids from public.item_despensa where id = pg_temp.fx('601')),
  array[pg_temp.fx('501'), pg_temp.fx('503')]::uuid[],
  'el insumo guarda las dos mascotas'
);
select is(
  (select mascota_id from public.item_despensa where id = pg_temp.fx('601')),
  null,
  'un insumo con dos mascotas no tiene mascota única'
);

-- 17-18. Eliminar con versión vieja no toca nada
create temp table pg_temp.base_negra as
  select seq as base from public.mascota where id = pg_temp.fx('503');

select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9007'), 'mascota_eliminar',
    jsonb_build_array(pg_temp.fila_eliminar(
      pg_temp.fx('501'), (select base from pg_temp.base_kiroi))))) ->> 'motivo'),
  'conflicto',
  'eliminar con base_seq viejo se rechaza'
);
select is(
  (select eliminado_en is null from public.mascota where id = pg_temp.fx('501')),
  true,
  'el conflicto no elimina la mascota'
);

-- 19-22. Eliminar Kiroi: soft delete y limpieza del insumo
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000a101');
do $$
declare
  v_seq bigint;
begin
  select seq into v_seq from public.mascota where id = pg_temp.fx('501');
  perform set_config('prueba.delete', public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9008'), 'mascota_eliminar',
    jsonb_build_array(pg_temp.fila_eliminar(
      pg_temp.fx('501'), v_seq))))::text, true);
end;
$$;

select is(
  (current_setting('prueba.delete')::jsonb ->> 'estado'),
  'aplicado',
  'eliminar con la versión vigente se aplica'
);
select is(
  (select activa::text || ':' || (eliminado_en is not null)::text
     from public.mascota where id = pg_temp.fx('501')),
  'false:true',
  'la mascota queda inactiva y con tombstone'
);
select is(
  (select mascota_ids from public.item_despensa where id = pg_temp.fx('601')),
  array[pg_temp.fx('503')]::uuid[],
  'el insumo conserva solo a la otra mascota'
);
select is(
  (select mascota_id from public.item_despensa where id = pg_temp.fx('601')),
  pg_temp.fx('503'),
  'el insumo vuelve a tener una mascota única'
);

-- 23. Reintento exacto del mismo lote
select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9008'), 'mascota_eliminar',
    jsonb_build_array(pg_temp.fila_eliminar(
      pg_temp.fx('501'), (select base from pg_temp.base_kiroi))))) ->> 'estado'),
  'aplicado',
  'el reintento del mismo lote devuelve el recibo aplicado'
);

-- 24. Eliminar Negra deja el insumo compartido
do $$
declare
  v_seq bigint;
begin
  select seq into v_seq from public.mascota where id = pg_temp.fx('503');
  perform public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar')::uuid, pg_temp.fx('9009'), 'mascota_eliminar',
    jsonb_build_array(pg_temp.fila_eliminar(
      pg_temp.fx('503'), v_seq))));
end;
$$;

select is(
  (select coalesce(mascota_ids, '{}'::uuid[]) || case when mascota_id is null then '{}'::uuid[] else array[mascota_id] end
     from public.item_despensa where id = pg_temp.fx('601')),
  '{}'::uuid[],
  'sin mascotas dueñas el insumo queda compartido'
);

-- 25. Otro hogar no puede eliminar una mascota ajena
select pg_temp.como('eeeeeeee-eeee-4eee-8eee-00000000c103');
do $$
declare
  v_alta jsonb;
begin
  v_alta := public.crear_hogar('Casa Otra', 'Caro');
  perform set_config('prueba.hogar_otro', v_alta ->> 'hogar_id', true);
end;
$$;
select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    current_setting('prueba.hogar_otro')::uuid, pg_temp.fx('9010'), 'mascota_eliminar',
    jsonb_build_array(pg_temp.fila_eliminar(
      pg_temp.fx('501'), 1)))) ->> 'motivo'),
  'conflicto',
  'eliminar una mascota de otro hogar no la encuentra'
);

rollback;
