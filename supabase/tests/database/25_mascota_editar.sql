-- Edición de mascotas (S13): tipo de lote `mascota_editar` en
-- `sync_push_mascotas` con filas {id, nombre, especie, color, base_seq}. La
-- edición toma el lock del carril del hogar antes de validar y exige que la
-- mascota exista viva en el hogar con el `seq` observado: si cambió, el lote
-- completo se rechaza con `conflicto` y no escribe nada. Los CHECK de la tabla
-- siguen validando nombre, especie y color. Todo se observa por la interfaz
-- pública (resultado jsonb, filas y columnas persistidas, recibo en
-- `lote_aplicado`); termina en rollback.
-- Actores: Ana (admin hogar A), Beto (miembro A), Caro (admin hogar B).
-- Fixtures (prefijo dd): hogar A ...000000000001 · hogar B ...000000000002 ·
-- Ana ...000000000101 · Beto ...000000000102 · Caro ...000000000103 ·
-- mascotas ...000000000501..000000000503 · auth: ...00000a101/b102/c103
begin;
set search_path = public, extensions;
select plan(27);

create function pg_temp.fx(p_sufijo text) returns uuid language sql immutable as $$
  select ('dddddddd-dddd-4ddd-8ddd-' || lpad(p_sufijo, 12, '0'))::uuid;
$$;

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

-- Un lote de mascotas (alta o edición) del hogar indicado.
create function pg_temp.lote_mascotas(p_hogar uuid, p_lote uuid, p_tipo text, p_filas jsonb)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1, 'tipo', p_tipo,
    'filas', jsonb_build_object('mascota', p_filas));
$$;

-- Una fila de edición con la versión observada de la mascota.
create function pg_temp.fila_editar(
  p_id uuid, p_nombre text, p_especie text, p_color text, p_base bigint)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', p_id, 'nombre', p_nombre, 'especie', p_especie,
    'color', p_color, 'base_seq', p_base);
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('dddddddd-dddd-4ddd-8ddd-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@mascota-editar.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('dddddddd-dddd-4ddd-8ddd-00000000b102', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'beto@mascota-editar.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('dddddddd-dddd-4ddd-8ddd-00000000c103', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'caro@mascota-editar.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

insert into public.hogar (id, nombre, actualizado_por, creado_en, actualizado_en) values
  (pg_temp.fx('1'), 'Hogar A', pg_temp.fx('101'), now(), now()),
  (pg_temp.fx('2'), 'Hogar B', pg_temp.fx('103'), now(), now());

insert into public.miembro (id, hogar_id, nombre, usuario_id, rol, activo, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('101'), pg_temp.fx('1'), 'Ana', 'dddddddd-dddd-4ddd-8ddd-00000000a101', 'admin', true, now(), now(), pg_temp.fx('101')),
  (pg_temp.fx('102'), pg_temp.fx('1'), 'Beto', 'dddddddd-dddd-4ddd-8ddd-00000000b102', 'miembro', true, now(), now(), pg_temp.fx('102')),
  (pg_temp.fx('103'), pg_temp.fx('2'), 'Caro', 'dddddddd-dddd-4ddd-8ddd-00000000c103', 'admin', true, now(), now(), pg_temp.fx('103'));

insert into public.personal_seq (hogar_id, miembro_id, ultimo_seq) values
  (pg_temp.fx('1'), pg_temp.fx('101'), 0),
  (pg_temp.fx('1'), pg_temp.fx('102'), 0),
  (pg_temp.fx('2'), pg_temp.fx('103'), 0);

-- Mascotas de referencia: el `seq` lo asigna el trigger del carril del hogar.
insert into public.mascota (id, hogar_id, nombre, especie, color, activa, actualizado_por) values
  (pg_temp.fx('501'), pg_temp.fx('1'), 'Luna', 'perro', 'blanco', true, pg_temp.fx('101')),
  (pg_temp.fx('502'), pg_temp.fx('1'), 'Milo', 'gato', null, true, pg_temp.fx('101')),
  (pg_temp.fx('503'), pg_temp.fx('2'), 'Nala', 'gato', 'gris', true, pg_temp.fx('103'));

select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000a101');

-- Las tablas temporales se crean ya con el rol del miembro: las crea y las lee
-- el mismo rol, sin GRANT (creadas por el superusuario darían "permission denied").
create temp table pg_temp.base_milo as
  select seq as base from public.mascota where id = pg_temp.fx('502');

-- 1-7. Edición: campos, seq, actor, resultado y recibo
create temp table pg_temp.base_luna as
  select seq as base from public.mascota where id = pg_temp.fx('501');
create temp table pg_temp.r_editar as
  select public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9201'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('501'), 'Luna María', 'gato', 'gris',
      (select base from pg_temp.base_luna))))) as r;
create temp table pg_temp.sello_luna as
  select seq from public.mascota where id = pg_temp.fx('501');

select is((select r ->> 'estado' from pg_temp.r_editar), 'aplicado',
          'la edición con base_seq vigente se aplica');
select is(
  (select nombre || ':' || especie || ':' || color from public.mascota where id = pg_temp.fx('501')),
  'Luna María:gato:gris',
  'la edición guarda nombre, especie y color');
select ok(
  (select seq from pg_temp.sello_luna) > (select base from pg_temp.base_luna),
  'la edición avanza el seq de la mascota');
select is((select actualizado_por from public.mascota where id = pg_temp.fx('501')), pg_temp.fx('101'),
          'la edición registra al actor');
select is(
  (select r -> 'filas' from pg_temp.r_editar),
  jsonb_build_array(jsonb_build_object(
    'tabla', 'mascota', 'id', pg_temp.fx('501'),
    'seq', (select seq from pg_temp.sello_luna))),
  'el resultado incluye la fila mascota con su seq nuevo');
reset role;
select is(
  (select la.rpc from public.lote_aplicado la where la.lote_id = pg_temp.fx('9201')),
  'sync_push_mascotas',
  'el recibo de la edición queda con rpc sync_push_mascotas');
select is(
  (select la.resultado from public.lote_aplicado la where la.lote_id = pg_temp.fx('9201')),
  (select r from pg_temp.r_editar),
  'el recibo guardado es el resultado devuelto');
select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000a101');

-- 8-9. Reintento del mismo lote: recibo guardado, sin reaplicar
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9201'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('501'), 'Luna María', 'gato', 'gris',
      (select base from pg_temp.base_luna))))),
  (select r from pg_temp.r_editar),
  'el reintento de la edición devuelve el recibo guardado');
select is(
  (select seq from public.mascota where id = pg_temp.fx('501')),
  (select seq from pg_temp.sello_luna),
  'el reintento no vuelve a avanzar el seq');

-- 10-12. base_seq vencido: conflicto, sin cambios y sin recibo
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9202'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('502'), 'Milo Falso', 'perro', 'negro',
      (select base - 1 from pg_temp.base_milo))))),
  '{"estado":"rechazado","motivo":"conflicto","detalle":"la mascota cambió en el servidor"}'::jsonb,
  'un base_seq vencido responde conflicto');
select is(
  (select nombre || ':' || especie || ':' || coalesce(color, 'sin') || ':' || seq::text
     from public.mascota where id = pg_temp.fx('502')),
  'Milo:gato:sin:' || (select base::text from pg_temp.base_milo),
  'el conflicto no cambia la mascota ni su seq');
reset role;
select is(
  (select count(*) from public.lote_aplicado where lote_id = pg_temp.fx('9202')),
  0::bigint,
  'el lote en conflicto no guarda recibo');

-- 13-14. base_seq nulo o ausente: invalido antes de tocar filas
select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000a101');
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9203'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(pg_temp.fx('502'), 'Milo', 'gato', null, null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"la edición de mascota exige base_seq"}'::jsonb,
  'una edición con base_seq nulo se rechaza');
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9204'), 'mascota_editar',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('502'), 'nombre', 'Milo', 'especie', 'gato', 'color', null)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"la edición de mascota exige base_seq"}'::jsonb,
  'una edición sin la llave base_seq se rechaza');

-- 15-16. Fila incompleta: invalido
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9205'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('502'), null, 'gato', 'negro',
      (select seq from public.mascota where id = pg_temp.fx('502')))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"la edición de mascota exige id, nombre y especie"}'::jsonb,
  'una edición sin nombre se rechaza');
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9206'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      null, 'Milo', 'gato', 'negro',
      (select seq from public.mascota where id = pg_temp.fx('502')))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"la edición de mascota exige id, nombre y especie"}'::jsonb,
  'una edición sin id se rechaza');

-- 17-18. Color desconocido: lo rechaza el CHECK y la fila queda intacta
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9207'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('502'), 'Milo', 'gato', 'fucsia',
      (select seq from public.mascota where id = pg_temp.fx('502')))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"mascota_color_check"}'::jsonb,
  'un color desconocido en la edición se rechaza con el CHECK');
select is(
  (select nombre || ':' || coalesce(color, 'sin') || ':' || seq::text from public.mascota where id = pg_temp.fx('502')),
  'Milo:sin:' || (select base::text from pg_temp.base_milo),
  'el rechazo por color deja la fila intacta');

-- 19-20. Especie desconocida: la rechaza el CHECK
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9208'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('502'), 'Milo', 'conejo', 'negro',
      (select seq from public.mascota where id = pg_temp.fx('502')))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"mascota_especie_check"}'::jsonb,
  'una especie desconocida en la edición se rechaza con el CHECK');
select is((select especie from public.mascota where id = pg_temp.fx('502')), 'gato',
          'el rechazo por especie deja la fila intacta');

-- 21-22. Nombre en blanco: lo rechaza el CHECK (private.nombre_visible)
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9209'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('502'), '   ', 'gato', 'negro',
      (select seq from public.mascota where id = pg_temp.fx('502')))))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"mascota_nombre_check"}'::jsonb,
  'un nombre en blanco en la edición se rechaza con el CHECK');
select is((select nombre from public.mascota where id = pg_temp.fx('502')), 'Milo',
          'el rechazo por nombre deja la fila intacta');

-- 23. Color nulo: la edición quita el color
select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9210'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('501'), 'Luna María', 'gato', null,
      (select seq from public.mascota where id = pg_temp.fx('501')))))) ->> 'estado'),
  'aplicado',
  'una edición con color nulo se aplica');

-- 24. Mascota de otro hogar: conflicto, como una fila que no existe
select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9211'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('503'), 'Nala', 'gato', 'negro', 1)))) ->> 'motivo'),
  'conflicto',
  'una mascota de otro hogar responde conflicto');

-- 25. Mascota eliminada: conflicto
reset role;
update public.mascota set eliminado_en = now() where id = pg_temp.fx('502');
select pg_temp.como('dddddddd-dddd-4ddd-8ddd-00000000a101');
select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9212'), 'mascota_editar',
    jsonb_build_array(pg_temp.fila_editar(
      pg_temp.fx('502'), 'Milo', 'gato', 'negro',
      (select seq from public.mascota where id = pg_temp.fx('502')))))) ->> 'motivo'),
  'conflicto',
  'una mascota eliminada responde conflicto');

-- 26-27. Regresión: el alta sigue exigiendo base_seq nulo
select is(
  public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9213'), 'mascota',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('504'), 'nombre', 'Toby', 'especie', 'perro',
      'fecha_nacimiento', null, 'color', null, 'activa', true, 'base_seq', 1)))),
  '{"estado":"rechazado","motivo":"invalido","detalle":"solo altas: base_seq debe ser nulo"}'::jsonb,
  'el alta con base_seq sigue rechazándose');
select is(
  (public.sync_push_mascotas(pg_temp.lote_mascotas(
    pg_temp.fx('1'), pg_temp.fx('9214'), 'mascota',
    jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('504'), 'nombre', 'Toby', 'especie', 'perro',
      'fecha_nacimiento', null, 'color', 'negro', 'activa', true)))) ->> 'estado'),
  'aplicado',
  'el alta sin base_seq sigue aplicándose');

select * from finish();
rollback;
