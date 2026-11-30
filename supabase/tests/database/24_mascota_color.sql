-- Color opcional de mascota (S7): columna `mascota.color`, CHECK contra los 12
-- ids compartidos con el cliente, alta por `sync_push_mascotas` con color,
-- sin la clave (queda nula) y con un id desconocido (rechazo). Todo se observa
-- por la interfaz pública (columnas, filas persistidas y resultado jsonb);
-- termina en rollback.
begin;
set search_path = public, extensions;
select plan(7);

create function pg_temp.fx(p_sufijo text) returns uuid language sql immutable as $$
  select ('cccccccc-cccc-4ccc-8ccc-' || lpad(p_sufijo, 12, '0'))::uuid;
$$;

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at) values
  ('cccccccc-cccc-4ccc-8ccc-00000000a101', '00000000-0000-0000-0000-000000000000', 'authenticated',
   'authenticated', 'ana@mascota-color.test', 'x', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

insert into public.hogar (id, nombre, actualizado_por, creado_en, actualizado_en) values
  (pg_temp.fx('1'), 'Hogar Color', pg_temp.fx('101'), now(), now());

insert into public.miembro (id, hogar_id, nombre, usuario_id, rol, activo, creado_en, actualizado_en, actualizado_por) values
  (pg_temp.fx('101'), pg_temp.fx('1'), 'Ana', 'cccccccc-cccc-4ccc-8ccc-00000000a101', 'admin', true, now(), now(), pg_temp.fx('101'));

insert into public.personal_seq (hogar_id, miembro_id, ultimo_seq) values
  (pg_temp.fx('1'), pg_temp.fx('101'), 0);

select pg_temp.como('cccccccc-cccc-4ccc-8ccc-00000000a101');

-- 1. La columna existe.
select has_column('public', 'mascota', 'color', 'mascota tiene color');

-- 2-3. Alta con color válido: se aplica y se persiste.
select is(
  (public.sync_push_mascotas(jsonb_build_object(
    'lote_id', pg_temp.fx('9001'),
    'hogar_id', pg_temp.fx('1'),
    'schema_version', 1,
    'tipo', 'mascota',
    'filas', jsonb_build_object('mascota', jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('501'), 'nombre', 'Nala', 'especie', 'gato',
      'fecha_nacimiento', null, 'color', 'negro', 'activa', true
    )))
  ))) ->> 'estado',
  'aplicado',
  'alta con color aplicada'
);

select is(
  (select color from public.mascota where id = pg_temp.fx('501')),
  'negro',
  'el color se persiste'
);

-- 4-5. Alta sin la clave `color`: queda nula, como una fila anterior.
select is(
  (public.sync_push_mascotas(jsonb_build_object(
    'lote_id', pg_temp.fx('9002'),
    'hogar_id', pg_temp.fx('1'),
    'schema_version', 1,
    'tipo', 'mascota',
    'filas', jsonb_build_object('mascota', jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('502'), 'nombre', 'Toby', 'especie', 'perro',
      'fecha_nacimiento', null, 'activa', true
    )))
  ))) ->> 'estado',
  'aplicado',
  'alta sin color aplicada'
);

select is(
  (select color from public.mascota where id = pg_temp.fx('502')),
  null::text,
  'sin color queda nulo'
);

-- 6-7. Un id desconocido choca con el CHECK y no deja fila escrita.
select is(
  (public.sync_push_mascotas(jsonb_build_object(
    'lote_id', pg_temp.fx('9003'),
    'hogar_id', pg_temp.fx('1'),
    'schema_version', 1,
    'tipo', 'mascota',
    'filas', jsonb_build_object('mascota', jsonb_build_array(jsonb_build_object(
      'id', pg_temp.fx('503'), 'nombre', 'Fucsia', 'especie', 'gato',
      'fecha_nacimiento', null, 'color', 'fucsia', 'activa', true
    )))
  ))) ->> 'estado',
  'rechazado',
  'color desconocido rechazado'
);

select is(
  (select count(*) from public.mascota where id = pg_temp.fx('503')),
  0::bigint,
  'el rechazo no escribe la mascota'
);

select * from finish();
rollback;
