import { useEffect, useRef, useState } from 'react'
import { formatearPesos } from '../../domain/pesos'

export type TamanoMontoDisplay = 36 | 48
export type TonoMontoDisplay = 'claro' | 'tinta'

const DURACION_MS = 320

function prefiereMenosMovimiento(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Display amount (S10.2): 36px (34px under 360) or 48px, weight 600, tight
 * tracking, the "$" at half size aligned to cap height. It tweens from the
 * value on screen to the new one over 320 ms ease-out, always as integer COP,
 * and never animates on first mount. Reduced motion swaps instantly.
 */
export function MontoDisplay({
  valor,
  tamano = 36,
  tono = 'claro',
  className = '',
}: {
  valor: number
  tamano?: TamanoMontoDisplay | undefined
  tono?: TonoMontoDisplay | undefined
  className?: string | undefined
}) {
  const [mostrado, setMostrado] = useState(valor)
  const mostradoRef = useRef(valor)
  mostradoRef.current = mostrado
  const marcoRef = useRef<number | null>(null)

  useEffect(() => {
    const desde = mostradoRef.current
    if (desde === valor) return
    if (prefiereMenosMovimiento() || typeof requestAnimationFrame !== 'function') {
      setMostrado(valor)
      return
    }
    let inicio = performance.now()
    const paso = (ahora: number) => {
      // The frame clock and `performance.now()` normally share one time base;
      // when a test clock resets one of them, realign instead of painting a
      // value outside the range.
      if (ahora < inicio) inicio = ahora
      const avance = Math.min(1, Math.max(0, (ahora - inicio) / DURACION_MS))
      const suave = 1 - (1 - avance) ** 3
      setMostrado(Math.round(desde + (valor - desde) * suave))
      if (avance < 1) {
        marcoRef.current = requestAnimationFrame(paso)
        return
      }
      marcoRef.current = null
      setMostrado(valor)
    }
    marcoRef.current = requestAnimationFrame(paso)
    return () => {
      if (marcoRef.current !== null) cancelAnimationFrame(marcoRef.current)
      marcoRef.current = null
    }
  }, [valor])

  const formateado = formatearPesos(mostrado)
  const signo = formateado.startsWith('-') ? '-' : ''
  const digitos = formateado.slice(signo.length + 1)
  const color = tono === 'claro' ? 'text-white' : 'text-hogar-tinta'

  return (
    <span
      data-monto-display
      className={`hogar-monto-display hogar-monto-display--${tamano} hogar-monto-display--${tono} ${color} ${className}`.trim()}
    >
      {signo}
      <span data-signo aria-hidden="true" className="hogar-monto-display__signo">
        $
      </span>
      {digitos}
    </span>
  )
}
