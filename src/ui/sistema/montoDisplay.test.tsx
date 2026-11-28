// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MontoDisplay } from './index'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null
let reloj = 0
let pendientes: Array<{ id: number; cb: FrameRequestCallback }> = []
let siguienteId = 1

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  reloj = 0
  pendientes = []
  siguienteId = 1
  vi.spyOn(performance, 'now').mockImplementation(() => reloj)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    const id = siguienteId
    siguienteId += 1
    pendientes.push({ id, cb })
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    pendientes = pendientes.filter((pendiente) => pendiente.id !== id)
  })
  contenedor = document.createElement('div')
  document.body.append(contenedor)
  raiz = createRoot(contenedor)
})

afterEach(async () => {
  await act(async () => raiz?.unmount())
  raiz = null
  contenedor?.remove()
  contenedor = null
  document.body.innerHTML = ''
})

async function renderizar(valor: number, extra: Record<string, unknown> = {}) {
  await act(async () => {
    raiz!.render(<MontoDisplay valor={valor} {...extra} />)
  })
}

async function avanzar(ms: number) {
  reloj += ms
  const marco = pendientes
  pendientes = []
  await act(async () => {
    for (const { cb } of marco) cb(reloj)
  })
}

function texto(): string {
  return contenedor!.querySelector('[data-monto-display]')!.textContent ?? ''
}

const COP = /^\$?\d{1,3}(\.\d{3})*$/

describe('MontoDisplay', () => {
  it('muestra el valor final desde el primer render y no anima al montar', async () => {
    await renderizar(420_000)
    expect(texto()).toBe('$420.000')
    expect(pendientes).toHaveLength(0)
  })

  it('interpola montos enteros al cambiar de valor y termina exacto en 320 ms', async () => {
    await renderizar(420_000)
    await renderizar(500_000)
    expect(pendientes).toHaveLength(1)

    await avanzar(160)
    const intermedio = texto()
    expect(intermedio).not.toBe('$420.000')
    expect(intermedio).not.toBe('$500.000')
    expect(intermedio).toMatch(COP)

    await avanzar(200)
    expect(texto()).toBe('$500.000')
    expect(pendientes).toHaveLength(0)
  })

  it('con prefers-reduced-motion salta directo al valor nuevo', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    await renderizar(420_000)
    await renderizar(500_000)
    expect(texto()).toBe('$500.000')
    expect(pendientes).toHaveLength(0)
  })

  it('con otra claveVista gira desde el valor en pantalla y termina exacto en 260 ms', async () => {
    await renderizar(420_000, { claveVista: '2026-11|hogar' })
    await renderizar(18_000, { claveVista: '2026-11|personal' })
    // Starts from the number on screen, never jumps.
    expect(texto()).toBe('$420.000')
    expect(pendientes).toHaveLength(1)
    await avanzar(130)
    expect(texto()).not.toBe('$420.000')
    expect(texto()).not.toBe('$18.000')
    await avanzar(160)
    expect(texto()).toBe('$18.000')

    // A view switch to the same value does not animate.
    await renderizar(18_000, { claveVista: '2026-10|personal' })
    expect(texto()).toBe('$18.000')
  })

  it('dentro de la misma vista el cambio de valor sigue interpolando', async () => {
    await renderizar(420_000, { claveVista: '2026-11|hogar' })
    await renderizar(500_000, { claveVista: '2026-11|hogar' })
    expect(pendientes).toHaveLength(1)
    await avanzar(160)
    expect(texto()).not.toBe('$500.000')
    await avanzar(200)
    expect(texto()).toBe('$500.000')
  })

  it('atenúa el signo y expone el tamaño y el tono como clases', async () => {
    await renderizar(48_000, { tamano: 48, tono: 'tinta' })
    const monto = contenedor!.querySelector<HTMLElement>('[data-monto-display]')!
    const signo = monto.querySelector<HTMLElement>('[data-signo]')!
    expect(signo.textContent).toBe('$')
    expect(monto.className).toContain('hogar-monto-display--48')
    expect(monto.className).toContain('hogar-monto-display--tinta')
    expect(monto.textContent).toBe('$48.000')
  })
})
