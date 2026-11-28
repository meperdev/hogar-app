import type { ReactNode, Ref } from 'react'
import { clasesSeleccion } from './Chip'

/**
 * Selectable tile (category grid): icon over label on the control radius.
 * Selection uses the system selection language; the tile has no room for a
 * check without pushing its icon, so the 2px integer edge and tint carry it.
 */
export function TileSeleccion({
  seleccionado,
  onClick,
  children,
  icono,
  className = '',
  ref,
}: {
  seleccionado: boolean
  onClick: () => void
  children: ReactNode
  icono?: ReactNode | undefined
  className?: string | undefined
  ref?: Ref<HTMLButtonElement> | undefined
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={seleccionado}
      onClick={onClick}
      className={`flex min-h-[72px] w-full min-w-0 max-w-full cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[var(--radius-control)] border bg-hogar-superficie px-1.5 py-2 text-center transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
        seleccionado
          ? `${clasesSeleccion.activo} text-hogar-primario`
          : `${clasesSeleccion.base} text-hogar-tinta`
      } ${className}`.trim()}
    >
      {icono ? (
        <span
          aria-hidden="true"
          className={`shrink-0 ${seleccionado ? 'text-hogar-primario' : 'text-hogar-tinta-suave'}`}
        >
          {icono}
        </span>
      ) : null}
      <span className="block w-full min-w-0 text-xs font-medium leading-[1.2] break-words [overflow-wrap:anywhere] line-clamp-2">
        {children}
      </span>
    </button>
  )
}
