import type { ReactNode } from 'react'
import { ChevronAbajo } from '../Iconos'

/** Accessible details/summary with an SVG chevron and height animation. */
export function Desplegable({
  titulo,
  children,
  abiertoInicial = false,
  className = '',
}: {
  titulo: ReactNode
  children: ReactNode
  abiertoInicial?: boolean | undefined
  className?: string | undefined
}) {
  return (
    <details
      open={abiertoInicial}
      className={`group min-w-0 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie ${className}`.trim()}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[15px] font-medium text-hogar-tinta [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 break-words">{titulo}</span>
        <ChevronAbajo className="size-4 shrink-0 text-hogar-tinta-suave transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-[var(--ease-out)] group-open:grid-rows-[1fr]">
        <div className="overflow-hidden">
          <div className="border-t border-hogar-borde px-4 py-3">{children}</div>
        </div>
      </div>
    </details>
  )
}
