import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDerecha } from '../Iconos'

/**
 * Inset grouped list: one card, hairline dividers inset to the text line,
 * rows of at least 56px.
 */
export function Lista({
  children,
  etiqueta,
  className = '',
}: {
  children: ReactNode
  etiqueta?: string | undefined
  className?: string | undefined
}) {
  return (
    <div
      role="list"
      aria-label={etiqueta}
      className={`min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie ${className}`.trim()}
    >
      {children}
    </div>
  )
}

export function FilaLista({
  titulo,
  meta,
  valor,
  icono,
  accion,
  chevron = false,
  onClick,
  to,
  className = '',
}: {
  titulo: ReactNode
  meta?: ReactNode | undefined
  valor?: ReactNode | undefined
  icono?: ReactNode | undefined
  accion?: ReactNode | undefined
  chevron?: boolean | undefined
  onClick?: (() => void) | undefined
  /** Router destination: the row renders as a link (keeps open-in-new-tab). */
  to?: string | undefined
  className?: string | undefined
}) {
  const fila =
    'relative flex min-h-14 w-full min-w-0 items-center gap-3 px-4 py-3 text-left text-hogar-tinta after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-hogar-borde last:after:hidden'

  const contenido = (
    <>
      {icono ? <span className="shrink-0 text-hogar-tinta-suave">{icono}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-snug break-words">{titulo}</span>
        {meta ? (
          <span className="mt-0.5 block text-[13px] leading-snug text-hogar-tinta-suave break-words">
            {meta}
          </span>
        ) : null}
      </span>
      {valor ? <span className="shrink-0 text-right">{valor}</span> : null}
      {accion ? <span className="shrink-0">{accion}</span> : null}
      {chevron ? <ChevronDerecha className="size-4 shrink-0 text-hogar-tinta-suave" /> : null}
    </>
  )

  return (
    <div role="listitem" className={className}>
      {to ? (
        <Link
          to={to}
          className={`${fila} no-underline transition-colors duration-150 hover:bg-hogar-superficie-suave/60`}
        >
          {contenido}
        </Link>
      ) : onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={`${fila} cursor-pointer transition-colors duration-150 hover:bg-hogar-superficie-suave/60`}
        >
          {contenido}
        </button>
      ) : (
        <div className={fila}>{contenido}</div>
      )}
    </div>
  )
}
