import type { TamanoAvatar } from './AvatarMarca'

const tamanos: Record<TamanoAvatar, string> = {
  24: 'size-6 text-[10px]',
  28: 'size-7 text-[11px]',
  32: 'size-8 text-[12px]',
  40: 'size-10 text-[13px]',
}

const paleta = [
  'bg-hogar-primario-suave text-hogar-primario',
  'bg-hogar-indigo-suave text-hogar-indigo',
  'bg-hogar-ambar-suave text-hogar-ambar',
  'bg-hogar-peligro-suave text-hogar-peligro',
  'bg-hogar-superficie-suave text-hogar-tinta-suave',
] as const

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const primera = partes[0]!.charAt(0)
  const segunda = partes.length > 1 ? partes[partes.length - 1]!.charAt(0) : ''
  return `${primera}${segunda}`.toUpperCase()
}

function colorDeterminista(nombre: string): (typeof paleta)[number] {
  let acumulado = 0
  for (const caracter of nombre) acumulado = (acumulado + caracter.charCodeAt(0)) % 997
  return paleta[acumulado % paleta.length]!
}

/** Member avatar with initials and a deterministic color derived from the name. */
export function AvatarMiembro({
  nombre,
  tamano = 32,
  className = '',
}: {
  nombre: string
  tamano?: TamanoAvatar | undefined
  className?: string | undefined
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none ${tamanos[tamano]} ${colorDeterminista(nombre)} ${className}`.trim()}
    >
      {iniciales(nombre)}
    </span>
  )
}
