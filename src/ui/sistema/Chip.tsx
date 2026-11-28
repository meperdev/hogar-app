import type { ReactNode } from 'react'
import { Check } from '../Iconos'

/**
 * One selection language for the whole system (L15): a selected control keeps
 * its 1px primary border and adds a 1px inset shadow, so the edge reads as an
 * integer 2px, plus the primary-soft tint. Never a fractional outer ring.
 */
export const clasesSeleccion = {
  base: 'border-hogar-borde hover:border-hogar-borde-fuerte',
  activo:
    'border-hogar-primario bg-hogar-primario-suave shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]',
} as const

/** Static categorical chip: white surface, hairline border. */
export function Chip({
  children,
  icono,
  className = '',
}: {
  children: ReactNode
  icono?: ReactNode | undefined
  className?: string | undefined
}) {
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-hogar-borde bg-hogar-superficie px-3 py-1.5 text-sm font-medium leading-snug text-hogar-tinta ${className}`.trim()}
    >
      {icono ? (
        <span aria-hidden="true" className="shrink-0 [&_svg]:size-3.5">
          {icono}
        </span>
      ) : null}
      <span className="min-w-0 break-words">{children}</span>
    </span>
  )
}

/** Selectable chip. Selection uses the system selection language plus a check. */
export function ChipSeleccion({
  seleccionado,
  onClick,
  children,
  icono,
  avatar,
  etiqueta,
  compacto = false,
  className = '',
}: {
  seleccionado: boolean
  /** Dense grids (e.g. 5 equal columns at 320px): centered, tighter gap and padding, 12px text. */
  compacto?: boolean | undefined
  /** Accessible name when the visible text is not enough (e.g. "3" reads as "3 cuotas"). */
  etiqueta?: string | undefined
  onClick: () => void
  children: ReactNode
  icono?: ReactNode | undefined
  /** Leading identity (member/brand avatar). Sized by the caller. */
  avatar?: ReactNode | undefined
  className?: string | undefined
}) {
  return (
    <button
      type="button"
      aria-pressed={seleccionado}
      aria-label={etiqueta}
      onClick={onClick}
      className={`inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center rounded-full border bg-hogar-superficie py-1.5 font-medium leading-snug text-hogar-tinta transition-[border-color,background-color,box-shadow] duration-150 active:scale-[0.98] ${
        compacto ? 'w-full justify-center gap-1 px-0.5 text-xs' : 'gap-1.5 px-3 text-sm'
      } ${seleccionado ? clasesSeleccion.activo : clasesSeleccion.base} ${className}`.trim()}
    >
      {avatar ? <span className="shrink-0">{avatar}</span> : null}
      {icono ? (
        <span aria-hidden="true" className="shrink-0 [&_svg]:size-3.5">
          {icono}
        </span>
      ) : null}
      <span className="min-w-0 break-words">{children}</span>
      {seleccionado ? <Check className="size-3.5 shrink-0 text-hogar-primario" /> : null}
    </button>
  )
}
