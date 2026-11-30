begin;
set search_path = public, extensions;
select plan(10);

insert into auth.users (id, email) values
  ('ffffffff-ffff-4fff-8fff-00000000a101', 'ana@ajustes.test');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ffffffff-ffff-4fff-8fff-00000000a101"}', true);
select public.crear_hogar('Casa Ajustes', 'Ana');

select set_config('ajustes.categoria',
  (public.crear_categoria('Educación', 'otros')->>'id'), true);
select lives_ok($$
  select public.reordenar_categorias(array(
    select id from public.categoria where activa order by orden desc
  ))
$$, 'reorders the complete active catalog');
select is((select orden from public.categoria where id = current_setting('ajustes.categoria')::uuid),
  1, 'persists the new order');
select throws_ok($$
  select public.reordenar_categorias(array[current_setting('ajustes.categoria')::uuid])
$$, '22023', null, 'rejects a stale partial catalog');
select lives_ok($$select public.retirar_categoria(current_setting('ajustes.categoria')::uuid)$$,
  'removes the category from management');
select ok((select retirada_del_catalogo and not activa and eliminado_en is null
  from public.categoria where id = current_setting('ajustes.categoria')::uuid),
  'the category still exists for historical readers');
select throws_ok($$select public.reactivar_categoria(current_setting('ajustes.categoria')::uuid)$$,
  '23514', null, 'a removed category cannot be reactivated');

select set_config('ajustes.debito',
  (public.crear_medio_debito('Débito Ana', 'miembro', null)->>'id'), true);
select ok((select tipo = 'cuenta' and es_debito from public.medio_de_pago
  where id = current_setting('ajustes.debito')::uuid),
  'debit uses the existing cash account ledger');
select lives_ok($$
  select public.editar_medio_modalidad(current_setting('ajustes.debito')::uuid,
    'Cuenta Ana', 'miembro', null, false)
$$, 'a debit can be changed back to a cash account label');
select lives_ok($$select public.retirar_medio_de_pago(current_setting('ajustes.debito')::uuid)$$,
  'removes the payment method from management');
select ok((select retirado_del_catalogo and not activo and not es_debito and eliminado_en is null
  from public.medio_de_pago where id = current_setting('ajustes.debito')::uuid),
  'the payment method is inactive, but remains available to historical readers');
select * from finish();
rollback;
