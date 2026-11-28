// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ShellApp } from '../ShellApp'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null

type Observacion = { cb: IntersectionObserverCallback; root: Element | null }
const observaciones: Observacion[] = []

class ObservadorFalso {
  constructor(cb: IntersectionObserverCallback, opciones?: IntersectionObserverInit) {
    observaciones.push({ cb, root: (opciones?.root as Element) ?? null })
  }
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  observaciones.length = 0
  vi.stubGlobal('IntersectionObserver', ObservadorFalso)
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

async function montar() {
  await act(async () => {
    raiz!.render(
      <MemoryRouter initialEntries={['/gastos']}>
        <ShellApp
          titulo="Gastos"
          tituloGrande
          subtituloGrande="16 compras este mes"
          accionTitulo={<button type="button">Noviembre</button>}
          accionDerecha={<button type="button">Compra</button>}
          mostrarNavegacion
        >
          <div>Contenido de la pantalla</div>
        </ShellApp>
      </MemoryRouter>,
    )
  })
}

function tituloCompacto(): HTMLElement {
  return contenedor!.querySelector<HTMLElement>('[data-titulo-compacto]')!
}

describe('ShellApp con título grande', () => {
  it('deja el h1 único en el título grande y oculta el título compacto del encabezado', async () => {
    await montar()

    const h1 = contenedor!.querySelectorAll('h1')
    expect(h1).toHaveLength(1)
    expect(h1[0]!.textContent).toBe('Gastos')
    expect(contenedor!.textContent).toContain('16 compras este mes')
    expect(contenedor!.textContent).toContain('Contenido de la pantalla')

    const compacto = tituloCompacto()
    expect(compacto.getAttribute('aria-hidden')).toBe('true')
    expect(compacto.className).not.toContain('hogar-header-titulo--visible')
  })

  it('observa el título grande dentro del contenedor que hace scroll', async () => {
    await montar()
    const desplazador = contenedor!.querySelector('.hogar-main-scroll')!
    expect(observaciones).toHaveLength(1)
    expect(observaciones[0]!.root).toBe(desplazador)
  })

  it('muestra el título compacto solo cuando el título grande deja de verse', async () => {
    await montar()
    const [observacion] = observaciones

    await act(async () => {
      observacion!.cb(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      )
    })
    expect(tituloCompacto().className).toContain('hogar-header-titulo--visible')

    await act(async () => {
      observacion!.cb(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      )
    })
    expect(tituloCompacto().className).not.toContain('hogar-header-titulo--visible')
  })

  it('sin título grande conserva el h1 compacto del encabezado', async () => {
    await act(async () => {
      raiz!.render(
        <MemoryRouter initialEntries={['/gastos/nuevo']}>
          <ShellApp titulo="Nueva compra" volverA="/gastos" mostrarNavegacion>
            <div>Formulario</div>
          </ShellApp>
        </MemoryRouter>,
      )
    })
    expect(contenedor!.querySelectorAll('h1')).toHaveLength(1)
    expect(contenedor!.querySelector('h1')!.textContent).toBe('Nueva compra')
    expect(contenedor!.querySelector('[data-titulo-compacto]')).toBeNull()
  })
})
