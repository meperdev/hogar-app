// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PantallaArranque } from './PantallaArranque'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null

beforeEach(() => {
  vi.useFakeTimers()
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
})

afterEach(async () => {
  if (raiz) {
    await act(async () => raiz?.unmount())
    raiz = null
  }
  contenedor?.remove()
  contenedor = null
  vi.useRealTimers()
})

describe('PantallaArranque', () => {
  it('muestra la marca y el mensaje sin botones, y ofrece cerrar sesión tras 8 s', async () => {
    const onSalir = vi.fn()
    await act(async () => {
      raiz?.render(<PantallaArranque mensaje="Restaurando sesión" onSalir={onSalir} />)
    })

    expect(contenedor?.textContent).toContain('MeperHome')
    expect(contenedor?.textContent).toContain('Restaurando sesión')
    expect(contenedor?.querySelector('img')?.getAttribute('src')).toBe('/icons/icon-192.png')
    expect(contenedor?.querySelector('button')).toBeNull()

    await act(async () => {
      vi.advanceTimersByTime(7999)
    })
    expect(contenedor?.querySelector('button')).toBeNull()

    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    const salir = [...(contenedor?.querySelectorAll('button') ?? [])].find(
      (boton) => boton.textContent === 'Cerrar sesión',
    )
    expect(salir).toBeDefined()

    await act(async () => salir?.click())
    expect(onSalir).toHaveBeenCalledOnce()
  })
})
