import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import {
  ErrorComercio,
  validarNombreComercio,
  type CategoriaComercioOpcion,
  type ComercioFrecuenteItem,
  type ComerciosPort,
} from '../app/comercios'

const esquemaComercio = z.object({
  id: z.uuid(),
  nombre: z.string(),
  categoria_sugerida_id: z.uuid().nullable(),
  activo: z.boolean(),
  orden: z.number().int().default(0),
  marca: z.string().nullable().optional(),
})

const esquemaMarcaElegida = z.object({ id: z.uuid(), marca: z.string().nullable() })

const esquemaCategoria = z.object({
  id: z.uuid(),
  nombre: z.string(),
  icono: z.string().nullable(),
  orden: z.number().int(),
})

function mapearComercio(fila: z.infer<typeof esquemaComercio>): ComercioFrecuenteItem {
  return {
    id: fila.id,
    nombre: fila.nombre,
    categoriaSugeridaId: fila.categoria_sugerida_id,
    activo: fila.activo,
    orden: fila.orden,
    ...(fila.marca ? { marca: fila.marca } : {}),
  }
}

function errorRpcComercio(error: { code?: string }, porDefecto: string): never {
  if (error.code === '42501') {
    throw new ErrorComercio('Necesitas pertenecer al hogar para administrar comercios.')
  }
  if (error.code === '23505') {
    throw new ErrorComercio('Ya existe un comercio activo con ese nombre.')
  }
  if (error.code === '22023') {
    throw new ErrorComercio('Revisa el nombre o la categoría del comercio.')
  }
  throw new ErrorComercio(porDefecto)
}

export function crearComerciosSupabase(cliente: SupabaseClient): ComerciosPort {
  return {
    async listar(hogarId) {
      const [comerciosRes, categoriasRes] = await Promise.all([
        (async () => {
          const leer = (columnas: string) =>
            cliente
              .from('comercio_frecuente')
              .select(columnas)
              .eq('hogar_id', hogarId)
              .is('eliminado_en', null)
          const nueva = await leer('id,nombre,categoria_sugerida_id,activo,orden,marca')
          // Una base sin `marca` sigue listando los comercios.
          return nueva.error?.code === '42703'
            ? leer('id,nombre,categoria_sugerida_id,activo,orden')
            : nueva
        })(),
        cliente
          .from('categoria')
          .select('id,nombre,icono,orden')
          .eq('hogar_id', hogarId)
          .eq('activa', true)
          .is('eliminado_en', null),
      ])

      if (comerciosRes.error || categoriasRes.error) {
        throw new ErrorComercio('No pudimos cargar los comercios frecuentes. Intenta de nuevo.')
      }

      const comercios = esquemaComercio
        .array()
        .parse(comerciosRes.data)
        .map(mapearComercio)
        .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))

      const categorias: CategoriaComercioOpcion[] = esquemaCategoria
        .array()
        .parse(categoriasRes.data)
        .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))

      return { comercios, categorias }
    },

    async crear(entrada) {
      const nombre = validarNombreComercio(entrada.nombre)
      const { data, error } = await cliente.rpc('crear_comercio_frecuente', {
        p_nombre: nombre,
        p_categoria_sugerida_id: entrada.categoriaSugeridaId,
      })
      if (error) errorRpcComercio(error, 'No pudimos guardar el comercio. Intenta de nuevo.')
      return mapearComercio(esquemaComercio.parse(data))
    },

    async editar(entrada) {
      const nombre = validarNombreComercio(entrada.nombre)
      const { data, error } = await cliente.rpc('editar_comercio_frecuente', {
        p_comercio_id: entrada.comercioId,
        p_nombre: nombre,
        p_categoria_sugerida_id: entrada.categoriaSugeridaId,
      })
      if (error) errorRpcComercio(error, 'No pudimos actualizar el comercio. Intenta de nuevo.')
      return mapearComercio(esquemaComercio.parse(data))
    },

    async cambiarActivo(comercioId, activo) {
      const { data, error } = await cliente.rpc('archivar_comercio_frecuente', {
        p_comercio_id: comercioId,
        p_activo: activo,
      })
      if (error) errorRpcComercio(error, 'No pudimos actualizar el comercio. Intenta de nuevo.')
      return z.object({ id: z.uuid(), activo: z.boolean() }).parse(data)
    },

    async eliminar(comercioId) {
      const { error } = await cliente.rpc('eliminar_comercio_frecuente', {
        p_comercio_id: comercioId,
      })
      if (error?.code === '22023') {
        throw new ErrorComercio('Ese comercio ya no está disponible.')
      }
      if (error) errorRpcComercio(error, 'No pudimos eliminar el comercio. Intenta de nuevo.')
    },

    async elegirMarca(id, marca) {
      const { data, error } = await cliente.rpc('elegir_marca_comercio', {
        p_comercio_id: id,
        p_marca: marca,
      })
      if (error) throw new ErrorComercio('No pudimos guardar el logo. Intenta de nuevo.')
      return esquemaMarcaElegida.parse(data)
    },

    async reordenar(ids) {
      if (ids.length === 0) return
      const { error } = await cliente.rpc('reordenar_comercios_frecuentes', { p_ids: ids })
      if (error) errorRpcComercio(error, 'No pudimos guardar el orden de los comercios. Intenta de nuevo.')
    },
  }
}
