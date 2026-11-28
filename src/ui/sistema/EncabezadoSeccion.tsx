import type { ReactNode } from 'react'

export type NivelEncabezado = 'seccion' | 'grupo'

/**
 * Section heading with an optional trailing value or action. No eyebrows.
 * `grupo` is the smaller, muted heading for subgroups inside a section.
 */
export function EncabezadoSeccion({
  titulo,
  id,
  nivel = 'seccion',
  valor,
  accion,
  className = '',
}: {
  titulo: string
  /** Lets a section point at this heading with aria-labelledby. */
  id?: string | undefined
  nivel?: NivelEncabezado | undefined
  valor?: ReactNode | undefined
  accion?: ReactNode | undefined
  className?: string | undefined
}) {
  const clasesTitulo =
    nivel === 'grupo'
      ? 'm-0 min-w-0 text-[13px] font-medium text-hogar-tinta-suave break-words'
      : 'm-0 min-w-0 text-[17px] font-semibold tracking-[-0.01em] text-hogar-tinta break-words'

  const Titulo = nivel === 'grupo' ? 'h3' : 'h2'

  return (
    <div className={`flex min-w-0 items-center justify-between gap-3 ${className}`.trim()}>
      <Titulo id={id} className={clasesTitulo}>
        {titulo}
      </Titulo>
      {valor || accion ? (
        <div className="flex shrink-0 items-center gap-2">{valor ?? accion}</div>
      ) : null}
    </div>
  )
}
