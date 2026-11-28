import { AvatarMiembro } from './AvatarMiembro'

export type MiembroPila = {
  nombre: string
  /** Position of the member in the household, so the color matches (S10.5). */
  indice: number
}

/**
 * Overlapping member avatars with a 2px ring in the surface color, plus an
 * optional `+N` slot for the members that do not fit. The stack reads as one
 * image to assistive tech; `etiqueta` names every member it represents.
 */
export function PilaAvatares({
  miembros,
  tamano = 36,
  maximo = 4,
  extra,
  etiqueta,
  anillo = 'ring-white/85',
  className = '',
}: {
  miembros: readonly MiembroPila[]
  tamano?: 32 | 36 | 40 | undefined
  maximo?: number | undefined
  /** Extra members beyond `maximo`; drawn as a `+N` slot. */
  extra?: number | undefined
  etiqueta: string
  /** Ring color: the surface the stack sits on. */
  anillo?: string | undefined
  className?: string | undefined
}) {
  const visibles = miembros.slice(0, Math.max(1, maximo))
  const sobrantes = extra ?? Math.max(0, miembros.length - visibles.length)

  return (
    <div role="img" aria-label={etiqueta} className={`flex items-center ${className}`.trim()}>
      {visibles.map((miembro, posicion) => (
        <span
          key={`${miembro.nombre}-${posicion}`}
          data-pila-avatar
          className={`inline-flex shrink-0 rounded-full ring-2 ${anillo} ${
            posicion > 0 ? '-ml-2.5' : ''
          }`.trim()}
        >
          <AvatarMiembro
            nombre={miembro.nombre}
            indice={miembro.indice}
            tamano={tamano}
            tono="claro"
          />
        </span>
      ))}
      {sobrantes > 0 ? (
        <span
          data-pila-extra
          aria-hidden="true"
          className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white/16 font-semibold leading-none text-white ring-2 ${anillo} -ml-2.5 ${
            tamano === 40 ? 'size-10 text-sm' : tamano === 32 ? 'size-8 text-xs' : 'size-9 text-xs'
          }`.trim()}
        >
          +{sobrantes}
        </span>
      ) : null}
    </div>
  )
}
