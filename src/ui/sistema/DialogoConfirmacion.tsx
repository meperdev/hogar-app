import { useCallback, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Boton } from './Boton'
import { clasesPanelHoja, useComportamientoModal, useMontajeModal } from './HojaInferior'

export type OpcionesConfirmacion = {
  titulo: string
  mensaje?: string | undefined
  confirmar?: string | undefined
  cancelar?: string | undefined
  /** Extra accessible name for the close control, when needed. */
  etiquetaCerrar?: string | undefined
}

export type PropsDialogoConfirmacion = OpcionesConfirmacion & {
  abierto: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

/** Centered confirmation dialog. Used for every destructive action. */
export function DialogoConfirmacion({
  abierto,
  titulo,
  mensaje,
  confirmar = 'Eliminar',
  cancelar = 'Cancelar',
  onConfirmar,
  onCancelar,
}: PropsDialogoConfirmacion) {
  const tituloId = useId()
  const descripcionId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  // The scrim fades with the panel over the same 150 ms (S11).
  const { montado, cerrando } = useMontajeModal(abierto, panelRef)
  // Focus lands on the safe action (Cancelar), never on the destructive one.
  useComportamientoModal({ abierto, onCerrar: onCancelar, panelRef, focoInicial: 'ultimo' })

  if (!montado || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center"
      data-estado={cerrando ? 'cerrando' : 'abierto'}
    >
      <div
        data-scrim
        aria-hidden="true"
        onClick={onCancelar}
        className="hogar-scrim absolute inset-0 bg-[rgba(10,18,15,0.46)]"
      />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={mensaje ? descripcionId : undefined}
        tabIndex={-1}
        className={clasesPanelHoja}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-3">
          <h2
            id={tituloId}
            className="m-0 text-lg font-semibold leading-snug text-hogar-tinta break-words"
          >
            {titulo}
          </h2>
          {mensaje ? (
            <p
              id={descripcionId}
              className="mt-2 mb-0 text-sm leading-relaxed text-hogar-tinta-suave break-words"
            >
              {mensaje}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col gap-2 border-t border-hogar-borde px-5 py-4">
          <Boton variante="peligro" onClick={onConfirmar}>
            {confirmar}
          </Boton>
          <Boton variante="secundario" onClick={onCancelar}>
            {cancelar}
          </Boton>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/**
 * Imperative confirmation for destructive actions. Render `dialogo` next to
 * the view and await `confirmar(...)`; it resolves true only on confirm.
 */
export function useConfirmacion() {
  const [peticion, setPeticion] = useState<{
    opciones: OpcionesConfirmacion
    resolver: (valor: boolean) => void
    abierto: boolean
  } | null>(null)

  const confirmar = useCallback((opciones: OpcionesConfirmacion) => {
    return new Promise<boolean>((resolver) => {
      setPeticion({ opciones, resolver, abierto: true })
    })
  }, [])

  const cerrar = useCallback(
    (valor: boolean) => {
      // The options stay mounted while the panel plays its 150 ms exit; the
      // dialog renders nothing once that ends (S11).
      peticion?.resolver(valor)
      setPeticion((actual) => (actual ? { ...actual, abierto: false } : null))
    },
    [peticion],
  )

  const dialogo = peticion ? (
    <DialogoConfirmacion
      {...peticion.opciones}
      abierto={peticion.abierto}
      onConfirmar={() => cerrar(true)}
      onCancelar={() => cerrar(false)}
    />
  ) : null

  return { confirmar, dialogo }
}
