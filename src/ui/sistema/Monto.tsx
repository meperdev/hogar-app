import { formatearPesos } from '../../domain/pesos'

export type TamanoMonto = 'sm' | 'lista' | 'md' | 'lg' | 'hero'
export type TonoMonto = 'neutral' | 'positivo' | 'negativo' | 'acento'

const tamanos: Record<TamanoMonto, string> = {
  sm: 'text-[13px]',
  /** Amounts inside list rows: 15px matches the row title without shouting. */
  lista: 'text-[15px]',
  md: 'text-[17px]',
  lg: 'text-[28px] tracking-[-0.02em]',
  hero: 'text-[34px] tracking-[-0.02em]',
}

const tonos: Record<TonoMonto, string> = {
  neutral: 'text-hogar-tinta',
  positivo: 'text-hogar-primario',
  negativo: 'text-hogar-peligro',
  acento: 'text-hogar-indigo',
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
