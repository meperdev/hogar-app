import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProveedorNotificaciones, useNotificaciones } from './Notificaciones'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null
let publicar: ReturnType<typeof useNotificaciones>['publicar'] | null = null

const DURACION_DEFECTO_MS = 4200
const DURACION_SALIDA_MS = 200

function Sonda() {
  publicar = useNotificaciones().publicar
  return null
}

async function montar() {
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
  await act(async () => {
    raiz!.render(
      <MemoryRouter>
        <ProveedorNotificaciones>
          <Sonda />
        </ProveedorNotificaciones>
      </MemoryRouter>,
    )
  })
}

async function avanza(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
}

function bandeja(): HTMLElement | null {
  return contenedor!.querySelector<HTMLElement>('[data-notificaciones-bandeja]')
}

function frente(): HTMLElement {
  const capsula = bandeja()!.querySelector<HTMLElement>('[data-notificacion-frente]')
  if (!capsula) throw new Error('No hay cápsula frontal')
  return capsula
}

function boton(texto: string): HTMLButtonElement {
  const encontrado = Array.from(contenedor!.querySelectorAll('button')).find(
    (b) => b.textContent === texto,
  )
  if (!encontrado) throw new Error(`No existe el botón ${texto}`)
  return encontrado
}

function botonPorEtiqueta(etiqueta: string): HTMLButtonElement {
  const encontrado = contenedor!.querySelector<HTMLButtonElement>(`button[aria-label="${etiqueta}"]`)
  if (!encontrado) throw new Error(`No existe el botón ${etiqueta}`)
  return encontrado
}

function puntero(tipo: string, x: number, y: number, extra: PointerEventInit = {}) {
  return new MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...extra })
}

async function tocar(nodo: HTMLElement, tipo: string, x: number, y: number) {
  await act(async () => {
    nodo.dispatchEvent(puntero(tipo, x, y))
  })
}

beforeEach(async () => {
  vi.useFakeTimers()
  await montar()
})

afterEach(async () => {
  if (raiz) {
    await act(async () => raiz?.unmount())
    raiz = null
  }
  contenedor?.remove()
  contenedor = null
  publicar = null
  vi.useRealTimers()
})

describe('ProveedorNotificaciones', () => {
  it('apila avisos previos detrás de la píldora frontal, permite expandirlos y ejecutar acciones', async () => {
    const onDeshacer = vi.fn()

    await act(async () => publicar!({ mensaje: 'Primera compra' }))
    await act(async () =>
      publicar!({
        mensaje: 'Segunda compra $50.000',
        acciones: [{ tipo: 'boton', etiqueta: 'Deshacer', onClick: onDeshacer }],
      }),
    )

    expect(bandeja()!.className).toContain('fixed')
    expect(bandeja()!.textContent).toContain('Segunda compra $50.000')
    expect(
      bandeja()!.querySelector('[data-notificacion-apilada="1"]')?.getAttribute('style'),
    ).toContain('scale(0.94)')

    await act(async () => botonPorEtiqueta('Ver 1 notificaciones más').click())
    expect(bandeja()!.textContent).toContain('Primera compra')
    expect(bandeja()!.textContent).toContain('Segunda compra $50.000')

    await act(async () => boton('Deshacer').click())
    expect(onDeshacer).toHaveBeenCalledTimes(1)
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()!.textContent).not.toContain('Segunda compra $50.000')
  })

  it('tocar el cuerpo de la píldora cierra el aviso en vez de expandir la pila', async () => {
    await act(async () => publicar!({ mensaje: 'Primera compra' }))
    await act(async () => publicar!({ mensaje: 'Segunda compra' }))

    await tocar(frente(), 'pointerdown', 100, 20)
    await tocar(frente(), 'pointerup', 100, 20)

    expect(contenedor!.textContent).not.toContain('Apilar avisos')
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()!.textContent).toContain('Primera compra')
    expect(bandeja()!.textContent).not.toContain('Segunda compra')
  })

  it('un aviso simple se cierra solo al vencer su tiempo', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))
    await avanza(DURACION_DEFECTO_MS + 1)
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).toBeNull()
  })

  it('expandir pausa los temporizadores y al apilar se reanudan con el tiempo restante', async () => {
    await act(async () => {
      publicar!({ mensaje: 'Aviso 1' })
      publicar!({ mensaje: 'Aviso 2' })
    })
    await avanza(3000)
    await act(async () => botonPorEtiqueta('Ver 1 notificaciones más').click())

    // Expandido: no se cierra nada aunque pase mucho tiempo.
    await avanza(60_000)
    expect(contenedor!.textContent).toContain('Aviso 1')
    expect(contenedor!.textContent).toContain('Aviso 2')

    await act(async () => boton('Apilar avisos').click())
    // Quedaban 1200 ms, no los 4200 completos.
    await avanza(1000)
    expect(bandeja()).not.toBeNull()
    await avanza(400)
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).toBeNull()
  })

  it('con el puntero encima no se cierra y al salir sigue con lo que restaba', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))
    await avanza(2000)

    await act(async () => {
      frente().dispatchEvent(new MouseEvent('pointerover', { bubbles: true }))
    })
    await avanza(20_000)
    expect(bandeja()).not.toBeNull()

    await act(async () => {
      frente().dispatchEvent(
        new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body }),
      )
    })
    await avanza(2100)
    expect(bandeja()).not.toBeNull()
    await avanza(300)
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).toBeNull()
  })

  it('descarta el aviso más viejo al superar el máximo y avisa a su dueño', async () => {
    const onDeshacer = vi.fn()
    await act(async () =>
      publicar!({ mensaje: 'Compra guardada', duracionMs: 60_000, onCerrar: onDeshacer }),
    )
    expect(onDeshacer).not.toHaveBeenCalled()

    await act(async () => {
      for (let i = 0; i < 5; i += 1) publicar!({ mensaje: `Relleno ${i}` })
    })

    expect(onDeshacer).toHaveBeenCalledTimes(1)
    expect(bandeja()!.textContent).not.toContain('Compra guardada')
  })

  it('el contador de la pila coincide con todo lo que se ve al expandir', async () => {
    await act(async () => {
      for (let i = 0; i < 5; i += 1) publicar!({ mensaje: `Aviso ${i}` })
    })

    await act(async () => botonPorEtiqueta('Ver 4 notificaciones más').click())
    const capsulas = bandeja()!.querySelectorAll('[data-notificacion-capsula]')
    expect(capsulas).toHaveLength(5)
    expect(bandeja()!.textContent).toContain('Aviso 0')
    expect(bandeja()!.textContent).toContain('Aviso 4')
  })

  it('deslizar la píldora hacia un lado la descarta', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))

    await tocar(frente(), 'pointerdown', 260, 20)
    await tocar(frente(), 'pointermove', 150, 22)
    await tocar(frente(), 'pointerup', 150, 22)

    expect(contenedor!.textContent).toContain('Guardado')
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).toBeNull()
  })

  it('un arrastre vertical no descarta el aviso', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))

    await tocar(frente(), 'pointerdown', 200, 20)
    await tocar(frente(), 'pointermove', 202, 120)
    await tocar(frente(), 'pointerup', 202, 120)

    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).not.toBeNull()
  })

  it('la píldora declara su animación en la hoja de estilos', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')
    expect(css).toMatch(/@keyframes hogar-aviso-entrar/)
    expect(css).toMatch(/@keyframes hogar-aviso-salir/)
    expect(css).toMatch(/\.hogar-aviso\s*\{[^}]*animation:\s*hogar-aviso-entrar/)
    expect(css).toMatch(/\.hogar-aviso\[data-saliendo='true'\]\s*\{[^}]*animation:\s*hogar-aviso-salir/)
  })
})
