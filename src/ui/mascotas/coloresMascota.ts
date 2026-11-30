import type { ColorMascota } from '../../domain/mascotas'

/**
 * Single source of truth for the pet color palette (S7): the 10 most common
 * colors plus white and black. The domain and the sync lot only keep the ids;
 * hex values, Spanish display names and the ink that stays legible on each
 * swatch live here.
 */
export type ColorMascotaUi = {
  id: ColorMascota
  /** Display name for `aria-label`, e.g. "Color Rojo". */
  nombre: string
  hex: string
  /** Icon/ink color that stays legible on `hex` (dark ink on light colors). */
  tinta: '#161e1b' | '#ffffff'
}

export const COLORES_MASCOTA_UI: readonly ColorMascotaUi[] = [
  { id: 'rojo', nombre: 'Rojo', hex: '#E5484D', tinta: '#ffffff' },
  { id: 'naranja', nombre: 'Naranja', hex: '#F76B15', tinta: '#161e1b' },
  { id: 'amarillo', nombre: 'Amarillo', hex: '#FFC53D', tinta: '#161e1b' },
  { id: 'verde', nombre: 'Verde', hex: '#46A758', tinta: '#ffffff' },
  { id: 'celeste', nombre: 'Celeste', hex: '#0EA5E9', tinta: '#161e1b' },
  { id: 'azul', nombre: 'Azul', hex: '#3E63DD', tinta: '#ffffff' },
  { id: 'morado', nombre: 'Morado', hex: '#8E4EC6', tinta: '#ffffff' },
  { id: 'rosado', nombre: 'Rosado', hex: '#E93D82', tinta: '#ffffff' },
  { id: 'cafe', nombre: 'Café', hex: '#8D5B3E', tinta: '#ffffff' },
  { id: 'gris', nombre: 'Gris', hex: '#8B8D98', tinta: '#161e1b' },
  { id: 'blanco', nombre: 'Blanco', hex: '#FFFFFF', tinta: '#161e1b' },
  { id: 'negro', nombre: 'Negro', hex: '#18181B', tinta: '#ffffff' },
]

export function colorMascotaUi(id: ColorMascota): ColorMascotaUi {
  const encontrado = COLORES_MASCOTA_UI.find((color) => color.id === id)
  // The domain validates the id, so a miss is a programming error, not input.
  if (!encontrado) throw new RangeError(`Color de mascota desconocido: ${id}`)
  return encontrado
}

export type PerfilColorMascota = {
  backgroundColor: string
  backgroundImage?: string
  color: string
}

/**
 * Swatch background for a pet color profile (S4). One color stays a solid
 * dot; two or three colors split the circle in equal conic slices in the order
 * the user chose. The multi-color icon switches to white with a soft drop
 * shadow so it reads across both light and dark slices.
 */
export function perfilColorMascota(
  colores: readonly ColorMascota[],
): PerfilColorMascota | null {
  const ui = colores.map((id) => colorMascotaUi(id))
  const primero = ui[0]
  if (!primero) return null
  if (ui.length === 1) {
    return { backgroundColor: primero.hex, color: primero.tinta }
  }
  const paso = 100 / ui.length
  const paradas = ui
    .map((color, indice) => `${color.hex} ${indice * paso}% ${(indice + 1) * paso}%`)
    .join(', ')
  return {
    backgroundColor: primero.hex,
    backgroundImage: `conic-gradient(${paradas})`,
    color: '#ffffff',
  }
}
