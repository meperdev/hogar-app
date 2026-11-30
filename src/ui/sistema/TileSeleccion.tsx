import type { HTMLAttributes, ReactNode, Ref } from 'react'
import { clasesSeleccion } from './Chip'

export type TonoTile = 'claro' | 'marca'

/**
 * Selectable tile: icon over label.
 * - `claro` (default): white control on the page (category grid). Selection
 *   uses the system language; there is no room for a check without pushing the
 *   icon, so the 2px integer edge and tint carry it.
 * - `marca`: translucent white tile on a `SuperficieMarca` (pet filter in the
 *   Mascotas hero); the icon sits in a light circle.
 * `insignia` renders top-right (e.g. an alert dot) and is decorative: the
 * caller states the same fact in text elsewhere.
 */
export function TileSeleccion({
  seleccionado,
  onClick,
  children,
  icono,
  insignia,
  tono = 'claro',
  className = '',
  disabled = false,
  ref,
  ...resto
}: Omit<HTMLAttributes<HTMLButtonElement>, 'onClick' | 'children'> & {
  seleccionado: boolean
  onClick: () => void
  children: ReactNode
  icono?: ReactNode | undefined
  insignia?: ReactNode | undefined
  tono?: TonoTile | undefined
  className?: string | undefined
  disabled?: boolean | undefined
  ref?: Ref<HTMLButtonElement> | undefined
}) {
  const marca = tono === 'marca'
  const superficie = marca
    ? `rounded-[var(--radius-card)] py-2 ${
        seleccionado
          ? 'border-white/70 bg-white/20 text-white'
          : 'border-transparent bg-white/8 text-white/80 hover:bg-white/14'
      }`
    : `min-h-[72px] rounded-[var(--radius-control)] bg-hogar-superficie px-1.5 py-2 ${
        seleccionado
          ? `${clasesSeleccion.activo} text-hogar-primario`
          : `${clasesSeleccion.base} text-hogar-tinta`
      }`

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={seleccionado}
      onClick={onClick}
      disabled={disabled}
      {...resto}
      className={`relative flex w-full min-w-0 max-w-full cursor-pointer flex-col disabled:cursor-not-allowed disabled:opacity-60 items-center justify-center gap-1.5 overflow-hidden border text-center transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${superficie} ${className}`.trim()}
    >
      {insignia ? <span className="absolute top-1.5 right-2">{insignia}</span> : null}
      {icono ? (
        <span
          aria-hidden="true"
          className={
            marca
              ? 'grid size-11 shrink-0 place-items-center rounded-full bg-white/16 text-white'
              : `shrink-0 ${seleccionado ? 'text-hogar-primario' : 'text-hogar-tinta-suave'}`
          }
        >
          {icono}
        </span>
      ) : null}
      <span
        className={`block w-full min-w-0 text-xs font-medium leading-[1.2] ${
          marca ? 'truncate leading-snug max-[389px]:text-[11px] max-[389px]:tracking-[-0.01em]' : 'break-words [overflow-wrap:anywhere] line-clamp-2'
        }`}
      >
        {children}
      </span>
    </button>
  )
}
