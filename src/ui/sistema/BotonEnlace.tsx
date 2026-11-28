import type { ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { clasesBoton, type TamanoBoton, type VarianteBoton } from './Boton'

/**
 * A router link that wears the button skin. Links stay links: no button is
 * nested inside an anchor.
 */
export function BotonEnlace({
  variante = 'primario',
  tamano = 'md',
  anchoCompleto = false,
  className = '',
  children,
  ...resto
}: Omit<LinkProps, 'className'> & {
  variante?: VarianteBoton | undefined
  tamano?: TamanoBoton | undefined
  anchoCompleto?: boolean | undefined
  className?: string | undefined
  children: ReactNode
}) {
  return (
    <Link
      data-variante={variante}
      className={`${clasesBoton({ variante, tamano, anchoCompleto })} no-underline ${className}`.trim()}
      {...resto}
    >
      {children}
    </Link>
  )
}
