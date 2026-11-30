import { act, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AsaReordenar,
  Aviso,
  BarraProgreso,
  Boton,
  BotonIcono,
  Campo,
  Carrusel,
  Casilla,
  ChipSeleccion,
  ControlSegmentado,
  Desplegable,
  DialogoConfirmacion,
  EncabezadoSeccion,
  EstadoVacio,
  FilaInterruptor,
  FilaLista,
  FilasDato,
  HojaInferior,
  Interruptor,
  Lista,
  MenuAcciones,
  Monto,
  Selector,
  TarjetaSeleccion,
  TileSeleccion,
  useConfirmacion,
  type ItemMenuAccion,
  PieAccionesEdicion,
  BarraAccionDividida,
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

  it('keeps md at 44px and sm at a 36px visual with a 44px hit area', async () => {
    await renderizar(
      <div>
        <Boton>Guardar</Boton>
        <Boton tamano="sm">Editar</Boton>
      </div>,
    )
    const [md, sm] = [...contenedor!.querySelectorAll<HTMLButtonElement>('button')]
    expect(md!.className).toContain('min-h-11')
    expect(md!.className).not.toContain('min-h-9')
    expect(sm!.className).toContain('min-h-9')
    expect(sm!.className).toContain('after:-inset-y-[5px]')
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

  it('resuelve true al confirmar y deja el panel en salida antes de desmontar', async () => {
    const dialogo = await abrir()
    expect(dialogo).not.toBeNull()
    expect(dialogo!.getAttribute('aria-modal')).toBe('true')
    const confirmar = [...dialogo!.querySelectorAll('button')].find(
      (b) => b.textContent === 'Eliminar',
    )
    await pulsar(confirmar ?? null)
    expect(contenedor!.querySelector('[data-testid="resultado"]')!.textContent).toBe('true')
    // S11: the panel plays its 150 ms exit with the scrim; it leaves the DOM at
    // the end of that animation (or of the equal timeout without CSS).
    expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(document.body.querySelector('[data-estado]')?.getAttribute('data-estado')).toBe(
      'cerrando',
    )
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 200))
    })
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

  it('enfoca el primer ítem solo cuando el portal ya es visible', async () => {
    const focusOriginal = HTMLElement.prototype.focus
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
      if (this.style.visibility === 'hidden') return
      focusOriginal.call(this)
    })
    const disparador = await montarMenu()
    await pulsar(disparador)
    const menu = document.body.querySelector<HTMLElement>('[role="menu"]')!
    const opciones = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    expect(menu.style.visibility).toBe('visible')
    expect(document.activeElement).toBe(opciones[0])

    await act(async () => {
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    expect(document.activeElement).toBe(opciones[1])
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

describe('FilaLista', () => {
  it('draws the hairline on the listitem wrapper, inset to the text line, and hides it on the last row', async () => {
    await renderizar(
      <Lista etiqueta="Prueba">
        <FilaLista titulo="Primera" />
        <FilaLista titulo="Segunda" />
      </Lista>,
    )
    const filas = [...contenedor!.querySelectorAll<HTMLElement>('[role="listitem"]')]
    expect(filas).toHaveLength(2)
    expect(filas[0]!.className).toContain('after:h-px')
    expect(filas[0]!.className).toContain('after:left-4')
    expect(filas[0]!.className).toContain('last:after:hidden')
    // The inner row never carries the divider: that is why it never rendered.
    expect(filas[0]!.firstElementChild!.className).not.toContain('after:h-px')
  })

  it('insets the hairline past the leading slot when the row has an icon', async () => {
    await renderizar(
      <Lista etiqueta="Prueba">
        <FilaLista titulo="Con icono" icono={<span data-testid="icono" />} />
      </Lista>,
    )
    const fila = contenedor!.querySelector<HTMLElement>('[role="listitem"]')!
    expect(fila.className).toContain('after:left-[60px]')
  })

  it('centers rows by default and top-aligns them with alinear="inicio"', async () => {
    await renderizar(
      <div>
        <Lista etiqueta="Centro">
          <FilaLista titulo="Centrada" valor="1" />
        </Lista>
        <Lista etiqueta="Inicio">
          <FilaLista titulo="Arriba" valor="2" alinear="inicio" />
        </Lista>
      </div>,
    )
    const [centro, inicio] = [...contenedor!.querySelectorAll<HTMLElement>('[role="listitem"]')]
    expect(centro!.firstElementChild!.className).toContain('items-center')
    expect(inicio!.firstElementChild!.className).toContain('items-start')
  })
})

describe('EncabezadoSeccion', () => {
  it('renders subgroup headings as a 13px muted h3', async () => {
    await renderizar(<EncabezadoSeccion titulo="Mercado" nivel="grupo" />)
    expect(contenedor!.querySelector('h2')).toBeNull()
    const h3 = contenedor!.querySelector('h3')!
    expect(h3.textContent).toBe('Mercado')
    expect(h3.className).toContain('text-sm')
    expect(h3.className).toContain('text-hogar-tinta-suave')
  })

  it('places the help slot right after the label, before the trailing value', async () => {
    await renderizar(
      <EncabezadoSeccion
        titulo="Gasto en mascotas"
        ayuda={<span data-ayuda />}
        valor={<span data-valor />}
      />,
    )
    const fila = contenedor!.firstElementChild!
    const grupoIzquierdo = fila.firstElementChild!
    expect(grupoIzquierdo.querySelector('[data-ayuda]')).not.toBeNull()
    expect(grupoIzquierdo.querySelector('h2')?.nextElementSibling).toBe(
      grupoIzquierdo.querySelector('[data-ayuda]'),
    )
    expect(fila.lastElementChild?.querySelector('[data-valor]')).not.toBeNull()
  })
})

describe('Desplegable', () => {
  it('plano drops the card chrome and aligns with the parent padding', async () => {
    await renderizar(
      <Desplegable titulo="Abonos registrados (1)" plano>
        <p>Contenido</p>
      </Desplegable>,
    )
    const detalles = contenedor!.querySelector('details')!
    expect(detalles.className).not.toContain('border ')
    expect(detalles.className).not.toContain('bg-hogar-superficie')
    const resumen = detalles.querySelector('summary')!
    expect(resumen.className).toContain('px-0')
    expect(resumen.className).not.toContain('px-4')
  })
})

describe('BotonIcono', () => {
  it('sm keeps a 32px visual with a 44px hit area', async () => {
    await renderizar(
      <div>
        <BotonIcono etiqueta="Normal">
          <svg />
        </BotonIcono>
        <BotonIcono etiqueta="Pequeño" tamano="sm">
          <svg />
        </BotonIcono>
      </div>,
    )
    const [normal, pequeno] = [...contenedor!.querySelectorAll('button')]
    expect(normal!.className).toContain('size-11')
    expect(pequeno!.className).toContain('size-8')
    expect(pequeno!.className).toContain('after:-inset-1.5')
    expect(pequeno!.className).toContain('relative')
  })
})

describe('Aviso', () => {
  it('tints the callout, forwards the role and never adds a shadow', async () => {
    await renderizar(
      <div>
        <Aviso variante="peligro" role="alert" icono={<span data-testid="alerta" />}>
          <p>No se pudo cargar.</p>
        </Aviso>
        <Aviso variante="primario" role="status" icono={<span />}>
          <p>Guardado.</p>
        </Aviso>
      </div>,
    )
    const alerta = contenedor!.querySelector<HTMLElement>('[role="alert"]')!
    const estado = contenedor!.querySelector<HTMLElement>('[role="status"]')!
    expect(alerta.className).toContain('bg-hogar-peligro-suave')
    expect(alerta.className).not.toContain('shadow')
    expect(alerta.className).not.toMatch(/\bborder\b/)
    expect(estado.className).toContain('bg-hogar-primario-suave')
    expect(contenedor!.querySelector('[data-testid="alerta"]')).not.toBeNull()
  })
})

describe('Selector', () => {
  async function montarSelector(onCambio = vi.fn()) {
    await renderizar(
      <Campo id="categoria-prueba" etiqueta="Categoría">
        <Selector
          value="a"
          onChange={onCambio}
          opciones={[
            { valor: 'a', etiqueta: 'A' },
            { valor: 'b', etiqueta: 'B' },
            { valor: 'c', etiqueta: 'Una opción con un nombre largo que no cabe en el disparador' },
          ]}
        />
      </Campo>,
    )
    return {
      onCambio,
      boton: contenedor!.querySelector<HTMLButtonElement>('button#categoria-prueba')!,
    }
  }

  it('is a field button that opens a sheet listbox titled by the field label', async () => {
    const { boton } = await montarSelector()
    expect(boton.className).toContain('min-h-11')
    expect(boton.className).toContain('text-base')
    expect(boton.getAttribute('aria-haspopup')).toBe('listbox')
    expect(contenedor!.querySelector('select')).toBeNull()

    await act(async () => boton.click())

    const dialogo = document.body.querySelector('[role="dialog"]')!
    expect(dialogo.textContent).toContain('Categoría')
    const lista = dialogo.querySelector('[role="listbox"]')!
    const opciones = [...lista.querySelectorAll<HTMLElement>('[role="option"]')]
    expect(opciones.map((opcion) => opcion.textContent)).toEqual([
      'A',
      'B',
      'Una opción con un nombre largo que no cabe en el disparador',
    ])
    expect(opciones[0]!.getAttribute('aria-selected')).toBe('true')
    expect(opciones[1]!.getAttribute('aria-selected')).toBe('false')
    expect(opciones.every((opcion) => opcion.className.includes('min-h-12'))).toBe(true)
  })

  it('selects an option, closes the sheet and returns focus to the trigger', async () => {
    const { boton, onCambio } = await montarSelector()
    await act(async () => boton.click())
    const opcionB = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (opcion) => opcion.textContent === 'B',
    )!
    await act(async () => opcionB.click())

    expect(onCambio).toHaveBeenCalledTimes(1)
    expect(
      onCambio.mock.calls.map((llamada) => (llamada[0] as unknown as { target: { value: string } }).target.value),
    ).toEqual(['b'])
    expect(document.activeElement).toBe(boton)
  })

  it('focuses the selected option once the sheet is visible and navigates with arrows', async () => {
    const focusOriginal = HTMLElement.prototype.focus
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
      if (this.style.visibility === 'hidden') return
      focusOriginal.call(this)
    })
    const { boton } = await montarSelector()
    await act(async () => boton.click())
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 0))
    })

    const opciones = [
      ...document.body.querySelectorAll<HTMLElement>('[role="option"]'),
    ]
    expect(document.activeElement).toBe(opciones[0])

    const lista = document.body.querySelector<HTMLElement>('[role="listbox"]')!
    await act(async () => {
      lista.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    expect(document.activeElement).toBe(opciones[1])

    await act(async () => {
      lista.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    })
    expect(document.activeElement).toBe(opciones[2])

    await act(async () => {
      lista.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    })
    expect(document.activeElement).toBe(opciones[0])
  })
})

describe('selection language', () => {
  it('ChipSeleccion marks selection with an integer inset edge and tint, without a check', async () => {
    await renderizar(
      <ChipSeleccion seleccionado onClick={() => undefined} avatar={<span data-avatar />}>
        D1
      </ChipSeleccion>,
    )
    const chip = contenedor!.querySelector<HTMLButtonElement>('button')!
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    expect(chip.className).toContain('border-hogar-primario')
    expect(chip.className).toContain('bg-hogar-primario-suave')
    expect(chip.className).toContain('shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]')
    expect(chip.className).not.toContain('ring-')
    expect(chip.querySelector('[data-avatar]')).not.toBeNull()
    expect(chip.querySelector('svg')).toBeNull()
  })

  it('TileSeleccion keeps the same language without a check', async () => {
    await renderizar(
      <TileSeleccion seleccionado onClick={() => undefined} icono={<span data-icono />}>
        Mercado
      </TileSeleccion>,
    )
    const tile = contenedor!.querySelector<HTMLButtonElement>('button')!
    expect(tile.getAttribute('aria-pressed')).toBe('true')
    expect(tile.className).toContain('border-hogar-primario')
    expect(tile.className).toContain('shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]')
    expect(tile.querySelector('[data-icono]')).not.toBeNull()
  })

  it('TileSeleccion tono marca: translucent skin, badge slot and data attributes pass through', async () => {
    await renderizar(
      <TileSeleccion
        tono="marca"
        data-tile-mascota=""
        seleccionado={false}
        onClick={() => undefined}
        insignia={<span data-alerta />}
      >
        Milo
      </TileSeleccion>,
    )
    const tile = contenedor!.querySelector<HTMLButtonElement>('button[data-tile-mascota]')!
    expect(tile.getAttribute('aria-pressed')).toBe('false')
    expect(tile.className).toContain('bg-white/8')
    expect(tile.className).not.toContain('bg-hogar-superficie')
    expect(tile.querySelector('[data-alerta]')).not.toBeNull()
    expect(tile.textContent).toBe('Milo')
  })
})

describe('TarjetaSeleccion (lenguaje de selección)', () => {
  it('marks the checked tile with the integer inset edge and tint', async () => {
    await renderizar(
      <TarjetaSeleccion id="tarjeta-sel" checked onChange={() => undefined}>
        Cuotas mensuales
      </TarjetaSeleccion>,
    )
    const label = contenedor!.querySelector('label[for="tarjeta-sel"]')!
    expect(label.className).toContain('border-hogar-primario')
    expect(label.className).toContain('shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]')
    expect(label.className).not.toContain('border-[1.5px]')
  })
})

describe('FilaLista (pie y selección)', () => {
  it('renders a pie block inside the pressable row and marks selection', async () => {
    const onClick = vi.fn()
    await renderizar(
      <Lista etiqueta="Categorías">
        <FilaLista
          titulo="Mercado"
          meta="3 compras"
          valor="$10.000"
          seleccionado
          onClick={onClick}
          pie={<div data-pie>barra</div>}
        />
      </Lista>,
    )
    const boton = contenedor!.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')!
    expect(boton).not.toBeNull()
    expect(boton.className).toContain('hogar-fila-seleccionada')
    expect(boton.className).not.toContain('shadow-[inset')
    expect(boton.querySelector('[data-pie]')).not.toBeNull()
  })

  it('pieCompleto puts the bar under both the title and the amount, edge to edge', async () => {
    await renderizar(
      <Lista etiqueta="Categorías">
        <FilaLista
          titulo="Mercado"
          valor="$10.000"
          onClick={() => undefined}
          pie={<div data-pie />}
          pieCompleto
        />
      </Lista>,
    )
    const fila = contenedor!.querySelector<HTMLButtonElement>('button')!
    const filaTexto = fila.querySelector('[data-fila-texto]')!
    const pie = fila.querySelector('[data-pie]')!
    // The bar is a sibling of the title/value row, not inside the text column.
    expect(filaTexto.contains(pie)).toBe(false)
    expect(pie.parentElement?.className).toContain('w-full')
  })

  it('insets the row hairline to a custom text line', async () => {
    await renderizar(
      <Lista etiqueta="Categorías">
        <FilaLista titulo="Mercado" sangriaSeparador={38} />
      </Lista>,
    )
    const fila = contenedor!.querySelector<HTMLElement>('[role="listitem"]')!
    expect(fila.className).toContain('after:left-[var(--sangria-separador)]')
    expect(fila.style.getPropertyValue('--sangria-separador')).toBe('38px')
  })
})

describe('Interruptor y Casilla', () => {
  it('Interruptor is a switch with sm/md skins', async () => {
    await renderizar(
      <div>
        <Interruptor id="sw-md" checked onChange={() => undefined} />
        <Interruptor id="sw-sm" checked={false} onChange={() => undefined} tamano="sm" />
      </div>,
    )
    const [md, sm] = [...contenedor!.querySelectorAll<HTMLInputElement>('input')]
    expect(md!.getAttribute('role')).toBe('switch')
    expect(md!.className).not.toContain('hogar-switch--sm')
    expect(sm!.className).toContain('hogar-switch--sm')
  })

  it('FilaInterruptor wires the label, help and switch', async () => {
    await renderizar(
      <FilaInterruptor
        id="fila-sw"
        etiqueta="Incluir personales"
        ayuda="No cuentan como aporte."
        checked
        onChange={() => undefined}
      />,
    )
    expect(contenedor!.querySelector('label[for="fila-sw"]')?.textContent).toBe(
      'Incluir personales',
    )
    expect(contenedor!.textContent).toContain('No cuentan como aporte.')
    expect(contenedor!.querySelector('input[role="switch"]')).not.toBeNull()
  })

  it('Casilla is a 44px checkbox row with a label and help', async () => {
    await renderizar(
      <Casilla id="casilla-1" checked={false} onChange={() => undefined} ayuda="Ayuda corta">
        Contar como gasto
      </Casilla>,
    )
    const label = contenedor!.querySelector('label[for="casilla-1"]')!
    expect(label.className).toContain('min-h-11')
    expect(label.textContent).toContain('Contar como gasto')
    expect(label.textContent).toContain('Ayuda corta')
    expect(contenedor!.querySelector('input[type="checkbox"]')).not.toBeNull()
  })
})

describe('FilasDato', () => {
  it('renders a definition list with one row per fact', async () => {
    await renderizar(
      <FilasDato
        filas={[
          { etiqueta: 'Promedio por compra', valor: '$239.043' },
          { etiqueta: 'Total', valor: '$3.824.690', total: true },
        ]}
      />,
    )
    const dl = contenedor!.querySelector('dl')!
    expect(dl.querySelectorAll('dt')).toHaveLength(2)
    expect(dl.querySelectorAll('dd')).toHaveLength(2)
    expect(dl.querySelectorAll('dd')[1]!.className).toContain('text-base')
  })

  it('variante columnas splits the facts into even columns for a surface footer', async () => {
    await renderizar(
      <FilasDato
        variante="columnas"
        filas={[
          { etiqueta: 'Promedio por compra', valor: '$239.043' },
          { etiqueta: 'Abonos a obligaciones', valor: '$159.900' },
        ]}
      />,
    )
    const dl = contenedor!.querySelector('dl')!
    expect(dl.className).toContain('hogar-filas-dato-columnas')
    expect(dl.style.gridTemplateColumns).toBe('repeat(2, minmax(0px, 1fr))')
    const celdas = [...dl.querySelectorAll('[data-celda-dato]')]
    expect(celdas).toHaveLength(2)
    expect(celdas[0]!.querySelector('dt')?.textContent).toBe('Promedio por compra')
    expect(celdas[1]!.className).toContain('border-l')
  })
})

describe('AsaReordenar y Carrusel', () => {
  it('AsaReordenar is a labelled drag handle', async () => {
    await renderizar(<AsaReordenar etiqueta="Reordenar Nequi" disabled />)
    const asa = contenedor!.querySelector<HTMLButtonElement>('button')!
    expect(asa.getAttribute('aria-label')).toBe('Reordenar Nequi')
    expect(asa.disabled).toBe(true)
    expect(asa.className).toContain('touch-none')
    expect(asa.querySelector('svg')).not.toBeNull()
  })

  it('Carrusel exposes a labelled scroll group', async () => {
    await renderizar(
      <Carrusel etiqueta="Comercios frecuentes">
        <span data-hijo />
      </Carrusel>,
    )
    const grupo = contenedor!.querySelector('[role="group"]')!
    expect(grupo.getAttribute('aria-label')).toBe('Comercios frecuentes')
    expect(grupo.querySelector('[data-hijo]')).not.toBeNull()
  })
})

describe('Monto', () => {
  it('offers a 15px list step for amounts inside list rows', async () => {
    await renderizar(<Monto valor={85000} tamano="lista" />)
    const monto = contenedor!.querySelector('[data-monto]')!
    expect(monto.className).toContain('text-base')
    expect(contenedor!.textContent).toBe('$85.000')
  })
})

describe('EstadoVacio', () => {
  it('renders the action as a router link when it has a to', async () => {
    await renderizar(
      <MemoryRouter>
        <EstadoVacio
          icono={<span />}
          titulo="Sin compras"
          accion={{ etiqueta: 'Registrar compra', to: '/compra' }}
        >
          Registra la primera compra.
        </EstadoVacio>
      </MemoryRouter>,
    )
    const enlace = contenedor!.querySelector<HTMLAnchorElement>('a[href="/compra"]')!
    expect(enlace).not.toBeNull()
    expect(enlace.textContent).toBe('Registrar compra')
    expect(contenedor!.querySelector('button')).toBeNull()
  })
})

describe('MenuAcciones (aria-label por ítem)', () => {
  it('labels each item when the visible text is not enough', async () => {
    await renderizar(
      <MenuAcciones
        etiqueta="Acciones"
        items={[{ etiqueta: 'Eliminar', ariaLabel: 'Eliminar Visa ••4521', onSelect: vi.fn(), peligro: true }]}
      />,
    )
    await pulsar(contenedor!.querySelector('button'))
    const item = document.body.querySelector('[role="menuitem"]')!
    expect(item.getAttribute('aria-label')).toBe('Eliminar Visa ••4521')
  })
})

describe('DialogoConfirmacion (componente)', () => {
  it('enfoca la acción segura: el foco inicial nunca cae en la acción destructiva', async () => {
    // jsdom does not implement offsetParent; the modal picks visible controls
    // through it, so mirror what a browser reports for laid-out nodes.
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get() {
        return this.parentElement
      },
    })
    try {
      await renderizar(
        <DialogoConfirmacion
          abierto
          titulo="¿Eliminar «Obra cocina»?"
          mensaje="Se quitará del hogar."
          onCancelar={() => undefined}
          onConfirmar={() => undefined}
        />,
      )
      await act(async () => {
        await new Promise((resolver) => setTimeout(resolver, 0))
      })
      expect(document.activeElement?.textContent).toBe('Cancelar')
    } finally {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, 'offsetParent', descriptor)
      else delete (HTMLElement.prototype as { offsetParent?: unknown }).offsetParent
    }
  })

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

describe('PieAccionesEdicion', () => {
  it('pairs Cancelar and the primary action on one row and keeps the destructive action apart', async () => {
    const cancelar = vi.fn()
    const eliminar = vi.fn()
    await renderizar(
      <form>
        <PieAccionesEdicion
          principal="Guardar cambios"
          onCancelar={cancelar}
          destructiva={{ etiqueta: 'Anular compra', onClick: eliminar }}
        />
      </form>,
    )
    const pie = contenedor!.querySelector<HTMLElement>('[data-pie-acciones]')!
    const fila = pie.querySelector<HTMLElement>('[data-fila-principal]')!
    const botonesFila = [...fila.querySelectorAll('button')]
    expect(botonesFila.map((b) => b.textContent?.trim())).toEqual(['Cancelar', 'Guardar cambios'])
    expect(botonesFila[1]!.getAttribute('type')).toBe('submit')
    expect(botonesFila[1]!.getAttribute('data-variante')).toBe('primario')
    // The primary gets twice the width of Cancelar.
    expect(fila.className).toContain('grid-cols-[1fr_2fr]')
    const destructiva = [...pie.querySelectorAll('button')].find((b) => b.textContent?.includes('Anular compra'))!
    expect(fila.contains(destructiva)).toBe(false)
    expect(destructiva.className.split(/\s+/)).not.toContain('w-full')

    await act(async () => botonesFila[0]!.click())
    await act(async () => destructiva.click())
    expect(cancelar).toHaveBeenCalledTimes(1)
    expect(eliminar).toHaveBeenCalledTimes(1)
  })

  it('omits the destructive action when none is given and disables everything while busy', async () => {
    await renderizar(
      <PieAccionesEdicion principal="Guardar abono" onCancelar={() => undefined} ocupado />,
    )
    const pie = contenedor!.querySelector<HTMLElement>('[data-pie-acciones]')!
    const botones = [...pie.querySelectorAll('button')]
    expect(botones).toHaveLength(2)
    expect(botones.every((b) => b.disabled)).toBe(true)
  })
})

describe('BarraAccionDividida', () => {
  it('spans the full width split 70/30 with an icon-only secondary that keeps its name', async () => {
    const abrir = vi.fn()
    await renderizar(
      <MemoryRouter>
        <BarraAccionDividida
          principal={{ etiqueta: 'Agregar insumo', to: '/mascotas/nuevo-insumo' }}
          secundaria={{ etiqueta: 'Agregar mascota', icono: <svg data-icono />, onClick: abrir }}
        />
      </MemoryRouter>,
    )
    const barra = contenedor!.querySelector<HTMLElement>('[data-barra-dividida]')!
    const clases = barra.className.split(/\s+/)
    expect(clases).toContain('w-full')
    expect(clases).toContain('grid-cols-[7fr_3fr]')
    const [principal, secundaria] = [...barra.children] as HTMLElement[]
    expect(principal!.tagName).toBe('A')
    expect(principal!.textContent).toBe('Agregar insumo')
    expect(principal!.getAttribute('data-variante')).toBe('primario')
    expect(principal!.className.split(/\s+/)).toContain('w-full')
    expect(secundaria!.tagName).toBe('BUTTON')
    expect(secundaria!.getAttribute('aria-label')).toBe('Agregar mascota')
    expect(secundaria!.getAttribute('data-variante')).toBe('secundario')
    expect(secundaria!.className.split(/\s+/)).toContain('w-full')
    expect(secundaria!.querySelector('[data-icono]')).not.toBeNull()
    await act(async () => secundaria!.click())
    expect(abrir).toHaveBeenCalledTimes(1)
  })

  it('renders a link secondary when it navigates', async () => {
    await renderizar(
      <MemoryRouter>
        <BarraAccionDividida
          principal={{ etiqueta: 'Transferir al fondo común', to: '/balance/transferir' }}
          secundaria={{ etiqueta: 'Registrar ingreso', icono: <svg />, to: '/balance/nuevo-ingreso' }}
        />
      </MemoryRouter>,
    )
    const secundaria = contenedor!.querySelector<HTMLAnchorElement>('[data-barra-dividida] > a:last-child')!
    expect(secundaria.getAttribute('href')).toBe('/balance/nuevo-ingreso')
    expect(secundaria.getAttribute('aria-label')).toBe('Registrar ingreso')
  })
})
