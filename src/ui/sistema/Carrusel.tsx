import { useEffect, useRef, useState, type ReactNode } from 'react'
import './carrusel.css'

/**
 * Horizontal scroller with scroll-snap and an edge fade that only appears on
 * the side that actually overflows. The 8px bleed keeps the selected ring and
 * the lift inside the scrollport while the first card stays on the page
 * keyline. Shared by the medios and comercios carousels.
 */
export function Carrusel({
  etiqueta,
  children,
  invalido = false,
  className = '',
}: {
  etiqueta: string
  children: ReactNode
  invalido?: boolean | undefined
  className?: string | undefined
}) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const [bordes, setBordes] = useState({ inicio: false, fin: false })

  useEffect(() => {
    const elemento = contenedorRef.current
    if (!elemento) return
    const medir = () => {
      const inicio = elemento.scrollLeft > 2
      const fin = elemento.scrollLeft + elemento.clientWidth < elemento.scrollWidth - 2
      setBordes((previo) => (previo.inicio === inicio && previo.fin === fin ? previo : { inicio, fin }))
    }
    medir()
    elemento.addEventListener('scroll', medir, { passive: true })
    const observador =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    observador?.observe(elemento)
    return () => {
      elemento.removeEventListener('scroll', medir)
      observador?.disconnect()
    }
  })

  return (
    <div
      ref={contenedorRef}
      role="group"
      aria-label={etiqueta}
      data-borde-inicio={bordes.inicio ? 'true' : 'false'}
      data-borde-fin={bordes.fin ? 'true' : 'false'}
      className={`hogar-carrusel carrusel-horizontal ${
        invalido ? 'rounded-[18px] ring-2 ring-hogar-peligro' : ''
      } ${className}`.trim()}
    >
      {children}
    </div>
  )
}
