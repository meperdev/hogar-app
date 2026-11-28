import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ChangeEventHandler,
  type KeyboardEvent as TeclaReact,
} from 'react'
import { Check, ChevronAbajo } from '../Iconos'
import { useEtiquetaCampo } from './Campo'
import { HojaInferior } from './HojaInferior'

const base =
  'flex min-h-11 w-full min-w-0 max-w-full cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-hogar-borde-fuerte bg-hogar-superficie px-3.5 py-2.5 text-left text-base text-hogar-tinta transition-[border-color,box-shadow] duration-150 focus-visible:border-hogar-primario focus-visible:ring-[3px] focus-visible:ring-hogar-primario/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-hogar-superficie-suave disabled:opacity-70'

export type OpcionSelector = {
  valor: string
  etiqueta: string
  deshabilitada?: boolean | undefined
}

export type PropsSelector = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'value' | 'onChange' | 'defaultValue'
> & {
  value?: string | number | readonly string[] | null
  onChange?: ChangeEventHandler<HTMLSelectElement>
  opciones: readonly OpcionSelector[]
  /** Surface title; defaults to the enclosing `Campo` label. */
  etiqueta?: string | undefined
}

/**
 * Custom select (S9.5): a button on the Entrada field tokens that opens a
 * bottom-sheet listbox. No OS popup anywhere. The option rows are 48px with a
 * check on the selected one, and keyboard users get arrows, Home/End, Enter and
 * Escape with focus returned to the trigger.
 */
export function Selector({
  id,
  className = '',
  opciones,
  value,
  onChange,
  disabled = false,
  name,
  etiqueta,
  ...resto
}: PropsSelector) {
  const etiquetaCampo = useEtiquetaCampo()
  const [abierto, setAbierto] = useState(false)
  const botonRef = useRef<HTMLButtonElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)
  const listaId = useId()

  const valorTexto = value === undefined || value === null ? '' : String(value)
  const actual = opciones.find((opcion) => opcion.valor === valorTexto)
  const titulo = etiqueta ?? etiquetaCampo ?? resto['aria-label'] ?? 'Elegir opción'

  useEffect(() => {
    if (!abierto) return
    const temporizador = window.setTimeout(() => {
      const elegido =
        listaRef.current?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]') ??
        listaRef.current?.querySelector<HTMLElement>('[role="option"]')
      elegido?.focus()
    }, 0)
    return () => window.clearTimeout(temporizador)
  }, [abierto])

  function cerrar() {
    setAbierto(false)
    botonRef.current?.focus()
  }

  function elegir(valor: string) {
    onChange?.({
      target: { value: valor },
    } as unknown as Parameters<NonNullable<typeof onChange>>[0])
    setAbierto(false)
    botonRef.current?.focus()
  }

  function alTeclear(evento: TeclaReact<HTMLDivElement>) {
    const lista = [
      ...(listaRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []),
    ]
    if (lista.length === 0) return
    const actualIndice = lista.indexOf(document.activeElement as HTMLElement)
    let siguiente = actualIndice
    if (evento.key === 'ArrowDown') {
      siguiente = actualIndice < 0 ? 0 : (actualIndice + 1) % lista.length
    } else if (evento.key === 'ArrowUp') {
      siguiente = actualIndice < 0 ? lista.length - 1 : (actualIndice - 1 + lista.length) % lista.length
    } else if (evento.key === 'Home') {
      siguiente = 0
    } else if (evento.key === 'End') {
      siguiente = lista.length - 1
    } else {
      return
    }
    evento.preventDefault()
    lista[siguiente]?.focus()
  }

  return (
    <>
      <button
        {...resto}
        ref={botonRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? listaId : undefined}
        onClick={() => setAbierto(true)}
        className={`${base} ${className}`.trim()}
      >
        <span className="min-w-0 flex-1 truncate">{actual?.etiqueta ?? ''}</span>
        <ChevronAbajo className="pointer-events-none size-4 shrink-0 text-hogar-tinta-suave" />
      </button>
      {name ? <input type="hidden" name={name} value={valorTexto} /> : null}
      <HojaInferior
        abierto={abierto}
        onCerrar={cerrar}
        titulo={titulo}
        etiquetaCerrar={`Cerrar ${titulo}`}
      >
        <div
          ref={listaRef}
          id={listaId}
          role="listbox"
          aria-label={titulo}
          onKeyDown={alTeclear}
          className="flex flex-col gap-0.5"
        >
          {opciones.map((opcion) => {
            const seleccionada = opcion.valor === valorTexto
            return (
              <button
                key={opcion.valor}
                type="button"
                role="option"
                aria-selected={seleccionada}
                tabIndex={-1}
                disabled={opcion.deshabilitada}
                onClick={() => elegir(opcion.valor)}
                className={`flex min-h-12 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-control)] px-3 py-2.5 text-left text-base leading-snug transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                  seleccionada
                    ? 'bg-hogar-primario-suave font-medium text-hogar-primario-fuerte'
                    : 'hover:bg-hogar-superficie-suave'
                }`}
              >
                <span className="min-w-0 flex-1 break-words">{opcion.etiqueta}</span>
                {seleccionada ? (
                  <Check className="size-4 shrink-0 text-hogar-primario" />
                ) : null}
              </button>
            )
          })}
        </div>
      </HojaInferior>
    </>
  )
}
