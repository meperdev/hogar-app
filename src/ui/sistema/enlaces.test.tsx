// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BotonIconoEnlace, ChipSeleccion, EncabezadoSeccion, FilaLista, Lista } from './index'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
})

afterEach(async () => {
  await act(async () => raiz?.unmount())
  raiz = null
  contenedor?.remove()
  contenedor = null
})

async function renderizar(elemento: React.ReactNode) {
  await act(async () => raiz!.render(<MemoryRouter>{elemento}</MemoryRouter>))
}

describe('link-capable primitives', () => {
  it('FilaLista with `to` renders a real link so open-in-new-tab keeps working', async () => {
    await renderizar(
      <Lista etiqueta="Núcleos">
        <FilaLista titulo="Gastos generales" to="/gastos" chevron />
      </Lista>,
    )
    const enlace = contenedor!.querySelector('a')
    expect(enlace?.getAttribute('href')).toBe('/gastos')
    expect(enlace?.textContent).toContain('Gastos generales')
    expect(contenedor!.querySelector('button')).toBeNull()
  })

  it('BotonIconoEnlace is an anchor with an accessible name', async () => {
    await renderizar(
      <BotonIconoEnlace to="/hogar" etiqueta="Volver a Casa Villa">
        <svg />
      </BotonIconoEnlace>,
    )
    const enlace = contenedor!.querySelector('a[aria-label="Volver a Casa Villa"]')
    expect(enlace?.getAttribute('href')).toBe('/hogar')
  })

  it('ChipSeleccion exposes an accessible name when the visible text is short', async () => {
    await renderizar(
      <ChipSeleccion seleccionado onClick={() => {}} etiqueta="3 cuotas">
        3
      </ChipSeleccion>,
    )
    const chip = contenedor!.querySelector('button[aria-label="3 cuotas"]')
    expect(chip?.getAttribute('aria-pressed')).toBe('true')
    expect(chip?.textContent).toBe('3')
  })

  it('EncabezadoSeccion forwards the id for aria-labelledby', async () => {
    await renderizar(<EncabezadoSeccion id="seccion-miembros" titulo="Miembros" />)
    expect(contenedor!.querySelector('h2#seccion-miembros')?.textContent).toBe('Miembros')
  })
})
