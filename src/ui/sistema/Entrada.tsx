import type { InputHTMLAttributes, Ref } from 'react'

const base =
  'min-h-11 w-full min-w-0 max-w-full rounded-[var(--radius-control)] border border-hogar-borde-fuerte bg-hogar-superficie px-3.5 py-2.5 text-[16px] text-hogar-tinta transition-[border-color,box-shadow] duration-150 placeholder:text-hogar-tinta-suave focus:border-hogar-primario focus:ring-[3px] focus:ring-hogar-primario/15 focus:outline-none disabled:bg-hogar-superficie-suave disabled:opacity-70'

/**
 * Text input on the system tokens. 16px keeps iOS from zooming the field.
 * Pairs with `Campo`, which supplies the id and the aria wiring. The single
 * focus treatment is the primary border plus a soft 3px ring; the global
 * outline is suppressed for fields in styles.css.
 */
export function Entrada({
  className = '',
  ref,
  ...resto
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} {...resto} className={`${base} ${className}`.trim()} />
}
