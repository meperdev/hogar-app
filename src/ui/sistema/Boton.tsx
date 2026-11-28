import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type VarianteBoton = 'primario' | 'secundario' | 'fantasma' | 'fantasmaPrimario' | 'peligro' | 'peligroSuave'
export type TamanoBoton = 'md' | 'sm'

const base =
  'relative inline-flex max-w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border text-center leading-tight font-semibold whitespace-normal break-words cursor-pointer select-none transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60'

const variantes: Record<VarianteBoton, string> = {
  primario:
    'border-transparent bg-hogar-primario text-white hover:bg-hogar-primario-fuerte',
  secundario:
    'border-hogar-borde-fuerte bg-hogar-superficie text-hogar-tinta hover:bg-hogar-superficie-suave',
  fantasma:
    'border-transparent bg-transparent text-hogar-tinta hover:bg-hogar-superficie-suave',
  /** Text action inside a row: primary ink, tinted hover, no border. */
  fantasmaPrimario:
    'border-transparent bg-transparent text-hogar-primario hover:bg-hogar-primario-suave',
  peligro: 'border-transparent bg-hogar-peligro text-white hover:bg-hogar-peligro-fuerte',
  peligroSuave:
    'border-hogar-peligro/20 bg-hogar-peligro-suave text-hogar-peligro hover:border-hogar-peligro/40',
}

const tamanos: Record<TamanoBoton, string> = {
  md: 'min-h-11 min-w-11 px-4 py-2.5 text-base',
  /** 36px visual, 44px hit area: the transparent after-box pads 4px top/bottom. */
  sm: "min-h-9 min-w-11 px-3 py-2 text-sm after:absolute after:inset-x-0 after:-inset-y-[5px] after:content-['']",
}

/** Class builder shared by Boton and the legacy `claseBoton*` aliases. */
export function clasesBoton({
  variante = 'primario',
  tamano = 'md',
  anchoCompleto = false,
  className = '',
}: {
  variante?: VarianteBoton | undefined
  tamano?: TamanoBoton | undefined
  anchoCompleto?: boolean | undefined
  className?: string | undefined
} = {}): string {
  return `${base} ${variantes[variante]} ${tamanos[tamano]} ${
    anchoCompleto ? 'w-full' : ''
  } ${className}`.trim()
}

export type PropsBoton = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: VarianteBoton | undefined
  tamano?: TamanoBoton | undefined
  icono?: ReactNode | undefined
  cargando?: boolean | undefined
  anchoCompleto?: boolean | undefined
}

export function Boton({
  variante = 'primario',
  tamano = 'md',
  icono,
  cargando = false,
  anchoCompleto = false,
  className = '',
  disabled,
  type = 'button',
  children,
  ...resto
}: PropsBoton) {
  return (
    <button
      type={type}
      data-variante={variante}
      aria-busy={cargando ? 'true' : undefined}
      disabled={disabled || cargando}
      className={clasesBoton({ variante, tamano, anchoCompleto, className })}
      {...resto}
    >
      {cargando ? (
        <span
          data-spinner
          aria-hidden="true"
          className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : icono ? (
        <span aria-hidden="true" className="shrink-0 [&_svg]:size-4">
          {icono}
        </span>
      ) : null}
      {children}
    </button>
  )
}
