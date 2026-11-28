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

/**
 * Hairline between rows. It belongs to the `role="listitem"` wrapper, never to
 * the inner row: `last:` only resolves on a real child of the list. Custom rows
 * that cannot use FilaLista share this so there is one divider geometry.
 */
export function clasesSeparadorFila({ conIcono = false } = {}): string {
  return `relative after:absolute after:right-0 after:bottom-0 after:h-px after:bg-hogar-borde last:after:hidden ${
    conIcono ? 'after:left-[60px]' : 'after:left-4'
  }`
}

export function FilaLista({
  titulo,
  meta,
  valor,
  icono,
  accion,
  pie,
  chevron = false,
  alinear = 'centro',
  seleccionado,
  onClick,
  to,
  className = '',
}: {
  titulo: ReactNode
  meta?: ReactNode | undefined
  valor?: ReactNode | undefined
  icono?: ReactNode | undefined
  accion?: ReactNode | undefined
  /** Extra block under the row, inside the same pressable surface (e.g. a progress bar). */
  pie?: ReactNode | undefined
  chevron?: boolean | undefined
  /** `inicio` top-aligns the trailing value with a multi-line title/meta. */
  alinear?: 'centro' | 'inicio' | undefined
  /** Selection uses the system language: primary edge, tint and aria-pressed. */
  seleccionado?: boolean | undefined
  onClick?: (() => void) | undefined
  /** Router destination: the row renders as a link (keeps open-in-new-tab). */
  to?: string | undefined
  className?: string | undefined
}) {
  const fila = `flex min-h-14 w-full min-w-0 gap-3 px-4 py-3 text-left text-hogar-tinta ${
    alinear === 'inicio' ? 'items-start' : 'items-center'
  }`

  const contenido = (
    <>
      {icono ? <span className="shrink-0 text-hogar-tinta-suave">{icono}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium leading-snug break-words">{titulo}</span>
        {meta ? (
          <span className="mt-0.5 block text-sm leading-snug text-hogar-tinta-suave break-words">
            {meta}
          </span>
        ) : null}
      </span>
      {valor ? <span className="shrink-0 text-right">{valor}</span> : null}
      {accion ? <span className="shrink-0">{accion}</span> : null}
      {chevron ? <ChevronDerecha className="size-4 shrink-0 text-hogar-tinta-suave" /> : null}
    </>
  )

  const cuerpo = pie ? (
    <span className="flex min-w-0 flex-1 flex-col gap-2">
      <span className={fila.replace('px-4 py-3', 'px-0 py-0')}>{contenido}</span>
      <span className="block w-full">{pie}</span>
    </span>
  ) : (
    contenido
  )

  const estado = seleccionado
    ? 'bg-hogar-primario-suave/45 shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]'
    : ''

  return (
    <div role="listitem" className={`${clasesSeparadorFila({ conIcono: Boolean(icono) })} ${className}`.trim()}>
      {to ? (
        <Link
          to={to}
          className={`${fila} ${estado} no-underline transition-colors duration-150 hover:bg-hogar-superficie-suave/60`}
        >
          {contenido}
        </Link>
      ) : onClick ? (
        <button
          type="button"
          aria-pressed={seleccionado === undefined ? undefined : seleccionado}
          onClick={onClick}
          className={`${fila} ${estado} cursor-pointer transition-colors duration-150 hover:bg-hogar-superficie-suave/60`}
        >
          {cuerpo}
        </button>
      ) : (
        <div className={`${fila} ${estado}`.trim()}>{cuerpo}</div>
      )}
    </div>
  )
}
