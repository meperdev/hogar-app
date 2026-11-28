import type { Ref } from 'react'
import { Check } from '../Iconos'
import {
  degradadoTonal,
  etiquetaTipoMedio,
  identidadMedio,
  partesNombreMedio,
  type TipoMedioVisual,
} from '../marcas'
import './tarjetas.css'

export type VarianteTarjetaMedio = 'normal' | 'mini'

/** EMV contact plate: card types only. */
function TableroEmv({ className = '' }: { className?: string | undefined }) {
  return (
    <svg
      data-tablero-emv
      className={className}
      viewBox="0 0 26 19"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="0.75"
        y="0.75"
        width="24.5"
        height="17.5"
        rx="3.25"
        fill="currentColor"
        fillOpacity="0.18"
        strokeOpacity="0.5"
        strokeWidth="1.1"
      />
      <path d="M8.5 1v17M16.5 1v17M1 6.5h7.5M1 12.5h7.5M16.5 6.5H25M16.5 12.5H25" strokeOpacity="0.4" strokeWidth="1" />
    </svg>
  )
}

/** Contactless mark for the medios that are not physical cards. */
function OndasContacto({ className = '' }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 8.5a6 6 0 0 1 0 7" />
      <path d="M11.75 6a10 10 0 0 1 0 12" opacity="0.62" />
      <path d="M15.5 3.5a14 14 0 0 1 0 17" opacity="0.34" />
    </svg>
  )
}

export type PropsTarjetaMedio = {
  /** Accessible name; keeps the stored medio name the screens already announce. */
  nombre: string
  tipo: TipoMedioVisual
  medioId?: string | undefined
  ultimos4?: string | null | undefined
  propietario?: string | null | undefined
  seleccionado?: boolean | undefined
  variante?: VarianteTarjetaMedio | undefined
  ariaLabel?: string | undefined
  onClick?: (() => void) | undefined
  className?: string | undefined
  ref?: Ref<HTMLButtonElement> | undefined
}

/**
 * Payment-method card (S9.9). Same-hue tonal gradient from the brand base,
 * 1px inner highlight, brand logo plus type label, EMV plate for cards, and
 * name, owner and last four digits at the bottom. Selection lifts the card,
 * adds the elev-1 shadow, a 2px primary ring and the one-shot sheen.
 * The mini variant (40x26) is a decorative thumbnail for lists.
 */
export function TarjetaMedio({
  nombre,
  tipo,
  medioId,
  ultimos4,
  propietario,
  seleccionado = false,
  variante = 'normal',
  ariaLabel,
  onClick,
  className = '',
  ref,
}: PropsTarjetaMedio) {
  const identidad = identidadMedio(nombre, tipo)
  const partes = partesNombreMedio(nombre)
  const digitos = ultimos4 ?? partes.ultimos4
  const dueno = propietario ?? partes.propietario
  const estilo = { background: degradadoTonal(identidad.fondo), color: identidad.texto }
  const { Logo } = identidad

  if (variante === 'mini') {
    return (
      <span
        aria-hidden="true"
        data-medio-id={medioId}
        style={estilo}
        className={`hogar-tarjeta-medio hogar-tarjeta-medio--mini ${className}`.trim()}
      >
        <span className="hogar-tarjeta-medio__brillo" aria-hidden="true" />
        <Logo className="hogar-tarjeta-medio__mini-logo" />
      </span>
    )
  }

  return (
    <button
      ref={ref}
      type="button"
      data-medio-id={medioId}
      aria-pressed={seleccionado}
      aria-label={ariaLabel ?? nombre}
      onClick={onClick}
      style={estilo}
      className={`hogar-tarjeta-medio hogar-tarjeta-medio--normal ${
        seleccionado ? 'hogar-tarjeta-medio--activa' : ''
      } ${className}`.trim()}
    >
      <span className="hogar-tarjeta-medio__brillo" aria-hidden="true" />
      <span className="hogar-tarjeta-medio__fila">
        <span className="hogar-tarjeta-medio__marca" aria-hidden="true">
          <Logo className="hogar-tarjeta-medio__logo" />
        </span>
        <span className="hogar-tarjeta-medio__tipo">{etiquetaTipoMedio(nombre, tipo)}</span>
        {seleccionado ? (
          <span data-check className="hogar-pop hogar-tarjeta-medio__check" aria-hidden="true">
            <Check className="size-3" />
          </span>
        ) : null}
      </span>
      <span className="hogar-tarjeta-medio__motivo" aria-hidden="true">
        {tipo === 'tarjeta' ? (
          <TableroEmv className="hogar-tarjeta-medio__chip" />
        ) : (
          <OndasContacto className="hogar-tarjeta-medio__ondas" />
        )}
      </span>
      <span className="hogar-tarjeta-medio__pie">
        <span className="hogar-tarjeta-medio__nombre">{partes.nombre}</span>
        {dueno || digitos ? (
          <span className="hogar-tarjeta-medio__meta">
            {dueno ? <span className="hogar-tarjeta-medio__dueno">{dueno}</span> : null}
            {digitos ? <span className="tabular-nums">{`•• ${digitos}`}</span> : null}
          </span>
        ) : null}
      </span>
    </button>
  )
}
