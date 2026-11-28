import type { ReactNode } from 'react'
import { Check } from '../Iconos'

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
      className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-hogar-borde bg-hogar-superficie px-3 py-1.5 text-[13px] font-medium leading-snug text-hogar-tinta ${className}`.trim()}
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

/** Selectable chip. Selection shows a check and a primary ring, never a fill. */
export function ChipSeleccion({
  seleccionado,
  onClick,
  children,
  icono,
  etiqueta,
  className = '',
}: {
  seleccionado: boolean
  /** Accessible name when the visible text is not enough (e.g. "3" reads as "3 cuotas"). */
  etiqueta?: string | undefined
  onClick: () => void
  children: ReactNode
  icono?: ReactNode | undefined
  className?: string | undefined
}) {
  return (
    <button
      type="button"
      aria-pressed={seleccionado}
      aria-label={etiqueta}
      onClick={onClick}
      className={`inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-full border bg-hogar-superficie px-3 py-1.5 text-[13px] font-medium leading-snug text-hogar-tinta transition-[border-color,background-color,box-shadow] duration-150 active:scale-[0.98] ${
        seleccionado
          ? 'border-hogar-primario shadow-[0_0_0_1.5px_var(--color-hogar-primario)]'
          : 'border-hogar-borde hover:border-hogar-borde-fuerte'
      } ${className}`.trim()}
    >
      {seleccionado ? <Check className="size-3.5 shrink-0 text-hogar-primario" /> : null}
      {icono ? (
        <span aria-hidden="true" className="shrink-0 [&_svg]:size-3.5">
          {icono}
        </span>
      ) : null}
      <span className="min-w-0 break-words">{children}</span>
    </button>
  )
}
