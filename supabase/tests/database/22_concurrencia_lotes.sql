-- Concurrencia real entre sesiones (S10, S11): dos conexiones `dblink` al mismo
-- servidor ejecutan intercalados que una sola sesión no puede mostrar.
--   (a) dos RPC distintas con el mismo `lote_id` se serializan en el lock
--       asesor compartido de `lote_aplicado`; la segunda espera el commit de la
--       primera y responde `duplicado / lote_id usado por otra operación` sin
--       aplicar nada.
--   (b) el alta de `sync_push_lista` que referencia un insumo desactivado sin
--       commitear espera el carril del hogar (`hogar_seq`) y, al ver el commit,
--       se rechaza con `invalido / insumo de despensa inexistente`.
--
-- Los fixtures se crean y se borran por `dblink` —sesiones aparte, por eso
-- sobreviven al rollback del test— con un hogar propio (prefijo dd) que no
-- comparte ids con otros archivos. El archivo es idempotente: limpia restos de
-- una corrida anterior antes de sembrar. Las esperas son acotadas (sondeo de
-- `pg_stat_activity` hasta 5 s) para no colgar CI.
--
-- Fixtures: hogar ...000000000001 · Ana ...000000000101 · Mercado ...000000000201
-- · Efectivo Ana ...000000000301 · Arroz ...000000000401 · auth: ...00000a101.
begin;
set search_path = public, extensions;

create extension if not exists dblink with schema extensions;

select plan(14);

create function pg_temp.fx(p_sufijo text) returns uuid language sql immutable as $$
  select ('dddddddd-dddd-4ddd-8ddd-' || lpad(p_sufijo, 12, '0'))::uuid;
$$;

-- Lote de compra (`sync_push`).
create function pg_temp.lote_compra(p_hogar uuid, p_lote uuid, p_compra uuid)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1,
    'filas', jsonb_build_object('compra', jsonb_build_array(jsonb_build_object(
      'id', p_compra, 'fecha', '2026-11-29', 'descripcion', 'Mercado',
      'monto_total', 120000, 'categoria_id', pg_temp.fx('0201'),
      'ambito', 'hogar', 'pago_tipo', 'contado',
      'medio_de_pago_id', pg_temp.fx('0301'), 'origen', 'manual'))));
$$;

-- Alta de lista (`sync_push_lista`) con un insumo de despensa opcional.
create function pg_temp.lote_lista(p_hogar uuid, p_lote uuid, p_item uuid, p_insumo uuid)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'lote_id', p_lote, 'hogar_id', p_hogar, 'schema_version', 1,
    'tipo', 'item_lista_alta',
    'filas', jsonb_build_object('item_lista', jsonb_build_array(jsonb_build_object(
      'id', p_item, 'nombre', 'Leche', 'cantidad', null,
      'item_despensa_id', p_insumo, 'base_seq', null))));
$$;

-- Contexto autenticado dentro de una conexión `dblink`: rol `authenticated` y
-- el usuario en `request.jwt.claims`, como lo hace el cliente real.
create function pg_temp.entrar(p_conexion text, p_usuario uuid) returns void
language plpgsql as $$
begin
  perform dblink_exec(p_conexion, 'set role authenticated');
  -- `dblink_exec` no admite sentencias que devuelven filas, así que el
  -- `set_config` se ejecuta por `dblink` y la fila se descarta. `is_local` falso:
  -- el usuario queda fijado para toda la sesión remota.
  perform *
    from dblink(p_conexion, format('select pg_catalog.set_config(%L, %L, false)',
      'request.jwt.claims', json_build_object('sub', p_usuario)::text)) as t(v text);
end;
$$;

-- Espera acotada: hasta 5 s (100 intentos de 50 ms) a que la sesión quede
-- bloqueada. Nunca espera indefinidamente.
create function pg_temp.esperar_bloqueo(p_pid int) returns boolean language plpgsql as $$
declare
  v_intento int := 0;
begin
  loop
    if exists (
      select 1 from pg_catalog.pg_stat_activity a
       where a.pid = p_pid and a.wait_event_type = 'Lock'
    ) then
      return true;
    end if;
    v_intento := v_intento + 1;
    if v_intento >= 100 then
      return false;
    end if;
    perform pg_catalog.pg_sleep(0.05);
  end loop;
end;
$$;

-- Borra los fixtures por id en la conexión de servicio. Los triggers de FK se
-- desactivan solo en esa transacción de limpieza (`session_replication_role`
-- exige un rol privilegiado) para poder borrar en cualquier orden y dejar las
-- tablas como estaban antes del archivo.
create function pg_temp.limpiar() returns void language plpgsql as $$
declare
  v_hogar uuid := pg_temp.fx('1');
begin
  perform dblink_exec('c1', 'begin');
  perform dblink_exec('c1', 'set local session_replication_role = replica');
  perform dblink_exec('c1', format('delete from public.lote_aplicado where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.compra_item_lista where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.nivel_despensa where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.compra where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.item_lista where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.item_despensa where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.medio_de_pago where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.categoria where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.personal_seq where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.miembro where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.hogar_seq where hogar_id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from public.hogar where id = %L', v_hogar));
  perform dblink_exec('c1', format('delete from auth.users where id = %L', pg_temp.fx('a101')));
  perform dblink_exec('c1', 'commit');
end;
$$;

-- Siembra el hogar, sus dos secuencias, una categoría, un medio de pago y un
-- insumo de despensa activo, todo commiteado por la conexión de servicio.
create function pg_temp.sembrar() returns void language plpgsql as $$
declare
  v_hogar uuid := pg_temp.fx('1');
  v_usuario uuid := pg_temp.fx('a101');
  v_ana uuid := pg_temp.fx('101');
begin
  perform dblink_exec('c1', 'begin');
  perform dblink_exec('c1', format(
    $q$insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                               email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                               created_at, updated_at)
       values (%L, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
               'ana@concurrencia.test', 'x', now(),
               '{"provider":"email","providers":["email"]}', '{}', now(), now())$q$, v_usuario));
  perform dblink_exec('c1', format(
    $q$insert into public.hogar (id, nombre, actualizado_por, creado_en, actualizado_en)
       values (%L, 'Hogar concurrencia', %L, now(), now())$q$, v_hogar, v_ana));
  perform dblink_exec('c1', format(
    $q$insert into public.miembro (id, hogar_id, nombre, usuario_id, rol, activo,
                                   creado_en, actualizado_en, actualizado_por)
       values (%L, %L, 'Ana', %L, 'admin', true, now(), now(), %L)$q$,
    v_ana, v_hogar, v_usuario, v_ana));
  perform dblink_exec('c1', format(
    $q$insert into public.personal_seq (hogar_id, miembro_id, ultimo_seq)
       values (%L, %L, 0)$q$, v_hogar, v_ana));
  perform dblink_exec('c1', format(
    $q$insert into public.categoria (id, hogar_id, nombre, orden, creado_en, actualizado_en, actualizado_por)
       values (%L, %L, 'Mercado', 1, now(), now(), %L)$q$,
    pg_temp.fx('0201'), v_hogar, v_ana));
  perform dblink_exec('c1', format(
    $q$insert into public.medio_de_pago (id, hogar_id, nombre, tipo, owner_tipo, owner_miembro_id,
                                         creado_en, actualizado_en, actualizado_por)
       values (%L, %L, 'Efectivo Ana', 'efectivo', 'miembro', %L, now(), now(), %L)$q$,
    pg_temp.fx('0301'), v_hogar, v_ana, v_ana));
  perform dblink_exec('c1', format(
    $q$insert into public.item_despensa (id, hogar_id, nombre, tipo, categoria_id, activo,
                                         creado_en, actualizado_en, actualizado_por)
       values (%L, %L, 'Arroz', 'comida', %L, true, now(), now(), %L)$q$,
    pg_temp.fx('0401'), v_hogar, pg_temp.fx('0201'), v_ana));
  perform dblink_exec('c1', 'commit');
end;
$$;

-- Las dos conexiones entran por la IP del contenedor (scram) con la contraseña
-- local por defecto del stack: `dblink` exige que un rol no superusuario
-- presente credenciales, y por la socket local (trust/peer) no lo haría.
select dblink_connect('c1', format('host=%s port=%s dbname=%s user=postgres password=postgres',
  host(inet_server_addr()), current_setting('port'), current_database()));
select dblink_connect('c2', format('host=%s port=%s dbname=%s user=postgres password=postgres',
  host(inet_server_addr()), current_setting('port'), current_database()));

select pg_temp.limpiar();
select pg_temp.sembrar();
select is(
  (select count(*)::bigint from public.hogar where id = pg_temp.fx('1')),
  1::bigint,
  'el hogar de concurrencia existe una sola vez (el archivo se puede repetir)'
);

-- ---------------------------------------------------------------------------
-- (a) Cruce de dos RPC con el mismo `lote_id`: la segunda espera el lock
-- asesor de `lote_aplicado` y responde el rechazo en vez de aplicar su fila.
-- ---------------------------------------------------------------------------

select dblink_exec('c1', 'begin');
select pg_temp.entrar('c1', pg_temp.fx('a101'));
-- `dblink_exec` no admite sentencias con filas: la compra se aplica por
-- `dblink` y su resultado se guarda para comprobarlo.
create temp table pg_temp.r_conn1 as
  select r from dblink('c1', format('select public.sync_push(%L::jsonb)',
    pg_temp.lote_compra(pg_temp.fx('1'), pg_temp.fx('9501'), pg_temp.fx('6501')))) as t(r jsonb);
select is(
  (select r ->> 'estado' from pg_temp.r_conn1),
  'aplicado',
  '(a) la primera RPC aplica la compra del lote'
);

create temp table pg_temp.ctx as
  select (select pid from dblink('c2', 'select pg_backend_pid()') as t(pid int)) as pid_c2;

select pg_temp.entrar('c2', pg_temp.fx('a101'));
select dblink_send_query('c2', format('select public.sync_push_lista(%L::jsonb)',
  pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9501'), pg_temp.fx('6502'), null)));

select ok(
  pg_temp.esperar_bloqueo((select pid_c2 from pg_temp.ctx)),
  '(a) el alta de lista con el lote ya aplicado espera el lock del lote'
);
select ok(
  exists (
    select 1 from pg_catalog.pg_locks l
     where l.pid = (select pid_c2 from pg_temp.ctx)
       and l.locktype = 'advisory'
       and not l.granted
  ),
  '(a) la espera es el lock asesor compartido de (hogar, autor, lote)'
);

select dblink_exec('c1', 'commit');

create temp table pg_temp.res_a as
  select r from dblink_get_result('c2') as t(r jsonb);
-- Segunda lectura para cerrar la consulta asíncrona: `dblink_get_result` debe
-- agotarse antes de enviar otra consulta por la misma conexión.
create temp table pg_temp.res_a_fin as
  select r from dblink_get_result('c2') as t(r jsonb);

select is(
  (select r from pg_temp.res_a),
  '{"estado":"rechazado","motivo":"duplicado","detalle":"lote_id usado por otra operación"}'::jsonb,
  '(a) la segunda RPC responde duplicado / lote_id usado por otra operación'
);
select is(
  (select count(*)::bigint from public.item_lista where id = pg_temp.fx('6502')),
  0::bigint,
  '(a) el rechazo no deja ítem de lista'
);
select is(
  (select count(*)::bigint
     from public.lote_aplicado
    where hogar_id = pg_temp.fx('1') and lote_id = pg_temp.fx('9501')
      and rpc = 'sync_push'),
  1::bigint,
  '(a) el único recibo del lote es el de la primera RPC'
);
select is(
  (select count(*)::bigint from public.compra where id = pg_temp.fx('6501')),
  1::bigint,
  '(a) la compra de la primera RPC sí quedó aplicada'
);

-- ---------------------------------------------------------------------------
-- (b) Carrera del insumo de despensa (S11): el alta toma el carril del hogar
-- antes de validar, así que espera la desactivación concurrente y la ve.
-- ---------------------------------------------------------------------------

-- La desactivación de un insumo no tiene ruta de cliente (`authenticated` solo
-- lee `item_despensa`), así que la hace el dueño de la tabla: se devuelve el rol
-- que la conexión heredó de (a) y se toma el carril del hogar igual que el alta.
select dblink_exec('c1', 'reset role');
select dblink_exec('c1', 'begin');
-- El carril del hogar también se toma por `dblink`: la fila devuelta se guarda
-- y el `FOR UPDATE` queda retenido por la transacción de esa conexión.
create temp table pg_temp.carril as
  select x.hogar_id from dblink('c1', format(
    'select hogar_id from public.hogar_seq where hogar_id = %L for update',
    pg_temp.fx('1'))) as x(hogar_id uuid);
select is(
  dblink_exec('c1', format(
    'update public.item_despensa set activo = false where id = %L', pg_temp.fx('0401'))),
  'UPDATE 1',
  '(b) la primera sesión desactiva el insumo sin commitear'
);

select dblink_send_query('c2', format('select public.sync_push_lista(%L::jsonb)',
  pg_temp.lote_lista(pg_temp.fx('1'), pg_temp.fx('9503'), pg_temp.fx('6503'), pg_temp.fx('0401'))));

select ok(
  pg_temp.esperar_bloqueo((select pid_c2 from pg_temp.ctx)),
  '(b) el alta que referencia el insumo espera el carril del hogar'
);
select ok(
  exists (
    select 1 from pg_catalog.pg_stat_activity a
     where a.pid = (select pid_c2 from pg_temp.ctx)
       and a.wait_event = 'transactionid'
  ),
  '(b) la espera es el lock de fila del carril del hogar'
);

select dblink_exec('c1', 'commit');

create temp table pg_temp.res_b as
  select r from dblink_get_result('c2') as t(r jsonb);

select is(
  (select r from pg_temp.res_b),
  '{"estado":"rechazado","motivo":"invalido","detalle":"insumo de despensa inexistente"}'::jsonb,
  '(b) el alta se rechaza con invalido / insumo de despensa inexistente'
);
select is(
  (select count(*)::bigint from public.item_lista where id = pg_temp.fx('6503')),
  0::bigint,
  '(b) el rechazo no deja ítem de lista'
);
select is(
  (select count(*)::bigint
     from public.lote_aplicado
    where hogar_id = pg_temp.fx('1') and lote_id = pg_temp.fx('9503')),
  0::bigint,
  '(b) el rechazo no deja recibo del lote'
);

select pg_temp.limpiar();
select dblink_disconnect('c1');
select dblink_disconnect('c2');

select * from finish();
rollback;
