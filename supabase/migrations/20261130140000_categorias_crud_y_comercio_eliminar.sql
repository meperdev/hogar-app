-- Catálogos de la casa: CRUD de categorías y eliminación de comercios frecuentes.
--
-- Las categorías dejan de ser solo semilla: el hogar puede crear, editar,
-- eliminar y reactivar las suyas. Eliminar es desactivar (`activa = false`),
-- no borrar la fila: las compras históricas conservan su categoría y el nombre
-- queda libre para crear otra porque el índice único solo cubre las activas.
-- Un comercio frecuente sí se puede borrar (soft delete): es un atajo, no un
-- hecho contable, y sus compras guardan la descripción, no una FK.

-- ---------------------------------------------------------------------------
-- El nombre se puede reutilizar cuando la categoría está eliminada.
-- ---------------------------------------------------------------------------

drop index if exists public.categoria_hogar_nombre_key;

create unique index categoria_hogar_nombre_activa_key
  on public.categoria (hogar_id, pg_catalog.lower(nombre))
  where activa and eliminado_en is null;

-- ---------------------------------------------------------------------------
-- Iconos admitidos por la UI (`IconoCategoria`). La columna sigue siendo text;
-- esta lista es la única validación de escritura.
-- ---------------------------------------------------------------------------

create function private.icono_categoria_valido(p_icono text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_icono is null or p_icono in (
    'mercado', 'servicios', 'arriendo', 'transporte', 'salud',
    'mascotas', 'hogar', 'entretenimiento', 'otros');
$$;

revoke all on function private.icono_categoria_valido(text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Crear categoría
-- ---------------------------------------------------------------------------

create function public.crear_categoria(
  p_nombre text,
  p_icono text default 'otros'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_nombre text := pg_catalog.regexp_replace(coalesce(p_nombre, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_icono text := nullif(pg_catalog.regexp_replace(coalesce(p_icono, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_id uuid;
  v_orden integer;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if not private.nombre_visible(v_nombre) then
    raise exception 'el nombre de la categoría debe tener entre 1 y 80 caracteres'
      using errcode = '22023';
  end if;

  if not private.icono_categoria_valido(v_icono) then
    raise exception 'icono de categoría no válido' using errcode = '22023';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;

  if exists (
    select 1
      from public.categoria c
     where c.hogar_id = v_actor.hogar_id
       and c.eliminado_en is null
       and c.activa
       and pg_catalog.lower(c.nombre) = pg_catalog.lower(v_nombre)
  ) then
    raise exception 'ya existe una categoría activa con ese nombre' using errcode = '23505';
  end if;

  select coalesce(max(c.orden) + 1, 0)
    into v_orden
    from public.categoria c
   where c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null;

  v_id := private.uuid_v7();

  insert into public.categoria (
    id, hogar_id, nombre, icono, orden, activa, actualizado_por
  ) values (
    v_id, v_actor.hogar_id, v_nombre, v_icono, v_orden, true, v_actor.id
  );

  return pg_catalog.jsonb_build_object(
    'id', v_id,
    'nombre', v_nombre,
    'icono', v_icono,
    'activo', true,
    'orden', v_orden
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Editar categoría (nombre e icono; las compras históricas no cambian)
-- ---------------------------------------------------------------------------

create function public.editar_categoria(
  p_categoria_id uuid,
  p_nombre text,
  p_icono text default 'otros'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_nombre text := pg_catalog.regexp_replace(coalesce(p_nombre, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_icono text := nullif(pg_catalog.regexp_replace(coalesce(p_icono, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  v_categoria public.categoria;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_categoria_id is null or not private.nombre_visible(v_nombre) then
    raise exception 'datos de categoría inválidos' using errcode = '22023';
  end if;

  if not private.icono_categoria_valido(v_icono) then
    raise exception 'icono de categoría no válido' using errcode = '22023';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;

  select * into v_categoria
    from public.categoria c
   where c.id = p_categoria_id
     and c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null
   for update;

  if not found then
    raise exception 'categoría no encontrada' using errcode = '22023';
  end if;

  if v_categoria.activa and exists (
    select 1
      from public.categoria c
     where c.hogar_id = v_actor.hogar_id
       and c.id <> v_categoria.id
       and c.eliminado_en is null
       and c.activa
       and pg_catalog.lower(c.nombre) = pg_catalog.lower(v_nombre)
  ) then
    raise exception 'ya existe una categoría activa con ese nombre' using errcode = '23505';
  end if;

  update public.categoria
     set nombre = v_nombre,
         icono = v_icono,
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where id = v_categoria.id
     and hogar_id = v_actor.hogar_id;

  return pg_catalog.jsonb_build_object(
    'id', v_categoria.id,
    'nombre', v_nombre,
    'icono', v_icono,
    'activo', v_categoria.activa,
    'orden', v_categoria.orden
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Eliminar (desactivar) y reactivar categoría
-- ---------------------------------------------------------------------------

create function public.eliminar_categoria(p_categoria_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_categoria public.categoria;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;

  select * into v_categoria
    from public.categoria c
   where c.id = p_categoria_id
     and c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null
   for update;

  if not found then
    raise exception 'categoría no encontrada' using errcode = '22023';
  end if;

  if not v_categoria.activa then
    return pg_catalog.jsonb_build_object('id', v_categoria.id, 'activo', false);
  end if;

  if (
    select count(*)
      from public.categoria c
     where c.hogar_id = v_actor.hogar_id
       and c.eliminado_en is null
       and c.activa
  ) <= 1 then
    raise exception 'el hogar necesita al menos una categoría activa' using errcode = '22023';
  end if;

  update public.categoria
     set activa = false,
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where id = v_categoria.id
     and hogar_id = v_actor.hogar_id;

  -- Un atajo no debe apuntar a una categoría que ya no se puede elegir.
  update public.comercio_frecuente
     set categoria_sugerida_id = null,
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where hogar_id = v_actor.hogar_id
     and categoria_sugerida_id = v_categoria.id
     and eliminado_en is null;

  return pg_catalog.jsonb_build_object('id', v_categoria.id, 'activo', false);
end;
$$;

create function public.reactivar_categoria(p_categoria_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_categoria public.categoria;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;

  select * into v_categoria
    from public.categoria c
   where c.id = p_categoria_id
     and c.hogar_id = v_actor.hogar_id
     and c.eliminado_en is null
   for update;

  if not found then
    raise exception 'categoría no encontrada' using errcode = '22023';
  end if;

  if v_categoria.activa then
    return pg_catalog.jsonb_build_object(
      'id', v_categoria.id,
      'nombre', v_categoria.nombre,
      'icono', v_categoria.icono,
      'activo', true,
      'orden', v_categoria.orden
    );
  end if;

  if exists (
    select 1
      from public.categoria c
     where c.hogar_id = v_actor.hogar_id
       and c.id <> v_categoria.id
       and c.eliminado_en is null
       and c.activa
       and pg_catalog.lower(c.nombre) = pg_catalog.lower(v_categoria.nombre)
  ) then
    raise exception 'ya existe una categoría activa con ese nombre' using errcode = '23505';
  end if;

  update public.categoria
     set activa = true,
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where id = v_categoria.id
     and hogar_id = v_actor.hogar_id;

  return pg_catalog.jsonb_build_object(
    'id', v_categoria.id,
    'nombre', v_categoria.nombre,
    'icono', v_categoria.icono,
    'activo', true,
    'orden', v_categoria.orden
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Eliminar comercio frecuente (incluye duplicados ya archivados)
-- ---------------------------------------------------------------------------

create function public.eliminar_comercio_frecuente(p_comercio_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_actor record;
  v_comercio public.comercio_frecuente;
begin
  if v_usuario_id is null then
    raise exception 'se necesita una sesión autenticada' using errcode = '28000';
  end if;

  select m.id, m.hogar_id into v_actor
    from public.miembro m
   where m.usuario_id = v_usuario_id
     and m.activo
     and m.eliminado_en is null
   limit 1;

  if not found then
    raise exception 'se necesita pertenecer a un hogar activo' using errcode = '42501';
  end if;

  if p_comercio_id is null then
    raise exception 'comercio no encontrado' using errcode = '22023';
  end if;

  perform 1 from public.hogar_seq where hogar_id = v_actor.hogar_id for update;

  select * into v_comercio
    from public.comercio_frecuente cf
   where cf.id = p_comercio_id
     and cf.hogar_id = v_actor.hogar_id
     and cf.eliminado_en is null
   for update;

  if not found then
    raise exception 'comercio no encontrado' using errcode = '22023';
  end if;

  update public.comercio_frecuente
     set activo = false,
         eliminado_en = now(),
         actualizado_en = now(),
         actualizado_por = v_actor.id
   where id = v_comercio.id
     and hogar_id = v_actor.hogar_id;

  return pg_catalog.jsonb_build_object('id', v_comercio.id);
end;
$$;

revoke all on function
  public.crear_categoria(text, text),
  public.editar_categoria(uuid, text, text),
  public.eliminar_categoria(uuid),
  public.reactivar_categoria(uuid),
  public.eliminar_comercio_frecuente(uuid)
  from public, anon;

grant execute on function
  public.crear_categoria(text, text),
  public.editar_categoria(uuid, text, text),
  public.eliminar_categoria(uuid),
  public.reactivar_categoria(uuid),
  public.eliminar_comercio_frecuente(uuid)
  to authenticated;
