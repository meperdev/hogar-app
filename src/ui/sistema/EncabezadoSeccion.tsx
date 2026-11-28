import type { ReactNode } from 'react'

/** Section heading with an optional trailing value or action. No eyebrows. */
export function EncabezadoSeccion({
  titulo,
  id,
  valor,
  accion,
  className = '',
}: {
  titulo: string
  /** Lets a section point at this heading with aria-labelledby. */
  id?: string | undefined
  valor?: ReactNode | undefined
  accion?: ReactNode | undefined
  className?: string | undefined
}) {
  return (
    <div className={`flex min-w-0 items-center justify-between gap-3 ${className}`.trim()}>
      <h2 id={id} className="m-0 min-w-0 text-[17px] font-semibold tracking-[-0.01em] text-hogar-tinta break-words">
        {titulo}
      </h2>
      {valor || accion ? (
        <div className="flex shrink-0 items-center gap-2">{valor ?? accion}</div>
      ) : null}
    </div>
  )
}
