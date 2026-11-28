/**
 * Member identity color (S10.5). One deterministic color per member position,
 * shared by avatars, the balance split bar and the payer chips, so the same
 * person reads the same everywhere: first member primary green, second indigo,
 * then amber, then danger.
 *
 * `claro` is the same hue raised for a brand surface; the approved mock paints
 * the first two as #7fe0b8 and #8fa8ff, so those values are pinned and the
 * remaining hues are lifted to the same lightness.
 */
export type IdentidadMiembro = {
  /** Solid hue for split bars and dots on light surfaces. */
  solido: string
  /** Light variant for brand surfaces. */
  claro: string
  /** Ink for initials drawn on top of `claro`. */
  tinta: string
  /** Avatar skin on light surfaces (tinted background + ink). */
  avatar: string
}

const PALETA: readonly IdentidadMiembro[] = [
  {
    solido: 'var(--color-hogar-primario)',
    claro: '#7fe0b8',
    tinta: '#0a4636',
    avatar: 'bg-hogar-primario-suave text-hogar-primario',
  },
  {
    solido: 'var(--color-hogar-indigo)',
    claro: '#8fa8ff',
    tinta: '#1e2f66',
    avatar: 'bg-hogar-indigo-suave text-hogar-indigo',
  },
  {
    solido: 'var(--color-hogar-ambar)',
    claro: '#f3c98b',
    tinta: '#5a3200',
    avatar: 'bg-hogar-ambar-suave text-hogar-ambar',
  },
  {
    solido: 'var(--color-hogar-peligro)',
    claro: '#ff9a8a',
    tinta: '#6b1414',
    avatar: 'bg-hogar-peligro-suave text-hogar-peligro',
  },
]

export function colorMiembro(indice: number): IdentidadMiembro {
  const posicion = ((Math.trunc(indice) % PALETA.length) + PALETA.length) % PALETA.length
  return PALETA[posicion]!
}
