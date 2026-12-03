-- Tarjetas con deuda en dólares (S1-S9, contrato E1-E7).
--
-- Una tarjeta puede llevar, además de su deuda en pesos, una deuda en dólares
-- guardada aparte en `public.movimiento_divisa`. Las versiones anteriores de la
-- app no conocen la tabla ni la columna `dolares`, así que no pueden leer,
-- mostrar, pagar ni cambiar esa deuda; sus totales en COP no cambian.
--
-- E1: `tarjeta.dolares` (boolean, falso por defecto). `editar_pasivo` acepta la
-- clave y rechaza apagarla con una deuda en dólares distinta de cero.
--
-- L6: la deuda en dólares solo existe en una tarjeta en pago libre. La tabla lo
-- exige como respaldo y `editar_pasivo` se adelanta con 22023; las dos claves
-- de una misma llamada se juzgan por el resultado final.
--
-- E2: `movimiento_divisa` guarda un libro en centavos de dólar por pasivo. La
-- forma de cada fila depende de su `tipo`: un ajuste (`saldo`) solo lleva
-- centavos (distintos de cero); una `compra` lleva su compra y su valor en
-- pesos; un `pago` lleva el medio y la categoría solo si cuenta como gasto.
-- Solo existe para tarjetas con `dolares`.
--
-- E3: el libro se recorre por fecha —compras y ajustes positivos primero,
-- pagos y ajustes negativos después— y nunca queda negativo.
--
-- El límite de bloqueo se fija con `set_config(..., true)` dentro de un bloque
-- porque la CLI de Supabase aplica el archivo fuera de una transacción (mismo
-- motivo que 20261203120000_tarjetas_pago_mensual.sql).
do $$
begin
  perform pg_catalog.set_config('lock_timeout', '5s', true);

  alter table public.tarjeta add column dolares boolean not null default false;
end;
$$;

-- L6: los dólares solo existen en una tarjeta en pago libre. Respaldo de tabla
-- para cualquier camino que no pase por `editar_pasivo`, por ejemplo una
-- versión anterior de la app apagando el pago libre sin conocer `dolares`.
alter table public.tarjeta
  add constraint tarjeta_dolares_pago_libre_check
  check (not dolares or pago_libre_desde is not null);

create table public.movimiento_divisa (
  id uuid primary key,
  hogar_id uuid not null references public.hogar (id),
  pasivo_id uuid not null,
  moneda text not null default 'USD'
    constraint movimiento_divisa_moneda_check check (moneda = 'USD'),
  tipo text not null
    constraint movimiento_divisa_tipo_check check (tipo in ('saldo', 'compra', 'pago')),
  fecha date not null,
  centavos bigint not null
    constraint movimiento_divisa_centavos_check check (centavos <> 0),
  monto_cop bigint
    constraint movimiento_divisa_monto_cop_check check (monto_cop > 0),
  compra_id uuid,
  medio_de_pago_id uuid,
  periodo_cubierto text
    constraint movimiento_divisa_periodo_cubierto_check
      check (periodo_cubierto is null or periodo_cubierto ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  nota text
    constraint movimiento_divisa_nota_check check (pg_catalog.char_length(nota) <= 200),
  incluir_en_gastos boolean not null default false,
  categoria_gasto_id uuid,
  registrado_por uuid not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  eliminado_en timestamptz,
  actualizado_por uuid not null,
  seq bigint not null default 0,
  constraint movimiento_divisa_hogar_id_id_key unique (hogar_id, id),
  -- Forma cerrada por tipo (E2). Un `saldo` no es compra, costo ni aporte.
  constraint movimiento_divisa_forma_check check (
    (tipo = 'saldo'
      and monto_cop is null and compra_id is null and medio_de_pago_id is null
      and periodo_cubierto is null and nota is null and categoria_gasto_id is null
      and not incluir_en_gastos)
    or (tipo = 'compra'
      and centavos > 0 and monto_cop is not null and compra_id is not null
      and medio_de_pago_id is null and periodo_cubierto is null
      and categoria_gasto_id is null and not incluir_en_gastos)
    or (tipo = 'pago'
      and centavos > 0 and monto_cop is not null and compra_id is null
      and medio_de_pago_id is not null
      and incluir_en_gastos = (categoria_gasto_id is not null))
  ),
  constraint movimiento_divisa_pasivo_fkey
    foreign key (hogar_id, pasivo_id) references public.pasivo (hogar_id, id),
  constraint movimiento_divisa_compra_fkey
    foreign key (hogar_id, compra_id) references public.compra (hogar_id, id),
  constraint movimiento_divisa_medio_de_pago_fkey
    foreign key (hogar_id, medio_de_pago_id) references public.medio_de_pago (hogar_id, id),
  constraint movimiento_divisa_categoria_fkey
    foreign key (hogar_id, categoria_gasto_id) references public.categoria (hogar_id, id),
  constraint movimiento_divisa_registrado_por_fkey
    foreign key (hogar_id, registrado_por) references public.miembro (hogar_id, id),
  constraint movimiento_divisa_actualizado_por_fkey
    foreign key (hogar_id, actualizado_por) references public.miembro (hogar_id, id)
);

-- Una compra en dólares tiene un solo movimiento vigente (E2).
create unique index movimiento_divisa_compra_key
  on public.movimiento_divisa (compra_id)
  where compra_id is not null and eliminado_en is null;

create index movimiento_divisa_pasivo_idx on public.movimiento_divisa (pasivo_id);

-- ---------------------------------------------------------------------------
-- Saldo en dólares (`saldo_divisa`) y su revalidación (`verificar_divisa`).
-- Recorren por fecha: compras y ajustes positivos primero (orden 0), pagos y
-- ajustes negativos después (orden 1), desempate por id. `verificar_divisa`
-- rechaza cualquier fecha en que el saldo quede bajo cero.
-- ---------------------------------------------------------------------------

create function private.saldo_divisa(p_pasivo_id uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_saldo bigint := 0;
begin
  for r in
    select e.fecha, e.orden, e.id, e.tipo, e.centavos
      from (
        select m.fecha,
               case
                 when m.tipo = 'pago' then 1
                 when m.tipo = 'saldo' and m.centavos < 0 then 1
                 else 0
               end as orden,
               m.id::text as id,
               m.tipo,
               m.centavos
          from public.movimiento_divisa m
         where m.pasivo_id = p_pasivo_id and m.eliminado_en is null
      ) e
     order by e.fecha, e.orden, e.id collate "C"
  loop
    -- Un pago se guarda en positivo y resta; un ajuste conserva su signo.
    v_saldo := v_saldo + case when r.tipo = 'pago' then -r.centavos else r.centavos end;
  end loop;

  return v_saldo;
end;
$$;

create function private.verificar_divisa(p_pasivo_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  r record;
  v_saldo bigint := 0;
begin
  perform 1 from public.pasivo where id = p_pasivo_id for update;

  for r in
    select e.fecha, e.orden, e.id, e.tipo, e.centavos
      from (
        select m.fecha,
               case
                 when m.tipo = 'pago' then 1
                 when m.tipo = 'saldo' and m.centavos < 0 then 1
                 else 0
               end as orden,
               m.id::text as id,
               m.tipo,
               m.centavos
          from public.movimiento_divisa m
         where m.pasivo_id = p_pasivo_id and m.eliminado_en is null
      ) e
     order by e.fecha, e.orden, e.id collate "C"
  loop
    -- Un pago se guarda en positivo y resta; un ajuste conserva su signo.
    v_saldo := v_saldo + case when r.tipo = 'pago' then -r.centavos else r.centavos end;
    if v_saldo < 0 then
      if r.tipo = 'pago' then
        raise exception 'el pago supera la deuda en dólares de su fecha' using errcode = '23514';
      end if;
      raise exception 'el saldo en dólares no puede ser negativo' using errcode = '23514';
    end if;
  end loop;
end;
$$;

-- Una tarjeta sin dólares no puede quedar con una deuda en dólares: apagarlos
-- exige saldo cero, y borrar o bajar un pago después no puede esconderla.
create function private.verificar_divisa_apagada(p_pasivo_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_dolares boolean;
begin
  select t.dolares into v_dolares
    from public.tarjeta t
   where t.pasivo_id = p_pasivo_id
     and t.eliminado_en is null;

  if found and not v_dolares and private.saldo_divisa(p_pasivo_id) <> 0 then
    raise exception 'la tarjeta no tiene deuda en dólares' using errcode = '22023';
  end if;
end;
$$;

-- Solo una tarjeta con `dolares` lleva movimientos. Un movimiento de `compra`
-- exige su compra financiada, con la misma fecha, el mismo ámbito y el mismo
-- dueño del libro, y su valor en pesos igual al total de la compra (E4).
create function private.validar_movimiento_divisa()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_mov public.movimiento_divisa;
  v_compra public.compra;
  v_ambito text;
  v_dueno uuid;
begin
  select * into v_mov
    from public.movimiento_divisa m
   where m.id = new.id;

  if v_mov.eliminado_en is null then
    if not exists (
      select 1
        from public.tarjeta t
        join public.pasivo p on p.id = t.pasivo_id and p.hogar_id = t.hogar_id
       where t.pasivo_id = v_mov.pasivo_id
         and t.hogar_id = v_mov.hogar_id
         and t.dolares
         and t.eliminado_en is null
         and p.tipo = 'tarjeta'
         and p.eliminado_en is null
    ) then
      raise exception 'la tarjeta no tiene deuda en dólares' using errcode = '23514';
    end if;

    if v_mov.tipo = 'compra' then
      select pa.ambito, pa.owner_miembro_id into v_ambito, v_dueno
        from public.pasivo pa
       where pa.id = v_mov.pasivo_id and pa.hogar_id = v_mov.hogar_id;

      select * into v_compra
        from public.compra c
       where c.id = v_mov.compra_id and c.hogar_id = v_mov.hogar_id;

      if v_compra.id is null
         or v_compra.eliminado_en is not null
         or v_compra.pago_tipo is distinct from 'financiado'
         or v_compra.fecha is distinct from v_mov.fecha
         or v_compra.monto_total is distinct from v_mov.monto_cop
         or v_compra.ambito is distinct from v_ambito
         or (v_ambito = 'personal' and v_compra.miembro_id is distinct from v_dueno) then
        raise exception 'el movimiento no corresponde a su compra' using errcode = '23514';
      end if;
    end if;
  end if;

  perform private.verificar_divisa(v_mov.pasivo_id);
  return null;
end;
$$;

create trigger movimiento_divisa_tenencia before update on public.movimiento_divisa
  for each row execute function private.tenencia_inmutable();
create trigger movimiento_divisa_seq before insert or update on public.movimiento_divisa
  for each row execute function private.seq_dependiente_de_pasivo();

create constraint trigger movimiento_divisa_valido
  after insert or update on public.movimiento_divisa
  deferrable initially deferred
  for each row execute function private.validar_movimiento_divisa();


-- ---------------------------------------------------------------------------
-- `private.validar_compra`: último cuerpo en 20261124120000_compra_rapida.sql.
-- Una compra financiada tiene exactamente un plan o un movimiento en dólares (E4).
-- ---------------------------------------------------------------------------


create or replace function private.validar_compra()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_compra public.compra;
  v_pasivo public.pasivo;
  v_tiene_plan boolean;
  v_tiene_divisa boolean;
begin
  select * into v_compra from public.compra where id = new.id;
  if v_compra.eliminado_en is not null then
    return null;
  end if;

  select exists (
    select 1 from public.plan_de_cuotas pl
     where pl.compra_id = v_compra.id and pl.eliminado_en is null
  ) into v_tiene_plan;

  -- Una compra en dólares es financiada sin plan: su capital vive en un
  -- movimiento `compra` vigente (E4).
  select exists (
    select 1 from public.movimiento_divisa m
     where m.compra_id = v_compra.id and m.tipo = 'compra' and m.eliminado_en is null
  ) into v_tiene_divisa;

  if (v_compra.pago_tipo = 'financiado') <> (v_tiene_plan <> v_tiene_divisa)
     or (v_tiene_plan and v_tiene_divisa) then
    raise exception 'una compra financiada tiene exactamente un plan o un movimiento en dólares, y una de contado ninguno'
      using errcode = '23514';
  end if;

  if v_compra.financiada_por_pasivo_id is null then
    return null;
  end if;

  -- Serializa compras concurrentes contra el mismo préstamo (I19).
  select * into v_pasivo
    from public.pasivo
   where id = v_compra.financiada_por_pasivo_id
   for update;

  if v_pasivo.tipo not in ('credito', 'deuda')
     or v_pasivo.ambito <> v_compra.ambito
     or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id <> v_compra.miembro_id) then
    raise exception 'el préstamo no admite esta compra' using errcode = '23514';
  end if;

  -- Revisar el acumulado en la fecha de cada compra vinculada basta: lo
  -- desembolsado solo crece en las fechas de giro, lo gastado en las de compra.
  -- Una compra anterior al primer giro queda con 0 disponible y se rechaza.
  if exists (
    select 1
      from public.compra c
     where c.financiada_por_pasivo_id = v_pasivo.id
       and c.eliminado_en is null
       and (select coalesce(sum(c2.monto_total), 0)
              from public.compra c2
             where c2.financiada_por_pasivo_id = v_pasivo.id
               and c2.eliminado_en is null
               and c2.fecha <= c.fecha)
         > (select coalesce(sum(pl.capital), 0)
              from public.plan_de_cuotas pl
             where pl.pasivo_id = v_pasivo.id
               and pl.origen = 'desembolso'
               and pl.eliminado_en is null
               and pl.fecha_inicio <= c.fecha)
  ) then
    raise exception 'las compras vinculadas superan lo desembolsado' using errcode = '23514';
  end if;

  return null;
end;
$$;


-- ---------------------------------------------------------------------------
-- `editar_pasivo`: último cuerpo en 20261203120000_tarjetas_pago_mensual.sql.
-- Solo agrega la clave `dolares` y el rechazo de apagarla con deuda (E1).
-- ---------------------------------------------------------------------------


create or replace function public.editar_pasivo(
  p_pasivo_id uuid,
  p_base_seq bigint,
  p_datos jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_pasivo public.pasivo;
  v_hoy date := (pg_catalog.now() at time zone 'America/Bogota')::date;
  v_ahora timestamptz := now();
  v_tiene_owner boolean;
  v_owner uuid;
  v_nombre text;
  v_tasa_tipo text;
  v_tasa_ppm integer;
  v_ultimos_4 text;
  v_dia_corte smallint;
  v_dia_pago smallint;
  v_cupo bigint;
  v_pago_libre boolean;
  v_dolares boolean;
  v_tarjeta public.tarjeta;
  v_pago_libre_final date;
  v_dolares_final boolean;
  v_entidad text;
  v_referencia text;
  v_acreedor text;
  v_tasa_tipo_final text;
  v_tasa_ppm_final integer;
  v_seq bigint;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id, m.rol into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_pasivo_id is null then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if p_datos is null or pg_catalog.jsonb_typeof(p_datos) is distinct from 'object' then
    raise exception 'datos inválidos para editar el pasivo' using errcode = '22023';
  end if;

  -- Lectura previa solo para visibilidad y para elegir el carril; todo lo que
  -- decide el contenido se lee de la fila bloqueada más abajo.
  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null;

  if not found or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if v_pasivo.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_pasivo.owner_miembro_id
       for update;
  else
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null
     for update;

  if not found
     or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if v_pasivo.tipo = 'tarjeta' then
    select * into v_tarjeta
      from public.tarjeta t
     where t.pasivo_id = v_pasivo.id
       and t.hogar_id = v_actor.hogar_id
       for update;
  end if;

  if p_base_seq is null or v_pasivo.seq is distinct from p_base_seq then
    raise exception 'el pasivo cambió en el servidor' using errcode = 'PT409';
  end if;

  -- Claves admitidas: las comunes más las del subtipo de la fila bloqueada; el
  -- ámbito y el tipo nunca se editan.
  if exists (
    select 1
      from pg_catalog.jsonb_object_keys(p_datos) as k(k_clave)
     where k.k_clave not in ('nombre', 'owner_miembro_id', 'tasa_tipo', 'tasa_ppm')
       and not (
         (v_pasivo.tipo = 'tarjeta'
          and k.k_clave in ('ultimos_4', 'dia_corte', 'dia_pago', 'cupo', 'pago_libre', 'dolares'))
         or (v_pasivo.tipo = 'credito' and k.k_clave in ('entidad', 'referencia'))
         or (v_pasivo.tipo = 'deuda' and k.k_clave in ('acreedor'))
       )
  ) then
    raise exception 'campo no editable para este pasivo' using errcode = '22023';
  end if;

  -- El dueño de un libro personal es inmutable (también su ámbito).
  if v_pasivo.ambito = 'personal' and p_datos ? 'owner_miembro_id' then
    raise exception 'el dueño de un libro personal no se edita' using errcode = '22023';
  end if;

  -- Las columnas obligatorias no se limpian, y `pago_libre` solo acepta un
  -- booleano: un nulo explícito no es "mantener".
  if (p_datos ? 'nombre' and p_datos -> 'nombre' = 'null'::jsonb)
     or (p_datos ? 'dia_corte' and p_datos -> 'dia_corte' = 'null'::jsonb)
     or (p_datos ? 'dia_pago' and p_datos -> 'dia_pago' = 'null'::jsonb)
     or (p_datos ? 'entidad' and p_datos -> 'entidad' = 'null'::jsonb)
     or (p_datos ? 'acreedor' and p_datos -> 'acreedor' = 'null'::jsonb)
     or (p_datos ? 'pago_libre' and p_datos -> 'pago_libre' = 'null'::jsonb)
     or (p_datos ? 'dolares' and p_datos -> 'dolares' = 'null'::jsonb) then
    raise exception 'una columna obligatoria no puede quedar nula' using errcode = '22023';
  end if;

  begin
    v_nombre := case when p_datos ? 'nombre' then p_datos ->> 'nombre' end;
    v_tiene_owner := p_datos ? 'owner_miembro_id';
    v_owner := case when v_tiene_owner then (p_datos ->> 'owner_miembro_id')::uuid end;
    v_tasa_tipo := case when p_datos ? 'tasa_tipo' then p_datos ->> 'tasa_tipo' end;
    v_tasa_ppm := case when p_datos ? 'tasa_ppm' then (p_datos ->> 'tasa_ppm')::integer end;
    v_ultimos_4 := case when p_datos ? 'ultimos_4' then p_datos ->> 'ultimos_4' end;
    v_dia_corte := case when p_datos ? 'dia_corte' then (p_datos ->> 'dia_corte')::smallint end;
    v_dia_pago := case when p_datos ? 'dia_pago' then (p_datos ->> 'dia_pago')::smallint end;
    v_cupo := case when p_datos ? 'cupo' then (p_datos ->> 'cupo')::bigint end;
    v_pago_libre := case when p_datos ? 'pago_libre' then (p_datos ->> 'pago_libre')::boolean end;
    v_dolares := case when p_datos ? 'dolares' then (p_datos ->> 'dolares')::boolean end;
    v_entidad := case when p_datos ? 'entidad' then p_datos ->> 'entidad' end;
    v_referencia := case when p_datos ? 'referencia' then p_datos ->> 'referencia' end;
    v_acreedor := case when p_datos ? 'acreedor' then p_datos ->> 'acreedor' end;
  exception
    when invalid_text_representation or numeric_value_out_of_range then
      raise exception 'datos inválidos para editar el pasivo' using errcode = '22023';
  end;

  -- Una tarjeta o un crédito siempre son de un miembro activo del hogar.
  if v_tiene_owner then
    if v_owner is null and v_pasivo.tipo in ('tarjeta', 'credito') then
      raise exception 'la tarjeta y el crédito son de un miembro' using errcode = '22023';
    end if;
    if v_owner is not null and not exists (
      select 1
        from public.miembro m
       where m.id = v_owner
         and m.hogar_id = v_actor.hogar_id
         and m.activo
         and m.eliminado_en is null
    ) then
      raise exception 'dueño no válido para este pasivo' using errcode = '22023';
    end if;
  end if;

  -- La tasa es un par: tipo y partes por millón viven juntos.
  v_tasa_tipo_final := case when p_datos ? 'tasa_tipo' then v_tasa_tipo else v_pasivo.tasa_tipo end;
  v_tasa_ppm_final := case when p_datos ? 'tasa_ppm' then v_tasa_ppm else v_pasivo.tasa_ppm end;
  if (v_tasa_tipo_final is null) <> (v_tasa_ppm_final is null) then
    raise exception 'la tasa necesita tipo y partes por millón' using errcode = '22023';
  end if;

  -- E1/L6: los dólares solo existen en una tarjeta en pago libre y apagarlos
  -- exige saldo cero. Las dos claves se juzgan por el resultado final, así que
  -- encenderlas o apagarlas juntas en una llamada también es válido.
  if v_pasivo.tipo = 'tarjeta' then
    v_pago_libre_final := case
      when not (p_datos ? 'pago_libre') then v_tarjeta.pago_libre_desde
      when v_pago_libre then coalesce(v_tarjeta.pago_libre_desde, v_hoy)
      else null
    end;
    v_dolares_final := case
      when p_datos ? 'dolares' then v_dolares
      else v_tarjeta.dolares
    end;

    if v_dolares_final and v_pago_libre_final is null then
      if p_datos ? 'pago_libre' then
        raise exception 'apaga primero la deuda en dólares' using errcode = '22023';
      end if;
      raise exception 'activa primero el pago libre' using errcode = '22023';
    end if;

    if v_tarjeta.dolares and not v_dolares_final
       and private.saldo_divisa(v_pasivo.id) <> 0 then
      raise exception 'la deuda en dólares no está en cero' using errcode = '22023';
    end if;
  end if;

  update public.pasivo
     set nombre = case when p_datos ? 'nombre' then v_nombre else nombre end,
         owner_tipo = case
           when not v_tiene_owner then owner_tipo
           when v_owner is null then 'hogar'
           else 'miembro'
         end,
         owner_miembro_id = case when v_tiene_owner then v_owner else owner_miembro_id end,
         tasa_tipo = v_tasa_tipo_final,
         tasa_ppm = v_tasa_ppm_final,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where id = v_pasivo.id
     and hogar_id = v_actor.hogar_id
  returning seq into v_seq;

  if v_pasivo.tipo = 'tarjeta'
     and (p_datos ? 'ultimos_4' or p_datos ? 'dia_corte' or p_datos ? 'dia_pago'
          or p_datos ? 'cupo' or p_datos ? 'pago_libre' or p_datos ? 'dolares') then
    update public.tarjeta t
       set ultimos_4 = case when p_datos ? 'ultimos_4' then v_ultimos_4 else t.ultimos_4 end,
           dia_corte = case when p_datos ? 'dia_corte' then v_dia_corte else t.dia_corte end,
           dia_pago = case when p_datos ? 'dia_pago' then v_dia_pago else t.dia_pago end,
           cupo = case when p_datos ? 'cupo' then v_cupo else t.cupo end,
           pago_libre_desde = v_pago_libre_final,
           dolares = v_dolares_final,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where t.pasivo_id = v_pasivo.id
       and t.hogar_id = v_actor.hogar_id;
  elsif v_pasivo.tipo = 'credito'
        and (p_datos ? 'entidad' or p_datos ? 'referencia') then
    update public.credito c
       set entidad = case when p_datos ? 'entidad' then v_entidad else c.entidad end,
           referencia = case when p_datos ? 'referencia' then v_referencia else c.referencia end,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where c.pasivo_id = v_pasivo.id
       and c.hogar_id = v_actor.hogar_id;
  elsif v_pasivo.tipo = 'deuda' and p_datos ? 'acreedor' then
    update public.deuda d
       set acreedor = v_acreedor,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where d.pasivo_id = v_pasivo.id
       and d.hogar_id = v_actor.hogar_id;
  end if;

  -- Disparar triggers diferidos dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_pasivo.id, 'seq', v_seq);
end;
$$;
-- ---------------------------------------------------------------------------
-- RPC `actualizar_saldo_divisa` (E6): lleva la deuda en dólares al saldo que
-- muestra el banco. No es compra, costo ni aporte. Escribe un movimiento
-- `saldo` con la diferencia (un ajuste igual no escribe nada) y revalida el
-- libro; un `p_visto` viejo responde PT409, un objetivo negativo o una fecha
-- futura (America/Bogota) responden 22023.
-- ---------------------------------------------------------------------------

create function public.actualizar_saldo_divisa(
  p_pasivo_id uuid,
  p_visto bigint,
  p_nuevo bigint,
  p_id uuid,
  p_fecha date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_pasivo public.pasivo;
  v_dolares boolean;
  v_hoy date := (pg_catalog.now() at time zone 'America/Bogota')::date;
  v_saldo bigint;
  v_delta bigint;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id, m.rol into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_pasivo_id is null then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if p_nuevo is null or p_nuevo < 0 then
    raise exception 'el saldo nuevo no puede ser negativo' using errcode = '22023';
  end if;

  if p_visto is null then
    raise exception 'datos inválidos para actualizar el saldo' using errcode = '22023';
  end if;

  if p_fecha is null or p_fecha > v_hoy then
    raise exception 'la fecha del ajuste no puede ser futura' using errcode = '22023';
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null;

  if not found or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  select t.dolares into v_dolares
    from public.tarjeta t
   where t.pasivo_id = v_pasivo.id
     and t.hogar_id = v_actor.hogar_id
     and t.eliminado_en is null;

  if not found or not v_dolares then
    raise exception 'la tarjeta no tiene deuda en dólares' using errcode = '22023';
  end if;

  -- Carril del libro y luego el pasivo, como `actualizar_saldo_pasivo`.
  if v_pasivo.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_pasivo.owner_miembro_id
       for update;
  else
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null
     for update;

  if not found then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  v_saldo := private.saldo_divisa(v_pasivo.id);

  if v_saldo is distinct from p_visto then
    raise exception 'el saldo cambió en el servidor' using errcode = 'PT409';
  end if;

  v_delta := p_nuevo - v_saldo;

  if v_delta <> 0 then
    if p_id is null then
      raise exception 'falta el identificador del ajuste' using errcode = '22023';
    end if;

    insert into public.movimiento_divisa (
      id, hogar_id, pasivo_id, tipo, fecha, centavos, registrado_por, actualizado_por)
    values (
      p_id, v_actor.hogar_id, v_pasivo.id, 'saldo', p_fecha, v_delta, v_actor.id, v_actor.id);
  end if;

  v_saldo := private.saldo_divisa(v_pasivo.id);
  if v_saldo is distinct from p_nuevo then
    raise exception 'el ajuste no alcanza el saldo objetivo' using errcode = '22023';
  end if;

  perform private.verificar_divisa(v_pasivo.id);

  -- Disparar triggers diferidos dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_pasivo.id, 'saldo', v_saldo);
end;
$$;

revoke all on function public.actualizar_saldo_divisa(uuid, bigint, bigint, uuid, date) from public, anon;
grant execute on function public.actualizar_saldo_divisa(uuid, bigint, bigint, uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC `editar_pago_divisa` (E6): edita el pago en dólares. `p_datos` es
-- parcial: una clave ausente conserva el valor, un nulo explícito limpia una
-- columna nulable, una clave desconocida se rechaza con 22023 y un
-- `p_base_seq` viejo responde PT409.
-- ---------------------------------------------------------------------------

create function public.editar_pago_divisa(
  p_id uuid,
  p_base_seq bigint,
  p_datos jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_mov public.movimiento_divisa;
  v_pasivo public.pasivo;
  v_centavos bigint;
  v_monto_cop bigint;
  v_fecha date;
  v_medio uuid;
  v_periodo text;
  v_nota text;
  v_incluir boolean;
  v_categoria uuid;
  v_centavos_final bigint;
  v_monto_cop_final bigint;
  v_fecha_final date;
  v_medio_final uuid;
  v_incluir_final boolean;
  v_categoria_final uuid;
  v_seq bigint;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id, m.rol into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_id is null or p_datos is null or pg_catalog.jsonb_typeof(p_datos) is distinct from 'object' then
    raise exception 'datos inválidos para editar el pago en dólares' using errcode = '22023';
  end if;

  select * into v_mov
    from public.movimiento_divisa m
   where m.id = p_id
     and m.hogar_id = v_actor.hogar_id
     and m.eliminado_en is null
     and m.tipo = 'pago';

  if not found then
    raise exception 'pago en dólares no encontrado' using errcode = '22023';
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = v_mov.pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null;

  if not found or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pago en dólares no encontrado' using errcode = '22023';
  end if;

  if v_pasivo.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_pasivo.owner_miembro_id
       for update;
  else
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;

  perform 1 from public.pasivo p where p.id = v_pasivo.id and p.hogar_id = v_actor.hogar_id for update;

  select * into v_mov
    from public.movimiento_divisa m
   where m.id = p_id
     and m.hogar_id = v_actor.hogar_id
     and m.eliminado_en is null
     and m.tipo = 'pago'
     for update;

  if not found then
    raise exception 'pago en dólares no encontrado' using errcode = '22023';
  end if;

  if p_base_seq is null or v_mov.seq is distinct from p_base_seq then
    raise exception 'el pago cambió en el servidor' using errcode = 'PT409';
  end if;

  if exists (
    select 1
      from pg_catalog.jsonb_object_keys(p_datos) as k(k_clave)
     where k.k_clave not in ('centavos', 'monto_cop', 'fecha', 'medio_de_pago_id',
                             'periodo_cubierto', 'nota', 'incluir_en_gastos',
                             'categoria_gasto_id')
  ) then
    raise exception 'campo no editable para este pago' using errcode = '22023';
  end if;

  if (p_datos ? 'centavos' and p_datos -> 'centavos' = 'null'::jsonb)
     or (p_datos ? 'monto_cop' and p_datos -> 'monto_cop' = 'null'::jsonb)
     or (p_datos ? 'fecha' and p_datos -> 'fecha' = 'null'::jsonb)
     or (p_datos ? 'medio_de_pago_id' and p_datos -> 'medio_de_pago_id' = 'null'::jsonb)
     or (p_datos ? 'incluir_en_gastos' and p_datos -> 'incluir_en_gastos' = 'null'::jsonb) then
    raise exception 'una columna obligatoria no puede quedar nula' using errcode = '22023';
  end if;

  begin
    v_centavos := case when p_datos ? 'centavos' then (p_datos ->> 'centavos')::bigint end;
    v_monto_cop := case when p_datos ? 'monto_cop' then (p_datos ->> 'monto_cop')::bigint end;
    v_fecha := case when p_datos ? 'fecha' then (p_datos ->> 'fecha')::date end;
    v_medio := case when p_datos ? 'medio_de_pago_id' then (p_datos ->> 'medio_de_pago_id')::uuid end;
    v_periodo := case when p_datos ? 'periodo_cubierto' then p_datos ->> 'periodo_cubierto' end;
    v_nota := case when p_datos ? 'nota' then p_datos ->> 'nota' end;
    v_incluir := case when p_datos ? 'incluir_en_gastos' then (p_datos ->> 'incluir_en_gastos')::boolean end;
    v_categoria := case when p_datos ? 'categoria_gasto_id' then (p_datos ->> 'categoria_gasto_id')::uuid end;
  exception
    when invalid_text_representation or numeric_value_out_of_range
      or invalid_datetime_format or datetime_field_overflow then
      raise exception 'datos inválidos para editar el pago en dólares' using errcode = '22023';
  end;

  -- El período se valida aquí para responder 22023 y no el 23514 del CHECK.
  if p_datos ? 'periodo_cubierto' and v_periodo is not null
     and v_periodo !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'datos inválidos para editar el pago en dólares' using errcode = '22023';
  end if;

  v_centavos_final := case when p_datos ? 'centavos' then v_centavos else v_mov.centavos end;
  v_monto_cop_final := case when p_datos ? 'monto_cop' then v_monto_cop else v_mov.monto_cop end;
  v_fecha_final := case when p_datos ? 'fecha' then v_fecha else v_mov.fecha end;
  v_medio_final := case when p_datos ? 'medio_de_pago_id' then v_medio else v_mov.medio_de_pago_id end;
  v_incluir_final := case when p_datos ? 'incluir_en_gastos' then v_incluir else v_mov.incluir_en_gastos end;
  -- Una categoría ausente conserva la guardada: mandar solo
  -- `incluir_en_gastos` no puede borrarla ni rechazar la edición (E6).
  v_categoria_final := case
    when not v_incluir_final then null
    when p_datos ? 'categoria_gasto_id' then v_categoria
    else v_mov.categoria_gasto_id
  end;

  if v_centavos_final is null or v_centavos_final <= 0
     or v_monto_cop_final is null or v_monto_cop_final <= 0 then
    raise exception 'datos inválidos para editar el pago en dólares' using errcode = '22023';
  end if;

  if v_fecha_final is null then
    raise exception 'datos inválidos para editar el pago en dólares' using errcode = '22023';
  end if;

  if v_medio_final is null or not exists (
    select 1
      from public.medio_de_pago mp
     where mp.id = v_medio_final
       and mp.hogar_id = v_actor.hogar_id
       and mp.eliminado_en is null
  ) then
    raise exception 'medio de pago no encontrado' using errcode = '22023';
  end if;

  if v_incluir_final and (v_categoria_final is null or not exists (
    select 1
      from public.categoria cat
     where cat.id = v_categoria_final
       and cat.hogar_id = v_actor.hogar_id
       and cat.eliminado_en is null
  )) then
    raise exception 'categoría no válida para este hogar' using errcode = '22023';
  end if;

  if v_nota is not null and pg_catalog.char_length(v_nota) > 200 then
    raise exception 'la nota no puede superar 200 caracteres' using errcode = '22023';
  end if;

  update public.movimiento_divisa
     set centavos = v_centavos_final,
         monto_cop = v_monto_cop_final,
         fecha = v_fecha_final,
         medio_de_pago_id = v_medio_final,
         periodo_cubierto = case when p_datos ? 'periodo_cubierto' then v_periodo else periodo_cubierto end,
         nota = case when p_datos ? 'nota' then v_nota else nota end,
         incluir_en_gastos = v_incluir_final,
         categoria_gasto_id = v_categoria_final,
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where id = v_mov.id
     and hogar_id = v_actor.hogar_id
  returning seq into v_seq;

  perform private.verificar_divisa_apagada(v_mov.pasivo_id);

  -- Disparar triggers diferidos (libro en dólares) dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_mov.id, 'seq', v_seq);
end;
$$;

revoke all on function public.editar_pago_divisa(uuid, bigint, jsonb) from public, anon;
grant execute on function public.editar_pago_divisa(uuid, bigint, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC `eliminar_pago_divisa` (E6): tombstone del pago en dólares. El libro se
-- revalida igual; borrar un pago solo sube el saldo.
-- ---------------------------------------------------------------------------

create function public.eliminar_pago_divisa(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_mov public.movimiento_divisa;
  v_pasivo public.pasivo;
  v_ahora timestamptz := now();
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id, m.rol into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_id is null then
    raise exception 'pago en dólares no encontrado' using errcode = '22023';
  end if;

  select * into v_mov
    from public.movimiento_divisa m
   where m.id = p_id
     and m.hogar_id = v_actor.hogar_id
     and m.eliminado_en is null
     and m.tipo = 'pago';

  if not found then
    raise exception 'pago en dólares no encontrado' using errcode = '22023';
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = v_mov.pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null;

  if not found or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pago en dólares no encontrado' using errcode = '22023';
  end if;

  if v_pasivo.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_pasivo.owner_miembro_id
       for update;
  else
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;

  perform 1 from public.pasivo p where p.id = v_pasivo.id and p.hogar_id = v_actor.hogar_id for update;

  select * into v_mov
    from public.movimiento_divisa m
   where m.id = p_id
     and m.hogar_id = v_actor.hogar_id
     and m.eliminado_en is null
     and m.tipo = 'pago'
     for update;

  if not found then
    raise exception 'pago en dólares no encontrado' using errcode = '22023';
  end if;

  update public.movimiento_divisa
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where id = v_mov.id
     and hogar_id = v_actor.hogar_id;

  perform private.verificar_divisa_apagada(v_mov.pasivo_id);

  -- Disparar triggers diferidos (libro en dólares) dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_mov.id, 'eliminado', true);
end;
$$;

revoke all on function public.eliminar_pago_divisa(uuid) from public, anon;
grant execute on function public.eliminar_pago_divisa(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- `anular_compra`: último cuerpo en 20261203120000_tarjetas_pago_mensual.sql.
-- Solo agrega el borrado del movimiento en dólares y la revalidación de su libro (E7).
-- ---------------------------------------------------------------------------


create or replace function public.anular_compra(p_compra_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_compra public.compra;
  v_plan public.plan_de_cuotas;
  v_mov public.movimiento_divisa;
  v_ahora timestamptz := now();
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id, m.rol into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_compra_id is null then
    raise exception 'compra no encontrada' using errcode = '22023';
  end if;

  select * into v_compra
    from public.compra c
   where c.id = p_compra_id
     and c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null;

  if not found or (v_compra.ambito = 'personal' and v_compra.miembro_id is distinct from v_actor.id) then
    raise exception 'compra no encontrada' using errcode = '22023';
  end if;

  if v_compra.ambito = 'hogar' or v_compra.item_despensa_id is not null then
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  end if;
  if v_compra.ambito = 'personal' then
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_actor.id
       for update;
  end if;

  select * into v_compra
    from public.compra c
   where c.id = p_compra_id
     and c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null
     for update;

  if not found then
    raise exception 'compra no encontrada' using errcode = '22023';
  end if;

  if v_compra.pago_tipo = 'financiado' then
    select * into v_plan
      from public.plan_de_cuotas pl
     where pl.compra_id = v_compra.id
       and pl.hogar_id = v_actor.hogar_id
       and pl.eliminado_en is null
       for update;

    if found then
      if exists (
        select 1
          from public.pago_de_deuda pg
          join public.cuota c on c.id = pg.cuota_id
         where c.plan_id = v_plan.id
           and pg.hogar_id = v_actor.hogar_id
           and pg.eliminado_en is null
      ) then
        raise exception 'la compra a cuotas ya tiene pagos registrados' using errcode = '23514';
      end if;

      update public.costo_financiero kf
         set eliminado_en = v_ahora,
             actualizado_en = v_ahora,
             actualizado_por = v_actor.id
       where kf.hogar_id = v_actor.hogar_id
         and kf.eliminado_en is null
         and kf.cuota_id in (
           select c.id from public.cuota c
            where c.plan_id = v_plan.id and c.hogar_id = v_actor.hogar_id
         );

      update public.cuota
         set eliminado_en = v_ahora,
             actualizado_en = v_ahora,
             actualizado_por = v_actor.id
       where plan_id = v_plan.id
         and hogar_id = v_actor.hogar_id
         and eliminado_en is null;

      update public.plan_de_cuotas
         set eliminado_en = v_ahora,
             actualizado_en = v_ahora,
             actualizado_por = v_actor.id
       where id = v_plan.id
         and hogar_id = v_actor.hogar_id;

      -- Un plan sin calendario no tiene cuotas: sin este chequeo el borrado
      -- podría dejar abonos por encima del saldo (I20).
      if v_plan.sistema = 'sin_calendario' then
        perform private.verificar_libro(v_plan.pasivo_id);
      end if;
    end if;
  end if;

  -- Una compra en dólares se anula borrando su movimiento de compra: sin él
  -- el libro queda sin ese cargo y se revalida (E7). Un pago ya aplicado que
  -- dependa de esa compra deja el saldo negativo y rechaza la anulación.
  select * into v_mov
    from public.movimiento_divisa m
   where m.compra_id = v_compra.id
     and m.hogar_id = v_actor.hogar_id
     and m.eliminado_en is null
     for update;

  if found then
    update public.movimiento_divisa
       set eliminado_en = v_ahora,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where id = v_mov.id
       and hogar_id = v_actor.hogar_id;

    perform private.verificar_divisa_apagada(v_mov.pasivo_id);
    perform private.verificar_divisa(v_mov.pasivo_id);
  end if;

  if v_compra.item_despensa_id is not null then
    update public.nivel_despensa
       set eliminado_en = v_ahora,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where compra_id = v_compra.id
       and hogar_id = v_actor.hogar_id
       and eliminado_en is null;
  end if;

  update public.compra
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where id = v_compra.id
     and hogar_id = v_actor.hogar_id;

  -- Disparar triggers diferidos dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_compra.id, 'anulada', true);
end;
$$;


-- ---------------------------------------------------------------------------
-- `eliminar_pasivo`: último cuerpo en 20261127220000_fix_constraints_eliminar_pasivo.sql.
-- Solo agrega los movimientos en dólares al archivo y al orden de borrado (E7).
-- ---------------------------------------------------------------------------


create or replace function public.eliminar_pasivo(p_pasivo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_pasivo public.pasivo;
  v_ahora timestamptz := now();
  v_tiene_compras boolean := false;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id, m.rol into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_pasivo_id is null then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null;

  if not found or (v_pasivo.ambito = 'personal' and v_pasivo.owner_miembro_id is distinct from v_actor.id) then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  if v_pasivo.ambito = 'hogar' then
    perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;
  else
    perform 1
      from public.personal_seq ps
     where ps.hogar_id = v_actor.hogar_id
       and ps.miembro_id = v_actor.id
       for update;
  end if;

  select * into v_pasivo
    from public.pasivo p
   where p.id = p_pasivo_id
     and p.hogar_id = v_actor.hogar_id
     and p.eliminado_en is null
     for update;

  if not found then
    raise exception 'pasivo no encontrado' using errcode = '22023';
  end if;

  select (
    exists (
      select 1
        from public.compra c
       where c.hogar_id = v_actor.hogar_id
         and c.eliminado_en is null
         and c.financiada_por_pasivo_id = v_pasivo.id
    )
    or exists (
      select 1
        from public.plan_de_cuotas pl
        join public.compra c on c.id = pl.compra_id
       where pl.hogar_id = v_actor.hogar_id
         and pl.pasivo_id = v_pasivo.id
         and pl.eliminado_en is null
         and c.eliminado_en is null
    )
    -- Una compra en dólares no tiene plan: su rastro es el movimiento.
    or exists (
      select 1
        from public.movimiento_divisa m
       where m.hogar_id = v_actor.hogar_id
         and m.pasivo_id = v_pasivo.id
         and m.tipo = 'compra'
         and m.eliminado_en is null
    )
  ) into v_tiene_compras;

  if v_tiene_compras then
    update public.pasivo
       set activo = false,
           actualizado_en = v_ahora,
           actualizado_por = v_actor.id
     where id = v_pasivo.id
       and hogar_id = v_actor.hogar_id;

    set constraints all immediate;
    set constraints all deferred;

    return pg_catalog.jsonb_build_object('id', v_pasivo.id, 'accion', 'archivado');
  end if;

  -- Orden inverso de dependencias: pagos, costos, cuotas, planes, subtipo y pasivo.
  update public.pago_de_deuda
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and pasivo_id = v_pasivo.id
     and eliminado_en is null;

  update public.costo_financiero
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and eliminado_en is null
     and (
       pasivo_id = v_pasivo.id
       or cuota_id in (
         select q.id
           from public.cuota q
           join public.plan_de_cuotas pl on pl.id = q.plan_id
          where pl.pasivo_id = v_pasivo.id
            and pl.hogar_id = v_actor.hogar_id
       )
     );

  update public.cuota
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and eliminado_en is null
     and plan_id in (
       select pl.id
         from public.plan_de_cuotas pl
        where pl.pasivo_id = v_pasivo.id
          and pl.hogar_id = v_actor.hogar_id
     );

  update public.plan_de_cuotas
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and pasivo_id = v_pasivo.id
     and eliminado_en is null;

  update public.tarjeta
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and pasivo_id = v_pasivo.id
     and eliminado_en is null;

  update public.credito
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and pasivo_id = v_pasivo.id
     and eliminado_en is null;

  update public.deuda
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and pasivo_id = v_pasivo.id
     and eliminado_en is null;

  update public.movimiento_divisa
     set eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and pasivo_id = v_pasivo.id
     and eliminado_en is null;

  update public.pasivo
     set activo = false,
         eliminado_en = v_ahora,
         actualizado_en = v_ahora,
         actualizado_por = v_actor.id
   where id = v_pasivo.id
     and hogar_id = v_actor.hogar_id;

  -- Disparar triggers diferidos dentro de SECURITY DEFINER.
  set constraints all immediate;
  set constraints all deferred;

  return pg_catalog.jsonb_build_object('id', v_pasivo.id, 'accion', 'eliminado');
end;
$$;


-- ---------------------------------------------------------------------------
-- `sync_push`: último cuerpo en 20261129120000_recibos_por_rpc.sql.
-- Solo admite `movimiento_divisa` de tipo compra en el lote (E5).
-- ---------------------------------------------------------------------------


create or replace function public.sync_push(p_lote jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_hogar_id uuid;
  v_lote_id uuid;
  v_actor uuid;
  v_previo jsonb;
  v_rpc text;
  v_filas jsonb;
  v_tabla text;
  v_compras jsonb;
  v_planes jsonb;
  v_cuotas jsonb;
  v_costos jsonb;
  v_alias jsonb;
  v_links jsonb;
  v_movs jsonb;
  v_salida jsonb := '[]'::jsonb;
  v_parcial jsonb;
  v_resultado jsonb;
  v_restriccion text;
  v_mensaje text;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  if pg_catalog.jsonb_typeof(p_lote) is distinct from 'object'
     or pg_catalog.jsonb_typeof(p_lote -> 'filas') is distinct from 'object' then
    return private.rechazo('invalido', 'forma del lote');
  end if;

  if (p_lote ->> 'schema_version') is distinct from '1' then
    return private.rechazo('actualizar_app');
  end if;

  begin
    v_hogar_id := (p_lote ->> 'hogar_id')::uuid;
    v_lote_id := (p_lote ->> 'lote_id')::uuid;
  exception when invalid_text_representation then
    return private.rechazo('invalido', 'identificadores del lote');
  end;

  if v_hogar_id is null or v_lote_id is null then
    return private.rechazo('invalido', 'identificadores del lote');
  end if;

  select m.id into v_actor
    from public.miembro m
   where m.hogar_id = v_hogar_id
     and m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null;

  if v_actor is null then
    return private.rechazo('no_autorizado');
  end if;

  -- Un mismo lote del mismo autor se serializa: un reintento que se cruza con
  -- el envío original espera su commit y devuelve el resultado guardado en vez
  -- de chocar con sus filas y responder 'duplicado'.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'lote_aplicado:' || v_hogar_id::text || ':' || v_actor::text || ':' || v_lote_id::text, 0));

  -- Reintento del mismo autor: el resultado guardado, sin reevaluar. Solo un
  -- recibo de compra (con su fila `compra`) cuenta: un recibo de otra RPC con
  -- el mismo `lote_id` nunca confirma una compra que no se registró.
  select la.resultado, la.rpc into v_previo, v_rpc
    from public.lote_aplicado la
   where la.hogar_id = v_hogar_id
     and la.autor_miembro_id = v_actor
     and la.lote_id = v_lote_id;
  if found then
    -- `lote_aplicado` se comparte entre RPCs: solo un recibo que esta RPC
    -- escribió es un reintento. Un recibo anterior a la columna `rpc`
    -- (nulo) se reconoce por su forma: cada tabla del conjunto y el ancla.
    if v_rpc is not null then
      if v_rpc is distinct from 'sync_push' then
        return private.rechazo_lote_ajeno('sync_push', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
    elsif exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' is null
          or f ->> 'tabla' not in ('compra', 'compra_item_lista', 'plan_de_cuotas', 'cuota', 'costo_financiero', 'alias_comercio', 'movimiento_divisa'))
       or not exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' in ('compra'))
       or exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' = 'compra'
         and not exists (
           select 1
             from public.compra c
            where c.id = (f ->> 'id')::uuid
              and c.hogar_id = v_hogar_id
              and c.obligacion_id is null)) then
      return private.rechazo_lote_ajeno('sync_push', v_hogar_id, v_actor, v_lote_id, v_rpc);
    end if;
    return v_previo;
  end if;

  v_filas := p_lote -> 'filas';
  for v_tabla in select pg_catalog.jsonb_object_keys(v_filas) loop
    if v_tabla not in ('compra', 'plan_de_cuotas', 'cuota', 'costo_financiero', 'alias_comercio', 'compra_item_lista', 'movimiento_divisa')
       or pg_catalog.jsonb_typeof(v_filas -> v_tabla) <> 'array' then
      return private.rechazo('invalido', 'tabla no admitida: ' || v_tabla);
    end if;
  end loop;

  -- Versión 1: solo altas. Una fila con `base_seq` pide una actualización que
  -- esta versión no aplica; tratarla como alta crearía otro hecho de dinero.
  if exists (
    select 1
      from pg_catalog.jsonb_each(v_filas) t,
           pg_catalog.jsonb_array_elements(t.value) e
     where pg_catalog.jsonb_typeof(e) <> 'object'
        or pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from null
           and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null'
  ) then
    return private.rechazo('invalido', 'solo altas: base_seq debe ser nulo');
  end if;

  v_compras := coalesce(v_filas -> 'compra', '[]'::jsonb);
  v_planes := coalesce(v_filas -> 'plan_de_cuotas', '[]'::jsonb);
  v_cuotas := coalesce(v_filas -> 'cuota', '[]'::jsonb);
  v_costos := coalesce(v_filas -> 'costo_financiero', '[]'::jsonb);
  v_alias := coalesce(v_filas -> 'alias_comercio', '[]'::jsonb);
  v_movs := coalesce(v_filas -> 'movimiento_divisa', '[]'::jsonb);

  if pg_catalog.jsonb_array_length(v_compras) <> 1 then
    return private.rechazo('invalido', 'un lote lleva exactamente una compra');
  end if;

  if pg_catalog.jsonb_array_length(v_planes) > 1 then
    return private.rechazo('invalido', 'un lote lleva como máximo un plan de cuotas');
  end if;

  -- Mismo tope que el dominio (MAX_CUOTAS): la validación del plan recorre sus
  -- cuotas por cada cuota insertada mientras retiene los carriles de `seq`.
  if pg_catalog.jsonb_array_length(v_cuotas) > 360
     or pg_catalog.jsonb_array_length(v_costos) > 360 then
    return private.rechazo('invalido', 'demasiadas cuotas en el lote');
  end if;

  if pg_catalog.jsonb_array_length(v_alias) > 1 then
    return private.rechazo('invalido', 'un lote lleva como máximo un alias de comercio');
  end if;

  -- Una compra en dólares lleva exactamente su movimiento `compra`.
  if pg_catalog.jsonb_array_length(v_movs) > 1 then
    return private.rechazo('invalido', 'un lote lleva como máximo un movimiento en dólares');
  end if;

  if pg_catalog.jsonb_array_length(v_movs) > 0 and exists (
    select 1 from pg_catalog.jsonb_to_recordset(v_movs) as m (tipo text, compra_id uuid)
     where m.tipo is distinct from 'compra'
        or m.compra_id is distinct from (v_compras -> 0 ->> 'id')::uuid
  ) then
    return private.rechazo('invalido', 'el movimiento en dólares pertenece a la compra del lote');
  end if;

  -- Vínculos con la lista de mercado: tope del arreglo. Las reglas de
  -- pertenencia se validan dentro del bloque, antes de insertar.
  v_links := coalesce(v_filas -> 'compra_item_lista', '[]'::jsonb);
  if pg_catalog.jsonb_array_length(v_links) > 200 then
    return private.rechazo('invalido', 'demasiados vínculos de lista en el lote');
  end if;

  begin
    -- Una compra personal es solo de quien la registra.
    if exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_compras) as x (ambito text, miembro_id uuid)
       where x.ambito = 'personal' and x.miembro_id is distinct from v_actor
    ) then
      return private.rechazo('no_autorizado');
    end if;

    -- I23: una compra personal no escribe filas compartidas.
    if pg_catalog.jsonb_array_length(v_alias) > 0 and exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_compras) as x (ambito text)
       where x.ambito is distinct from 'hogar'
    ) then
      return private.rechazo('invalido', 'una compra personal no escribe alias compartidos');
    end if;

    -- Un pasivo que el actor no ve es, para el lote, un pasivo inexistente.
    -- Va antes de cualquier chequeo que lea el pasivo (tipo, tasa): así ni el
    -- motivo ni el detalle distinguen un libro personal ajeno de uno que no existe.
    if exists (
      select 1
        from (
          select (v_compras -> 0 ->> 'financiada_por_pasivo_id')::uuid as pasivo_id
          union all
          select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_planes) e
          union all
          select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_costos) e
          union all
          select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_movs) e
        ) r
       where r.pasivo_id is not null
         and not exists (
           select 1 from public.pasivo pa
            where pa.id = r.pasivo_id
              and pa.hogar_id = v_hogar_id
              and private.puede_ver(pa.hogar_id, pa.ambito, pa.owner_miembro_id))
    ) then
      return private.rechazo('invalido', 'pasivo inexistente');
    end if;

    -- Los dependientes cuelgan de la compra del lote: plan de esa compra con
    -- la tasa vigente del pasivo, cuotas de ese plan e intereses calculados de
    -- esas cuotas.
    if exists (
      select 1
        from pg_catalog.jsonb_to_recordset(v_planes) as p (
          origen text, compra_id uuid, pasivo_id uuid, tasa_tipo text, tasa_ppm integer)
        left join public.pasivo pa on pa.id = p.pasivo_id and pa.hogar_id = v_hogar_id
       where p.origen is distinct from 'compra'
          or p.compra_id is distinct from (v_compras -> 0 ->> 'id')::uuid
          or pa.id is null
          or (p.tasa_tipo, p.tasa_ppm) is distinct from (pa.tasa_tipo, pa.tasa_ppm)
    ) or exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_cuotas) as c (plan_id uuid)
       where c.plan_id is null or c.plan_id not in (
         select (e ->> 'id')::uuid from pg_catalog.jsonb_array_elements(v_planes) e)
    ) or exists (
      select 1 from pg_catalog.jsonb_to_recordset(v_costos) as k (tipo text, origen text, cuota_id uuid)
       where k.tipo is distinct from 'interes'
          or k.origen is distinct from 'calculado'
          or k.cuota_id is null
          or k.cuota_id not in (
            select (e ->> 'id')::uuid from pg_catalog.jsonb_array_elements(v_cuotas) e)
    ) then
      return private.rechazo('invalido', 'dependientes ajenos a la compra del lote');
    end if;

    -- L3/L5: cada vínculo pertenece a la compra del lote (de ámbito hogar) y a
    -- un ítem vivo del mismo hogar; sin repetir ítem dentro del lote.
    if pg_catalog.jsonb_array_length(v_links) > 0 then
      if (v_compras -> 0 ->> 'ambito') is distinct from 'hogar' then
        return private.rechazo('invalido', 'los vínculos de lista exigen una compra del hogar');
      end if;

      if exists (
        select 1
          from pg_catalog.jsonb_to_recordset(v_links) as l (compra_id uuid)
         where l.compra_id is distinct from (v_compras -> 0 ->> 'id')::uuid
      ) then
        return private.rechazo('invalido', 'los vínculos de lista pertenecen a la compra del lote');
      end if;

      if (select count(*) - count(distinct l.item_lista_id)
            from pg_catalog.jsonb_to_recordset(v_links) as l (item_lista_id uuid)) > 0 then
        return private.rechazo('invalido', 'un ítem aparece dos veces en el lote');
      end if;
    end if;

    -- Pre-lock determinista (§5.2): primero el carril del hogar, luego el
    -- personal del actor, y solo los que el lote toca (I25). Después los
    -- pasivos referidos, en orden de id.
    if (v_compras -> 0 ->> 'ambito') = 'hogar' then
      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;
    end if;
    perform 1 from public.personal_seq
     where hogar_id = v_hogar_id and miembro_id = v_actor
       and (v_compras -> 0 ->> 'ambito') = 'personal'
       for update;
    perform 1 from public.pasivo pa
     where pa.hogar_id = v_hogar_id
       and pa.id in (
         select (v_compras -> 0 ->> 'financiada_por_pasivo_id')::uuid
         union all
         select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_planes) e
         union all
         select (e ->> 'pasivo_id')::uuid from pg_catalog.jsonb_array_elements(v_movs) e)
     order by pa.id
       for update;

    -- L5 después del pre-lock: el alta y el tombstone de `item_lista` toman el
    -- mismo carril del hogar, así que un ítem borrado en paralelo ya es visible
    -- aquí y el lote se rechaza completo, sin compra ni vínculos.
    if pg_catalog.jsonb_array_length(v_links) > 0 and exists (
        select 1
          from pg_catalog.jsonb_to_recordset(v_links) as l (item_lista_id uuid)
         where l.item_lista_id is null
            or not exists (
              select 1 from public.item_lista il
               where il.id = l.item_lista_id
                 and il.hogar_id = v_hogar_id
                 and il.eliminado_en is null)
      ) then
      return private.rechazo('invalido', 'ítem de lista inexistente');
    end if;

    with ins as (
      insert into public.compra (
        id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito, miembro_id,
        pago_tipo, medio_de_pago_id, financiada_por_pasivo_id, registrado_por, cufe,
        nit_comercio, iva, origen, actualizado_por)
      select x.id, v_hogar_id, x.fecha, x.descripcion, x.monto_total, x.categoria_id,
             x.ambito, x.miembro_id, x.pago_tipo, x.medio_de_pago_id,
             x.financiada_por_pasivo_id, v_actor, x.cufe, x.nit_comercio, x.iva,
             coalesce(x.origen, 'manual'), v_actor
        from pg_catalog.jsonb_to_recordset(v_compras) as x (
          id uuid, fecha date, descripcion text, monto_total bigint, categoria_id uuid,
          ambito text, miembro_id uuid, pago_tipo text, medio_de_pago_id uuid,
          financiada_por_pasivo_id uuid, cufe text, nit_comercio text, iva bigint, origen text)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'compra', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    if pg_catalog.jsonb_array_length(v_movs) > 0 then
      with ins as (
        insert into public.movimiento_divisa (
          id, hogar_id, pasivo_id, tipo, fecha, centavos, monto_cop, compra_id,
          registrado_por, actualizado_por)
        select m.id, v_hogar_id, m.pasivo_id, 'compra', m.fecha, m.centavos,
               m.monto_cop, m.compra_id, v_actor, v_actor
          from pg_catalog.jsonb_to_recordset(v_movs) as m (
            id uuid, pasivo_id uuid, fecha date, centavos bigint, monto_cop bigint, compra_id uuid)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'movimiento_divisa', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
    end if;

    if pg_catalog.jsonb_array_length(v_links) > 0 then
      with ins as (
        insert into public.compra_item_lista (
          id, hogar_id, compra_id, item_lista_id, precio_referencia, actualizado_por)
        select l.id, v_hogar_id, l.compra_id, l.item_lista_id, l.precio_referencia, v_actor
          from pg_catalog.jsonb_to_recordset(v_links) as l (
            id uuid, compra_id uuid, item_lista_id uuid, precio_referencia bigint)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'compra_item_lista', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
    end if;

    with ins as (
      insert into public.plan_de_cuotas (
        id, hogar_id, pasivo_id, origen, compra_id, fecha_inicio, capital, sistema,
        n_cuotas, fecha_primera_cuota, tasa_tipo, tasa_ppm, actualizado_por)
      select p.id, v_hogar_id, p.pasivo_id, p.origen, p.compra_id, p.fecha_inicio, p.capital,
             p.sistema, p.n_cuotas, p.fecha_primera_cuota, p.tasa_tipo, p.tasa_ppm, v_actor
        from pg_catalog.jsonb_to_recordset(v_planes) as p (
          id uuid, pasivo_id uuid, origen text, compra_id uuid, fecha_inicio date,
          capital bigint, sistema text, n_cuotas smallint, fecha_primera_cuota date,
          tasa_tipo text, tasa_ppm integer)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'plan_de_cuotas', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    with ins as (
      insert into public.cuota (id, hogar_id, plan_id, numero, fecha_vencimiento, capital, actualizado_por)
      select c.id, v_hogar_id, c.plan_id, c.numero, c.fecha_vencimiento, c.capital, v_actor
        from pg_catalog.jsonb_to_recordset(v_cuotas) as c (
          id uuid, plan_id uuid, numero smallint, fecha_vencimiento date, capital bigint)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'cuota', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    with ins as (
      -- `monto` es la estimación del cliente: no se recalcula (ver cabecera).
      insert into public.costo_financiero (
        id, hogar_id, tipo, monto, fecha_causacion, pasivo_id, medio_de_pago_id, cuota_id,
        origen, descripcion, registrado_por, actualizado_por)
      select k.id, v_hogar_id, k.tipo, k.monto, k.fecha_causacion, k.pasivo_id, null,
             k.cuota_id, k.origen, k.descripcion, v_actor, v_actor
        from pg_catalog.jsonb_to_recordset(v_costos) as k (
          id uuid, tipo text, monto bigint, fecha_causacion date, pasivo_id uuid,
          cuota_id uuid, origen text, descripcion text)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'costo_financiero', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    with ins as (
      insert into public.alias_comercio (id, hogar_id, nit_comercio, nombre, categoria_sugerida_id, actualizado_por)
      select a.id, v_hogar_id, a.nit_comercio, a.nombre, a.categoria_sugerida_id, v_actor
        from pg_catalog.jsonb_to_recordset(v_alias) as a (
          id uuid, nit_comercio text, nombre text, categoria_sugerida_id uuid)
      returning id, seq
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'alias_comercio', 'id', id, 'seq', seq))
      into v_parcial from ins;
    v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    -- Las reglas entre filas se evalúan aquí, dentro del bloque, para que un
    -- lote inválido se rechace completo y con un motivo.
    set constraints all immediate;

    v_resultado := pg_catalog.jsonb_build_object('estado', 'aplicado', 'filas', v_salida);

    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado, 'sync_push');

    -- Las reglas ya se evaluaron: se devuelve el modo diferido (el de todas las
    -- restricciones de este esquema) para no alterar la transacción del invocador.
    set constraints all deferred;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      -- Defensa en profundidad: si el recibo del mismo lote se insertó en
      -- paralelo, el choque de clave responde el mismo motivo.
      if v_restriccion = 'lote_aplicado_pkey' then
        return private.rechazo_lote_ajeno('sync_push', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
      return private.rechazo('duplicado', v_restriccion);
    -- Clases completas de datos (22) e integridad (23): todo cuerpo mal formado
    -- termina en un rechazo terminal y no en un error que el outbox reintentaría
    -- para siempre. Bloqueos, cancelaciones y timeouts siguen siendo errores
    -- reintentables.
    when integrity_constraint_violation or data_exception then
      get stacked diagnostics v_restriccion = constraint_name, v_mensaje = message_text;
      return private.rechazo('invalido', coalesce(nullif(v_restriccion, ''), v_mensaje));
  end;

  return v_resultado;
end;
$$;


-- ---------------------------------------------------------------------------
-- `sync_push_obligaciones`: último cuerpo en 20261203120000_tarjetas_pago_mensual.sql.
-- Solo admite el movimiento en dólares del pago y el ajuste de saldo del alta (E5).
-- ---------------------------------------------------------------------------


create or replace function public.sync_push_obligaciones(p_lote jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_hogar_id uuid;
  v_lote_id uuid;
  v_actor uuid;
  v_previo jsonb;
  v_rpc text;
  v_tipo text;
  v_filas jsonb;
  v_tabla text;
  v_permitidas text[];
  v_pasivo_id uuid;
  v_ambito text;
  v_dueno uuid;
  v_fila jsonb;
  v_n int;
  v_pasivos int;
  v_abonos int;
  v_safs int;
  v_salida jsonb := '[]'::jsonb;
  v_parcial jsonb;
  v_resultado jsonb;
  v_restriccion text;
  v_mensaje text;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  if pg_catalog.jsonb_typeof(p_lote) is distinct from 'object'
     or pg_catalog.jsonb_typeof(p_lote -> 'filas') is distinct from 'object' then
    return private.rechazo('invalido', 'forma del lote');
  end if;

  if (p_lote ->> 'schema_version') is distinct from '1' then
    return private.rechazo('actualizar_app');
  end if;

  begin
    v_hogar_id := (p_lote ->> 'hogar_id')::uuid;
    v_lote_id := (p_lote ->> 'lote_id')::uuid;
  exception when invalid_text_representation then
    return private.rechazo('invalido', 'identificadores del lote');
  end;

  if v_hogar_id is null or v_lote_id is null then
    return private.rechazo('invalido', 'identificadores del lote');
  end if;

  select m.id into v_actor
    from public.miembro m
   where m.hogar_id = v_hogar_id and m.usuario_id = v_usuario_id
     and m.activo and m.eliminado_en is null;
  if v_actor is null then
    return private.rechazo('no_autorizado');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'lote_aplicado:' || v_hogar_id::text || ':' || v_actor::text || ':' || v_lote_id::text, 0));

  select la.resultado, la.rpc into v_previo, v_rpc
    from public.lote_aplicado la
   where la.hogar_id = v_hogar_id and la.autor_miembro_id = v_actor and la.lote_id = v_lote_id;
  if found then
    -- `lote_aplicado` se comparte entre RPCs: solo un recibo que esta RPC
    -- escribió es un reintento. Un recibo anterior a la columna `rpc`
    -- (nulo) se reconoce por su forma: cada tabla del conjunto y el ancla.
    if v_rpc is not null then
      if v_rpc is distinct from 'sync_push_obligaciones' then
        return private.rechazo_lote_ajeno('sync_push_obligaciones', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
    elsif exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' is null
          or f ->> 'tabla' not in ('pago_de_deuda', 'costo_financiero', 'pasivo', 'tarjeta', 'credito', 'deuda', 'plan_de_cuotas', 'cuota', 'obligacion', 'compra', 'movimiento_divisa'))
       or not exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' in ('pago_de_deuda', 'pasivo', 'obligacion', 'compra'))
       or exists (
      select 1
        from pg_catalog.jsonb_array_elements(coalesce(v_previo -> 'filas', '[]'::jsonb)) f
       where f ->> 'tabla' = 'compra'
         and not exists (
           select 1
             from public.compra c
            where c.id = (f ->> 'id')::uuid
              and c.hogar_id = v_hogar_id
              and c.obligacion_id is not null)) then
      return private.rechazo_lote_ajeno('sync_push_obligaciones', v_hogar_id, v_actor, v_lote_id, v_rpc);
    end if;
    return v_previo;
  end if;

  v_tipo := p_lote ->> 'tipo';
  v_permitidas := case v_tipo
    when 'pago' then array['pago_de_deuda', 'costo_financiero', 'movimiento_divisa']
    when 'pasivo' then array['pasivo', 'tarjeta', 'credito', 'deuda', 'plan_de_cuotas', 'cuota', 'movimiento_divisa']
    when 'obligacion' then array['obligacion']
    when 'pago_obligacion' then array['compra']
  end;
  if v_permitidas is null then
    return private.rechazo('invalido', 'tipo de lote desconocido');
  end if;

  v_filas := p_lote -> 'filas';
  for v_tabla in select pg_catalog.jsonb_object_keys(v_filas) loop
    if not (v_tabla = any (v_permitidas))
       or pg_catalog.jsonb_typeof(v_filas -> v_tabla) <> 'array'
       or pg_catalog.jsonb_array_length(v_filas -> v_tabla) > 360 then
      return private.rechazo('invalido', 'tabla no admitida: ' || v_tabla);
    end if;
  end loop;

  if exists (
    select 1
      from pg_catalog.jsonb_each(v_filas) t, pg_catalog.jsonb_array_elements(t.value) e
     where pg_catalog.jsonb_typeof(e) <> 'object'
        or (t.key <> 'costo_financiero'
            and pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from null
            and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null')
  ) then
    return private.rechazo('invalido', 'solo altas: base_seq debe ser nulo');
  end if;

  begin
    if v_tipo = 'pago' then
      -- Un pago puede llevar solo pesos, solo dólares o ambos en un mismo
      -- guardado, pero al menos una de las dos partes (S7, E5).
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'movimiento_divisa', '[]')) > 1 then
        return private.rechazo('invalido', 'un pago lleva como máximo un movimiento en dólares');
      end if;
      select count(*), count(distinct coalesce(e ->> 'pasivo_id', '')), min(coalesce(e ->> 'pasivo_id', '')),
             count(*) filter (where coalesce(e ->> 'tipo', 'abono') = 'abono'),
             count(*) filter (where (e ->> 'tipo') = 'saldo_a_favor')
        into v_n, v_pasivos, v_mensaje, v_abonos, v_safs
        from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'pago_de_deuda', '[]')) e;
      if v_n > 2 or (v_n > 0 and (v_pasivos <> 1 or v_mensaje = '')) or v_abonos > 1 or v_safs > 1 then
        return private.rechazo('invalido', 'un pago lleva un abono y/o un saldo a favor de un pasivo');
      end if;
      if v_n = 0 and pg_catalog.jsonb_array_length(coalesce(v_filas -> 'movimiento_divisa', '[]')) = 0 then
        return private.rechazo('invalido', 'un pago lleva un abono y/o un saldo a favor de un pasivo');
      end if;
      if v_n > 0 then
        v_pasivo_id := v_mensaje::uuid;
      end if;
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'movimiento_divisa', '[]')) > 0 then
        if v_pasivo_id is null then
          v_pasivo_id := ((v_filas -> 'movimiento_divisa' -> 0) ->> 'pasivo_id')::uuid;
        end if;
        if v_pasivo_id is null or exists (
          select 1 from pg_catalog.jsonb_array_elements(v_filas -> 'movimiento_divisa') e
           where (e ->> 'tipo') is distinct from 'pago'
              or coalesce((e ->> 'pasivo_id')::uuid, v_pasivo_id) is distinct from v_pasivo_id
        ) then
          return private.rechazo('invalido', 'el movimiento en dólares es del pago y de su pasivo');
        end if;
      end if;
      if (select count(*) - count(distinct (e ->> 'id'))
            from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e) > 0 then
        return private.rechazo('invalido', 'un costo aparece dos veces en el lote');
      end if;
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
         where pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from 'number'
           and ((e ->> 'pasivo_id')::uuid is distinct from v_pasivo_id
                or (e ->> 'origen') is distinct from 'manual')
      ) then
        return private.rechazo('invalido', 'los costos del pago son manuales y de su pasivo');
      end if;
    elsif v_tipo = 'pasivo' then
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'pasivo', '[]')) <> 1 then
        return private.rechazo('invalido', 'un lote de alta lleva exactamente un pasivo');
      end if;
      v_fila := v_filas -> 'pasivo' -> 0;
      v_pasivo_id := (v_fila ->> 'id')::uuid;
      -- L6: una alta con dólares exige el pago libre.
      if exists (
        select 1
          from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'tarjeta', '[]')) e
         where coalesce((e ->> 'dolares')::boolean, false)
           and (e ->> 'pago_libre_desde') is null
      ) then
        return private.rechazo('invalido', 'la deuda en dólares exige el pago libre');
      end if;
      if (v_fila ->> 'tipo') in ('tarjeta', 'credito') and (v_fila ->> 'owner_tipo') is distinct from 'miembro' then
        return private.rechazo('invalido', 'tarjeta y crédito son de un miembro');
      end if;
      if (v_fila ->> 'ambito') = 'personal' and (v_fila ->> 'owner_miembro_id')::uuid is distinct from v_actor then
        return private.rechazo('no_autorizado');
      end if;
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'plan_de_cuotas', '[]')) e
         where (e ->> 'origen') not in ('saldo_inicial', 'desembolso')
            or (e ->> 'pasivo_id')::uuid is distinct from v_pasivo_id
            or (e ->> 'tasa_tipo') is distinct from (v_fila ->> 'tasa_tipo')
            or (e ->> 'tasa_ppm') is distinct from (v_fila ->> 'tasa_ppm')
      ) or pg_catalog.jsonb_array_length(coalesce(v_filas -> 'plan_de_cuotas', '[]')) > 1
        or pg_catalog.jsonb_array_length(coalesce(v_filas -> 'movimiento_divisa', '[]')) > 1
        or exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'movimiento_divisa', '[]')) e
         where (e ->> 'tipo') is distinct from 'saldo'
            or coalesce((e ->> 'pasivo_id')::uuid, v_pasivo_id) is distinct from v_pasivo_id
      ) or exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'cuota', '[]')) e
         where (e ->> 'plan_id') is distinct from (v_filas -> 'plan_de_cuotas' -> 0 ->> 'id')
      ) or exists (
        select 1 from pg_catalog.jsonb_each(v_filas) t, pg_catalog.jsonb_array_elements(t.value) e
         where t.key in ('tarjeta', 'credito', 'deuda')
           and (t.key <> (v_fila ->> 'tipo') or (e ->> 'pasivo_id')::uuid is distinct from v_pasivo_id)
      ) then
        return private.rechazo('invalido', 'el plan, las cuotas y el subtipo son de ese pasivo');
      end if;
    elsif v_tipo = 'obligacion' then
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'obligacion', '[]')) <> 1 then
        return private.rechazo('invalido', 'un lote lleva exactamente una obligación');
      end if;
    else
      if pg_catalog.jsonb_array_length(coalesce(v_filas -> 'compra', '[]')) <> 1
         or (v_filas -> 'compra' -> 0 ->> 'obligacion_id') is null
         or (v_filas -> 'compra' -> 0 ->> 'ambito') is distinct from 'hogar'
         or (v_filas -> 'compra' -> 0 ->> 'medio_de_pago_id') is null then
        return private.rechazo('invalido', 'el pago de una obligación es una compra de contado del hogar');
      end if;
    end if;

    if v_tipo = 'pago' then
      select pa.ambito, pa.owner_miembro_id into v_ambito, v_dueno
        from public.pasivo pa
       where pa.id = v_pasivo_id and pa.hogar_id = v_hogar_id
         and private.puede_ver(pa.hogar_id, pa.ambito, pa.owner_miembro_id);
      if not found then
        return private.rechazo('invalido', 'pasivo inexistente');
      end if;
    elsif v_tipo = 'pasivo' then
      v_ambito := v_fila ->> 'ambito';
      v_dueno := (v_fila ->> 'owner_miembro_id')::uuid;
    else
      v_ambito := 'hogar';
    end if;

    if v_ambito = 'personal' then
      perform 1 from public.personal_seq
       where hogar_id = v_hogar_id and miembro_id = v_dueno for update;
    else
      perform 1 from public.hogar_seq where hogar_id = v_hogar_id for update;
    end if;
    if v_tipo = 'pago' then
      perform 1 from public.pasivo where id = v_pasivo_id for update;
    end if;

    if v_tipo = 'pago' then
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
         where e ? 'base_seq' and pg_catalog.jsonb_typeof(e -> 'base_seq') <> 'null'
           and not exists (
             select 1 from public.costo_financiero k
              where k.id = (e ->> 'id')::uuid and k.pasivo_id = v_pasivo_id and k.eliminado_en is null)
      ) then
        return private.rechazo('invalido', 'costo inexistente');
      end if;
      if exists (
        select 1 from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
          join public.costo_financiero k on k.id = (e ->> 'id')::uuid
         where pg_catalog.jsonb_typeof(e -> 'base_seq') = 'number'
           and k.seq <> (e ->> 'base_seq')::bigint
      ) then
        return private.rechazo('conflicto', 'el costo cambió en el servidor');
      end if;

      with upd as (
        update public.costo_financiero k
           set monto = (e ->> 'monto')::bigint,
               origen = 'manual',
               actualizado_en = now(),
               actualizado_por = v_actor
          from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e
         where k.id = (e ->> 'id')::uuid
           and pg_catalog.jsonb_typeof(e -> 'base_seq') = 'number'
        returning k.id, k.seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'costo_financiero', 'id', id, 'seq', seq))
        into v_parcial from upd;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.costo_financiero (
          id, hogar_id, tipo, monto, fecha_causacion, pasivo_id, medio_de_pago_id, cuota_id,
          origen, descripcion, registrado_por, actualizado_por)
        select k.id, v_hogar_id, k.tipo, k.monto, k.fecha_causacion, v_pasivo_id, null, k.cuota_id,
               'manual', k.descripcion, v_actor, v_actor
          from pg_catalog.jsonb_array_elements(coalesce(v_filas -> 'costo_financiero', '[]')) e,
               pg_catalog.jsonb_to_record(e) as k (
                 id uuid, tipo text, monto bigint, fecha_causacion date, cuota_id uuid, descripcion text)
         where pg_catalog.jsonb_typeof(e -> 'base_seq') is distinct from 'number'
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'costo_financiero', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.pago_de_deuda (
          id, hogar_id, pasivo_id, tipo, cuota_id, medio_de_pago_id, monto, fecha, nota,
          incluir_en_gastos, categoria_gasto_id, periodo_cubierto, registrado_por, actualizado_por)
        select g.id, v_hogar_id, v_pasivo_id, coalesce(g.tipo, 'abono'), g.cuota_id, g.medio_de_pago_id,
               g.monto, g.fecha, g.nota,
               coalesce(g.incluir_en_gastos, false),
               case when coalesce(g.incluir_en_gastos, false) then g.categoria_gasto_id else null end,
               g.periodo_cubierto,
               v_actor, v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'pago_de_deuda') as g (
            id uuid, tipo text, cuota_id uuid, medio_de_pago_id uuid, monto bigint, fecha date, nota text,
            incluir_en_gastos boolean, categoria_gasto_id uuid, periodo_cubierto text)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'pago_de_deuda', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.movimiento_divisa (
          id, hogar_id, pasivo_id, tipo, fecha, centavos, monto_cop, medio_de_pago_id,
          periodo_cubierto, nota, incluir_en_gastos, categoria_gasto_id,
          registrado_por, actualizado_por)
        select m.id, v_hogar_id, v_pasivo_id, 'pago', m.fecha, m.centavos, m.monto_cop,
               m.medio_de_pago_id, m.periodo_cubierto, m.nota,
               coalesce(m.incluir_en_gastos, false),
               case when coalesce(m.incluir_en_gastos, false) then m.categoria_gasto_id else null end,
               v_actor, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'movimiento_divisa', '[]')) as m (
            id uuid, fecha date, centavos bigint, monto_cop bigint, medio_de_pago_id uuid,
            periodo_cubierto text, nota text, incluir_en_gastos boolean, categoria_gasto_id uuid)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'movimiento_divisa', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'pasivo' then
      with ins as (
        insert into public.pasivo (
          id, hogar_id, tipo, nombre, ambito, owner_tipo, owner_miembro_id, tasa_tipo, tasa_ppm, actualizado_por)
        select p.id, v_hogar_id, p.tipo, p.nombre, coalesce(p.ambito, 'hogar'), p.owner_tipo,
               p.owner_miembro_id, p.tasa_tipo, p.tasa_ppm, v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'pasivo') as p (
            id uuid, tipo text, nombre text, ambito text, owner_tipo text, owner_miembro_id uuid,
            tasa_tipo text, tasa_ppm integer)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'pasivo', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.tarjeta (pasivo_id, hogar_id, franquicia, ultimos_4, dia_corte, dia_pago, cupo, pago_libre_desde, dolares, actualizado_por)
        select t.pasivo_id, v_hogar_id, t.franquicia, t.ultimos_4, t.dia_corte, t.dia_pago, t.cupo, t.pago_libre_desde,
               coalesce(t.dolares, false), v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'tarjeta', '[]')) as t (
            pasivo_id uuid, franquicia text, ultimos_4 text, dia_corte smallint, dia_pago smallint, cupo bigint,
            pago_libre_desde date, dolares boolean)
        returning pasivo_id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'tarjeta', 'id', pasivo_id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.credito (pasivo_id, hogar_id, entidad, referencia, actualizado_por)
        select c.pasivo_id, v_hogar_id, c.entidad, c.referencia, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'credito', '[]')) as c (
            pasivo_id uuid, entidad text, referencia text)
        returning pasivo_id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'credito', 'id', pasivo_id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.deuda (pasivo_id, hogar_id, acreedor, actualizado_por)
        select d.pasivo_id, v_hogar_id, d.acreedor, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'deuda', '[]')) as d (pasivo_id uuid, acreedor text)
        returning pasivo_id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'deuda', 'id', pasivo_id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.plan_de_cuotas (
          id, hogar_id, pasivo_id, origen, compra_id, fecha_inicio, capital, sistema,
          n_cuotas, fecha_primera_cuota, tasa_tipo, tasa_ppm, actualizado_por)
        select p.id, v_hogar_id, p.pasivo_id, p.origen, null, p.fecha_inicio, p.capital,
               coalesce(p.sistema, 'sin_calendario'), p.n_cuotas, p.fecha_primera_cuota,
               p.tasa_tipo, p.tasa_ppm, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'plan_de_cuotas', '[]')) as p (
            id uuid, pasivo_id uuid, origen text, fecha_inicio date, capital bigint, sistema text,
            n_cuotas smallint, fecha_primera_cuota date, tasa_tipo text, tasa_ppm integer)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'plan_de_cuotas', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      with ins as (
        insert into public.cuota (id, hogar_id, plan_id, numero, fecha_vencimiento, capital, actualizado_por)
        select c.id, v_hogar_id, c.plan_id, c.numero, c.fecha_vencimiento, c.capital, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'cuota', '[]')) as c (
            id uuid, plan_id uuid, numero smallint, fecha_vencimiento date, capital bigint)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'cuota', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

      -- Ajuste de saldo en dólares que acompaña al alta (E5): no es compra ni
      -- costo. El libro se valida diferido.
      with ins as (
        insert into public.movimiento_divisa (
          id, hogar_id, pasivo_id, tipo, fecha, centavos, registrado_por, actualizado_por)
        select m.id, v_hogar_id, v_pasivo_id, 'saldo', m.fecha, m.centavos, v_actor, v_actor
          from pg_catalog.jsonb_to_recordset(coalesce(v_filas -> 'movimiento_divisa', '[]')) as m (
            id uuid, fecha date, centavos bigint)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'movimiento_divisa', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    elsif v_tipo = 'obligacion' then
      with ins as (
        insert into public.obligacion (
          id, hogar_id, nombre, categoria_id, monto_estimado, dia_vencimiento, periodicidad,
          mes_inicio, medio_sugerido_id, activa, actualizado_por)
        select o.id, v_hogar_id, o.nombre, o.categoria_id, o.monto_estimado, o.dia_vencimiento,
               o.periodicidad, o.mes_inicio, o.medio_sugerido_id, coalesce(o.activa, true), v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'obligacion') as o (
            id uuid, nombre text, categoria_id uuid, monto_estimado bigint, dia_vencimiento smallint,
            periodicidad text, mes_inicio text, medio_sugerido_id uuid, activa boolean)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'obligacion', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);

    else
      with ins as (
        insert into public.compra (
          id, hogar_id, fecha, descripcion, monto_total, categoria_id, ambito, miembro_id,
          pago_tipo, medio_de_pago_id, registrado_por, origen, obligacion_id, periodo, actualizado_por)
        select x.id, v_hogar_id, x.fecha, x.descripcion, x.monto_total, x.categoria_id, 'hogar', null,
               'contado', x.medio_de_pago_id, v_actor, 'manual', x.obligacion_id, x.periodo, v_actor
          from pg_catalog.jsonb_to_recordset(v_filas -> 'compra') as x (
            id uuid, fecha date, descripcion text, monto_total bigint, categoria_id uuid,
            medio_de_pago_id uuid, obligacion_id uuid, periodo text)
        returning id, seq
      )
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tabla', 'compra', 'id', id, 'seq', seq))
        into v_parcial from ins;
      v_salida := v_salida || coalesce(v_parcial, '[]'::jsonb);
    end if;

    set constraints all immediate;

    v_resultado := pg_catalog.jsonb_build_object('estado', 'aplicado', 'filas', v_salida);
    insert into public.lote_aplicado (hogar_id, autor_miembro_id, lote_id, resultado, rpc)
    values (v_hogar_id, v_actor, v_lote_id, v_resultado, 'sync_push_obligaciones');

    set constraints all deferred;
  exception
    when unique_violation then
      get stacked diagnostics v_restriccion = constraint_name;
      -- Defensa en profundidad: si el recibo del mismo lote se insertó en
      -- paralelo, el choque de clave responde el mismo motivo.
      if v_restriccion = 'lote_aplicado_pkey' then
        return private.rechazo_lote_ajeno('sync_push_obligaciones', v_hogar_id, v_actor, v_lote_id, v_rpc);
      end if;
      return private.rechazo('duplicado', v_restriccion);
    when integrity_constraint_violation or data_exception then
      get stacked diagnostics v_restriccion = constraint_name, v_mensaje = message_text;
      return private.rechazo('invalido', coalesce(nullif(v_restriccion, ''), v_mensaje));
  end;

  return v_resultado;
end;
$$;


-- ---------------------------------------------------------------------------
-- Exportación (E7): ambos alcances incluyen `movimiento_divisa` con la
-- visibilidad de `pago_de_deuda`. Últimos cuerpos en 20261126090000_balance.sql.
-- ---------------------------------------------------------------------------


create or replace function private.exportar_hogar_datos(p_hogar_id uuid, p_fecha date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'alcance', 'hogar',
    'fecha', p_fecha::text,
    'tablas', pg_catalog.jsonb_build_object(
      'hogar', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.hogar t where t.id = p_hogar_id), '[]'::jsonb),
      'miembro', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.miembro t where t.hogar_id = p_hogar_id), '[]'::jsonb),
      'categoria', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.categoria t where t.hogar_id = p_hogar_id), '[]'::jsonb),
      'medio_de_pago', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.medio_de_pago t where t.hogar_id = p_hogar_id), '[]'::jsonb),
      'pasivo', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.pasivo t where t.hogar_id = p_hogar_id and t.ambito = 'hogar'), '[]'::jsonb),
      'tarjeta', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.tarjeta t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'hogar'
      ), '[]'::jsonb),
      'credito', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.credito t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'hogar'
      ), '[]'::jsonb),
      'deuda', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.deuda t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'hogar'
      ), '[]'::jsonb),
      'plan_de_cuotas', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.plan_de_cuotas t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'hogar'
      ), '[]'::jsonb),
      'cuota', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.cuota t
          join public.plan_de_cuotas pl on pl.id = t.plan_id
          join public.pasivo pa on pa.id = pl.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'hogar'
      ), '[]'::jsonb),
      'pago_de_deuda', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.pago_de_deuda t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'hogar'
      ), '[]'::jsonb),
      'movimiento_divisa', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.movimiento_divisa t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'hogar'
      ), '[]'::jsonb),
      'costo_financiero', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.costo_financiero t
          left join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id
           and (t.pasivo_id is null or pa.ambito = 'hogar')
      ), '[]'::jsonb),
      'compra', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.compra t where t.hogar_id = p_hogar_id and t.ambito = 'hogar'), '[]'::jsonb),
      'obligacion', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.obligacion t where t.hogar_id = p_hogar_id), '[]'::jsonb),
      'ingreso', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.ingreso t where t.hogar_id = p_hogar_id), '[]'::jsonb),
      'recepcion_ingreso', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.recepcion_ingreso t where t.hogar_id = p_hogar_id), '[]'::jsonb),
      'aporte', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.aporte t where t.hogar_id = p_hogar_id), '[]'::jsonb),
      'alias_comercio', coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq) from public.alias_comercio t where t.hogar_id = p_hogar_id), '[]'::jsonb)
    )
  );
$$;


create or replace function private.exportar_personal_datos(p_hogar_id uuid, p_miembro_id uuid, p_fecha date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'alcance', 'personal',
    'fecha', p_fecha::text,
    'tablas', pg_catalog.jsonb_build_object(
      'pasivo', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.pasivo t
         where t.hogar_id = p_hogar_id and t.ambito = 'personal' and t.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'tarjeta', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.tarjeta t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'credito', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.credito t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'deuda', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.deuda t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'plan_de_cuotas', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.plan_de_cuotas t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'cuota', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.cuota t
          join public.plan_de_cuotas pl on pl.id = t.plan_id
          join public.pasivo pa on pa.id = pl.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'pago_de_deuda', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.pago_de_deuda t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'movimiento_divisa', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.movimiento_divisa t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'costo_financiero', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.costo_financiero t
          join public.pasivo pa on pa.id = t.pasivo_id
         where t.hogar_id = p_hogar_id and pa.ambito = 'personal' and pa.owner_miembro_id = p_miembro_id
      ), '[]'::jsonb),
      'compra', coalesce((
        select pg_catalog.jsonb_agg(to_jsonb(t) order by t.seq)
          from public.compra t
         where t.hogar_id = p_hogar_id and t.ambito = 'personal' and t.miembro_id = p_miembro_id
      ), '[]'::jsonb)
    )
  );
$$;


-- ---------------------------------------------------------------------------
-- RLS y privilegios de la tabla nueva. Lectura solo para el miembro que ve el
-- pasivo; escritura solo por RPC (sin grants de insert/update/delete); nada
-- para anon.
-- ---------------------------------------------------------------------------

alter table public.movimiento_divisa enable row level security;

create policy movimiento_divisa_select on public.movimiento_divisa
  for select to authenticated
  using (private.puede_ver_pasivo(pasivo_id));

revoke all on table public.movimiento_divisa from anon, authenticated;
grant select on table public.movimiento_divisa to authenticated;

revoke all on function private.saldo_divisa(uuid), private.verificar_divisa(uuid),
  private.verificar_divisa_apagada(uuid), private.validar_movimiento_divisa()
  from public, anon, authenticated;

-- Las RPC recreadas conservan sus privilegios; se reafirman aquí como el resto
-- de las migraciones.
revoke all on function public.sync_push(jsonb), public.sync_push_obligaciones(jsonb),
  public.editar_pasivo(uuid, bigint, jsonb), public.anular_compra(uuid),
  public.eliminar_pasivo(uuid)
  from public, anon;
grant execute on function public.sync_push(jsonb), public.sync_push_obligaciones(jsonb),
  public.editar_pasivo(uuid, bigint, jsonb), public.anular_compra(uuid),
  public.eliminar_pasivo(uuid)
  to authenticated;

revoke all on function private.exportar_hogar_datos(uuid, date),
  private.exportar_personal_datos(uuid, uuid, date)
  from public, anon, authenticated;

