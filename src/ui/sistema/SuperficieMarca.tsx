import type { HTMLAttributes, ReactNode } from 'react'

/**
 * Brand surface (S10.1): the wallet-card language promoted to a screen hero.
 * Radius 24, tonal primary gradient, one inner highlight, one soft light at the
 * top right and a single colored shadow. Children that need a translucent
 * control read their skin from `styles.css` through the `superficie-marca`
 * scope, so call sites keep using the system components unchanged.
 *
 * Convention: exactly one SuperficieMarca per root screen, no other colored
 * surfaces (documented in DESIGN.md).
 */
export function SuperficieMarca({
  children,
  as: Etiqueta = 'div',
  className = '',
  ...resto
}: {
  children: ReactNode
  /** Semantic wrapper, e.g. `section` for a labelled hero. */
  as?: 'div' | 'section' | undefined
  className?: string | undefined
} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'className'>) {
  return (
    <Etiqueta className={`superficie-marca ${className}`.trim()} {...resto}>
      {children}
    </Etiqueta>
  )
}
