import type { SelectHTMLAttributes } from 'react'
import { ChevronAbajo } from '../Iconos'

const base =
  'min-h-11 w-full min-w-0 max-w-full appearance-none rounded-[var(--radius-control)] border border-hogar-borde-fuerte bg-hogar-superficie py-2.5 pr-10 pl-3.5 text-[16px] text-hogar-tinta transition-[border-color,box-shadow] duration-150 focus:border-hogar-primario focus:ring-[3px] focus:ring-hogar-primario/15 focus:outline-none disabled:bg-hogar-superficie-suave disabled:opacity-70'

/**
 * Native select on the Entrada field tokens: 16px text keeps iOS from zooming,
 * 44px tall, with a drawn chevron instead of the platform arrow.
 * Pairs with `Campo`, which supplies the id and the aria wiring.
 */
export function Selector({
  className = '',
  children,
  ...resto
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block min-w-0">
      <select {...resto} className={`${base} ${className}`.trim()}>
        {children}
      </select>
      <ChevronAbajo className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-hogar-tinta-suave" />
    </span>
  )
}
