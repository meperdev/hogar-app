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

/** jsdom no sintetiza `click` a partir de los eventos de puntero. */
async function clic(nodo: HTMLElement) {
  await act(async () => {
    nodo.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}

function pila(): HTMLElement {
  const encontrada = contenedor!.querySelector<HTMLElement>('[data-notificaciones-pila]')
  if (!encontrada) throw new Error('No hay pila de notificaciones')
  return encontrada
}

/** Tarjeta apilada detrás de la frontal (índice 1 y 2). */
function apilada(indice: number): HTMLElement | null {
  return bandeja()!.querySelector<HTMLElement>(`[data-apilada="${indice}"]`)
}

function capsulas(): NodeListOf<HTMLElement> {
  return bandeja()!.querySelectorAll<HTMLElement>('[data-notificacion-capsula]')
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
    expect(apilada(1)?.getAttribute('style')).toContain('scale(0.95)')

    await act(async () => botonPorEtiqueta('Ver 1 notificaciones más').click())
    expect(bandeja()!.textContent).toContain('Primera compra')
    expect(bandeja()!.textContent).toContain('Segunda compra $50.000')

    await act(async () => boton('Deshacer').click())
    expect(onDeshacer).toHaveBeenCalledTimes(1)
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()!.textContent).not.toContain('Segunda compra $50.000')
  })

  it('apila los avisos detrás del más nuevo y al tocar la pila los muestra todos', async () => {
    await act(async () => {
      for (let i = 1; i <= 4; i += 1) publicar!({ mensaje: `Aviso ${i}` })
    })

    // La frontal es el más nuevo; detrás solo asoman dos tarjetas.
    expect(frente().textContent).toContain('Aviso 4')
    expect(capsulas()).toHaveLength(1)
    expect(apilada(1)!.getAttribute('style')).toContain('scale(0.95)')
    expect(apilada(2)!.getAttribute('style')).toContain('scale(0.9)')
    expect(apilada(3)).toBeNull()
    expect(bandeja()!.textContent).not.toContain('Aviso 1')

    await tocar(frente(), 'pointerdown', 200, 20)
    await tocar(frente(), 'pointerup', 200, 20)
    await clic(frente())

    expect(pila().getAttribute('aria-expanded')).toBe('true')
    expect(capsulas()).toHaveLength(4)
    expect(bandeja()!.textContent).toContain('Aviso 1')
    expect(apilada(1)).toBeNull()
  })

  it('tocar la píldora con un solo aviso lo cierra', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))

    await tocar(frente(), 'pointerdown', 200, 20)
    await tocar(frente(), 'pointerup', 200, 20)
    await clic(frente())

    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).toBeNull()
  })

  it('un toque fuera de la pila la vuelve a apilar', async () => {
    await act(async () => {
      publicar!({ mensaje: 'Aviso 1' })
      publicar!({ mensaje: 'Aviso 2' })
    })

    await act(async () => botonPorEtiqueta('Ver 1 notificaciones más').click())
    expect(pila().getAttribute('aria-expanded')).toBe('true')

    await act(async () => {
      document.body.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, cancelable: true }),
      )
    })
    expect(pila().getAttribute('aria-expanded')).toBe('false')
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

    // Expandida: la pila se queda mientras haya interacción (se repliega a los 4 s).
    for (let i = 0; i < 5; i += 1) {
      await tocar(frente(), 'pointerdown', 200, 20)
      await tocar(frente(), 'pointerup', 200, 20)
      await avanza(2000)
    }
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

  it('con el dedo encima de la píldora no se cierra', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))
    await avanza(2000)

    await tocar(frente(), 'pointerdown', 200, 20)
    await avanza(20_000)
    expect(bandeja()).not.toBeNull()

    await tocar(frente(), 'pointerup', 200, 20)
    await avanza(2100)
    expect(bandeja()).not.toBeNull()
    await avanza(300)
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

  it('deslizar la píldora hacia arriba la descarta', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))

    await tocar(frente(), 'pointerdown', 200, 120)
    await tocar(frente(), 'pointermove', 200, 90)
    await tocar(frente(), 'pointermove', 200, 60)
    await tocar(frente(), 'pointerup', 200, 60)

    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).toBeNull()
  })

  it('un arrastre corto hacia arriba se devuelve y el aviso se queda', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))

    await tocar(frente(), 'pointerdown', 200, 120)
    await tocar(frente(), 'pointermove', 200, 100)
    await tocar(frente(), 'pointerup', 200, 100)

    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).not.toBeNull()
    expect(bandeja()!.textContent).toContain('Guardado')
  })

  it('un arrastre horizontal no descarta el aviso', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado' }))

    await tocar(frente(), 'pointerdown', 260, 20)
    await tocar(frente(), 'pointermove', 160, 22)
    await tocar(frente(), 'pointerup', 160, 22)

    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).not.toBeNull()
  })

  it('un arrastre que empieza en Deshacer no descarta el aviso y el botón funciona', async () => {
    const onDeshacer = vi.fn()
    await act(async () =>
      publicar!({
        mensaje: 'Guardado',
        acciones: [{ tipo: 'boton', etiqueta: 'Deshacer', onClick: onDeshacer }],
      }),
    )

    await tocar(boton('Deshacer'), 'pointerdown', 300, 120)
    await tocar(boton('Deshacer'), 'pointermove', 300, 60)
    await tocar(boton('Deshacer'), 'pointerup', 300, 60)

    expect(bandeja()).not.toBeNull()
    expect(onDeshacer).not.toHaveBeenCalled()

    await act(async () => boton('Deshacer').click())
    expect(onDeshacer).toHaveBeenCalledTimes(1)
  })

  it('la región de estado, la variante y el botón de cerrar siguen igual', async () => {
    await act(async () => publicar!({ mensaje: 'Guardado', variante: 'info' }))

    expect(bandeja()!.querySelector('[role="status"][aria-live="polite"]')).not.toBeNull()
    expect(frente().querySelector('[aria-hidden="true"]')!.className).toContain('bg-white/16')

    await act(async () => botonPorEtiqueta('Cerrar notificación').click())
    await avanza(DURACION_SALIDA_MS)
    expect(bandeja()).toBeNull()
  })

  it('la píldora declara su animación de entrada y salida en su hoja de estilos', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/ui/notificaciones.css'), 'utf8')
    expect(css).toMatch(/@keyframes hogar-aviso-deck-entrar/)
    expect(css).toMatch(/@keyframes hogar-aviso-deck-salir/)
    expect(css).toMatch(/\.hogar-aviso-deck\s*\{[^}]*animation:\s*hogar-aviso-deck-entrar/)
    expect(css).toMatch(
      /\.hogar-aviso-deck\[data-saliendo='true'\]\s*\{[^}]*animation:\s*hogar-aviso-deck-salir/,
    )
  })
})
