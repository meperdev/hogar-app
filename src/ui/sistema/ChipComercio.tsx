import { Check } from '../Iconos'
import { identidadComercio } from '../marcas'
import { AvatarMarca } from './AvatarMarca'

export type PropsChipComercio = {
  nombre: string
  /** Brand base color. Defaults to the identity of a known comercio. */
  color?: string | undefined
  seleccionado?: boolean | undefined
  onElegir: () => void
  ariaLabel?: string | undefined
  className?: string | undefined
}

/**
 * Merchant tile: an 88px rounded square with the brand avatar (40px) centered
 * over the name (up to two lines). Selection uses the system language (primary
 * edge, soft tint) plus a check badge in the corner, so the tile never becomes
 * a saturated full-color block.
 */
export function ChipComercio({
  nombre,
  color,
  seleccionado = false,
  onElegir,
  ariaLabel,
  className = '',
}: PropsChipComercio) {
  const identidad = identidadComercio(nombre)
  const tono = color ?? identidad.fondo
  const { Logo } = identidad

  return (
    <button
      type="button"
      aria-pressed={seleccionado}
      aria-label={ariaLabel ?? nombre}
      data-seleccionado={seleccionado ? 'true' : 'false'}
      onClick={onElegir}
      className={`hogar-chip-comercio relative flex size-[88px] shrink-0 snap-start cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[var(--radius-card)] border bg-hogar-superficie px-1.5 pt-2 pb-1.5 text-center transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
        seleccionado
          ? 'hogar-chip-comercio--activo border-hogar-primario bg-hogar-primario-suave shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]'
          : 'border-hogar-borde hover:border-hogar-borde-fuerte'
      } ${className}`.trim()}
    >
      {seleccionado ? (
        <span
          data-check
          aria-hidden="true"
          className="hogar-pop absolute top-1.5 right-1.5 inline-flex size-[18px] items-center justify-center rounded-full bg-hogar-primario text-white"
        >
          <Check className="size-3" />
        </span>
      ) : null}
      <AvatarMarca
        nombre={nombre}
        color={tono}
        logo={<Logo className="size-5" />}
        tamano={40}
        forma="circulo"
      />
      <span className="line-clamp-2 w-full min-w-0 text-xs leading-tight font-medium break-words text-hogar-tinta">
        {nombre}
      </span>
    </button>
  )
}
