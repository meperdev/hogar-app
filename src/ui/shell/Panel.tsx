import type { ReactNode } from 'react'

/** Plain content surface: hairline border, no shadow, 16px radius. */
export function Panel({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string | undefined
}) {
  return (
    <div
      className={`min-w-0 max-w-full rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-4 ${className}`.trim()}
    >
      {children}
    </div>
  )
}
