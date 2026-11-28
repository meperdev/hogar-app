import type { ReactNode } from 'react'

export type VarianteAviso = 'primario' | 'indigo' | 'ambar' | 'peligro'

const fondos: Record<VarianteAviso, string> = {
  primario: 'bg-hogar-primario-suave',
  indigo: 'bg-hogar-indigo-suave',
  ambar: 'bg-hogar-ambar-suave',
  peligro: 'bg-hogar-peligro-suave',
}

const tintes: Record<VarianteAviso, string> = {
  primario: 'text-hogar-primario',
  indigo: 'text-hogar-indigo',
  ambar: 'text-hogar-ambar',
  peligro: 'text-hogar-peligro',
}

/**
 * Callout: one tinted surface, an icon slot and the body. Never border plus
 * shadow: elevation is declared once, and a callout sits on the page.
 */
export function Aviso({
  variante = 'indigo',
  icono,
  role,
  children,
  className = '',
}: {
  variante?: VarianteAviso | undefined
  icono: ReactNode
  role?: 'alert' | 'status' | undefined
  children: ReactNode
  className?: string | undefined
}) {
  return (
    <div
      role={role}
      className={`flex items-start gap-2.5 rounded-[var(--radius-card)] px-3.5 py-3 text-sm text-hogar-tinta ${fondos[variante]} ${className}`.trim()}
    >
      <span aria-hidden="true" className={`shrink-0 leading-snug [&_svg]:size-4 ${tintes[variante]}`}>
        {icono}
      </span>
      <div className="min-w-0 flex-1 space-y-1 break-words">{children}</div>
    </div>
  )
}
