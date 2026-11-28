import { formatearPesos } from '../../domain/pesos'

export type TamanoMonto = 'sm' | 'lista' | 'md' | 'lg' | 'hero'
export type TonoMonto = 'neutral' | 'positivo' | 'negativo' | 'acento' | 'claro'

const tamanos: Record<TamanoMonto, string> = {
  sm: 'text-sm',
  /** Amounts inside list rows: 15px matches the row title without shouting. */
  lista: 'text-base',
  md: 'text-lg',
  lg: 'text-2xl tracking-[-0.02em]',
  hero: 'text-3xl tracking-[-0.02em]',
}

const tonos: Record<TonoMonto, string> = {
  neutral: 'text-hogar-tinta',
  positivo: 'text-hogar-primario',
  negativo: 'text-hogar-peligro',
  acento: 'text-hogar-indigo',
  /** White ink for amounts that live on a brand surface. */
  claro: 'text-white',
}

/**
 * COP amounts are always integers. `lg` and `hero` de-emphasize the currency
 * sign so the digits carry the hierarchy.
 */
export function Monto({
  valor,
  tamano = 'md',
  tono = 'neutral',
  className = '',
}: {
  valor: number
  tamano?: TamanoMonto | undefined
  tono?: TonoMonto | undefined
  className?: string | undefined
}) {
  const formateado = formatearPesos(valor)
  const signo = formateado.startsWith('-') ? '-' : ''
  const digitos = formateado.slice(signo.length + 1)
  const grande = tamano === 'lg' || tamano === 'hero'

  return (
    <span
      data-monto
      className={`tabular-nums font-semibold leading-none ${tamanos[tamano]} ${tonos[tono]} ${className}`.trim()}
    >
      {signo}
      {grande ? (
        <span className="mr-0.5 text-[0.58em] font-medium text-hogar-tinta-suave">$</span>
      ) : (
        '$'
      )}
      {digitos}
    </span>
  )
}
