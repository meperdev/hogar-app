import { useId } from 'react'
import type { ColorMascota } from '../../domain/mascotas'
import { colorMascotaUi } from './coloresMascota'

const silueta = 'M5 11.5V4.5l4.2 3.2a8 8 0 0 1 5.6 0L19 4.5v7a7 7 0 0 1-14 0Z'

export function PelajeGato({ colores }: { colores: readonly ColorMascota[] }) {
  const recorte = useId()
  const [base, parche, tercero] = colores.map(colorMascotaUi)
  return (
    <svg className="size-8" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs><clipPath id={recorte}><path d={silueta} /></clipPath></defs>
      <path d={silueta} fill={base?.hex ?? 'white'} />
      <g clipPath={`url(#${recorte})`} data-manchas-pelaje>
        {parche && <path d="M3 3h10c1 4-2 4-3 7s-3 5-7 4Z" fill={parche.hex} />}
        {tercero && <path d="M21 7c-5 1-4 4-7 6s-4 5-2 7h9Z" fill={tercero.hex} />}
      </g>
      <path d={silueta} fill="none" stroke="#161e1b" strokeWidth="1.15" strokeLinejoin="round" />
      <path d="M9 12h.01m6 0h.01M11.5 14.8h1" stroke="white" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M9 12h.01m6 0h.01M11.5 14.8h1" stroke="#161e1b" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  )
}
