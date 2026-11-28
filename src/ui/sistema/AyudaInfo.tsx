import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info } from '../Iconos'

/**
 * Small "i" button that opens a note anchored to the trigger. Keeps the note
 * inside the viewport on phones and closes on Escape, outside press or scroll.
 */
export function AyudaInfo({
  texto,
  etiqueta = 'Más información',
  alinear: _alinear,
  className = '',
}: {
  texto: string
  etiqueta?: string | undefined
  alinear?: 'izquierda' | 'derecha' | undefined
  className?: string | undefined
}) {
  const [abierto, setAbierto] = useState(false)
  const [posicion, setPosicion] = useState<{
    top: number
    left: number
    width: number
    arrowLeft: number
    arriba: boolean
  } | null>(null)
  const botonRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    if (!abierto) {
      setPosicion(null)
      return
    }
    function calcular() {
      const boton = botonRef.current
      if (!boton) return
      const vw = window.innerWidth || 390
      const vh = window.innerHeight || 844
      const margen = 12
      const ancho = Math.min(280, Math.max(160, vw - margen * 2))
      const rect = boton.getBoundingClientRect()
      const centroBoton = rect.left + rect.width / 2
      const left = Math.max(margen, Math.min(centroBoton - ancho / 2, vw - ancho - margen))
      const alto = popoverRef.current?.offsetHeight || 96
      const cabeAbajo = rect.bottom + 8 + alto <= vh - margen
      const cabeArriba = rect.top - 8 - alto >= margen
      const arriba = !cabeAbajo && cabeArriba
      const top = arriba
        ? rect.top - 8 - alto
        : Math.max(margen, Math.min(rect.bottom + 8, vh - alto - margen))
      const arrowLeft = Math.max(14, Math.min(centroBoton - left, ancho - 14))
      setPosicion({ top, left, width: ancho, arrowLeft, arriba })
    }
    calcular()
    window.addEventListener('resize', calcular)
    return () => window.removeEventListener('resize', calcular)
  }, [abierto, texto])

  useEffect(() => {
    if (!abierto) return
    function cerrarSiFuera(evento: PointerEvent) {
      const objetivo = evento.target as Node
      if (botonRef.current?.contains(objetivo) || popoverRef.current?.contains(objetivo)) return
      setAbierto(false)
    }
    function cerrarConEscape(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setAbierto(false)
    }
    function cerrarAlDesplazar() {
      setAbierto(false)
    }
    document.addEventListener('pointerdown', cerrarSiFuera)
    document.addEventListener('keydown', cerrarConEscape)
    window.addEventListener('scroll', cerrarAlDesplazar, true)
    return () => {
      document.removeEventListener('pointerdown', cerrarSiFuera)
      document.removeEventListener('keydown', cerrarConEscape)
      window.removeEventListener('scroll', cerrarAlDesplazar, true)
    }
  }, [abierto])

  const popover =
    abierto && typeof document !== 'undefined'
      ? createPortal(
          <span
            ref={popoverRef}
            role="note"
            style={{
              position: 'fixed',
              top: posicion?.top ?? -9999,
              left: posicion?.left ?? 12,
              width: posicion?.width ?? 280,
              visibility: posicion ? 'visible' : 'hidden',
            }}
            className="z-[70] rounded-[var(--radius-control)] bg-hogar-superficie p-2.5 text-left text-xs font-normal leading-relaxed text-hogar-tinta shadow-[var(--elev-2)]"
          >
            {posicion ? (
              <span
                aria-hidden="true"
                style={{ left: posicion.arrowLeft - 5 }}
                className={`absolute size-2.5 rotate-45 bg-hogar-superficie ${
                  posicion.arriba ? '-bottom-[6px]' : '-top-[6px]'
                }`}
              />
            ) : null}
            {texto}
          </span>,
          document.body,
        )
      : null

  return (
    <span className={`relative inline-flex items-center ${className}`.trim()}>
      <button
        ref={botonRef}
        type="button"
        aria-label={etiqueta}
        aria-expanded={abierto}
        onClick={(evento) => {
          evento.stopPropagation()
          setAbierto((actual) => !actual)
        }}
        className="hogar-ayuda-info inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-hogar-borde-fuerte bg-hogar-superficie-suave text-hogar-tinta-suave transition-colors duration-150 hover:border-hogar-primario hover:text-hogar-primario"
      >
        <Info className="size-3.5" />
      </button>
      {popover}
    </span>
  )
}
