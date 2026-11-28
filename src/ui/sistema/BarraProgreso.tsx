export type TonoBarra = 'primario' | 'indigo' | 'ambar' | 'peligro'

const tonos: Record<TonoBarra, string> = {
  primario: 'bg-hogar-primario',
  indigo: 'bg-hogar-indigo',
  ambar: 'bg-hogar-ambar',
  peligro: 'bg-hogar-peligro',
}

/**
 * Thin solid progress bar. No stripes. `color` overrides the tone fill.
 * The fill carries its value in the paint, with no width transition: animating
 * a layout property both thrashes layout and leaves the bar catching up after
 * the amounts below it already changed (S11).
 */
export function BarraProgreso({
  valor,
  max = 100,
  etiqueta,
  tono = 'primario',
  color,
  className = '',
}: {
  valor: number
  max?: number | undefined
  etiqueta: string
  tono?: TonoBarra | undefined
  /** Explicit fill color (e.g. the category color shared with its dot). */
  color?: string | undefined
  className?: string | undefined
}) {
  const seguroMax = max > 0 ? max : 1
  const acotado = Math.min(Math.max(valor, 0), seguroMax)
  const porcentaje = Math.round((acotado / seguroMax) * 100)

  return (
    <div
      role="progressbar"
      aria-label={etiqueta}
      aria-valuenow={Math.round(acotado)}
      aria-valuemin={0}
      aria-valuemax={Math.round(seguroMax)}
      className={`h-1.5 w-full overflow-hidden rounded-full bg-hogar-superficie-suave ${className}`.trim()}
    >
      <div
        className={`h-full rounded-full ${color ? '' : tonos[tono]}`}
        style={{ width: `${porcentaje}%`, ...(color ? { backgroundColor: color } : {}) }}
      />
    </div>
  )
}
