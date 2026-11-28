import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Papelera } from '../Iconos'
import { Boton } from './Boton'
import { BotonIcono } from './BotonIcono'

export type PropsBotonEliminar = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** Accessible name, required for the icon-only form. */
  etiqueta: string
  children?: ReactNode | undefined
}

/**
 * Destructive action. Always pair it with DialogoConfirmacion naming the object;
 * archive and reactivate are not destructive and do not use it.
 */
export function BotonEliminar({
  etiqueta,
  children,
  className = '',
  ...resto
}: PropsBotonEliminar) {
  if (children) {
    return (
      <Boton
        variante="peligroSuave"
        icono={<Papelera />}
        className={className}
        {...resto}
      >
        {children}
      </Boton>
    )
  }
  return (
    <BotonIcono etiqueta={etiqueta} tono="peligro" className={className} {...resto}>
      <Papelera />
    </BotonIcono>
  )
}
