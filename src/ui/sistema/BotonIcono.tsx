import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

export type TonoBotonIcono = 'neutral' | 'peligro'

const base =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] border no-underline transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-60'

const tonos: Record<TonoBotonIcono, string> = {
  neutral:
    'border-hogar-borde bg-hogar-superficie/90 text-hogar-tinta hover:bg-hogar-superficie',
  peligro:
    'border-hogar-peligro/20 bg-hogar-peligro-suave text-hogar-peligro hover:border-hogar-peligro/40',
}

export function clasesBotonIcono({
  tono = 'neutral',
  variante = 'secundario',
  className = '',
}: {
  tono?: TonoBotonIcono | undefined
  variante?: 'secundario' | 'fantasma' | undefined
  className?: string | undefined
} = {}): string {
  const borde =
    variante === 'fantasma' ? 'border-transparent bg-transparent' : tonos[tono]
  return `${base} ${borde} ${className}`.trim()
}

export type PropsBotonIcono = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Accessible name. Icon-only controls must always carry one. */
  etiqueta: string
  tono?: TonoBotonIcono | undefined
  variante?: 'secundario' | 'fantasma' | undefined
  ref?: Ref<HTMLButtonElement> | undefined
  children: ReactNode
}

export function BotonIcono({
  etiqueta,
  tono = 'neutral',
  variante = 'secundario',
  className = '',
  type = 'button',
  ref,
  children,
  ...resto
}: PropsBotonIcono) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={etiqueta}
      className={clasesBotonIcono({ tono, variante, className })}
      {...resto}
    >
      {children}
    </button>
  )
}

/** Icon-only router link with the BotonIcono skin. Navigation stays a link. */
export function BotonIconoEnlace({
  etiqueta,
  tono = 'neutral',
  variante = 'secundario',
  className = '',
  children,
  ...resto
}: Omit<LinkProps, 'className' | 'children'> & {
  etiqueta: string
  tono?: TonoBotonIcono | undefined
  variante?: 'secundario' | 'fantasma' | undefined
  className?: string | undefined
  children: ReactNode
}) {
  return (
    <Link aria-label={etiqueta} className={clasesBotonIcono({ tono, variante, className })} {...resto}>
      {children}
    </Link>
  )
}
