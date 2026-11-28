import type { ReactNode } from 'react'
import { ChevronDerecha, ChevronIzquierda } from '../Iconos'
import { desplazarPeriodo, formatearPeriodoEs } from '../periodos'
import { clasesBotonIcono } from './BotonIcono'

/**
 * Month stepper on card tokens: previous/next buttons around the formatted
 * period, with optional subtitle and footer slots.
 */
export function SelectorMes({
  periodo,
  onCambiar,
  ariaLabel = 'Cambiar mes calendario',
  subtitulo,
  pie,
}: {
  periodo: string
  onCambiar: (siguiente: string) => void
  ariaLabel?: string | undefined
  subtitulo?: ReactNode | undefined
  pie?: ReactNode | undefined
}) {
  return (
    <div className="shrink-0 overflow-hidden rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie">
      <div
        className="flex items-center justify-between gap-2 p-1.5"
        role="group"
        aria-label={ariaLabel}
      >
        <button
          type="button"
          className={clasesBotonIcono()}
          aria-label="Mes anterior"
          onClick={() => onCambiar(desplazarPeriodo(periodo, -1))}
        >
          <ChevronIzquierda className="size-5" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-center">
          <span className="text-base font-semibold leading-tight text-hogar-tinta">
            {formatearPeriodoEs(periodo)}
          </span>
          {subtitulo ?? null}
        </div>
        <button
          type="button"
          className={clasesBotonIcono()}
          aria-label="Mes siguiente"
          onClick={() => onCambiar(desplazarPeriodo(periodo, 1))}
        >
          <ChevronDerecha className="size-5" />
        </button>
      </div>
      {pie ?? null}
    </div>
  )
}
