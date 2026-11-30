import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as TeclaReact,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { MasOpciones } from '../Iconos'
import { BotonIcono } from './BotonIcono'
import { useCapaModal } from './capasModal'

export type ItemMenuAccion = {
  /** Visible label inside the menu. */
  etiqueta: string
  /** Accessible name when the visible label is not enough (names the object). */
  ariaLabel?: string | undefined
  icono?: ReactNode | undefined
  onSelect: () => void
  /** Destructive actions render last and in danger color. */
  peligro?: boolean | undefined
  deshabilitado?: boolean | undefined
}

const ANCHO_MENU = 224
const MARGEN = 8

export function MenuAcciones({
  etiqueta,
  items,
  className = '',
}: {
  etiqueta: string
  items: readonly ItemMenuAccion[]
  className?: string | undefined
}) {
  const [abierto, setAbierto] = useState(false)
  const [posicion, setPosicion] = useState<{
    top: number
    left: number
    arriba: boolean
  } | null>(null)
  const botonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  // Escape closes the menu, not the sheet it may sit in (S11).
  const esSuperior = useCapaModal(abierto)
  const ordenados = [
    ...items.filter((item) => !item.peligro),
    ...items.filter((item) => item.peligro),
  ]

  useLayoutEffect(() => {
    if (!abierto) {
      setPosicion(null)
      return
    }
    const boton = botonRef.current
    if (!boton) return
    const vw = window.innerWidth || 390
    const vh = window.innerHeight || 844
    const alto = menuRef.current?.offsetHeight ?? ordenados.length * 40 + 8
    const rect = boton.getBoundingClientRect()
    const left = Math.max(MARGEN, Math.min(rect.right - ANCHO_MENU, vw - ANCHO_MENU - MARGEN))
    const cabeAbajo = rect.bottom + 6 + alto <= vh - MARGEN
    const cabeArriba = rect.top - 6 - alto >= MARGEN
    const arriba = !cabeAbajo && cabeArriba
    const top = arriba
      ? rect.top - 6 - alto
      : Math.max(MARGEN, Math.min(rect.bottom + 6, vh - alto - MARGEN))
    setPosicion({ top, left, arriba })
  }, [abierto, ordenados.length])

  // The portal is hidden until the position lands, and a hidden node cannot
  // take focus in a real browser. Focus only after it is visible.
  useEffect(() => {
    if (!abierto || !posicion) return
    const primero = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')
    primero?.focus()
  }, [abierto, posicion])

  useEffect(() => {
    if (!abierto) return
    function cerrarSiFuera(evento: PointerEvent) {
      const objetivo = evento.target as Node
      if (botonRef.current?.contains(objetivo) || menuRef.current?.contains(objetivo)) return
      setAbierto(false)
    }
    function cerrarConEscape(evento: KeyboardEvent) {
      if (evento.key !== 'Escape' || !esSuperior()) return
      setAbierto(false)
      botonRef.current?.focus()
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
  }, [abierto, esSuperior])

  function alTeclear(evento: TeclaReact<HTMLDivElement>) {
    const opciones = [
      ...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
    ]
    if (opciones.length === 0) return
    const actual = opciones.indexOf(document.activeElement as HTMLElement)
    let siguiente = actual
    if (evento.key === 'ArrowDown') siguiente = actual < 0 ? 0 : (actual + 1) % opciones.length
    else if (evento.key === 'ArrowUp')
      siguiente = actual < 0 ? opciones.length - 1 : (actual - 1 + opciones.length) % opciones.length
    else if (evento.key === 'Home') siguiente = 0
    else if (evento.key === 'End') siguiente = opciones.length - 1
    else return
    evento.preventDefault()
    opciones[siguiente]?.focus()
  }

  const menu =
    abierto && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={etiqueta}
            onKeyDown={alTeclear}
            style={{
              position: 'fixed',
              top: posicion?.top ?? MARGEN,
              left: posicion?.left ?? MARGEN,
              width: ANCHO_MENU,
              visibility: posicion ? 'visible' : 'hidden',
            }}
            className="z-[100] rounded-[var(--radius-control)] bg-hogar-superficie p-1 shadow-[var(--elev-2)]"
          >
            {ordenados.map((item) => (
              <button
                key={item.etiqueta}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-label={item.ariaLabel}
                disabled={item.deshabilitado}
                onClick={() => {
                  setAbierto(false)
                  botonRef.current?.focus()
                  item.onSelect()
                }}
                className={`flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[8px] border-0 bg-transparent px-2.5 py-2 text-left text-sm font-medium transition-colors duration-150 hover:bg-hogar-superficie-suave disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 ${
                  item.peligro ? 'text-hogar-peligro' : 'text-hogar-tinta'
                }`}
              >
                {item.icono ? (
                  <span aria-hidden="true" className="shrink-0">
                    {item.icono}
                  </span>
                ) : null}
                <span className="min-w-0 truncate">{item.etiqueta}</span>
              </button>
            ))}
          </div>,
          document.body,
        )
      : null

  return (
    <div className={`relative inline-flex shrink-0 ${className}`.trim()}>
      <BotonIcono
        ref={botonRef}
        etiqueta={etiqueta}
        variante="fantasma"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? menuId : undefined}
        onClick={() => setAbierto((actual) => !actual)}
      >
        <MasOpciones />
      </BotonIcono>
      {menu}
    </div>
  )
}
