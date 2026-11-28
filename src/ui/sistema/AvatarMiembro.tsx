import type { TamanoAvatar } from './AvatarMarca'
import { colorMiembro } from './coloresMiembro'

const tamanos: Record<TamanoAvatar, string> = {
  24: 'size-6 text-[10px]',
  28: 'size-7 text-[11px]',
  32: 'size-8 text-xs',
  36: 'size-9 text-sm',
  40: 'size-10 text-sm',
}

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const primera = partes[0]!.charAt(0)
  const segunda = partes.length > 1 ? partes[partes.length - 1]!.charAt(0) : ''
  return `${primera}${segunda}`.toUpperCase()
}

/** Call sites that still do not know the member's position keep a stable hue. */
function indicePorNombre(nombre: string): number {
  let acumulado = 0
  for (const caracter of nombre) acumulado = (acumulado + caracter.charCodeAt(0)) % 997
  return acumulado
}

/**
 * Member avatar with initials and the member's identity color (S10.5). The
 * color comes from the member's position in the household, not from the name,
 * so avatars, the balance split and payer chips agree. `claro` paints the light
 * variant used on a brand surface (its ring is the caller's job).
 */
export function AvatarMiembro({
  nombre,
  indice,
  tamano = 32,
  tono = 'suave',
  className = '',
}: {
  nombre: string
  /** Position of the member in the household, starting at 0. */
  indice?: number | undefined
  tamano?: TamanoAvatar | undefined
  tono?: 'suave' | 'claro' | undefined
  className?: string | undefined
}) {
  const identidad = colorMiembro(indice ?? indicePorNombre(nombre))
  const claro = tono === 'claro'

  return (
    <span
      aria-hidden="true"
      style={claro ? { backgroundColor: identidad.claro, color: identidad.tinta } : undefined}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none ${tamanos[tamano]} ${claro ? '' : identidad.avatar} ${className}`.trim()}
    >
      {iniciales(nombre)}
    </span>
  )
}
