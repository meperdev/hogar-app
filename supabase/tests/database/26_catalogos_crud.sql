-- Catálogos de la casa: CRUD de categorías (crear, editar, eliminar,
-- reactivar, nombre reutilizable) y eliminación de comercios frecuentes
-- (activos y archivados). Todo se observa por la interfaz pública y termina
-- en rollback.
-- Actores: Ana (admin hogar A), Beto (sin hogar), Caro (admin hogar B).
begin;
set search_path = public, extensions;
select plan(20);

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('dddddddd-dddd-4ddd-8ddd-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@catalogos.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('dddddddd-dddd-4ddd-8ddd-00000000b102', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'beto@catalogos.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('dddddddd-dddd-4ddd-8ddd-00000000c103', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'caro@catalogos.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

-- 1-2. Puertas de entrada
set local role anon;
select throws_ok(
  $$ select public.crear_categoria('Ferretería', 'hogar') $$,
  '42501', null,
  'anon no puede crear categorías'
);
reset role;

select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000b102');
select throws_ok(
  $$ select public.crear_categoria('Ferretería', 'hogar') $$,
  '42501', null,
  'un usuario sin hogar no puede crear categorías'
);

-- 3-5. Hogar de Ana: semilla + alta con orden y validaciones
select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000a101');

do $$
declare
  v_alta jsonb;
  v_nueva jsonb;
  v_cat_hogar uuid;
begin
  v_alta := public.crear_hogar('Casa Catálogos', 'Ana');
  perform set_config('prueba.hogar_id', v_alta ->> 'hogar_id', true);

  v_nueva := public.crear_categoria('  Ferretería  ', 'hogar');
  perform set_config('prueba.cat_ferreteria', v_nueva ->> 'id', true);

  select id into v_cat_hogar from public.categoria
   where hogar_id = current_setting('prueba.hogar_id')::uuid and nombre = 'Hogar' limit 1;
  perform set_config('prueba.cat_hogar', v_cat_hogar::text, true);
end;
$$;

select is(
  (select count(*)::int from public.categoria where hogar_id = current_setting('prueba.hogar_id')::uuid),
  10,
  'crear_hogar siembra 9 categorías y crear_categoria agrega la décima'
);
select is(
  (select orden from public.categoria where id = current_setting('prueba.cat_ferreteria')::uuid),
  10,
  'crear_categoria asigna el siguiente orden'
);
select is(
  (select nombre from public.categoria where id = current_setting('prueba.cat_ferreteria')::uuid),
  'Ferretería',
  'crear_categoria recorta espacios del nombre'
);

select throws_ok(
  $$ select public.crear_categoria('ferretería', 'otros') $$,
  '23505', null,
  'rechaza duplicado activo sin distinguir mayúsculas'
);
select throws_ok(
  $$ select public.crear_categoria('Jardín', 'desconocido') $$,
  '22023', null,
  'rechaza un icono fuera del catálogo'
);

-- 6-7. Editar nombre e icono
select is(
  (public.editar_categoria(
    current_setting('prueba.cat_ferreteria')::uuid,
    'Ferretería y pintura',
    'servicios'
  ) ->> 'nombre'),
  'Ferretería y pintura',
  'editar_categoria actualiza nombre e icono'
);
select is(
  (select icono from public.categoria where id = current_setting('prueba.cat_ferreteria')::uuid),
  'servicios',
  'editar_categoria persiste el icono'
);

-- 8-11. Eliminar = desactivar sin perder la fila, y el nombre queda libre
select is(
  (public.eliminar_categoria(current_setting('prueba.cat_ferreteria')::uuid) ->> 'activo')::boolean,
  false,
  'eliminar_categoria desactiva la categoría'
);
select is(
  (select count(*)::int from public.categoria where id = current_setting('prueba.cat_ferreteria')::uuid),
  1,
  'la fila sigue existiendo para el histórico'
);
select lives_ok(
  $$ select public.crear_categoria('Ferretería y pintura', 'hogar') $$,
  'el nombre de una categoría eliminada se puede volver a usar'
);
select throws_ok(
  $$ select public.reactivar_categoria(current_setting('prueba.cat_ferreteria')::uuid) $$,
  '23505', null,
  'no reactiva si ya existe otra categoría activa con el mismo nombre'
);

-- 12. Al eliminar la nueva, la vieja se puede reactivar
do $$
declare
  v_nueva uuid;
begin
  select id into v_nueva from public.categoria
   where hogar_id = current_setting('prueba.hogar_id')::uuid
     and nombre = 'Ferretería y pintura'
     and activa
   limit 1;
  perform public.eliminar_categoria(v_nueva);
end;
$$;
select is(
  (public.reactivar_categoria(current_setting('prueba.cat_ferreteria')::uuid) ->> 'activo')::boolean,
  true,
  'reactivar_categoria vuelve a activar la categoría'
);

-- 13. No se puede dejar el hogar sin categorías activas
reset role;
update public.categoria
   set activa = false
 where hogar_id = current_setting('prueba.hogar_id')::uuid
   and id <> current_setting('prueba.cat_hogar')::uuid;
select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000a101');
select throws_ok(
  $$ select public.eliminar_categoria(current_setting('prueba.cat_hogar')::uuid) $$,
  '22023', null,
  'no elimina la última categoría activa del hogar'
);

-- 14-17. Comercios: borrar activo, borrar archivado y reutilizar el nombre
do $$
declare
  v_comercio jsonb;
  v_archivado jsonb;
begin
  v_comercio := public.crear_comercio_frecuente('Maspormenos', current_setting('prueba.cat_hogar')::uuid);
  perform set_config('prueba.comercio', v_comercio ->> 'id', true);

  v_archivado := public.crear_comercio_frecuente('Hiperconcentrados', current_setting('prueba.cat_hogar')::uuid);
  perform set_config('prueba.comercio_archivado', v_archivado ->> 'id', true);
  perform public.archivar_comercio_frecuente((v_archivado ->> 'id')::uuid, false);
end;
$$;

select is(
  (public.eliminar_comercio_frecuente(current_setting('prueba.comercio')::uuid) ->> 'id'),
  current_setting('prueba.comercio'),
  'eliminar_comercio_frecuente borra un comercio activo'
);
select is(
  (select eliminado_en is not null from public.comercio_frecuente
    where id = current_setting('prueba.comercio')::uuid),
  true,
  'el comercio eliminado conserva la fila con tombstone'
);
select lives_ok(
  $$ select public.crear_comercio_frecuente('Maspormenos', null) $$,
  'el nombre de un comercio eliminado se puede volver a usar'
);
select lives_ok(
  $$ select public.eliminar_comercio_frecuente(current_setting('prueba.comercio_archivado')::uuid) $$,
  'también se puede eliminar un comercio que estaba archivado'
);

-- 18. Un comercio de otro hogar no se puede eliminar
reset role;
select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000c103');
do $$
begin
  perform public.crear_hogar('Casa Otra', 'Caro');
end;
$$;
select throws_ok(
  $$ select public.eliminar_comercio_frecuente(current_setting('prueba.comercio')::uuid) $$,
  '22023', null,
  'no elimina un comercio de otro hogar'
);

rollback;
