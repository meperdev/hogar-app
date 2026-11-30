// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ShellApp } from '../ShellApp'
import { HojaInferior } from '../sistema/HojaInferior'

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

async function esperar(ms: number) {
  await act(async () => {
    await new Promise((resolver) => setTimeout(resolver, ms))
  })
}

function desplazador(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.hogar-main-scroll')
}

function disparador(): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>('button[data-abrir]')!
}

/** Pantalla real con una hoja encima: el caso que reportó el usuario (S12). */
function Arnes() {
  const [abierto, setAbierto] = useState(false)
  return (
    <MemoryRouter initialEntries={['/gastos']}>
      <ShellApp titulo="Gastos" mostrarNavegacion>
        <button type="button" data-abrir onClick={() => setAbierto(true)}>
          Editar compra
        </button>
      </ShellApp>
      <HojaInferior
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        titulo="Editar compra"
      >
        <p>Contenido de la hoja</p>
      </HojaInferior>
    </MemoryRouter>
  )
}

async function montar() {
  await act(async () => raiz!.render(<Arnes />))
}

async function abrirHoja() {
  await act(async () => disparador().click())
  await esperar(20)
}

/**
 * Abrir una modal no puede reescribir el estilo del desplazador de la app.
 * Esa escritura (`overflow-y: auto → hidden`) re-estiliza y vuelve a maquetar
 * todo el fondo justo cuando entra la superposición: en Chromium cambia el
 * pintado de la pantalla de fondo y en iOS reconstruye la capa compuesta del
 * scroll (`-webkit-overflow-scrolling: touch`), que es el "recargo" con fondo
 * oscuro que se ve al abrir. Y no hace falta: el documento nunca desplaza
 * (`html`, `body` y `.hogar-shell` recortan) y la capa de la hoja es
 * `fixed inset-0`, así que no queda página que tocar detrás.
 */
describe('abrir una superposición no reestiliza el fondo (S12)', () => {
  it('el desplazador conserva su desbordamiento mientras la hoja está abierta', async () => {
    await montar()
    expect(desplazador()).not.toBeNull()
    expect(desplazador()!.getAttribute('style')).toBeNull()

    await abrirHoja()

    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    expect(desplazador()!.style.overflowY).toBe('')
    expect(desplazador()!.getAttribute('style')).toBeNull()
  })

  it('cerrar la hoja tampoco deja un estilo escrito en el desplazador', async () => {
    await montar()
    await abrirHoja()

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await esperar(200)

    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(desplazador()!.getAttribute('style')).toBeNull()
  })

  it('la capa de la hoja cubre la pantalla, que es lo que impide tocar el fondo', async () => {
    await montar()
    await abrirHoja()

    const capa = document.body.querySelector<HTMLElement>('[data-estado]')
    expect(capa).not.toBeNull()
    expect(capa!.className).toContain('fixed')
    expect(capa!.className).toContain('inset-0')
  })

  // PRESERVE: quitar el bloqueo de scroll no puede aflojar el foco.
  it('al abrir el foco entra en la hoja y al cerrar vuelve al disparador', async () => {
    await montar()
    const boton = disparador()
    // Un toque real deja el foco en el botón antes de abrir la hoja.
    await act(async () => boton.focus())

    await abrirHoja()
    const panel = document.body.querySelector<HTMLElement>('[role="dialog"]')!
    expect(panel.contains(document.activeElement) || document.activeElement === panel).toBe(true)

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await esperar(20)

    expect(document.activeElement).toBe(boton)
  })
})
