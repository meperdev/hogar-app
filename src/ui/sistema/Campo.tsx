import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  type ReactElement,
  type ReactNode,
} from 'react'

/** The field's visible label, so custom controls can title their own surfaces. */
const ContextoEtiquetaCampo = createContext<string | null>(null)

/** Label of the enclosing `Campo`, or null when used outside one. */
export function useEtiquetaCampo(): string | null {
  return useContext(ContextoEtiquetaCampo)
}

/** Control tokens shared by text inputs, selects and money inputs. */
export const claseCampoTexto =
  'min-h-11 w-full min-w-0 max-w-full rounded-[var(--radius-control)] border border-hogar-borde-fuerte bg-hogar-superficie px-3.5 py-2.5 text-[16px] text-hogar-tinta transition-[border-color,box-shadow] duration-150 placeholder:text-hogar-tinta-suave focus:border-hogar-primario focus:ring-[3px] focus:ring-hogar-primario/15 focus:outline-none disabled:bg-hogar-superficie-suave disabled:opacity-70'

/** Help line under a field. Kept as a class so plain <p> call sites match. */
export const claseAyudaCampo = 'm-0 text-xs text-hogar-tinta-suave break-words'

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
    <ContextoEtiquetaCampo.Provider value={etiqueta}>
      <div className={`flex min-w-0 flex-col gap-1.5 ${className}`.trim()}>
        <label htmlFor={id} className="text-sm font-semibold text-hogar-tinta break-words">
          {etiqueta}
        </label>
        {control}
        {ayuda ? (
          <p id={ayudaId} className={`${claseAyudaCampo} leading-snug`}>
            {ayuda}
          </p>
        ) : null}
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="m-0 text-xs leading-snug text-hogar-peligro break-words"
          >
            {error}
          </p>
        ) : null}
      </div>
    </ContextoEtiquetaCampo.Provider>
  )
}
