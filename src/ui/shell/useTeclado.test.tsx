// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useInsetTeclado } from './useTeclado'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null
const oyentes = new Set<() => void>()

function visorFalso(alto: number) {
  return {
    height: alto,
    offsetTop: 0,
    addEventListener(_tipo: string, oyente: () => void) {
      oyentes.add(oyente)
    },
    removeEventListener(_tipo: string, oyente: () => void) {
      oyentes.delete(oyente)
    },
  }
}

function Sonda() {
  const inset = useInsetTeclado()
  return <span data-inset={inset} />
}

function lectura(): string | null | undefined {
  return contenedor?.querySelector('[data-inset]')?.getAttribute('data-inset')
}

beforeEach(async () => {
  oyentes.clear()
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })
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
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined })
})

describe('useInsetTeclado', () => {
  it('expone el solape del teclado y vuelve a cero al cerrarlo', async () => {
    const visor = visorFalso(844)
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: visor })

    await act(async () => {
      raiz?.render(<Sonda />)
    })
    expect(lectura()).toBe('0')

    await act(async () => {
      visor.height = 340
      for (const oyente of oyentes) oyente()
    })
    expect(lectura()).toBe('504')

    await act(async () => {
      visor.height = 844
      for (const oyente of oyentes) oyente()
    })
    expect(lectura()).toBe('0')
  })
})
