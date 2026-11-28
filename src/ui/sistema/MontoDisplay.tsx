import { useEffect, useRef, useState } from 'react'
import { formatearPesos } from '../../domain/pesos'

export type TamanoMontoDisplay = 36 | 48
export type TonoMontoDisplay = 'claro' | 'tinta'

const DURACION_MS = 320
/** Shorter roll when the view changes (scope or month): the data is already there, so the
 * number starts moving on the next frame and the roll reads as motion, not as waiting. */
const DURACION_CAMBIO_VISTA_MS = 260

function prefiereMenosMovimiento(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

type EstadoMonto = { clave: string; valor: number }

/**
 * Display amount (S10.2): 36px (34px under 360) or 48px, weight 600, tight
 * tracking, the "$" at half size aligned to cap height. It tweens from the
 * value on screen to the new one over 320 ms ease-out, always as integer COP,
 * and never animates on first mount. Reduced motion swaps instantly.
 *
 * `claveVista` names the view the value belongs to (period + scope). Since the
 * views are derived from cached data, switching month or scope is instant; the
 * number rolls from the value on screen to the new one over a shorter 260 ms so
 * the change reads as motion. Inside the same view (a new purchase, a payment)
 * the roll keeps the authored 320 ms.
 */
export function MontoDisplay({
  valor,
  tamano = 36,
  tono = 'claro',
  claveVista = '',
  className = '',
}: {
  valor: number
  tamano?: TamanoMontoDisplay | undefined
  tono?: TonoMontoDisplay | undefined
  /** View identity. A new key snaps to `valor`; a new value keeps the tween. */
  claveVista?: string | undefined
  className?: string | undefined
}) {
  const [animado, setAnimado] = useState<EstadoMonto>({ clave: claveVista, valor })
  const animadoRef = useRef(animado)
  animadoRef.current = animado
  const marcoRef = useRef<number | null>(null)

  // The number on screen is always the animated one: a view switch rolls from it.
  const mostrado = animado.valor

  useEffect(() => {
    const actual = animadoRef.current
    const cambioDeVista = actual.clave !== claveVista
    const duracion = cambioDeVista ? DURACION_CAMBIO_VISTA_MS : DURACION_MS
    if (marcoRef.current !== null) cancelAnimationFrame(marcoRef.current)
    marcoRef.current = null
    const desde = actual.valor
    if (desde === valor) {
      if (cambioDeVista) setAnimado({ clave: claveVista, valor })
      return
    }
    if (prefiereMenosMovimiento() || typeof requestAnimationFrame !== 'function') {
      setAnimado({ clave: claveVista, valor })
      return
    }
    let inicio = performance.now()
    const paso = (ahora: number) => {
      // The frame clock and `performance.now()` normally share one time base;
      // when a test clock resets one of them, realign instead of painting a
      // value outside the range.
      if (ahora < inicio) inicio = ahora
      const avance = Math.min(1, Math.max(0, (ahora - inicio) / duracion))
      const suave = 1 - (1 - avance) ** 3
      setAnimado({ clave: claveVista, valor: Math.round(desde + (valor - desde) * suave) })
      if (avance < 1) {
        marcoRef.current = requestAnimationFrame(paso)
        return
      }
      marcoRef.current = null
      setAnimado({ clave: claveVista, valor })
    }
    marcoRef.current = requestAnimationFrame(paso)
    return () => {
      if (marcoRef.current !== null) cancelAnimationFrame(marcoRef.current)
      marcoRef.current = null
    }
  }, [valor, claveVista])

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
