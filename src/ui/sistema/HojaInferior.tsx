import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { Cerrar } from '../Iconos'
import { BotonIcono } from './BotonIcono'
import { useCapaModal } from './capasModal'

/**
 * Exit duration of the sheet panel and its scrim. It mirrors `--dur-fast` so
 * the layer unmounts right when the panel finishes fading, instead of keeping
 * an opaque scrim for an extra beat (S11).
 */
const DURACION_SALIDA_MS = 150
const ENFOCABLES =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Bottom sheet surface shared by HojaInferior and DialogoConfirmacion (PWA-first). */
export const clasesPanelHoja =
  'hogar-hoja-panel relative flex max-h-[calc(100dvh-24px)] w-full max-w-[640px] flex-col overflow-hidden rounded-t-[var(--radius-sheet)] bg-hogar-superficie pb-[env(safe-area-inset-bottom,0px)] shadow-[var(--elev-3)] outline-none'

/**
 * Mount/exit lifecycle for an overlay panel: it stays mounted while its exit
 * animation runs and unmounts on the panel's `animationend`, with a timeout of
 * the same duration as the fallback (environments without CSS animations).
 * While closing, the layer is marked so it stops taking pointer events at once.
 */
export function useMontajeModal(abierto: boolean, panelRef: RefObject<HTMLElement | null>) {
  const [montado, setMontado] = useState(abierto)
  const [cerrando, setCerrando] = useState(false)
  const montadoRef = useRef(montado)
  const cerrandoRef = useRef(cerrando)
  montadoRef.current = montado
  cerrandoRef.current = cerrando

  useEffect(() => {
    if (abierto) {
      setMontado(true)
      setCerrando(false)
      return
    }
    if (!montadoRef.current) return
    setCerrando(true)
    const salida = window.setTimeout(() => {
      setMontado(false)
      setCerrando(false)
    }, DURACION_SALIDA_MS)
    return () => window.clearTimeout(salida)
  }, [abierto])

  // The exit ends with the panel's own animation. A native listener keeps the
  // contract independent of how the event system reaches portal content.
  useEffect(() => {
    const panel = panelRef.current
    if (!montado || !panel) return
    const alTerminar = (evento: Event) => {
      if (evento.target !== panel || !cerrandoRef.current) return
      setMontado(false)
      setCerrando(false)
    }
    panel.addEventListener('animationend', alTerminar)
    return () => panel.removeEventListener('animationend', alTerminar)
  }, [montado, panelRef])

  return { montado, cerrando }
}

/**
 * Shared modal behavior: Escape, focus trap, body scroll lock on the app
 * scroller and focus return. Used by HojaInferior and DialogoConfirmacion.
 * Escape only answers from the topmost layer (see `useCapaModal`).
 */
export function useComportamientoModal({
  abierto,
  onCerrar,
  panelRef,
  focoInicial = 'primero',
}: {
  abierto: boolean
  onCerrar: () => void
  panelRef: RefObject<HTMLElement | null>
  /**
   * Which control takes focus on open. Destructive confirmations focus the
   * last action, which is the safe one (Cancelar), never the destructive one.
   */
  focoInicial?: 'primero' | 'ultimo' | undefined
}) {
  const cerrarRef = useRef(onCerrar)
  cerrarRef.current = onCerrar
  const esSuperior = useCapaModal(abierto)

  useEffect(() => {
    if (!abierto) return
    const previo = document.activeElement as HTMLElement | null
    // El fondo no se toca (S12). Antes se escribía `overflow-y: hidden` en el
    // desplazador de la app al abrir: eso re-estiliza y vuelve a maquetar toda
    // la pantalla de fondo en el mismo instante en que entra la superposición
    // (y en iOS reconstruye la capa compuesta del scroll), que es el "recargo"
    // con fondo oscuro que se ve al abrir una modal. No hace falta: el
    // documento nunca desplaza y la capa de la hoja es `fixed inset-0`, así que
    // ningún toque llega a la página de atrás.

    const enfocables = () =>
      panelRef.current
        ? [...panelRef.current.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
            (elemento) => elemento.offsetParent !== null || document.activeElement === elemento,
          )
        : []

    const temporizador = window.setTimeout(() => {
      const lista = enfocables()
      const objetivo = focoInicial === 'ultimo' ? lista[lista.length - 1] : lista[0]
      ;(objetivo ?? panelRef.current)?.focus()
    }, 0)

    function alTeclear(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        if (!esSuperior()) return
        evento.stopPropagation()
        cerrarRef.current()
        return
      }
      if (evento.key !== 'Tab') return
      const lista = enfocables()
      if (lista.length === 0) return
      const primero = lista[0]!
      const ultimo = lista[lista.length - 1]!
      if (evento.shiftKey && document.activeElement === primero) {
        evento.preventDefault()
        ultimo.focus()
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault()
        primero.focus()
      }
    }

    document.addEventListener('keydown', alTeclear)
    return () => {
      window.clearTimeout(temporizador)
      document.removeEventListener('keydown', alTeclear)
      previo?.focus?.()
    }
  }, [abierto, panelRef, focoInicial, esSuperior])
}

/**
 * Bottom sheet on phones, centered dialog from 768px up.
 */
export function HojaInferior({
  abierto,
  onCerrar,
  titulo,
  descripcion,
  etiquetaCerrar = 'Cerrar',
  children,
  pie,
  className = '',
}: {
  abierto: boolean
  onCerrar: () => void
  titulo: string
  descripcion?: string | undefined
  etiquetaCerrar?: string | undefined
  children: ReactNode
  pie?: ReactNode | undefined
  className?: string | undefined
}) {
  const tituloId = useId()
  const descripcionId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const { montado, cerrando } = useMontajeModal(abierto, panelRef)
  // The screens clear their data in the same update that closes the sheet, so
  // `children`, `pie` and `descripcion` arrive empty while the exit plays. Keep
  // the last open values: the panel must leave with its height, not collapse.
  const contenidoAbierto = useRef<ReactNode>(children)
  const pieAbierto = useRef<ReactNode>(pie)
  const descripcionAbierta = useRef(descripcion)
  if (abierto) {
    contenidoAbierto.current = children
    pieAbierto.current = pie
    descripcionAbierta.current = descripcion
  }
  const contenido = abierto ? children : contenidoAbierto.current
  const pieVisible = abierto ? pie : pieAbierto.current
  const descripcionVisible = abierto ? descripcion : descripcionAbierta.current

  useComportamientoModal({ abierto, onCerrar, panelRef })

  if (!montado || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center"
      data-estado={cerrando ? 'cerrando' : 'abierto'}
    >
      <div
        data-scrim
        aria-hidden="true"
        onClick={onCerrar}
        className="hogar-scrim absolute inset-0 bg-[rgba(10,18,15,0.42)]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={descripcionVisible ? descripcionId : undefined}
        tabIndex={-1}
        className={`${clasesPanelHoja} ${className}`.trim()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2">
          <div className="min-w-0">
            <h2
              id={tituloId}
              className="m-0 text-xl font-semibold tracking-[-0.02em] text-hogar-tinta break-words"
            >
              {titulo}
            </h2>
            {descripcionVisible ? (
              <p
                id={descripcionId}
                className="mt-1 mb-0 text-sm leading-snug text-hogar-tinta-suave break-words"
              >
                {descripcionVisible}
              </p>
            ) : null}
          </div>
          <BotonIcono etiqueta={etiquetaCerrar} variante="fantasma" onClick={onCerrar}>
            <Cerrar />
          </BotonIcono>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3">
          {contenido}
        </div>
        {pieVisible ? (
          <div className="shrink-0 border-t border-hogar-borde px-5 py-3">{pieVisible}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
