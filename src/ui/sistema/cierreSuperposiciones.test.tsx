// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DialogoConfirmacion } from './DialogoConfirmacion'
import { HojaInferior } from './HojaInferior'
import { MenuAcciones } from './MenuAcciones'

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
  document.body.innerHTML = ''
})

async function renderizar(elemento: React.ReactNode) {
  await act(async () => raiz!.render(elemento))
}

async function esperar(ms: number) {
  await act(async () => {
    await new Promise((resolver) => setTimeout(resolver, ms))
  })
}

function capa(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>('[data-estado]')
}

function escape() {
  return act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })
}

/** Sheet that can be closed from the inside, like the screens do. */
function ArnésHoja({ children }: { children?: React.ReactNode }) {
  const [abierto, setAbierto] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}>
        Abrir
      </button>
      <HojaInferior abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Editar compra">
        {children ?? <p>Contenido</p>}
      </HojaInferior>
    </>
  )
}

describe('cierre de superposiciones (S11)', () => {
  it('la hoja queda en salida y se desmonta al terminar la animación del panel', async () => {
    await renderizar(<ArnésHoja />)
    expect(capa()?.getAttribute('data-estado')).toBe('abierto')

    await escape()

    // The layer is closing: the scrim and the panel are still painted for the
    // 150 ms exit, so nothing is left opaque after the panel disappears.
    expect(capa()?.getAttribute('data-estado')).toBe('cerrando')
    expect(document.body.querySelector('[data-scrim]')).not.toBeNull()
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()

    const panel = document.body.querySelector('[role="dialog"]')!
    await act(async () => {
      panel.dispatchEvent(new Event('animationend', { bubbles: true }))
    })

    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(document.body.querySelector('[data-scrim]')).toBeNull()
  })

  it('sin animaciones (reduce motion o jsdom) desmonta al vencer la salida, no antes', async () => {
    await renderizar(<ArnésHoja />)
    await escape()
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    await esperar(200)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('la hoja conserva su contenido mientras corre la salida', async () => {
    function ArnésContenido() {
      const [abierto, setAbierto] = useState(true)
      const [contenido, setContenido] = useState<React.ReactNode>(<p>Contenido propio</p>)
      const [descripcion, setDescripcion] = useState<string | undefined>('Compra de contado')
      return (
        <>
          <button
            type="button"
            data-cerrar
            onClick={() => {
              // The screens clear their data in the same update that closes.
              setContenido(null)
              setDescripcion(undefined)
              setAbierto(false)
            }}
          >
            Cerrar
          </button>
          <HojaInferior
            abierto={abierto}
            onCerrar={() => setAbierto(false)}
            titulo="Editar compra"
            descripcion={descripcion}
          >
            {contenido}
          </HojaInferior>
        </>
      )
    }

    await renderizar(<ArnésContenido />)
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('button[data-cerrar]')!.click()
    })

    expect(capa()?.getAttribute('data-estado')).toBe('cerrando')
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain(
      'Contenido propio',
    )
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain(
      'Compra de contado',
    )

    const panel = document.body.querySelector('[role="dialog"]')!
    await act(async () => {
      panel.dispatchEvent(new Event('animationend', { bubbles: true }))
    })
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('Escape cierra solo el menú de acciones abierto dentro de la hoja', async () => {
    await renderizar(
      <ArnésHoja>
        <MenuAcciones
          etiqueta="Acciones de la compra"
          items={[
            { etiqueta: 'Editar', onSelect: () => {} },
            { etiqueta: 'Anular', onSelect: () => {}, peligro: true },
          ]}
        />
      </ArnésHoja>,
    )
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')?.click()
    })
    expect(document.body.querySelector('[role="menu"]')).not.toBeNull()

    await escape()

    expect(document.body.querySelector('[role="menu"]')).toBeNull()
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    expect(capa()?.getAttribute('data-estado')).toBe('abierto')
  })

  it('Escape cierra solo el diálogo de confirmación, no la hoja de debajo', async () => {
    function Arnés() {
      const [abierto, setAbierto] = useState(false)
      return (
        <ArnésHoja>
          <button type="button" onClick={() => setAbierto(true)}>
            Anular compra
          </button>
          <DialogoConfirmacion
            abierto={abierto}
            titulo="¿Anular «D1»?"
            onConfirmar={() => setAbierto(false)}
            onCancelar={() => setAbierto(false)}
          />
        </ArnésHoja>
      )
    }

    await renderizar(<Arnés />)
    await act(async () => {
      const disparador = [...document.body.querySelectorAll('button')].find(
        (boton) => boton.textContent === 'Anular compra',
      )
      disparador?.click()
    })
    expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull()

    await escape()

    // The confirmation leaves after its exit; the sheet stays open.
    expect(document.body.querySelector('[role="alertdialog"]')?.closest('[data-estado]')?.getAttribute('data-estado')).toBe(
      'cerrando',
    )
    await esperar(200)
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull()
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    expect(capa()?.getAttribute('data-estado')).toBe('abierto')
  })
})
