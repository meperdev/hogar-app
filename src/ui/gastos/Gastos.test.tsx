// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Hogar } from '../../app/fundacion'
import type { ControladorGastos, FiltroAmbitoGastos, VistaGastosMes } from '../../app/gastos'
import { centavosUsd } from '../../domain/dolares'
import { hoyCivil } from '../../domain/fechas'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { ProveedorNotificaciones } from '../Notificaciones'
import { ProveedorGastos } from './ContextoGastos'
import { PantallaGastos } from './PantallaGastos'

const raices: Root[] = []

const hogarDemo: Hogar = {
  id: 'h1',
  nombre: 'Casa Santiago',
  miembroActual: { id: 'm1', nombre: 'Santiago', rol: 'admin', activo: true },
  miembros: [
    { id: 'm1', nombre: 'Santiago', rol: 'admin', activo: true },
    { id: 'm2', nombre: 'Laura', rol: 'miembro', activo: true },
  ],
}

function vistaDemo(periodo: string, ambito: FiltroAmbitoGastos): VistaGastosMes {
  if (ambito === 'personal') return vistaPersonal(periodo)
  const hogar = vistaHogar(periodo)
  if (ambito === 'hogar') return hogar
  // S10: households plus my own purchases, the "on" position of the switch.
  const mios = vistaPersonal(periodo)
  return {
    ...hogar,
    ambito,
    total: hogar.total + mios.total,
    cantidadCompras: hogar.cantidadCompras + mios.cantidadCompras,
    promedioPorCompra: 146_000,
    categorias: [...hogar.categorias, ...mios.categorias],
    movimientos: [...hogar.movimientos, ...mios.movimientos],
  }
}

function vistaPersonal(periodo: string): VistaGastosMes {
  return {
    periodo,
    ambito: 'personal',
    sinConexion: false,
    total: 18_000,
    cantidadCompras: 1,
    promedioPorCompra: 18_000,
    comparativaAnterior: null,
    categorias: [
      {
        categoriaId: 'cat-cafe',
        nombre: 'Entretenimiento',
        icono: 'entretenimiento',
        total: 18_000,
        cantidad: 1,
        pctTexto: '100,0 %',
        proporcionPct: 100,
      },
    ],
    movimientos: [
      {
        id: 'g-pers',
        fecha: `${periodo}-20`,
        descripcion: 'Juan Valdez',
        montoTotal: 18_000,
        categoriaId: 'cat-cafe',
        categoriaNombre: 'Entretenimiento',
        categoriaIcono: 'entretenimiento',
        ambito: 'personal',
        pagoTipo: 'contado',
        medioDePagoId: 'm-nequi',
        financiadaPorPasivoId: null,
        obligacionId: null,
        medioNombre: 'Nequi',
        medioTipo: 'cuenta',
        cuotas: null,
        registradoPorNombre: 'Santiago',
        origen: 'manual',
      },
    ],
    categoriasDisponibles: [
      { id: 'cat-mercado', nombre: 'Mercado', icono: 'mercado', orden: 1 },
      { id: 'cat-transporte', nombre: 'Transporte', icono: 'transporte', orden: 2 },
      { id: 'cat-cafe', nombre: 'Entretenimiento', icono: 'entretenimiento', orden: 3 },
    ],
    mediosDisponibles: [
      { id: 'm-nequi', nombre: 'Nequi', tipo: 'cuenta' },
      { id: 'm-bancolombia', nombre: 'Bancolombia', tipo: 'cuenta' },
    ],
  }
}

function vistaHogar(periodo: string): VistaGastosMes {
  return {
    periodo,
    ambito: 'hogar',
    sinConexion: false,
    total: 420_000,
    cantidadCompras: 2,
    promedioPorCompra: 210_000,
    comparativaAnterior: { totalAnterior: 350_000, diferencia: 70_000, pctTexto: '20,0 %' },
    categorias: [
      {
        categoriaId: 'cat-mercado',
        nombre: 'Mercado',
        icono: 'mercado',
        total: 320_000,
        cantidad: 1,
        pctTexto: '76,2 %',
        proporcionPct: 76.2,
      },
      {
        categoriaId: 'cat-transporte',
        nombre: 'Transporte',
        icono: 'transporte',
        total: 100_000,
        cantidad: 1,
        pctTexto: '23,8 %',
        proporcionPct: 23.8,
      },
    ],
    movimientos: [
      {
        id: 'g1',
        fecha: `${periodo}-18`,
        descripcion: 'D1',
        montoTotal: 320_000,
        categoriaId: 'cat-mercado',
        categoriaNombre: 'Mercado',
        categoriaIcono: 'mercado',
        ambito: 'hogar',
        pagoTipo: 'contado',
        medioDePagoId: 'm-bancolombia',
        financiadaPorPasivoId: null,
        obligacionId: null,
        medioNombre: 'Bancolombia',
        medioTipo: 'cuenta',
        cuotas: null,
        registradoPorNombre: 'Santiago',
        origen: 'manual',
      },
      {
        id: 'g2',
        fecha: `${periodo}-15`,
        descripcion: 'Uber',
        montoTotal: 100_000,
        categoriaId: 'cat-transporte',
        categoriaNombre: 'Transporte',
        categoriaIcono: 'transporte',
        ambito: 'hogar',
        pagoTipo: 'financiado',
        medioDePagoId: null,
        financiadaPorPasivoId: null,
        obligacionId: null,
        medioNombre: 'Visa ••4521',
        medioTipo: 'tarjeta',
        cuotas: 3,
        registradoPorNombre: 'Laura',
        origen: 'manual',
      },
    ],
    categoriasDisponibles: [
      { id: 'cat-mercado', nombre: 'Mercado', icono: 'mercado', orden: 1 },
      { id: 'cat-transporte', nombre: 'Transporte', icono: 'transporte', orden: 2 },
      { id: 'cat-cafe', nombre: 'Entretenimiento', icono: 'entretenimiento', orden: 3 },
    ],
    mediosDisponibles: [
      { id: 'm-nequi', nombre: 'Nequi', tipo: 'cuenta' },
      { id: 'm-bancolombia', nombre: 'Bancolombia', tipo: 'cuenta' },
    ],
  }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(async () => {
  await act(async () => {
    for (const r of raices.splice(0)) r.unmount()
  })
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

async function montar(
  controladorParcial: Pick<ControladorGastos, 'cargarMes'> & Partial<ControladorGastos>,
  periodoInicial = '2026-11',
) {
  const controlador: ControladorGastos = {
    leerIncluirPersonales: vi.fn(async () => false),
    guardarIncluirPersonales: vi.fn(async () => {}),
    editarCompra: vi.fn(async () => {}),
    anularCompra: vi.fn(async () => {}),
    ...controladorParcial,
  }
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => {
    raiz.render(
      <MemoryRouter initialEntries={['/gastos']}>
        <ProveedorNotificaciones>
          <ProveedorGastos
            hogar={hogarDemo}
            crearControlador={() => controlador}
            periodoInicial={periodoInicial}
          >
            <PantallaGastos />
          </ProveedorGastos>
        </ProveedorNotificaciones>
      </MemoryRouter>,
    )
  })
  // The shared personal-expenses preference is read through the port before
  // the first month load, so the screen paints its real scope once.
  await act(async () => {
    await Promise.resolve()
  })
  return { contenedor }
}

function esperar(ms: number) {
  return new Promise((resolver) => setTimeout(resolver, ms))
}

function desplazarDia(fechaIso: string, delta: number): string {
  const fecha = new Date(`${fechaIso}T12:00:00`)
  fecha.setDate(fecha.getDate() + delta)
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
}

function botonPorTexto(contenedor: HTMLElement, texto: string): HTMLButtonElement | undefined {
  return [...contenedor.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(texto),
  )
}

describe('UI Gastos generales', () => {
  it('el centro de la dona muestra la categoría más grande y la cambia al elegir una fila', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const { contenedor } = await montar({ cargarMes })
    const centroDona = contenedor.querySelector('[aria-label="Distribución de gastos por categoría"]')!
      .parentElement!

    expect(centroDona.textContent).toContain('Mercado')
    expect(centroDona.textContent).toContain('76,2 %')

    await act(async () => botonPorTexto(contenedor, 'Transporte')?.click())
    expect(centroDona.textContent).toContain('Transporte')
    expect(centroDona.textContent).toContain('23,8 %')
    expect(centroDona.textContent).not.toContain('Mercado')

    await act(async () => botonPorTexto(contenedor, 'Transporte')?.click())
    expect(centroDona.textContent).toContain('Mercado')
    expect(centroDona.textContent).toContain('76,2 %')
  })

  it('muestra la portada del mes, el resumen por categoría, el filtro, la búsqueda y el cambio de ámbito/mes', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const { contenedor } = await montar({ cargarMes })

    expect(contenedor.querySelector('h1')?.textContent).toBe('Gastos')
    expect(contenedor.textContent).toContain('2 compras este mes')
    expect(contenedor.textContent).toContain('$420.000')
    expect(contenedor.textContent).toContain('76,2 %')
    expect(contenedor.textContent).toContain('D1')
    expect(contenedor.textContent).toContain('Uber')
    expect(contenedor.textContent).toContain('3 cuotas')

    // The hero is the only brand surface of the screen.
    expect(contenedor.querySelectorAll('.superficie-marca')).toHaveLength(1)

    // Categories paint the bar with the same color as the dot and the donut,
    // and the bar spans the row width under both title and amount.
    const filaMercado = botonPorTexto(contenedor, 'Mercado')!
    const punto = filaMercado.querySelector<HTMLElement>('span[aria-hidden="true"]')!
    const relleno = filaMercado.querySelector<HTMLElement>('[role="progressbar"] > div')!
    expect(relleno.style.backgroundColor).not.toBe('')
    expect(relleno.style.backgroundColor).toBe(punto.style.backgroundColor)
    const filaTexto = filaMercado.querySelector('[data-fila-texto]')!
    expect(filaTexto.contains(filaMercado.querySelector('[role="progressbar"]'))).toBe(false)

    const centroDona = contenedor.querySelector('[aria-label="Distribución de gastos por categoría"]')!
      .parentElement!
    // Without a selection the center names the largest category, as in the mock.
    expect(centroDona.textContent).toContain('Mercado')
    expect(centroDona.textContent).toContain('76,2 %')

    const btnMercado = botonPorTexto(contenedor, 'Mercado')
    expect(btnMercado).toBeDefined()
    await act(async () => {
      btnMercado?.click()
    })
    expect(contenedor.textContent).toContain('D1')
    expect(contenedor.textContent).not.toContain('Uber')
    // Selecting a category shows it in the donut center with its share.
    expect(centroDona.textContent).toContain('Mercado')
    expect(centroDona.textContent).toContain('76,2 %')

    await act(async () => {
      botonPorTexto(contenedor, 'Ver todas')?.click()
    })
    expect(contenedor.textContent).toContain('Uber')

    const inputBuscar = contenedor.querySelector<HTMLInputElement>('#buscar-gasto')
    expect(inputBuscar).not.toBeNull()
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(inputBuscar, 'Uber')
      inputBuscar?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(contenedor.textContent).toContain('Uber')
    expect(contenedor.textContent).not.toContain('D1')

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(inputBuscar, 'zzz')
      inputBuscar?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(contenedor.textContent).toContain('Sin resultados')
    await act(async () => {
      botonPorTexto(contenedor, 'Limpiar búsqueda')?.click()
    })
    expect(contenedor.textContent).toContain('Uber')
    expect(contenedor.textContent).toContain('D1')

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(inputBuscar, '')
      inputBuscar?.dispatchEvent(new Event('input', { bubbles: true }))
    })

    await act(async () => {
      contenedor.querySelector<HTMLInputElement>('#toggle-personales-gastos')?.click()
    })
    expect(cargarMes).toHaveBeenCalledWith('2026-11', 'todos')
    expect(contenedor.textContent).toContain('Juan Valdez')
    expect(contenedor.textContent).toContain('$18.000')

    const btnAnterior = contenedor.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')
    await act(async () => {
      btnAnterior?.click()
    })
    expect(cargarMes).toHaveBeenCalledWith('2026-10', 'todos')
  })

  it('muestra estado vacío con enlace a registrar compra cuando no hay movimientos', async () => {    const cargarMes = vi.fn(async (periodo: string, ambito: FiltroAmbitoGastos): Promise<VistaGastosMes> => ({
      periodo,
      ambito,
      sinConexion: false,
      total: 0,
      cantidadCompras: 0,
      promedioPorCompra: 0,
      comparativaAnterior: null,
      categorias: [],
      movimientos: [],
      categoriasDisponibles: [],
      mediosDisponibles: [],
    }))
    const { contenedor } = await montar({ cargarMes })

    expect(contenedor.textContent).toContain('Sin compras registradas')
    const enlacesCompra = [...contenedor.querySelectorAll('a[href="/compra"]')]
    expect(
      enlacesCompra.some((enlace) => enlace.textContent?.includes('Registrar compra')),
    ).toBe(true)
  })

  it('abre la hoja de edición con un solo botón cerrar y formato COP automático', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const editarCompra = vi.fn(async () => {})
    const { contenedor } = await montar({ cargarMes, editarCompra })

    const botonD1 = botonPorTexto(contenedor, 'D1')
    expect(botonD1).toBeDefined()
    await act(async () => {
      botonD1?.click()
    })

    const dialogo = document.querySelector('[role="dialog"]')
    expect(dialogo).not.toBeNull()
    expect(dialogo?.textContent).toContain('Editar compra')
    expect(document.querySelector('button[aria-label="Cerrar"]')).not.toBeNull()

    const inputMonto = document.querySelector('#editar-gasto-monto') as HTMLInputElement
    expect(inputMonto.value).toBe('$320.000')

    const escribir = (el: HTMLInputElement | HTMLSelectElement, valor: string) => {
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, valor)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }

    await act(async () => {
      escribir(document.querySelector('#editar-gasto-descripcion') as HTMLInputElement, 'D1 corregido')
      escribir(inputMonto, '75000')
      escribir(document.querySelector('#editar-gasto-fecha') as HTMLInputElement, '2026-11-19')
    })

    const elegirOpcion = async (id: string, texto: string) => {
      await act(async () => {
        document.querySelector<HTMLButtonElement>(`#${id}`)?.click()
      })
      const opcion = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) =>
        item.textContent?.includes(texto),
      )
      await act(async () => {
        opcion?.click()
      })
    }
    await elegirOpcion('editar-gasto-categoria', 'Transporte')
    await elegirOpcion('editar-gasto-medio', 'Nequi')

    expect(inputMonto.value).toBe('$75.000')

    const form = dialogo?.querySelector('form')
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      await esperar(260)
    })

    expect(editarCompra).toHaveBeenCalledWith({
      compraId: 'g1',
      descripcion: 'D1 corregido',
      categoriaId: 'cat-transporte',
      montoTotal: 75000,
      fecha: '2026-11-19',
      medioDePagoId: 'm-nequi',
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(contenedor.querySelector('[role="status"]')?.textContent).toContain('Compra actualizada')
    expect(cargarMes).toHaveBeenCalledTimes(2)
  })

  it('restringe edición de monto, fecha y medio en compras a cuotas', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const editarCompra = vi.fn(async () => {})
    const { contenedor } = await montar({ cargarMes, editarCompra })

    await act(async () => {
      botonPorTexto(contenedor, 'Uber')?.click()
    })
    const dialogo = document.querySelector('[role="dialog"]')
    expect(dialogo?.textContent).toContain('solo puedes editar descripción y categoría')
    expect((document.querySelector('#editar-gasto-monto') as HTMLInputElement).disabled).toBe(true)
    expect((document.querySelector('#editar-gasto-fecha') as HTMLInputElement).disabled).toBe(true)
    expect(document.querySelector('#editar-gasto-medio')).toBeNull()

    await act(async () => {
      const desc = document.querySelector('#editar-gasto-descripcion') as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(desc, 'Uber aeropuerto')
      desc.dispatchEvent(new Event('input', { bubbles: true }))
    })

    await act(async () => {
      dialogo?.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(editarCompra).toHaveBeenCalledWith({
      compraId: 'g2',
      descripcion: 'Uber aeropuerto',
      categoriaId: 'cat-transporte',
    })
  })

  it('anula una compra solo tras confirmar en el diálogo y permite cancelar', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const anularCompra = vi.fn(async () => {})
    const { contenedor } = await montar({ cargarMes, anularCompra })

    await act(async () => {
      botonPorTexto(contenedor, 'D1')?.click()
    })
    await act(async () => {
      botonPorTexto(document.body, 'Anular compra')?.click()
    })

    const confirmacion = document.querySelector('[role="alertdialog"]')
    expect(confirmacion?.textContent).toContain('¿Anular «D1»?')
    expect(anularCompra).not.toHaveBeenCalled()

    await act(async () => {
      botonPorTexto(confirmacion as HTMLElement, 'Cancelar')?.click()
    })
    expect(anularCompra).not.toHaveBeenCalled()
    // S11: the confirmation plays its 150 ms exit before leaving the DOM.
    await act(async () => {
      await esperar(200)
    })
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()

    await act(async () => {
      botonPorTexto(document.body, 'Anular compra')?.click()
    })
    await act(async () => {
      const dialogo = document.querySelector('[role="alertdialog"]') as HTMLElement
      botonPorTexto(dialogo, 'Anular')?.click()
    })
    await act(async () => {
      await esperar(260)
    })

    expect(anularCompra).toHaveBeenCalledWith('g1')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(contenedor.querySelector('[role="status"]')?.textContent).toContain('Compra anulada')
    expect(cargarMes).toHaveBeenCalledTimes(2)
  })

  it('agrupa los movimientos por día con encabezados Hoy, Ayer y la fecha corta', async () => {
    const hoy = hoyCivil(new Date())
    const ayer = desplazarDia(hoy, -1)
    const anterior = desplazarDia(hoy, -3)
    const periodo = hoy.slice(0, 7)
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos): Promise<VistaGastosMes> => {
      const base = vistaDemo(p, a)
      const plantilla = base.movimientos[0]!
      return {
        ...base,
        movimientos: [
          { ...plantilla, id: 'mov-hoy', fecha: hoy, descripcion: 'D1' },
          { ...plantilla, id: 'mov-ayer', fecha: ayer, descripcion: 'Uber' },
          { ...plantilla, id: 'mov-anterior', fecha: anterior, descripcion: 'Farmatodo' },
        ],
      }
    })
    const { contenedor } = await montar({ cargarMes }, periodo)

    expect(contenedor.textContent).toContain('Hoy')
    expect(contenedor.textContent).toContain('Ayer')
    expect(contenedor.textContent).toContain(formatearFechaCortaEs(anterior))

    // One single list holds every day: the day labels are in-list subheaders,
    // not one card per day.
    const listas = [...contenedor.querySelectorAll<HTMLElement>('[role="list"]')]
    const listaMovimientos = listas.find(
      (lista) =>
        lista.textContent?.includes('D1') &&
        lista.textContent?.includes('Uber') &&
        lista.textContent?.includes('Farmatodo'),
    )
    expect(listaMovimientos).not.toBeUndefined()
    const subencabezados = [...listaMovimientos!.querySelectorAll('h3')]
    expect(subencabezados.map((h) => h.textContent)).toEqual(['Hoy', 'Ayer', formatearFechaCortaEs(anterior)])
    expect(listaMovimientos!.querySelectorAll('[role="listitem"]')).toHaveLength(6)
    // A subheader never carries the row hairline.
    for (const subencabezado of subencabezados) {
      expect(subencabezado.closest<HTMLElement>('[role="listitem"]')!.className).not.toContain(
        'after:h-px',
      )
    }
  })

  it('muestra el logo elegido en movimientos y abonos, y respeta "sin logo"', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos): Promise<VistaGastosMes> => {
      const base = vistaDemo(p, a)
      const mov = base.movimientos[0]!
      return {
        ...base,
        movimientos: [
          { ...mov, id: 'm-1', descripcion: 'Uber', marcaComercio: 'sin-logo' },
          { ...mov, id: 'm-2', descripcion: 'La tienda', marcaComercio: 'd1' },
          { ...mov, id: 'm-3', descripcion: 'Carulla' },
        ],
        abonosDeuda: [
          {
            id: 'ab-1',
            fecha: `${p}-27`,
            pasivoNombre: 'Préstamo',
            pasivoTipo: 'deuda' as const,
            ambito: 'hogar' as const,
            monto: 1000,
            medioNombre: 'Ahorros',
            medioMarca: 'nequi',
            medioTipo: 'cuenta' as const,
            registradoPorNombre: 'Santiago',
            nota: null,
          },
        ],
      }
    })
    const { contenedor } = await montar({ cargarMes })
    const logos = [...contenedor.querySelectorAll('img')].map((img) => img.getAttribute('src'))
    expect(logos).toContain('/logos/d1.png')
    expect(logos).toContain('/logos/carulla.png')
    expect(logos).toContain('/logos/nequi.png')
    expect(logos).not.toContain('/logos/uber.png')
  })

  it('muestra la sección Abonos a obligaciones aparte del consumo del mes', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => ({
      ...vistaDemo(p, a),
      totalAbonosDeuda: 200_000,
      abonosDeuda: [
        {
          id: 'ab-1',
          fecha: `${p}-27`,
          pasivoNombre: 'Préstamo cocina',
          pasivoTipo: 'deuda' as const,
          ambito: 'hogar' as const,
          monto: 200_000,
          medioNombre: 'Nequi',
          medioTipo: 'cuenta' as const,
          registradoPorNombre: 'Santiago',
          nota: 'Cuota noviembre',
        },
      ],
    }))
    const { contenedor } = await montar({ cargarMes })

    expect(contenedor.textContent).toContain('Abonos a obligaciones')
    expect(contenedor.textContent).toContain('Abono · Préstamo cocina')
    expect(contenedor.textContent).toContain('$200.000')
    expect(contenedor.textContent).toContain('$420.000')
  })

  it('muestra y busca por pagadoPorNombre y permite editar/eliminar abonos inline en Gastos', async () => {
    const editarAbono = vi.fn(async () => {})
    const eliminarAbono = vi.fn(async () => {})
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos): Promise<VistaGastosMes> => {
      const base = vistaDemo(p, a)
      return {
        ...base,
        movimientos: [
          {
            ...base.movimientos[0]!,
            pagadoPorNombre: 'Sofía',
          },
          {
            id: 'ab-en-gasto',
            fecha: `${p}-26`,
            descripcion: 'Abono · Deuda externa',
            montoTotal: 150_000,
            categoriaId: 'cat-mercado',
            categoriaNombre: 'Mercado',
            categoriaIcono: 'mercado',
            ambito: 'hogar',
            pagoTipo: 'contado',
            medioDePagoId: 'm-nequi',
            financiadaPorPasivoId: null,
            obligacionId: null,
            medioNombre: 'Nequi',
            medioTipo: 'cuenta',
            cuotas: null,
            registradoPorNombre: 'Santiago',
            pagadoPorNombre: 'Sofía',
            esAbonoDeuda: true,
            pasivoNombre: 'Deuda externa',
            nota: 'Cuota 1',
            origen: 'manual',
          },
        ],
        totalAbonosDeuda: 80_000,
        abonosDeuda: [
          {
            id: 'ab-fuera-gasto',
            fecha: `${p}-27`,
            pasivoNombre: 'Tarjeta Banco',
            pasivoTipo: 'tarjeta',
            ambito: 'hogar',
            monto: 80_000,
            medioDePagoId: 'm-bancolombia',
            medioNombre: 'Bancolombia',
            medioTipo: 'cuenta',
            registradoPorNombre: 'Santiago',
            pagadoPorNombre: 'Sofía',
            nota: 'Abono mensual',
            incluirEnGastos: false,
            categoriaGastoId: null,
          },
        ],
      }
    })

    const { contenedor } = await montar({ cargarMes, editarAbono, eliminarAbono })
    expect(contenedor.textContent).toContain('Sofía')
    expect(contenedor.textContent).toContain('Abono · Deuda externa')

    await act(async () => botonPorTexto(contenedor, 'Abono · Deuda externa')?.click())
    const btnGuardarMovAbono = botonPorTexto(document.body, 'Guardar abono')
    expect(btnGuardarMovAbono).toBeDefined()
    await act(async () => btnGuardarMovAbono?.click())
    expect(editarAbono).toHaveBeenCalledWith({
      pagoId: 'ab-en-gasto',
      monto: 150_000,
      fecha: '2026-11-26',
      medioId: 'm-nequi',
      nota: 'Cuota 1',
      incluirEnGastos: true,
      categoriaGastoId: 'cat-mercado',
    })

    const btnEditarSec = contenedor.querySelector<HTMLButtonElement>(
      'button[aria-label="Editar abono de Tarjeta Banco"]',
    )
    await act(async () => btnEditarSec?.click())
    await act(async () => botonPorTexto(contenedor, 'Eliminar abono')?.click())
    await act(async () => {
      const dialogo = document.querySelector('[role="alertdialog"]') as HTMLElement
      botonPorTexto(dialogo, 'Eliminar')?.click()
    })
    expect(eliminarAbono).toHaveBeenCalledWith('ab-fuera-gasto')
  })
})

describe('UI Gastos · interruptor compartido de gastos personales (S10)', () => {
  it('muestra el interruptor y ya no el segmentado Hogar/Personales/Todos', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const { contenedor } = await montar({ cargarMes })

    const interruptor = contenedor.querySelector<HTMLInputElement>('#toggle-personales-gastos')
    expect(interruptor).not.toBeNull()
    expect(interruptor?.checked).toBe(false)
    expect(contenedor.textContent).toContain('Incluir mis gastos personales')
    expect(contenedor.querySelector('[aria-label="Filtrar gastos por ámbito"]')).toBeNull()
    expect(botonPorTexto(contenedor, 'Personales')).toBeUndefined()
    expect(botonPorTexto(contenedor, 'Todos')).toBeUndefined()
  })

  it('apaga los personales por defecto y al encenderlos suma mis compras y guarda la preferencia', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const guardarIncluirPersonales = vi.fn(async () => {})
    const { contenedor } = await montar({ cargarMes, guardarIncluirPersonales })

    expect(contenedor.textContent).toContain('Gasto del hogar')
    expect(contenedor.textContent).toContain('$420.000')
    expect(contenedor.textContent).not.toContain('Juan Valdez')

    await act(async () => {
      contenedor.querySelector<HTMLInputElement>('#toggle-personales-gastos')?.click()
    })
    await act(async () => {
      await esperar(500)
    })

    expect(guardarIncluirPersonales).toHaveBeenCalledWith(true)
    expect(contenedor.querySelector<HTMLInputElement>('#toggle-personales-gastos')?.checked).toBe(true)
    expect(contenedor.textContent).toContain('Hogar y mis personales')
    expect(contenedor.textContent).toContain('Juan Valdez')
    const monto = contenedor.querySelector('.superficie-marca [data-monto-display]')
    expect(monto?.textContent).toBe('$438.000')
  })

  it('arranca encendido cuando la preferencia compartida ya está en true, con una sola carga', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const leerIncluirPersonales = vi.fn(async () => true)
    const { contenedor } = await montar({ cargarMes, leerIncluirPersonales })

    expect(leerIncluirPersonales).toHaveBeenCalled()
    expect(contenedor.querySelector<HTMLInputElement>('#toggle-personales-gastos')?.checked).toBe(true)
    expect(contenedor.textContent).toContain('Hogar y mis personales')
    expect(cargarMes).toHaveBeenCalledTimes(1)
    expect(cargarMes).toHaveBeenCalledWith('2026-11', 'todos')
  })
  it('pinta directo el ámbito ya conocido, sin pasar por el total del hogar (sin micro corte)', async () => {
    // Re-entry with a warm controller: snapshot cached and the preference
    // already known; the async read never answers in time.
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const vistaEnCache = vi.fn((p: string, a: FiltroAmbitoGastos) => vistaDemo(p, a))
    const leerIncluirPersonales = vi.fn(() => new Promise<boolean>(() => {}))
    const { contenedor } = await montar({
      cargarMes,
      vistaEnCache,
      leerIncluirPersonales,
      incluirPersonalesConocido: () => true,
    })

    expect(vistaEnCache).not.toHaveBeenCalledWith('2026-11', 'hogar')
    expect(contenedor.querySelector<HTMLInputElement>('#toggle-personales-gastos')?.checked).toBe(true)
    expect(contenedor.textContent).toContain('Hogar y mis personales')
    expect(contenedor.querySelector('.superficie-marca [data-monto-display]')?.textContent).toBe('$438.000')
  })
})

describe('UI Gastos · cambio de ámbito y de mes con caché (S11)', () => {
  const vistaPorMes = (periodo: string, ambito: FiltroAmbitoGastos): VistaGastosMes => {
    const base = vistaDemo(periodo, ambito)
    // Another month has another total, so the switch is observable.
    return periodo === '2026-11' ? base : { ...base, total: 999_000 }
  }

  /**
   * Controller double with the real caching contract: `vistaEnCache` only
   * answers after the first port load, exactly like `crearControladorGastos`.
   */
  function controladorConCache() {
    let cargado = false
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => {
      const vista = vistaPorMes(p, a)
      cargado = true
      return vista
    })
    const vistaEnCache = vi.fn((p: string, a: FiltroAmbitoGastos) =>
      cargado ? vistaPorMes(p, a) : null,
    )
    return { cargarMes, vistaEnCache }
  }

  it('cambia de ámbito desde la vista en caché, sin volver a llamar al controlador', async () => {
    const { cargarMes, vistaEnCache } = controladorConCache()
    const { contenedor } = await montar({ cargarMes, vistaEnCache })

    expect(contenedor.textContent).toContain('$420.000')

    await act(async () => {
      contenedor.querySelector<HTMLInputElement>('#toggle-personales-gastos')?.click()
    })

    // No load: the household-plus-personal view comes from the cache in the same commit.
    expect(cargarMes).toHaveBeenCalledTimes(1)
    expect(vistaEnCache).toHaveBeenCalledWith('2026-11', 'todos')
    // The hero number rolls from the value on screen to the new one (260 ms).
    const monto = () => contenedor.querySelector('.superficie-marca [data-monto-display]')?.textContent
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 320))
    })
    expect(monto()).toBe('$438.000')
    expect(cargarMes).toHaveBeenCalledTimes(1)
  })

  it('cambia de mes desde la vista en caché y el monto gira hasta el valor nuevo', async () => {
    const { cargarMes, vistaEnCache } = controladorConCache()
    const { contenedor } = await montar({ cargarMes, vistaEnCache })

    await act(async () => {
      contenedor.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')?.click()
    })
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 320))
    })

    const monto = contenedor.querySelector('.superficie-marca [data-monto-display]')
    expect(monto?.textContent).toBe('$999.000')
    expect(cargarMes).toHaveBeenCalledTimes(1)
    expect(vistaEnCache).toHaveBeenCalledWith('2026-10', 'hogar')
  })

  it('recargar vuelve al controlador y no borra la vista que ya está en pantalla', async () => {
    const { cargarMes, vistaEnCache } = controladorConCache()
    const { contenedor } = await montar({ cargarMes, vistaEnCache })

    await act(async () => {
      window.dispatchEvent(new Event('hogar:compras-actualizadas'))
    })

    expect(cargarMes).toHaveBeenCalledTimes(2)
    expect(contenedor.textContent).toContain('$420.000')
  })
})

describe('Gastos con compras en dólares (D10)', () => {
  it('muestra los pesos y el valor en dólares en el meta', async () => {
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos) => {
      const base = vistaDemo(p, a)
      return {
        ...base,
        movimientos: [
          ...base.movimientos,
          {
            ...base.movimientos[0]!,
            id: 'g-dolares',
            fecha: `${p}-20`,
            descripcion: 'Compra en dólares',
            montoTotal: 80_000,
            centavosUsd: centavosUsd(2_000),
          },
        ],
      }
    })
    const { contenedor } = await montar({ cargarMes })
    const fila = [...contenedor.querySelectorAll<HTMLElement>('[role="listitem"]')].find((li) =>
      li.textContent?.includes('Compra en dólares'),
    )!
    expect(fila.textContent).toContain('$80.000')
    expect(fila.textContent).toContain('US$20,00')
  })
})

describe('Gastos: pagos en dólares (P3)', () => {
  it('no edita ni elimina un abono en dólares; muestra US$ y el enlace a Obligaciones', async () => {
    const editarAbono = vi.fn(async () => {})
    const eliminarAbono = vi.fn(async () => {})
    const cargarMes = vi.fn(async (p: string, a: FiltroAmbitoGastos): Promise<VistaGastosMes> => {
      const base = vistaDemo(p, a)
      return {
        ...base,
        movimientos: [
          ...base.movimientos,
          {
            ...base.movimientos[0]!,
            id: 'ab-usd',
            fecha: `${p}-18`,
            descripcion: 'Abono · Tarjeta USD',
            montoTotal: 1_400_000,
            categoriaNombre: 'Mercado',
            medioNombre: 'Bancolombia',
            esAbonoDeuda: true,
            pasivoNombre: 'Tarjeta USD',
            centavosUsd: centavosUsd(35_000),
          },
        ],
        abonosDeuda: [
          {
            id: 'ab-usd-fuera',
            fecha: `${p}-18`,
            pasivoNombre: 'Tarjeta USD',
            pasivoTipo: 'tarjeta',
            ambito: 'hogar',
            monto: 1_400_000,
            medioDePagoId: 'm-bancolombia',
            medioNombre: 'Bancolombia',
            medioTipo: 'cuenta',
            registradoPorNombre: 'Camila',
            nota: null,
            incluirEnGastos: false,
            categoriaGastoId: null,
            centavosUsd: centavosUsd(35_000),
          },
        ],
      }
    })
    const { contenedor } = await montar({ cargarMes, editarAbono, eliminarAbono })

    const movimiento = [...contenedor.querySelectorAll<HTMLElement>('[role="listitem"]')].find((li) =>
      li.textContent?.includes('Abono · Tarjeta USD'),
    )!
    expect(movimiento.textContent).toContain('US$350,00')
    expect(movimiento.textContent).toContain('Editar en Obligaciones')

    await act(async () => movimiento.click())
    expect(botonPorTexto(document.body, 'Guardar abono')).toBeUndefined()

    expect(contenedor.querySelector('button[aria-label="Editar abono de Tarjeta USD"]')).toBeNull()
    const enlaces = [...contenedor.querySelectorAll<HTMLAnchorElement>('a')].filter(
      (a) => a.textContent?.trim() === 'Editar en Obligaciones',
    )
    expect(enlaces.length).toBeGreaterThan(0)
    expect(enlaces.every((a) => a.getAttribute('href') === '/obligaciones')).toBe(true)

    expect(contenedor.textContent).not.toContain('Eliminar abono')
  })
})
