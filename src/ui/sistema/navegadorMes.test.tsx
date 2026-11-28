// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NavegadorMes } from './index'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-15T12:00:00'))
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
  vi.useRealTimers()
})

async function renderizar(periodo: string, onCambiar = vi.fn()) {
  await act(async () => {
    raiz!.render(<NavegadorMes periodo={periodo} onCambiar={onCambiar} />)
  })
  return onCambiar
}

describe('NavegadorMes', () => {
  it('muestra solo el mes del año en curso', async () => {
    await renderizar('2026-11')
    expect(contenedor!.textContent).toBe('Noviembre')
  })

  it('agrega el año cuando el periodo no es el año actual', async () => {
    await renderizar('2025-12')
    expect(contenedor!.textContent).toBe('Diciembre 2025')
  })

  it('navega al mes anterior y al siguiente con nombres accesibles', async () => {
    const onCambiar = await renderizar('2026-11')
    const anterior = contenedor!.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')!
    const siguiente = contenedor!.querySelector<HTMLButtonElement>('button[aria-label="Mes siguiente"]')!
    await act(async () => anterior.click())
    expect(onCambiar).toHaveBeenCalledWith('2026-10')
    await act(async () => siguiente.click())
    expect(onCambiar).toHaveBeenCalledWith('2026-12')
  })

  it('nunca parte el mes en dos líneas', async () => {
    await renderizar('2026-11')
    const grupo = contenedor!.querySelector<HTMLElement>('[role="group"]')!
    expect(grupo.className).toContain('whitespace-nowrap')
  })
})
