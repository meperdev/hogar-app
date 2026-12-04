import type { CentavosUsd } from '../../domain/dolares'
import { formatearDolares } from '../../domain/dolares'
import type { TamanoMonto, TonoMonto } from './Monto'

const tamanos: Record<TamanoMonto, string> = {
  sm: 'text-sm',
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
  claro: 'text-white',
}

const PREFIJO = 'US$'

/**
 * USD amounts (S3): same sizes and tones as `Monto`, with the `US$` prefix and
 * always two decimals. Pesos and dollars never share a component.
 */
export function MontoUsd({
  valor,
  tamano = 'md',
  tono = 'neutral',
  className = '',
}: {
  valor: CentavosUsd
  tamano?: TamanoMonto | undefined
  tono?: TonoMonto | undefined
  className?: string | undefined
}) {
  const formateado = formatearDolares(valor)
  const negativo = formateado.startsWith('-')
  const sinSigno = negativo ? formateado.slice(1) : formateado
  const digitos = sinSigno.slice(PREFIJO.length)
  const grande = tamano === 'lg' || tamano === 'hero'

  return (
    <span
      data-monto-usd
      className={`tabular-nums font-semibold leading-none ${tamanos[tamano]} ${tonos[tono]} ${className}`.trim()}
    >
      {negativo ? '-' : ''}
      {grande ? (
        <span className="mr-0.5 text-[0.58em] font-medium text-hogar-tinta-suave">{PREFIJO}</span>
      ) : (
        PREFIJO
      )}
      {digitos}
    </span>
  )
}
