import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import {
  ErrorCategoria,
  validarNombreCategoria,
  type CategoriaItem,
  type CategoriasPort,
} from '../app/categorias'

const esquemaCategoria = z.object({
  id: z.uuid(),
  nombre: z.string(),
  icono: z.string().nullable(),
  activo: z.boolean(),
  orden: z.number().int(),
})

function mapearCategoria(fila: z.infer<typeof esquemaCategoria>): CategoriaItem {
  return {
    id: fila.id,
    nombre: fila.nombre,
    icono: fila.icono,
    activo: fila.activo,
    orden: fila.orden,
  }
}

function errorRpcCategoria(
  error: { code?: string; message?: string },
  porDefecto: string,
): never {
  if (error.code === '42501') {
    throw new ErrorCategoria('Necesitas pertenecer al hogar para administrar categorías.')
  }
  if (error.code === '23505') {
    throw new ErrorCategoria('Ya existe una categoría activa con ese nombre.')
  }
  if (error.code === '22023') {
    if (error.message?.includes('al menos una categoría activa')) {
      throw new ErrorCategoria('El hogar necesita al menos una categoría activa.')
    }
    throw new ErrorCategoria('Revisa el nombre o el icono de la categoría.')
  }
  throw new ErrorCategoria(porDefecto)
}

export function crearCategoriasSupabase(cliente: SupabaseClient): CategoriasPort {
  return {
    async listar(hogarId) {
      const { data, error } = await cliente
        .from('categoria')
        .select('id,nombre,icono,activo:activa,orden')
        .eq('hogar_id', hogarId)
        .is('eliminado_en', null)
        .eq('retirada_del_catalogo', false)
        .order('orden')
        .order('nombre')

      if (error) {
        throw new ErrorCategoria('No pudimos cargar las categorías. Intenta de nuevo.')
      }

      return esquemaCategoria
        .array()
        .parse(data)
        .map(mapearCategoria)
        .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))
    },

    async crear(entrada) {
      const nombre = validarNombreCategoria(entrada.nombre)
      const { data, error } = await cliente.rpc('crear_categoria', {
        p_nombre: nombre,
        p_icono: entrada.icono,
      })
      if (error) errorRpcCategoria(error, 'No pudimos guardar la categoría. Intenta de nuevo.')
      return mapearCategoria(esquemaCategoria.parse(data))
    },

    async editar(entrada) {
      const nombre = validarNombreCategoria(entrada.nombre)
      const { data, error } = await cliente.rpc('editar_categoria', {
        p_categoria_id: entrada.categoriaId,
        p_nombre: nombre,
        p_icono: entrada.icono,
      })
      if (error) errorRpcCategoria(error, 'No pudimos actualizar la categoría. Intenta de nuevo.')
      return mapearCategoria(esquemaCategoria.parse(data))
    },

    async eliminar(categoriaId) {
      const { error } = await cliente.rpc('eliminar_categoria', {
        p_categoria_id: categoriaId,
      })
      if (error) errorRpcCategoria(error, 'No pudimos eliminar la categoría. Intenta de nuevo.')
    },

    async reactivar(categoriaId) {
      const { data, error } = await cliente.rpc('reactivar_categoria', {
        p_categoria_id: categoriaId,
      })
      if (error) errorRpcCategoria(error, 'No pudimos reactivar la categoría. Intenta de nuevo.')
      return mapearCategoria(esquemaCategoria.parse(data))
    },

    async retirar(categoriaId) {
      const { error } = await cliente.rpc('retirar_categoria', { p_categoria_id: categoriaId })
      if (error) errorRpcCategoria(error, 'No pudimos eliminar la categoría. Intenta de nuevo.')
    },

    async reordenar(ids) {
      const { error } = await cliente.rpc('reordenar_categorias', { p_ids: ids })
      if (error) throw new ErrorCategoria('No pudimos guardar el orden. Recarga las categorías e intenta de nuevo.')
    },
  }
}
