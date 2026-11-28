import { useCallback, useEffect, useRef } from 'react'

/**
 * Open overlay layers, newest last (S11). Only the topmost layer answers
 * Escape, so a confirmation opened over a sheet does not close both at once;
 * the same goes for an actions menu opened inside a sheet.
 */
const capas: symbol[] = []

/**
 * Registers the calling overlay while it is open and returns a reader that
 * says whether it is the topmost one right now.
 */
export function useCapaModal(abierto: boolean): () => boolean {
  const marca = useRef<symbol>(Symbol('capa-modal'))

  useEffect(() => {
    if (!abierto) return
    const propia = marca.current
    capas.push(propia)
    return () => {
      const indice = capas.lastIndexOf(propia)
      if (indice >= 0) capas.splice(indice, 1)
    }
  }, [abierto])

  return useCallback(() => capas[capas.length - 1] === marca.current, [])
}
