import { z } from 'zod'

/** Icon ids understood by `IconoCategoria` and validated by the server. */
export const ICONOS_CATEGORIA = [
  'mercado',
  'servicios',
  'arriendo',
  'transporte',
  'salud',
  'mascotas',
  'hogar',
  'entretenimiento',
  'otros',
] as const

export type IconoCategoriaId = (typeof ICONOS_CATEGORIA)[number]

export type CategoriaItem = {
  id: string
  nombre: string
  icono: string | null
  activo: boolean
  orden: number
}

export type NuevaCategoriaEntrada = {
  nombre: string
  icono: IconoCategoriaId
}

export type EditarCategoriaEntrada = {
  categoriaId: string
  nombre: string
  icono: IconoCategoriaId
}

export interface CategoriasPort {
  listar(hogarId: string): Promise<CategoriaItem[]>
  crear(entrada: NuevaCategoriaEntrada): Promise<CategoriaItem>
  editar(entrada: EditarCategoriaEntrada): Promise<CategoriaItem>
  eliminar(categoriaId: string): Promise<void>
  retirar(categoriaId: string): Promise<void>
  reactivar(categoriaId: string): Promise<CategoriaItem>
  reordenar(ids: string[]): Promise<void>
}

export class ErrorCategoria extends Error {}

const esquemaNombre = z.string().trim().min(1).max(80)

export function validarNombreCategoria(nombre: string): string {
  const res = esquemaNombre.safeParse(nombre)
  if (!res.success) {
    throw new ErrorCategoria('Ingresa un nombre de categoría entre 1 y 80 caracteres.')
  }
  return res.data
}
