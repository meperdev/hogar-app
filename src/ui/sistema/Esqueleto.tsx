import type { ReactNode } from 'react'

/** Static skeleton primitives. Shimmer comes from one CSS keyframe; reduced motion freezes it. */

export function EsqueletoLinea({
  className = '',
}: {
  className?: string | undefined
}) {
  return <span aria-hidden="true" className={`hogar-esqueleto block h-3 rounded-full ${className}`.trim()} />
}

export function EsqueletoBloque({
  className = '',
}: {
  className?: string | undefined
}) {
  return (
    <span
      aria-hidden="true"
      className={`hogar-esqueleto block rounded-[var(--radius-control)] ${className}`.trim()}
    />
  )
}

export function EsqueletoCirculo({
  className = 'size-10',
}: {
  className?: string | undefined
}) {
  return (
    <span
      aria-hidden="true"
      className={`hogar-esqueleto block shrink-0 rounded-full ${className}`.trim()}
    />
  )
}

function Contenedor({ children, className = '' }: { children: ReactNode; className?: string | undefined }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">Cargando</span>
      {children}
    </div>
  )
}

/** Rows that match the geometry of a Lista. */
export function EsqueletoLista({
  filas = 3,
  className = '',
}: {
  filas?: number | undefined
  className?: string | undefined
}) {
  return (
    <Contenedor className={className}>
      <div
        aria-hidden="true"
        className="overflow-hidden rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie"
      >
        {Array.from({ length: filas }, (_, indice) => (
          <div
            key={indice}
            className="flex min-h-14 items-center gap-3 border-b border-hogar-borde px-4 py-3 last:border-b-0"
          >
            <EsqueletoCirculo className="size-8" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <EsqueletoLinea className="w-2/5" />
              <EsqueletoLinea className="h-2.5 w-3/5" />
            </div>
            <EsqueletoLinea className="w-20" />
          </div>
        ))}
      </div>
    </Contenedor>
  )
}

/** A card with a heading line and two content lines. */
export function EsqueletoTarjeta({
  className = '',
}: {
  className?: string | undefined
}) {
  return (
    <Contenedor className={className}>
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-4"
      >
        <EsqueletoLinea className="h-4 w-1/3" />
        <EsqueletoBloque className="h-24 w-full" />
        <EsqueletoLinea className="w-4/5" />
        <EsqueletoLinea className="w-2/3" />
      </div>
    </Contenedor>
  )
}
