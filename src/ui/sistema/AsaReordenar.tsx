import type { ButtonHTMLAttributes } from 'react'
import { Arrastrar } from '../Iconos'

export type PropsAsaReordenar = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'aria-label'
> & {
  /** Names the row being reordered, e.g. "Reordenar Nequi". */
  etiqueta: string
}

/**
 * Drag handle for reorderable lists. Owns the geometry and the 44px target so
 * medios and comercios never re-declare it.
 */
export function AsaReordenar({ etiqueta, className = '', type = 'button', ...resto }: PropsAsaReordenar) {
  return (
    <button
      {...resto}
      type={type}
      aria-label={etiqueta}
      className={`inline-flex min-h-11 min-w-8 shrink-0 touch-none cursor-grab select-none items-center justify-center rounded-[8px] border-0 bg-transparent px-0.5 text-hogar-tinta-suave hover:bg-hogar-superficie-suave active:cursor-grabbing disabled:opacity-50 ${className}`.trim()}
    >
      <Arrastrar className="size-4" />
    </button>
  )
}
