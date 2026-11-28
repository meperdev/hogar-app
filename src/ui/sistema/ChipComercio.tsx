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
 * Merchant chip (S9.10): white surface, hairline border, round 28px brand
 * avatar. Selection tints the surface with the brand hue and adds the primary
 * ring plus a check, so the chip never becomes a saturated full-color pill.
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
      style={
        seleccionado
          ? { backgroundColor: `color-mix(in oklab, ${tono} 10%, white)` }
          : undefined
      }
      className={`hogar-chip-comercio inline-flex min-h-11 max-w-[208px] shrink-0 cursor-pointer items-center gap-2 overflow-hidden rounded-full border border-hogar-borde bg-hogar-superficie py-1.5 pr-3.5 pl-1.5 text-left transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.98] ${
        seleccionado
          ? 'hogar-chip-comercio--activo border-hogar-primario shadow-[0_0_0_1.5px_var(--color-hogar-primario)]'
          : 'hover:border-hogar-borde-fuerte'
      } ${className}`.trim()}
    >
      <AvatarMarca
        nombre={nombre}
        color={tono}
        logo={<Logo className="size-4" />}
        tamano={24}
        forma="circulo"
        className="size-7!"
      />
      <span className="min-w-0 truncate text-[14px] leading-tight font-medium text-hogar-tinta">
        {nombre}
      </span>
      {seleccionado ? (
        <span
          data-check
          aria-hidden="true"
          className="ml-0.5 inline-flex size-4 shrink-0 items-center justify-center text-hogar-primario"
        >
          <Check className="size-3.5" />
        </span>
      ) : null}
    </button>
  )
}
