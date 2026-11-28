import { act, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BarraProgreso,
  Boton,
  ControlSegmentado,
  DialogoConfirmacion,
  EstadoVacio,
  HojaInferior,
  MenuAcciones,
  Monto,
  useConfirmacion,
  type ItemMenuAccion,
} from './index'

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

function pulsar(elemento: Element | null) {
  return act(async () => {
    const objetivo = elemento as HTMLElement | null
    objetivo?.focus?.()
    objetivo?.click()
  })
}

describe('Boton', () => {
  it('expone aria-busy y queda deshabilitado mientras carga', async () => {
    await renderizar(
      <Boton cargando onClick={() => undefined}>
        Guardar
      </Boton>,
    )
    const boton = contenedor!.querySelector('button')!
    expect(boton.getAttribute('aria-busy')).toBe('true')
    expect(boton.disabled).toBe(true)
    expect(boton.textContent).toContain('Guardar')
    expect(boton.querySelector('[data-spinner]')).not.toBeNull()
  })
})

describe('useConfirmacion', () => {
  function Arnes() {
    const { confirmar, dialogo } = useConfirmacion()
    const disparadorRef = useRef<HTMLButtonElement>(null)
    const [resultado, setResultado] = useState('')
    return (
      <div>
        <button
          ref={disparadorRef}
          type="button"
          onClick={async () => {
            const valor = await confirmar({
              titulo: '¿Eliminar «Obra cocina»?',
              mensaje: 'Se quitará del hogar y no se podrá deshacer.',
              confirmar: 'Eliminar',
            })
            setResultado(String(valor))
          }}
        >
          Abrir
        </button>
        <span data-testid="resultado">{resultado}</span>
        {dialogo}
      </div>
    )
  }

  async function abrir() {
    await renderizar(<Arnes />)
    await pulsar(contenedor!.querySelector('button'))
    return document.body.querySelector<HTMLElement>('[role="alertdialog"]')
  }

  it('resuelve true al confirmar', async () => {
    const dialogo = await abrir()
    expect(dialogo).not.toBeNull()
    expect(dialogo!.getAttribute('aria-modal')).toBe('true')
    const confirmar = [...dialogo!.querySelectorAll('button')].find(
      (b) => b.textContent === 'Eliminar',
    )
    await pulsar(confirmar ?? null)
    expect(contenedor!.querySelector('[data-testid="resultado"]')!.textContent).toBe('true')
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull()
  })

  it('resuelve false al cancelar y devuelve el foco al disparador', async () => {
    await abrir()
    const dialogo = document.body.querySelector<HTMLElement>('[role="alertdialog"]')!
    const cancelar = [...dialogo.querySelectorAll('button')].find(
      (b) => b.textContent === 'Cancelar',
    )
    await pulsar(cancelar ?? null)
    expect(contenedor!.querySelector('[data-testid="resultado"]')!.textContent).toBe('false')
    expect(document.activeElement?.textContent).toBe('Abrir')
  })

  it('resuelve false con Escape', async () => {
    await abrir()
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(contenedor!.querySelector('[data-testid="resultado"]')!.textContent).toBe('false')
  })
})

describe('MenuAcciones', () => {
  const items: ItemMenuAccion[] = [
    { etiqueta: 'Editar', icono: <span>e</span>, onSelect: vi.fn() },
    { etiqueta: 'Archivar', icono: <span>a</span>, onSelect: vi.fn() },
    { etiqueta: 'Eliminar', onSelect: vi.fn(), peligro: true },
  ]

  async function montarMenu() {
    await renderizar(<MenuAcciones etiqueta="Acciones de Nequi" items={items} />)
    return contenedor!.querySelector<HTMLButtonElement>('button')!
  }

  it('abre el menú con aria-expanded y expone role=menu/menuitem', async () => {
    const disparador = await montarMenu()
    expect(disparador.getAttribute('aria-haspopup')).toBe('menu')
    expect(disparador.getAttribute('aria-expanded')).toBe('false')
    await pulsar(disparador)
    expect(disparador.getAttribute('aria-expanded')).toBe('true')
    const menu = document.body.querySelector('[role="menu"]')
    expect(menu).not.toBeNull()
    expect(menu!.querySelectorAll('[role="menuitem"]')).toHaveLength(3)
  })

  it('navega con flechas, salta al último con End y cierra con Escape', async () => {
    const disparador = await montarMenu()
    await pulsar(disparador)
    const menu = document.body.querySelector<HTMLElement>('[role="menu"]')!
    const opciones = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    expect(document.activeElement).toBe(opciones[0])
    await act(async () => {
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    expect(document.activeElement).toBe(opciones[1])
    await act(async () => {
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    })
    expect(document.activeElement).toBe(opciones[2])
    await act(async () => {
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(document.body.querySelector('[role="menu"]')).toBeNull()
    expect(disparador.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('ControlSegmentado', () => {
  it('marca la opción activa con aria-pressed y avisa el cambio', async () => {
    const onCambiar = vi.fn()
    await renderizar(
      <ControlSegmentado
        etiqueta="Alcance"
        valor="hogar"
        onCambiar={onCambiar}
        opciones={[
          { valor: 'hogar', etiqueta: 'Hogar' },
          { valor: 'personal', etiqueta: 'Personal' },
        ]}
      />,
    )
    const botones = [...contenedor!.querySelectorAll<HTMLButtonElement>('button')]
    expect(botones[0]!.getAttribute('aria-pressed')).toBe('true')
    expect(botones[1]!.getAttribute('aria-pressed')).toBe('false')
    await pulsar(botones[1]!)
    expect(onCambiar).toHaveBeenCalledWith('personal')
  })
})

describe('HojaInferior', () => {
  it('cierra con Escape y con el fondo', async () => {
    const onCerrar = vi.fn()
    await renderizar(
      <HojaInferior abierto onCerrar={onCerrar} titulo="Nota de la compra">
        <p>Contenido</p>
      </HojaInferior>,
    )
    const dialogo = document.body.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialogo).not.toBeNull()
    expect(dialogo!.getAttribute('aria-modal')).toBe('true')
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(onCerrar).toHaveBeenCalledTimes(1)
    await pulsar(document.body.querySelector('[data-scrim]'))
    expect(onCerrar).toHaveBeenCalledTimes(2)
  })
})

describe('BarraProgreso', () => {
  it('expone el avance como progressbar', async () => {
    await renderizar(<BarraProgreso valor={64} max={100} etiqueta="Despensa de arena" />)
    const barra = contenedor!.querySelector('[role="progressbar"]')!
    expect(barra.getAttribute('aria-valuenow')).toBe('64')
    expect(barra.getAttribute('aria-valuemax')).toBe('100')
    expect(barra.getAttribute('aria-label')).toBe('Despensa de arena')
  })
})

describe('Monto', () => {
  it('formatea pesos enteros con signo y cifras tabulares', async () => {
    await renderizar(
      <div>
        <Monto valor={85000} />
        <Monto valor={-5000} tono="negativo" />
      </div>,
    )
    const montos = [...contenedor!.querySelectorAll('[data-monto]')]
    expect(montos[0]!.textContent).toBe('$85.000')
    expect(montos[1]!.textContent).toBe('-$5.000')
    expect(montos[0]!.className).toContain('tabular-nums')
  })
})

describe('EstadoVacio', () => {
  it('muestra icono, título, una frase y la acción opcional', async () => {
    const accion = vi.fn()
    await renderizar(
      <EstadoVacio
        icono={<span data-testid="icono" />}
        titulo="Sin movimientos este mes"
        accion={{ etiqueta: 'Registrar compra', onClick: accion }}
      >
        Cuando registres una compra aparecerá aquí.
      </EstadoVacio>,
    )
    expect(contenedor!.querySelector('[data-testid="icono"]')).not.toBeNull()
    expect(contenedor!.textContent).toContain('Sin movimientos este mes')
    expect(contenedor!.textContent).toContain('Cuando registres una compra aparecerá aquí.')
    await pulsar(contenedor!.querySelector('button'))
    expect(accion).toHaveBeenCalledTimes(1)
  })
})

describe('DialogoConfirmacion (componente)', () => {
  it('se anuncia como alertdialog con el título enlazado', async () => {
    await renderizar(
      <DialogoConfirmacion
        abierto
        titulo="¿Eliminar «Obra cocina»?"
        mensaje="Se quitará del hogar."
        onCancelar={() => undefined}
        onConfirmar={() => undefined}
      />,
    )
    const dialogo = document.body.querySelector<HTMLElement>('[role="alertdialog"]')!
    expect(dialogo.getAttribute('aria-modal')).toBe('true')
    const tituloId = dialogo.getAttribute('aria-labelledby')
    expect(tituloId).not.toBeNull()
    expect(document.getElementById(tituloId!)?.textContent).toBe('¿Eliminar «Obra cocina»?')
  })
})
