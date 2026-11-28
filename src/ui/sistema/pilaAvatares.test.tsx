// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvatarMiembro, BarraSegmentada, PilaAvatares, colorMiembro } from './index'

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

describe('colorMiembro (S10.5)', () => {
  it('asigna el primario al primero, indigo al segundo y ambar al tercero', () => {
    expect(colorMiembro(0).claro).toBe('#7fe0b8')
    expect(colorMiembro(1).claro).toBe('#8fa8ff')
    expect(colorMiembro(2).claro).not.toBe(colorMiembro(0).claro)
    expect(colorMiembro(2).claro).not.toBe(colorMiembro(1).claro)
    expect(colorMiembro(0).solido).toContain('--color-hogar-primario')
    expect(colorMiembro(1).solido).toContain('--color-hogar-indigo')
  })

  it('es estable y no se sale de la paleta', () => {
    expect(colorMiembro(0)).toBe(colorMiembro(0))
    expect(colorMiembro(-1)).toBe(colorMiembro(3))
    expect(colorMiembro(7)).toBe(colorMiembro(3))
  })
})

describe('AvatarMiembro', () => {
  it('toma el color de la posición del miembro, no del nombre', async () => {
    await renderizar(
      <div>
        <AvatarMiembro nombre="Santiago" indice={0} />
        <AvatarMiembro nombre="Camila" indice={1} />
      </div>,
    )
    const avatares = [...contenedor!.querySelectorAll('span')].filter(
      (nodo) => nodo.textContent === 'S' || nodo.textContent === 'C',
    )
    expect(avatares).toHaveLength(2)
    expect(avatares[0]!.className).toContain('bg-hogar-primario-suave')
    expect(avatares[1]!.className).toContain('bg-hogar-indigo-suave')
  })

  it('en tono claro pinta la variante para superficie de marca', async () => {
    await renderizar(<AvatarMiembro nombre="Camila" indice={1} tamano={40} tono="claro" />)
    const avatar = contenedor!.querySelector<HTMLElement>('span[aria-hidden="true"]')!
    expect(avatar.style.backgroundColor).toBe('rgb(143, 168, 255)')
    expect(avatar.style.color).toBe('rgb(30, 47, 102)')
    expect(avatar.className).toContain('size-10')
  })
})

describe('PilaAvatares', () => {
  const miembros = [
    { nombre: 'Santiago', indice: 0 },
    { nombre: 'Camila', indice: 1 },
  ]

  it('apila avatares de 36 px con anillo y los nombra para lectores', async () => {
    await renderizar(<PilaAvatares miembros={miembros} etiqueta="Miembros: Santiago, Camila" />)
    const pila = contenedor!.querySelector('[role="img"]')!
    expect(pila.getAttribute('aria-label')).toBe('Miembros: Santiago, Camila')
    const anillos = pila.querySelectorAll('[data-pila-avatar]')
    expect(anillos).toHaveLength(2)
    expect(anillos[0]!.className).toContain('ring-2')
    expect(anillos[1]!.className).toContain('-ml-')
    expect(pila.querySelector('.size-9')).not.toBeNull()
  })

  it('recorta el excedente en un slot con +N', async () => {
    await renderizar(
      <PilaAvatares
        miembros={[...miembros, { nombre: 'Ana', indice: 2 }]}
        maximo={2}
        etiqueta="Miembros del hogar"
      />,
    )
    expect(contenedor!.querySelectorAll('[data-pila-avatar]')).toHaveLength(2)
    expect(contenedor!.textContent).toContain('+1')
  })
})

describe('BarraSegmentada', () => {
  const segmentos = [
    { id: 'a', valor: 60, color: 'rgb(1 2 3)' },
    { id: 'b', valor: 40, color: 'rgb(4 5 6)' },
  ]

  it('reparte el ancho entre los segmentos y deja la separación pedida', async () => {
    await renderizar(
      <BarraSegmentada segmentos={segmentos} etiqueta="Distribución de aportes" separacion={3} />,
    )
    const barra = contenedor!.querySelector<HTMLElement>('[data-barra-segmentada]')!
    expect(barra.getAttribute('role')).toBe('img')
    expect(barra.getAttribute('aria-label')).toBe('Distribución de aportes')
    expect(barra.style.gap).toBe('3px')
    const partes = [...barra.querySelectorAll<HTMLElement>('[data-segmento]')]
    expect(partes).toHaveLength(2)
    expect(partes[0]!.style.width).toBe('calc(60% - 1.8px)')
    expect(partes[1]!.style.backgroundColor).toBe('rgb(4, 5, 6)')
  })

  it('oculta los segmentos sin valor y mantiene el alto pedido', async () => {
    await renderizar(
      <BarraSegmentada
        segmentos={[...segmentos, { id: 'c', valor: 0, color: 'rgb(7 8 9)' }]}
        etiqueta="Distribución"
        alto={10}
      />,
    )
    const barra = contenedor!.querySelector<HTMLElement>('[data-barra-segmentada]')!
    expect(barra.style.height).toBe('10px')
    expect(barra.querySelectorAll('[data-segmento]')).toHaveLength(2)
  })
})
