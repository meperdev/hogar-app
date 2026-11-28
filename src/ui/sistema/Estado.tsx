import type { ReactNode } from 'react'

export type TonoEstado = 'activo' | 'pendiente' | 'vencido' | 'neutro'

const tonos: Record<TonoEstado, string> = {
  activo: 'bg-hogar-primario',
  pendiente: 'bg-hogar-ambar',
  vencido: 'bg-hogar-peligro',
  neutro: 'bg-hogar-tinta-suave/60',
}

/** 6px status dot plus text. Use it instead of piling up pills. */
export function Estado({
  tono = 'neutro',
  children,
  className = '',
}: {
  tono?: TonoEstado | undefined
  children: ReactNode
  className?: string | undefined
}) {
  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-hogar-tinta-suave ${className}`.trim()}
    >
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${tonos[tono]}`} />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  )
}
