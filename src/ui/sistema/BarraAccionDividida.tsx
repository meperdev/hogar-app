import type { ReactNode } from 'react'
import { Boton } from './Boton'
import { BotonEnlace } from './BotonEnlace'

type Destino = { to: string; onClick?: never } | { onClick: () => void; to?: never }

export type AccionPrincipalBarra = { etiqueta: string } & Destino

export type AccionSecundariaBarra = {
  /** Accessible name; the button shows only the icon. */
  etiqueta: string
  icono: ReactNode
} & Destino

/**
 * Action bar with a main action and one companion action: both span the full
 * width, split 70/30. The secondary is icon-only and keeps its accessible name.
 */
export function BarraAccionDividida({
  principal,
  secundaria,
}: {
  principal: AccionPrincipalBarra
  secundaria: AccionSecundariaBarra
}) {
  const icono = (
    <span aria-hidden="true" className="inline-flex [&_svg]:size-5">
      {secundaria.icono}
    </span>
  )
  return (
    <div data-barra-dividida className="grid w-full grid-cols-[7fr_3fr] gap-2">
      {principal.to !== undefined ? (
        <BotonEnlace to={principal.to} anchoCompleto className="min-w-0" data-sin-scroll>
          {principal.etiqueta}
        </BotonEnlace>
      ) : (
        <Boton anchoCompleto className="min-w-0" onClick={principal.onClick} data-sin-scroll>
          {principal.etiqueta}
        </Boton>
      )}
      {secundaria.to !== undefined ? (
        <BotonEnlace
          to={secundaria.to}
          variante="secundario"
          anchoCompleto
          aria-label={secundaria.etiqueta}
        >
          {icono}
        </BotonEnlace>
      ) : (
        <Boton
          variante="secundario"
          anchoCompleto
          aria-label={secundaria.etiqueta}
          onClick={secundaria.onClick}
        >
          {icono}
        </Boton>
      )}
    </div>
  )
}
