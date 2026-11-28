import type { ReactNode } from 'react'
import { Boton } from './Boton'
import { BotonEnlace } from './BotonEnlace'

export type AccionEstadoVacio =
  | { etiqueta: string; onClick: () => void }
  | { etiqueta: string; to: string }

/** Empty state: one icon, a title, one sentence and an optional action. */
export function EstadoVacio({
  icono,
  titulo,
  children,
  accion,
  className = '',
}: {
  icono: ReactNode
  titulo: string
  children?: ReactNode | undefined
  accion?: AccionEstadoVacio | undefined
  className?: string | undefined
}) {
  return (
    <div
      className={`flex flex-col items-center gap-3 px-6 py-10 text-center ${className}`.trim()}
    >
      <span aria-hidden="true" className="text-hogar-tinta-suave [&_svg]:size-8">
        {icono}
      </span>
      <h3 className="m-0 text-[17px] font-semibold tracking-[-0.01em] text-hogar-tinta break-words">
        {titulo}
      </h3>
      {children ? (
        <p className="m-0 max-w-[38ch] text-[13px] leading-relaxed text-hogar-tinta-suave break-words">
          {children}
        </p>
      ) : null}
      {accion ? (
        'to' in accion ? (
          <BotonEnlace to={accion.to} variante="secundario" tamano="sm" className="mt-1">
            {accion.etiqueta}
          </BotonEnlace>
        ) : (
          <Boton variante="secundario" tamano="sm" onClick={accion.onClick} className="mt-1">
            {accion.etiqueta}
          </Boton>
        )
      ) : null}
    </div>
  )
}
