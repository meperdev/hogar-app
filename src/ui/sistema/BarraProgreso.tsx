export type TonoBarra = 'primario' | 'indigo' | 'ambar' | 'peligro'

const tonos: Record<TonoBarra, string> = {
  primario: 'bg-hogar-primario',
  indigo: 'bg-hogar-indigo',
  ambar: 'bg-hogar-ambar',
  peligro: 'bg-hogar-peligro',
}

/** Thin solid progress bar. No stripes. `color` overrides the tone fill. */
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
        className={`h-full rounded-full transition-[width] duration-[var(--dur-base)] ease-[var(--ease-out)] ${
          color ? '' : tonos[tono]
        }`}
        style={{ width: `${porcentaje}%`, ...(color ? { backgroundColor: color } : {}) }}
      />
    </div>
  )
}
