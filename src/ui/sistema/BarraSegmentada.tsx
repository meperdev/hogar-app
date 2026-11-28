export type SegmentoBarra = {
  id: string
  valor: number
  color: string
}

/**
 * Proportional bar split into rounded segments with a fixed gap (S10.4): the
 * month track in Obligaciones (8px) and the member split in Balance (10px).
 * Widths are exact: every segment takes its share of the track minus the gaps,
 * so the last segment always ends on the right edge. The widths paint with the
 * amounts: no width transition, because animating layout leaves the track
 * catching up after the numbers already changed (S11).
 */
export function BarraSegmentada({
  segmentos,
  etiqueta,
  alto = 8,
  separacion = 3,
  className = '',
}: {
  segmentos: readonly SegmentoBarra[]
  /** Accessible description of the whole split. */
  etiqueta: string
  alto?: 8 | 10 | undefined
  separacion?: 2 | 3 | undefined
  className?: string | undefined
}) {
  const visibles = segmentos.filter((segmento) => segmento.valor > 0)
  const total = visibles.reduce((suma, segmento) => suma + segmento.valor, 0)
  const huecos = Math.max(0, visibles.length - 1)

  return (
    <div
      data-barra-segmentada
      role="img"
      aria-label={etiqueta}
      style={{ height: `${alto}px`, gap: `${separacion}px` }}
      className={`flex w-full items-stretch ${className}`.trim()}
    >
      {total > 0
        ? visibles.map((segmento) => (
            <span
              key={segmento.id}
              data-segmento={segmento.id}
              style={{
                width: `calc((100% - ${separacion * huecos}px) * ${segmento.valor / total})`,
                backgroundColor: segmento.color,
              }}
              className="block rounded-full"
            />
          ))
        : null}
    </div>
  )
}
