import type { ReactNode } from 'react'

export type OpcionSegmentada<T extends string> = {
  valor: T
  etiqueta: string
  icono?: ReactNode | undefined
}

/**
 * Segmented control built from aria-pressed buttons with a sliding thumb.
 * The thumb is decorative; state lives on the buttons.
 */
export function ControlSegmentado<T extends string>({
  opciones,
  valor,
  onCambiar,
  etiqueta,
  className = '',
  deshabilitado = false,
}: {
  opciones: readonly OpcionSegmentada<T>[]
  valor: T
  onCambiar: (valor: T) => void
  etiqueta: string
  className?: string | undefined
  deshabilitado?: boolean | undefined
}) {
  const indice = Math.max(
    0,
    opciones.findIndex((opcion) => opcion.valor === valor),
  )
  const cantidad = Math.max(opciones.length, 1)

  return (
    <div
      role="group"
      aria-label={etiqueta}
      className={`relative grid rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-superficie-suave p-1 ${className}`.trim()}
      style={{ gridTemplateColumns: `repeat(${cantidad}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 left-1 rounded-[10px] bg-hogar-superficie shadow-[var(--elev-1)] transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)]"
        style={{
          width: `calc((100% - 8px) / ${cantidad})`,
          transform: `translateX(${indice * 100}%)`,
        }}
      />
      {opciones.map((opcion) => {
        const activa = opcion.valor === valor
        return (
          <button
            key={opcion.valor}
            type="button"
            aria-pressed={activa}
            disabled={deshabilitado}
            onClick={() => onCambiar(opcion.valor)}
            className={`relative z-10 inline-flex min-h-9 min-w-0 cursor-pointer items-center disabled:cursor-not-allowed disabled:opacity-60 justify-center gap-1.5 rounded-[10px] border-0 bg-transparent px-2 text-sm font-medium transition-colors duration-150 ${
              activa ? 'text-hogar-tinta' : 'text-hogar-tinta-suave hover:text-hogar-tinta'
            }`}
          >
            {opcion.icono ? (
              <span aria-hidden="true" className="shrink-0 [&_svg]:size-4">
                {opcion.icono}
              </span>
            ) : null}
            <span className="min-w-0 truncate">{opcion.etiqueta}</span>
          </button>
        )
      })}
    </div>
  )
}
