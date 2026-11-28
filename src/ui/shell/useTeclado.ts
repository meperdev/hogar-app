import { useEffect, useState } from 'react'

/**
 * A visual-viewport change smaller than this is treated as browser chrome
 * (URL bar collapse) rather than an on-screen keyboard.
 */
const UMBRAL_TECLADO_PX = 120

/**
 * Keyboard overlap in CSS pixels, measured against the visual viewport.
 * The shell uses it to take floating actions out of the keyboard's way.
 */
export function useInsetTeclado(): number {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const visor = window.visualViewport
    if (!visor) return

    const medir = () => {
      const solape = Math.round(window.innerHeight - visor.height - visor.offsetTop)
      setInset(solape > UMBRAL_TECLADO_PX ? solape : 0)
    }

    medir()
    visor.addEventListener('resize', medir)
    visor.addEventListener('scroll', medir)
    return () => {
      visor.removeEventListener('resize', medir)
      visor.removeEventListener('scroll', medir)
    }
  }, [])

  return inset
}
