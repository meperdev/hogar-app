import { identidadComercio } from '../marcas'
import { AvatarMarca } from './AvatarMarca'

export type PropsChipComercio = {
  nombre: string
  /** Chosen logo; without it the name decides. */
  marca?: string | null | undefined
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
 * edge, soft tint) with no check badge, so the tile never becomes a saturated
 * full-color block.
 */
export function ChipComercio({
  nombre,
  marca,
  color,
  seleccionado = false,
  onElegir,
  ariaLabel,
  className = '',
}: PropsChipComercio) {
  const identidad = identidadComercio(nombre, marca)
  const tono = color ?? identidad.fondo
  const Logo = identidad.Logo

  return (
    <button
      type="button"
      aria-pressed={seleccionado}
      aria-label={ariaLabel ?? nombre}
      title={nombre}
      data-seleccionado={seleccionado ? 'true' : 'false'}
      onClick={onElegir}
      className={`hogar-chip-comercio relative flex size-[88px] shrink-0 snap-start cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[var(--radius-card)] border bg-hogar-superficie px-1.5 pt-1.5 pb-1.5 text-center transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
        seleccionado
          ? 'hogar-chip-comercio--activo border-hogar-primario bg-hogar-primario-suave shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]'
          : 'border-hogar-borde hover:border-hogar-borde-fuerte'
      } ${className}`.trim()}
    >
      <AvatarMarca
        nombre={nombre}
        color={tono}
        logo={Logo ? <Logo className="size-[18px]" /> : undefined}
        tamano={36}
        forma="circulo"
      />
      <span className="line-clamp-2 w-full min-w-0 text-[11px] leading-[1.2] font-medium break-words [overflow-wrap:anywhere] text-hogar-tinta">
        {nombre}
      </span>
    </button>
  )
}
