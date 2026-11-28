import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

export type TonoBotonIcono = 'neutral' | 'peligro'
export type TamanoBotonIcono = 'md' | 'sm'

const base =
  'relative inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] border no-underline transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-60'

const tamanos: Record<TamanoBotonIcono, string> = {
  md: 'size-11',
  // 32px visual, 44px hit area through an invisible pseudo-element.
  sm: 'size-8 after:absolute after:-inset-1.5 after:content-[""]',
}

const tonos: Record<TonoBotonIcono, string> = {
  neutral:
    'border-hogar-borde bg-hogar-superficie/90 text-hogar-tinta hover:bg-hogar-superficie',
  peligro:
    'border-hogar-peligro/20 bg-hogar-peligro-suave text-hogar-peligro hover:border-hogar-peligro/40',
}

export function clasesBotonIcono({
  tono = 'neutral',
  variante = 'secundario',
  tamano = 'md',
  className = '',
}: {
  tono?: TonoBotonIcono | undefined
  variante?: 'secundario' | 'fantasma' | undefined
  tamano?: TamanoBotonIcono | undefined
  className?: string | undefined
} = {}): string {
  const borde =
    variante === 'fantasma' ? 'border-transparent bg-transparent' : tonos[tono]
  return `${base} ${tamanos[tamano]} ${borde} ${className}`.trim()
}

export type PropsBotonIcono = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Accessible name. Icon-only controls must always carry one. */
  etiqueta: string
  tono?: TonoBotonIcono | undefined
  variante?: 'secundario' | 'fantasma' | undefined
  tamano?: TamanoBotonIcono | undefined
  ref?: Ref<HTMLButtonElement> | undefined
  children: ReactNode
}

export function BotonIcono({
  etiqueta,
  tono = 'neutral',
  variante = 'secundario',
  tamano = 'md',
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
      className={clasesBotonIcono({ tono, variante, tamano, className })}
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
  tamano = 'md',
  className = '',
  children,
  ...resto
}: Omit<LinkProps, 'className' | 'children'> & {
  etiqueta: string
  tono?: TonoBotonIcono | undefined
  variante?: 'secundario' | 'fantasma' | undefined
  tamano?: TamanoBotonIcono | undefined
  className?: string | undefined
  children: ReactNode
}) {
  return (
    <Link
      aria-label={etiqueta}
      className={clasesBotonIcono({ tono, variante, tamano, className })}
      {...resto}
    >
      {children}
    </Link>
  )
}
