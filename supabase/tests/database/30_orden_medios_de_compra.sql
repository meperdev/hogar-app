-- Un solo orden para medios y obligaciones (`reordenar_medios_de_compra`). Rollback al final.
begin;
set search_path = public, extensions;
select plan(12);

create function pg_temp.como(p_usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_usuario)::text, true);
end;
$$;

create function pg_temp.alta_tarjeta(p_id uuid, p_nombre text, p_ambito text, p_owner uuid)
returns void language plpgsql as $$
declare
  v_res jsonb;
begin
  v_res := public.sync_push_obligaciones(jsonb_build_object(
    'lote_id', gen_random_uuid(),
    'hogar_id', current_setting('prueba.hogar_id')::uuid,
    'schema_version', 1,
    'tipo', 'pasivo',
    'filas', jsonb_build_object(
      'pasivo', jsonb_build_array(jsonb_build_object(
        'id', p_id, 'tipo', 'tarjeta', 'nombre', p_nombre, 'ambito', p_ambito,
        'owner_tipo', case when p_owner is null then 'hogar' else 'miembro' end,
        'owner_miembro_id', p_owner, 'tasa_tipo', null, 'tasa_ppm', null)),
      'tarjeta', jsonb_build_array(jsonb_build_object(
        'pasivo_id', p_id, 'dia_corte', 15, 'dia_pago', 25)),
      'plan_de_cuotas', '[]'::jsonb
    )));
  if v_res ->> 'estado' is distinct from 'aplicado' then
    raise exception 'alta de % falló: %', p_nombre, v_res;
  end if;
end;
$$;

insert into auth.users (id, email) values
  ('30303030-3030-4030-8030-00000000a101', 'ana@compra-orden.test'),
  ('30303030-3030-4030-8030-00000000b102', 'sin-hogar@compra-orden.test'),
  ('30303030-3030-4030-8030-00000000c103', 'beto@compra-orden.test');

set local role anon;
select throws_ok(
  $$ select public.reordenar_medios_de_compra(array[gen_random_uuid()]) $$,
  '42501', null, 'anon no puede ordenar');
reset role;

select pg_temp.como('30303030-3030-4030-8030-00000000b102');
select throws_ok(
  $$ select public.reordenar_medios_de_compra(array[gen_random_uuid()]) $$,
  '42501', null, 'un usuario sin hogar no puede ordenar');

select pg_temp.como('30303030-3030-4030-8030-00000000a101');
do $$
declare
  v_alta jsonb;
begin
  v_alta := public.crear_hogar('Casa Compra', 'Ana');
  perform set_config('prueba.hogar_id', v_alta ->> 'hogar_id', true);
  perform set_config('prueba.ana', (select id::text from public.miembro
    where usuario_id = '30303030-3030-4030-8030-00000000a101'), true);
  perform set_config('prueba.beto', gen_random_uuid()::text, true);
  perform set_config('prueba.efectivo', (select id::text from public.medio_de_pago
    where hogar_id = (v_alta ->> 'hogar_id')::uuid and nombre = 'Efectivo (Ana)'), true);
end;
$$;

reset role;
insert into public.miembro (id, hogar_id, usuario_id, nombre, rol, activo, actualizado_por) values
  (current_setting('prueba.beto')::uuid, current_setting('prueba.hogar_id')::uuid,
   '30303030-3030-4030-8030-00000000c103', 'Beto', 'miembro', true,
   current_setting('prueba.ana')::uuid);

select pg_temp.como('30303030-3030-4030-8030-00000000a101');
select pg_temp.alta_tarjeta('30303030-3030-4030-8030-000000000001', 'Visa', 'hogar',
  current_setting('prueba.ana')::uuid);
select pg_temp.alta_tarjeta('30303030-3030-4030-8030-000000000002', 'Visa personal', 'personal',
  current_setting('prueba.ana')::uuid);

select ok((select bool_and(orden is null) from public.pasivo
  where hogar_id = current_setting('prueba.hogar_id')::uuid),
  'una obligación nueva nace sin posición');
select lives_ok($$ select public.reordenar_medios_de_compra(array[
  '30303030-3030-4030-8030-000000000001'::uuid,
  current_setting('prueba.efectivo')::uuid,
  '30303030-3030-4030-8030-000000000002'::uuid]) $$,
  'ordena una lista mezclada');
select is((select orden from public.pasivo where id = '30303030-3030-4030-8030-000000000001'), 0,
  'guarda la posición de la tarjeta');
select is((select orden::integer from public.medio_de_pago
  where id = current_setting('prueba.efectivo')::uuid), 1, 'guarda la posición del medio');
select is((select orden from public.pasivo where id = '30303030-3030-4030-8030-000000000002'), 2,
  'guarda la posición de la tarjeta personal propia');

select set_config('prueba.seq', (select seq::text from public.pasivo
  where id = '30303030-3030-4030-8030-000000000001'), true);
select public.reordenar_medios_de_compra(array[
  '30303030-3030-4030-8030-000000000001'::uuid,
  current_setting('prueba.efectivo')::uuid]);
select is((select seq::text from public.pasivo where id = '30303030-3030-4030-8030-000000000001'),
  current_setting('prueba.seq'), 'repetir el mismo orden no mueve la versión');

select throws_ok($$ select public.reordenar_medios_de_compra(array[]::uuid[]) $$,
  '22023', null, 'rechaza una lista vacía');
select throws_ok($$ select public.reordenar_medios_de_compra(array[
  current_setting('prueba.efectivo')::uuid, current_setting('prueba.efectivo')::uuid]) $$,
  '22023', null, 'rechaza repetidos');

select pg_temp.como('30303030-3030-4030-8030-00000000c103');
select throws_ok($$ select public.reordenar_medios_de_compra(array[
  '30303030-3030-4030-8030-000000000002'::uuid]) $$,
  '22023', null, 'otro miembro no puede ordenar una tarjeta personal ajena');
select lives_ok($$ select public.reordenar_medios_de_compra(array[
  '30303030-3030-4030-8030-000000000001'::uuid]) $$,
  'otro miembro sí puede ordenar la tarjeta del hogar');

select * from finish();
rollback;
