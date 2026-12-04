-- Marca elegida: quién puede guardarla, qué claves se aceptan y qué no cambia.
-- Actores: Ana (admin hogar A), Beto (miembro hogar A), Caro (admin hogar B).
begin;
set search_path = public, extensions;
select plan(15);

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

insert into auth.users (id, email) values
  ('abababab-abab-4bab-8bab-00000000a101', 'ana@marca.test'),
  ('abababab-abab-4bab-8bab-00000000b102', 'beto@marca.test'),
  ('abababab-abab-4bab-8bab-00000000c103', 'caro@marca.test');

select pg_temp.como('abababab-abab-4bab-8bab-00000000a101');
select set_config('marca.hogar', public.crear_hogar('Casa Marca', 'Ana') ->> 'hogar_id', true);
select set_config('marca.comercio',
  public.crear_comercio_frecuente('Tienda de abajo') ->> 'id', true);
select set_config('marca.medio',
  public.crear_medio_de_pago('Ahorros de Ana', 'cuenta', 'miembro') ->> 'id', true);

reset role;
insert into public.miembro (id, hogar_id, usuario_id, nombre, rol, actualizado_por)
select 'abababab-abab-4bab-8bab-00000000b202', m.hogar_id,
       'abababab-abab-4bab-8bab-00000000b102', 'Beto', 'miembro', m.id
  from public.miembro m
 where m.usuario_id = 'abababab-abab-4bab-8bab-00000000a101';

select pg_temp.como('abababab-abab-4bab-8bab-00000000a101');
select is((select marca from public.comercio_frecuente
  where id = current_setting('marca.comercio')::uuid), null, 'un comercio nuevo no tiene marca elegida');
select is(public.elegir_marca_comercio(current_setting('marca.comercio')::uuid, 'd1') ->> 'marca',
  'd1', 'guarda la marca de un comercio');
select public.editar_comercio_frecuente(current_setting('marca.comercio')::uuid, 'Tienda nueva');
select is((select marca from public.comercio_frecuente
  where id = current_setting('marca.comercio')::uuid), 'd1', 'editar el nombre conserva la marca');
select is(public.elegir_marca_comercio(current_setting('marca.comercio')::uuid, 'sin-logo') ->> 'marca',
  'sin-logo', 'acepta no mostrar ningún logo');
select lives_ok($$select public.elegir_marca_comercio(current_setting('marca.comercio')::uuid, null)$$,
  'vuelve a la marca automática');
select is((select marca from public.comercio_frecuente
  where id = current_setting('marca.comercio')::uuid), null, 'la marca automática se guarda como nulo');
select throws_ok($$select public.elegir_marca_comercio(current_setting('marca.comercio')::uuid, '../D1')$$,
  '22023', null, 'rechaza una clave con forma inválida');
select throws_ok($$select public.elegir_marca_medio(current_setting('marca.medio')::uuid, repeat('a', 41))$$,
  '22023', null, 'rechaza una clave demasiado larga');
select is(public.elegir_marca_medio(current_setting('marca.medio')::uuid, 'nequi') ->> 'marca',
  'nequi', 'guarda la marca de un medio');

select pg_temp.como('abababab-abab-4bab-8bab-00000000b102');
select lives_ok($$select public.elegir_marca_comercio(current_setting('marca.comercio')::uuid, 'ara')$$,
  'cualquier miembro puede elegir la marca de un comercio del hogar');
select throws_ok($$select public.elegir_marca_medio(current_setting('marca.medio')::uuid, 'nu')$$,
  '42501', null, 'un miembro no cambia el medio de otro');

select pg_temp.como('abababab-abab-4bab-8bab-00000000c103');
select public.crear_hogar('Casa Caro', 'Caro');
select throws_ok($$select public.elegir_marca_comercio(current_setting('marca.comercio')::uuid, 'd1')$$,
  '22023', null, 'otro hogar no encuentra el comercio');
select throws_ok($$select public.elegir_marca_medio(current_setting('marca.medio')::uuid, 'nu')$$,
  '22023', null, 'otro hogar no encuentra el medio');

reset role;
select is((select marca from public.medio_de_pago
  where id = current_setting('marca.medio')::uuid), 'nequi', 'los intentos rechazados no cambian nada');
set local role anon;
select throws_ok($$select public.elegir_marca_comercio(current_setting('marca.comercio')::uuid, 'd1')$$,
  '42501', null, 'sin sesión no se puede elegir');
reset role;

select * from finish();
rollback;
