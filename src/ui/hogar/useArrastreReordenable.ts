import { useRef, useState, type PointerEvent as PointerEventReact } from 'react'
import { calcularIndiceDestino, limitarNumero, moverElemento } from './reordenarLista'

/** Live drag state used by a reorderable row list to paint the movement. */
export type Arrastre = {
  id: string
  offsetY: number
  indiceOrigen: number
  indiceDestino: number
  pasoPx: number
}

type EstadoInterno = Arrastre & {
  pointerId: number
  inicioY: number
  centrosSlots: number[]
  minOffset: number
  maxOffset: number
}

/**
 * Drag-to-reorder shared by the household catalogs: the handle captures the
 * pointer, the row follows the finger, neighbours slide and the list persists
 * one new order when the pointer is released.
 */
export function useArrastreReordenable({
  ids,
  fila,
  deshabilitado = false,
  onReordenar,
}: {
  /** Visible row ids, in render order. */
  ids: readonly string[]
  /** Selector of one row inside the list container. */
  fila: string
  deshabilitado?: boolean
  /** Receives the complete new order after a real move. */
  onReordenar: (ids: readonly string[]) => void
}) {
  const listaRef = useRef<HTMLUListElement>(null)
  const estadoRef = useRef<EstadoInterno | null>(null)
  const [arrastre, setArrastre] = useState<Arrastre | null>(null)

  function iniciar(e: PointerEventReact<HTMLButtonElement>, id: string) {
    if (deshabilitado || ids.length < 2) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const lista = listaRef.current
    if (!lista) return
    const nodos = [...lista.querySelectorAll<HTMLElement>(fila)]
    const rects = nodos.map((nodo) => nodo.getBoundingClientRect())
    const indiceOrigen = ids.indexOf(id)
    if (indiceOrigen === -1 || rects.length !== ids.length) return

    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      // Some browsers ignore synthetic capture in tests.
    }

    const centrosSlots = rects.map((rect) => rect.top + rect.height / 2)
    const pasoPx =
      rects.length > 1
        ? (rects[rects.length - 1]!.top - rects[0]!.top) / (rects.length - 1)
        : (rects[0]?.height ?? 64) + 8
    const minOffset = (centrosSlots[0] ?? 0) - (centrosSlots[indiceOrigen] ?? 0)
    const maxOffset =
      (centrosSlots[centrosSlots.length - 1] ?? 0) - (centrosSlots[indiceOrigen] ?? 0)

    estadoRef.current = {
      id,
      pointerId: e.pointerId,
      inicioY: e.clientY,
      indiceOrigen,
      indiceDestino: indiceOrigen,
      centrosSlots,
      pasoPx,
      minOffset,
      maxOffset,
      offsetY: 0,
    }
    setArrastre({ id, offsetY: 0, indiceOrigen, indiceDestino: indiceOrigen, pasoPx })
  }

  function mover(e: PointerEventReact<HTMLButtonElement>) {
    const estado = estadoRef.current
    if (!estado || estado.pointerId !== e.pointerId) return
    const offsetY = limitarNumero(e.clientY - estado.inicioY, estado.minOffset, estado.maxOffset)
    const centroArrastrado = (estado.centrosSlots[estado.indiceOrigen] ?? 0) + offsetY
    const indiceDestino = calcularIndiceDestino(
      estado.indiceOrigen,
      centroArrastrado,
      estado.centrosSlots,
    )
    estado.indiceDestino = indiceDestino
    estado.offsetY = offsetY
    setArrastre({
      id: estado.id,
      offsetY,
      indiceOrigen: estado.indiceOrigen,
      indiceDestino,
      pasoPx: estado.pasoPx,
    })
  }

  function finalizar(e: PointerEventReact<HTMLButtonElement>) {
    const estado = estadoRef.current
    if (!estado || estado.pointerId !== e.pointerId) return
    estadoRef.current = null
    setArrastre(null)
    if (estado.indiceDestino === estado.indiceOrigen) return
    onReordenar(moverElemento(ids, estado.indiceOrigen, estado.indiceDestino))
  }

  return { listaRef, arrastre, iniciar, mover, finalizar }
}
