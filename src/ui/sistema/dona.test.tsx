// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dona } from './index'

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

const segmentos = [
  { id: 'a', valor: 60, color: 'rgb(1 2 3)', etiqueta: 'Arriendo' },
  { id: 'b', valor: 40, color: 'rgb(4 5 6)', etiqueta: 'Mercado' },
]

describe('Dona', () => {
  it('dibuja un arco con extremos redondeados por segmento', async () => {
    await renderizar(<Dona segmentos={segmentos} etiqueta="Distribución" />)
    const arcos = [...contenedor!.querySelectorAll('[data-segmento]')]
    expect(arcos).toHaveLength(2)
    expect(arcos[0]!.getAttribute('stroke')).toBe('rgb(1 2 3)')
    expect(arcos[1]!.getAttribute('stroke')).toBe('rgb(4 5 6)')
    expect(contenedor!.querySelector('g')!.getAttribute('stroke-linecap')).toBe('round')
    expect(arcos[0]!.getAttribute('stroke-dasharray')).toContain(' ')
    expect(contenedor!.querySelector('svg')!.getAttribute('role')).toBe('group')
    expect(contenedor!.querySelector('svg')!.getAttribute('aria-label')).toBe('Distribución')
  })

  it('atenúa al 35 % los segmentos que no están activos', async () => {
    await renderizar(<Dona segmentos={segmentos} activo="a" etiqueta="Distribución" />)
    const activo = contenedor!.querySelector<SVGCircleElement>('[data-segmento="a"]')!
    const otro = contenedor!.querySelector<SVGCircleElement>('[data-segmento="b"]')!
    expect(activo.style.opacity).toBe('1')
    expect(otro.style.opacity).toBe('0.35')
    expect(otro.className.baseVal).toContain('transition-opacity')
  })

  it('sin selección deja todos los segmentos a plena opacidad y muestra el centro', async () => {
    await renderizar(
      <Dona segmentos={segmentos} etiqueta="Distribución">
        <span>Arriendo 48 %</span>
      </Dona>,
    )
    const arcos = [...contenedor!.querySelectorAll<SVGCircleElement>('[data-segmento]')]
    expect(arcos.map((arco) => arco.style.opacity)).toEqual(['1', '1'])
    expect(contenedor!.textContent).toContain('Arriendo 48 %')
  })

  it('permite seleccionar un segmento con clic y con teclado', async () => {
    const onSeleccionar = vi.fn()
    await renderizar(
      <Dona
        segmentos={segmentos}
        etiqueta="Distribución"
        onSeleccionar={onSeleccionar}
      />,
    )
    const arco = contenedor!.querySelector<SVGCircleElement>('[data-segmento="b"]')!
    expect(arco.getAttribute('role')).toBe('button')
    expect(arco.getAttribute('aria-label')).toBe('Mercado')
    await act(async () => {
      arco.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(onSeleccionar).toHaveBeenCalledWith('b')
    await act(async () => {
      arco.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(onSeleccionar).toHaveBeenCalledTimes(2)
  })
})
