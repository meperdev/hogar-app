import type { ReactNode } from 'react'

export type TamanoAvatar = 24 | 28 | 32 | 36 | 40

const tamanos: Record<TamanoAvatar, string> = {
  24: 'size-6 text-[10px]',
  28: 'size-7 text-[11px]',
  32: 'size-8 text-xs',
  36: 'size-9 text-xs',
  40: 'size-10 text-sm',
}

/**
 * Brand logo tile for merchants and payment methods. The color is the brand
 * hue; the tile tints it instead of painting a saturated block.
 */
export function AvatarMarca({
  nombre,
  color = '#0f5c48',
  logo,
  tamano = 32,
  forma = 'squircle',
  className = '',
}: {
  nombre: string
  color?: string | undefined
  logo?: ReactNode | undefined
  tamano?: TamanoAvatar | undefined
  forma?: 'circulo' | 'squircle' | undefined
  className?: string | undefined
}) {
  return (
    <span
      aria-hidden="true"
      style={{
        backgroundColor: `color-mix(in oklab, ${color} 12%, white)`,
        color,
      }}
      className={`inline-flex shrink-0 items-center justify-center font-semibold leading-none ${
        forma === 'circulo' ? 'rounded-full' : 'rounded-[10px]'
      } ${tamanos[tamano]} ${className}`.trim()}
      title={nombre}
    >
      {logo ?? nombre.trim().charAt(0).toUpperCase()}
    </span>
  )
}
