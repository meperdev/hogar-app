import type { ReactNode } from 'react'

export type SegmentoDona = {
  id: string
  valor: number
  color: string
  /** Accessible name of the segment when it is selectable. */
  etiqueta?: string | undefined
}

/**
 * Generic donut: proportional segments with rounded ends, a 2px separation and
 * a center slot. Selecting one segment (`activo`) dims the rest to 35 % over
 * 200 ms. The guest slot is decorative for pointer events but stays readable.
 * The ring keeps the approved mock's breathing inset inside its box (its 120
 * viewBox rendered at 104), so `tamano` is the box and the ring sits 6px in.
 */
export function Dona({
  segmentos,
  tamano = 104,
  anillo = 10,
  separacion = 2,
  pista = 'rgb(255 255 255 / 0.10)',
  activo = null,
  onSeleccionar,
  etiqueta,
  children,
  className = '',
}: {
  segmentos: readonly SegmentoDona[]
  /** Rendered box in px; the ring keeps a 6px inset at 104. */
  tamano?: number | undefined
  anillo?: number | undefined
  separacion?: number | undefined
  pista?: string | undefined
  activo?: string | null | undefined
  onSeleccionar?: ((id: string) => void) | undefined
  etiqueta: string
  children?: ReactNode | undefined
  className?: string | undefined
}) {
  const total = segmentos.reduce((suma, segmento) => suma + Math.max(0, segmento.valor), 0)
  const centro = tamano / 2
  const escala = 0.885
  const radio = Math.max(0, ((tamano - anillo) / 2) * escala)
  const ancho = anillo * escala
  const circunferencia = 2 * Math.PI * radio

  let acumulado = 0
  const arcos = segmentos.map((segmento) => {
    const bruto = total > 0 ? (Math.max(0, segmento.valor) / total) * circunferencia : 0
    const largo = segmentos.length > 1 ? Math.max(0, bruto - separacion) : bruto
    const offset = -acumulado
    acumulado += bruto
    return { segmento, largo, offset }
  })

  return (
    <div
      className={`relative shrink-0 ${className}`.trim()}
      style={{ width: tamano, height: tamano }}
    >
      <svg
        viewBox={`0 0 ${tamano} ${tamano}`}
        width={tamano}
        height={tamano}
        role="group"
        aria-label={etiqueta}
        className="block size-full"
      >
        <g
          fill="none"
          strokeWidth={ancho}
          strokeLinecap="round"
          transform={`rotate(-90 ${centro} ${centro})`}
        >
          <circle cx={centro} cy={centro} r={radio} stroke={pista} />
          {arcos.map(({ segmento, largo, offset }) => {
            const interactivo = Boolean(onSeleccionar)
            const atenuado = activo !== null && activo !== segmento.id
            const alternar = () => onSeleccionar?.(segmento.id)
            return (
              <circle
                key={segmento.id}
                data-segmento={segmento.id}
                cx={centro}
                cy={centro}
                r={radio}
                stroke={segmento.color}
                strokeDasharray={`${largo} ${circunferencia}`}
                strokeDashoffset={offset}
                role={interactivo ? 'button' : undefined}
                tabIndex={interactivo ? 0 : undefined}
                aria-label={interactivo ? segmento.etiqueta : undefined}
                aria-pressed={interactivo ? activo === segmento.id : undefined}
                onClick={interactivo ? alternar : undefined}
                onKeyDown={
                  interactivo
                    ? (evento) => {
                        if (evento.key === 'Enter' || evento.key === ' ') {
                          evento.preventDefault()
                          alternar()
                        }
                      }
                    : undefined
                }
                className={`transition-opacity duration-200 ${
                  interactivo
                    ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2'
                    : ''
                }`.trim()}
                // CSS style so `color-mix()` values resolve: presentation
                // attributes only accept plain colors.
                style={{ stroke: segmento.color, opacity: atenuado ? 0.35 : 1 }}
              />
            )
          })}
        </g>
      </svg>

      {children ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          {children}
        </div>
      ) : null}
    </div>
  )
}
