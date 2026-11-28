import type { ReactNode } from 'react'

export type VarianteInsignia = 'primario' | 'indigo' | 'ambar' | 'peligro' | 'neutral'

const estilosInsignia: Record<VarianteInsignia, string> = {
  primario: 'border-hogar-primario/20 bg-hogar-primario-suave text-hogar-primario',
  indigo: 'border-hogar-indigo/20 bg-hogar-indigo-suave text-hogar-indigo',
  ambar: 'border-hogar-ambar/25 bg-hogar-ambar-suave text-hogar-ambar',
  peligro: 'border-hogar-peligro/20 bg-hogar-peligro-suave text-hogar-peligro',
  neutral: 'border-hogar-borde-fuerte bg-hogar-superficie-suave text-hogar-tinta',
}

/** Categorical tag only. Status belongs in Estado. */
export function Insignia({
  variante = 'neutral',
  children,
  className = '',
}: {
  variante?: VarianteInsignia | undefined
  children: ReactNode
  className?: string | undefined
}) {
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-semibold leading-snug whitespace-normal break-words ${estilosInsignia[variante]} ${className}`.trim()}
    >
      {children}
    </span>
  )
}
