import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react'

/**
 * Label + control + help + error wiring. The child control receives the id and
 * the aria-describedby/aria-invalid pair, so callers never wire ids by hand.
 */
export function Campo({
  id,
  etiqueta,
  ayuda,
  error,
  children,
  className = '',
}: {
  id: string
  etiqueta: string
  ayuda?: string | undefined
  error?: string | undefined
  children: ReactNode
  className?: string | undefined
}) {
  const ayudaId = ayuda ? `${id}-ayuda` : undefined
  const errorId = error ? `${id}-error` : undefined
  const descrito = [ayudaId, errorId].filter(Boolean).join(' ') || undefined

  let control = children
  if (isValidElement(children)) {
    control = cloneElement(children as ReactElement<Record<string, unknown>>, {
      id,
      'aria-describedby': descrito,
      'aria-invalid': error ? 'true' : undefined,
    })
  }

  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`.trim()}>
      <label htmlFor={id} className="text-[13px] font-semibold text-hogar-tinta break-words">
        {etiqueta}
      </label>
      {control}
      {ayuda ? (
        <p id={ayudaId} className="m-0 text-[12px] leading-snug text-hogar-tinta-suave break-words">
          {ayuda}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="m-0 text-[12px] leading-snug text-hogar-peligro break-words"
        >
          {error}
        </p>
      ) : null}
    </div>
  )
}
