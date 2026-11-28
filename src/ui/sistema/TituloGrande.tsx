import type { ReactNode } from 'react'

/**
 * Large title for the root tabs (S10.3): 30px/600/-0.025em, one-fact subtitle
 * and an optional trailing slot (the month navigator) aligned to the block's
 * bottom. It is the screen's only `h1`; the shell's compact header title is
 * decorative while this element exists.
 */
export function TituloGrande({
  titulo,
  subtitulo,
  accion,
  className = '',
}: {
  titulo: string
  subtitulo?: ReactNode | undefined
  accion?: ReactNode | undefined
  className?: string | undefined
}) {
  return (
    <div className={`hogar-titulo-grande ${className}`.trim()}>
      <div className="min-w-0 flex-1">
        <h1 className="hogar-titulo-grande__titulo break-words">{titulo}</h1>
        {subtitulo ? <p className="hogar-titulo-grande__subtitulo break-words">{subtitulo}</p> : null}
      </div>
      {accion ? <div className="shrink-0">{accion}</div> : null}
    </div>
  )
}
