// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Boton, MontoDisplay, SuperficieMarca } from './index'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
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

async function renderizar(elemento: React.ReactNode) {
  await act(async () => raiz!.render(elemento))
}

describe('SuperficieMarca', () => {
  it('renderiza su contenido dentro de la superficie de marca', async () => {
    await renderizar(
      <SuperficieMarca>
        <span>Gasto del hogar</span>
      </SuperficieMarca>,
    )
    const superficie = contenedor!.firstElementChild as HTMLElement
    expect(superficie.className).toContain('superficie-marca')
    expect(superficie.tagName).toBe('DIV')
    expect(superficie.textContent).toContain('Gasto del hogar')
  })

  it('acepta un elemento semántico con as', async () => {
    await renderizar(
      <SuperficieMarca as="section" aria-label="Resumen del mes">
        <span>Contenido</span>
      </SuperficieMarca>,
    )
    const superficie = contenedor!.firstElementChild as HTMLElement
    expect(superficie.tagName).toBe('SECTION')
    expect(superficie.getAttribute('aria-label')).toBe('Resumen del mes')
  })

  it('expone la variante de los controles para la piel translúcida', async () => {
    await renderizar(
      <SuperficieMarca>
        <Boton variante="secundario">Ver</Boton>
        <Boton variante="fantasma">Detalle</Boton>
        <MontoDisplay valor={1000} />
      </SuperficieMarca>,
    )
    const botones = [...contenedor!.querySelectorAll('button')]
    expect(botones.map((boton) => boton.getAttribute('data-variante'))).toEqual([
      'secundario',
      'fantasma',
    ])
    expect(contenedor!.querySelector('[data-monto-display]')).not.toBeNull()
  })
})
