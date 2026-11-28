import type { ReactNode } from 'react'
import { ChevronAbajo } from '../Iconos'

/**
 * Accessible details/summary with an SVG chevron and height animation.
 * `plano` drops the card chrome so it aligns with the parent's padding.
 */
export function Desplegable({
  titulo,
  children,
  abiertoInicial = false,
  plano = false,
  className = '',
}: {
  titulo: ReactNode
  children: ReactNode
  abiertoInicial?: boolean | undefined
  /** No border or background: the disclosure lives inside a card. */
  plano?: boolean | undefined
  className?: string | undefined
}) {
  const marco = plano
    ? 'bg-transparent'
    : 'rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie'
  const sangria = plano ? 'px-0' : 'px-4'

  return (
    <details
      open={abiertoInicial}
      className={`hogar-desplegable group min-w-0 ${marco} ${className}`.trim()}
    >
      <summary
        className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-base font-medium text-hogar-tinta [&::-webkit-details-marker]:hidden ${sangria}`}
      >
        <span className="min-w-0 break-words">{titulo}</span>
        <ChevronAbajo className="size-4 shrink-0 text-hogar-tinta-suave transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-[var(--ease-out)] group-open:grid-rows-[1fr]">
        <div className="overflow-hidden">
          <div
            className={`py-3 ${sangria} ${plano ? '' : 'border-t border-hogar-borde'}`.trim()}
          >
            {children}
          </div>
        </div>
      </div>
    </details>
  )
}
