// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Hogar, Servicios, Sesion } from '../../app/fundacion'
import type {
  AgendaMes,
  BorradorPago,
  ControladorObligaciones,
  EditarPasivoEntrada,
  EvaluacionPago,
  ItemPasivoSaldo,
  MedioPagoOpcion,
} from '../../app/obligaciones'
import { RutasFundacion } from '../RutasFundacion'

const raices: Root[] = []
const MEDIOS: MedioPagoOpcion[] = [
  { id: 'med-nequi', nombre: 'Nequi · Camila', duenoMiembroId: 'm-camila' },
  { id: 'med-comun', nombre: 'Cuenta común · Hogar', duenoMiembroId: null },
]

function hogarDePrueba(): Hogar {
  const santiago = { id: 'm-santiago', nombre: 'Santiago', rol: 'admin' as const, activo: true }
  const camila = { id: 'm-camila', nombre: 'Camila', rol: 'miembro' as const, activo: true }
  return { id: 'h-1', nombre: 'Casa Santiago y Camila', miembroActual: camila, miembros: [santiago, camila] }
}

function pasivoLibre(overrides: Partial<ItemPasivoSaldo> & { pasivoId: string; nombre: string }): ItemPasivoSaldo {
  return {
    tipo: 'tarjeta',
    ambito: 'hogar',
    titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
    saldoPendiente: 0,
    tieneSinCalendario: true,
    cuotasAbiertasMes: 0,
    pagoLibreDesde: '2026-08-01',
    seq: 4,
    editable: {
      nombre: overrides.nombre,
      titularMiembroId: 'm-santiago',
      tasa: null,
      tarjeta: { diaCorte: 5, diaPago: 26, ultimos4: '9012', cupo: 3_000_000 },
      credito: null,
      deuda: null,
      pagoLibre: true,
    },
    ...overrides,
  }
}

/** Month with free-mode cards in every state (C7). Fixed dates, never today. */
function agendaTarjetas(): AgendaMes {
  return {
    resumen: { periodo: '2026-11', consumoReal: 0, capitalPagado: 0, capitalPendiente: 0, costoFinanciero: 0 },
    vencidas: [
      {
        tipo: 'tarjeta', pasivoId: 'pas-exito', nombre: 'Almacenes Éxito',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        periodo: '2026-11', fechaVencimiento: '2026-11-20', estado: 'vencida',
        montoPagado: 0, pagos: [], pagosDolares: [], saldoPendiente: 2_100_000,
      },
    ],
    pendientes: [
      {
        tipo: 'tarjeta', pasivoId: 'pas-alkosto', nombre: 'Alkosto',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
        periodo: '2026-11', fechaVencimiento: '2026-11-26', estado: 'pendiente',
        montoPagado: 0, pagos: [], pagosDolares: [], saldoPendiente: 1_240_000,
      },
      {
        tipo: 'tarjeta', pasivoId: 'pas-kiri', nombre: 'Kiri al día',
        ambito: 'hogar', titular: { tipo: 'hogar' },
        periodo: '2026-11', fechaVencimiento: '2026-11-26', estado: 'pendiente',
        montoPagado: 0, pagos: [], pagosDolares: [], saldoPendiente: 0,
      },
    ],
    pagadas: [
      {
        tipo: 'tarjeta', pasivoId: 'pas-falabella', nombre: 'Falabella',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        periodo: '2026-11', fechaVencimiento: '2026-11-22', estado: 'pagada',
        montoPagado: 150_000,
        pagos: [{ id: 'p1', fecha: '2026-11-22', monto: 150_000, registradoPor: 'Santiago' }],
        pagosDolares: [], saldoPendiente: 380_000,
      },
      {
        tipo: 'tarjeta', pasivoId: 'pas-tarde', nombre: 'Tarjeta pagada antes',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
        periodo: '2026-11', fechaVencimiento: '2026-11-21', estado: 'pagada',
        montoPagado: 90_000,
        pagos: [{ id: 'p2', fecha: '2026-10-30', monto: 90_000, registradoPor: 'Camila' }],
        pagosDolares: [], saldoPendiente: 0,
      },
      {
        tipo: 'abono', pagoId: 'ab-1', pasivoId: 'pas-cocina', pasivoNombre: 'Obra cocina', pasivoTipo: 'deuda',
        ambito: 'hogar', titular: { tipo: 'hogar' }, fecha: '2026-11-18', fechaVencimiento: '2026-11-18',
        monto: 200_000, medioNombre: 'Cuenta común · Hogar', registradoPor: 'Santiago',
        periodoCubierto: null, estado: 'pagada',
      },
      {
        tipo: 'abono', pagoId: 'ab-2', pasivoId: 'pas-cocina', pasivoNombre: 'Obra cocina', pasivoTipo: 'deuda',
        ambito: 'hogar', titular: { tipo: 'hogar' }, fecha: '2026-11-30', fechaVencimiento: '2026-11-30',
        monto: 50_000, medioNombre: 'Cuenta común · Hogar', registradoPor: 'Camila',
        periodoCubierto: '2026-12', estado: 'pagada',
      },
    ],
    totalPagadoMes: 500_000,
    pasivos: [
      pasivoLibre({ pasivoId: 'pas-alkosto', nombre: 'Alkosto', saldoPendiente: 1_240_000 }),
      pasivoLibre({
        pasivoId: 'pas-falabella', nombre: 'Falabella', saldoPendiente: 380_000, seq: 5,
        titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
      }),
      pasivoLibre({ pasivoId: 'pas-exito', nombre: 'Almacenes Éxito', saldoPendiente: 2_100_000, seq: 6 }),
      pasivoLibre({ pasivoId: 'pas-kiri', nombre: 'Kiri al día', saldoPendiente: 0, seq: 7, titular: { tipo: 'hogar' } }),
      {
        pasivoId: 'pas-visa', nombre: 'Visa ••4521', tipo: 'tarjeta', ambito: 'hogar',
        titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
        saldoPendiente: 150_000, tieneSinCalendario: false, cuotasAbiertasMes: 2,
        pagoLibreDesde: null, seq: 8,
      },
    ],
  }
}

function crearControlador(overrides?: Partial<ControladorObligaciones>) {
  const editarPasivo = vi.fn(async (_entrada: EditarPasivoEntrada) => {})
  const actualizarSaldo = vi.fn(async (_entrada: { pasivoId: string; saldoNuevo: number; fecha?: string }) => {})
  const prepararPagoPasivo = vi.fn(async (pasivoId: string): Promise<BorradorPago> => ({
    pasivoId, cuotaId: null, medioId: 'med-nequi', fecha: '2026-11-27', capital: 0, interes: null, nota: '',
  }))
  const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => {
    const monto = b.capital + (b.interes ?? 0)
    if (monto <= 0) return { estado: 'invalido', campo: 'monto', mensaje: 'El monto debe ser mayor a $0.' }
    return { estado: 'valido', monto, montoTotalCop: monto, saldoAntes: 1_240_000, saldoDespues: 1_240_000 - monto, capitalAplicado: b.capital, aporte: null }
  })
  const registrarPago = vi.fn(async (b: BorradorPago) => ({ loteId: 'lote-1', resumen: `Pago: ${b.capital}` }))
  const controlador: ControladorObligaciones = {
    cargarMes: vi.fn(async () => agendaTarjetas()),
    leerIncluirPersonales: vi.fn(async () => false),
    guardarIncluirPersonales: vi.fn(async () => {}),
    medios: vi.fn(async () => MEDIOS),
    prepararPagoCuota: vi.fn(async (): Promise<BorradorPago> => ({ pasivoId: 'pas-visa', cuotaId: 'cuota-1', medioId: 'med-nequi', fecha: '2026-11-20', capital: 10_000, interes: null, nota: '' })),
    prepararPagoPasivo,
    evaluarPago,
    registrarPago,
    registrarPagoObligacion: vi.fn(async () => ({ loteId: 'lote-obl', resumen: 'Obligación pagada' })),
    equivalenciaTasa: vi.fn((t) => ({ ea: t.porcentaje, mv: t.porcentaje })),
    validarPasivo: vi.fn(() => null),
    crearPasivo: vi.fn(async () => ({ loteId: 'lote-pas', resumen: 'Guardado' })),
    eliminarPasivo: vi.fn(async () => ({ accion: 'eliminado' as const, resumen: 'Obligación eliminada' })),
    editarPasivo,
    actualizarSaldo,
    ...overrides,
  }
  return { controlador, espias: { editarPasivo, actualizarSaldo, evaluarPago, registrarPago, prepararPagoPasivo } }
}

async function montar(rutaInicial: string, controlador: ControladorObligaciones) {
  const hogar = hogarDePrueba()
  let notificar: (sesion: Sesion | null) => void = () => {}
  const servicios: Servicios = {
    auth: { observarSesion: (cb) => { notificar = cb; return () => {} }, pedirCodigo: vi.fn(async () => {}), verificarCodigo: vi.fn(async () => {}), salir: vi.fn(async () => notificar(null)) },
    hogares: { cargar: vi.fn(async () => hogar), crear: vi.fn(async () => ({ hogarId: hogar.id, miembroId: hogar.miembroActual.id })) },
    obligaciones: () => controlador,
  }
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => { raiz.render(<MemoryRouter initialEntries={[rutaInicial]}><RutasFundacion servicios={servicios} /></MemoryRouter>) })
  await act(async () => notificar({ usuarioId: hogar.miembroActual.id }))
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
  return { contenedor }
}

function escribir(input: HTMLInputElement, valor: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, valor)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
const botonPorTexto = (c: HTMLElement | Document, texto: string) =>
  [...c.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto)
const abrirMenu = async (contenedor: HTMLElement, etiqueta: string) => {
  await act(async () => {
    contenedor.querySelector<HTMLButtonElement>(`button[aria-label="${etiqueta}"]`)?.click()
  })
  return document.querySelector<HTMLElement>('[role="menu"]')!
}
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms))

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-25T15:00:00-05:00'))
})
afterEach(async () => {
  await act(async () => { for (const r of raices.splice(0)) r.unmount() })
  document.body.innerHTML = ''
})
afterEach(() => vi.useRealTimers())

describe('Tarjetas de pago mensual en el mes (D1-D5)', () => {
  it('D1: con abiertos sin monto muestra Pagado en el mes, la cifra pagada y N por pagar sin pista', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({ ...base, vencidas: [], pendientes: base.pendientes })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones', controlador)
    const hero = contenedor.querySelector<HTMLElement>('.superficie-marca')!
    expect(hero.textContent).toContain('Pagado en noviembre')
    expect(hero.querySelector('[data-monto-display]')?.textContent).toBe('$500.000')
    expect(hero.textContent).toContain('2 por pagar')
    expect(hero.querySelector('[data-vista-mes] [data-barra-segmentada]')).toBeNull()
    expect(hero.querySelector('[data-vista-mes] [data-leyenda-obligaciones]')).toBeNull()
    expect(hero.textContent).not.toContain('$0 por pagar')
  })

  it('D1: caso mixto conserva Por pagar y agrega los ítems sin valor', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({
        ...base,
        vencidas: [],
        pendientes: [
          ...base.pendientes,
          {
            tipo: 'obligacion' as const, obligacionId: 'obl-epm', nombre: 'Servicios públicos EPM',
            categoriaNombre: 'Servicios', periodo: '2026-11', fechaVencimiento: '2026-11-27',
            montoEstimado: 285_000, estado: 'pendiente' as const, pago: null,
          },
        ],
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones', controlador)
    const hero = contenedor.querySelector<HTMLElement>('.superficie-marca')!
    expect(hero.textContent).toContain('Por pagar en noviembre')
    expect(hero.querySelector('[data-monto-display]')?.textContent).toBe('$285.000')
    expect(hero.textContent).toContain('3 por pagar')
    expect(hero.textContent).toContain('2 sin valor')
    expect(hero.querySelector('[data-vista-mes] [data-barra-segmentada]')).not.toBeNull()
  })

  it('D2: tarjeta pendiente sin monto inventado, con estado, vencimiento y pago del mes', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const tarjeta = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Alkosto',
    )!
    expect(tarjeta.textContent).toContain('Vence mañana')
    expect(tarjeta.textContent).toContain('Vence el 26 nov · Santiago')
    expect(tarjeta.textContent).not.toContain('Por definir')
    expect(tarjeta.querySelector<HTMLAnchorElement>('a')?.getAttribute('href')).toBe(
      '/obligaciones/pagar/pasivo/pas-alkosto?periodo=2026-11',
    )
    expect(tarjeta.textContent).not.toMatch(/\$\d/)
  })

  it('D3: tarjeta pagada con monto, Pagado, quién pagó y el pago hecho en otro mes', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const pagada = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Falabella',
    )!
    expect(pagada.textContent).toContain('Pagado')
    expect(pagada.textContent).toContain('$150.000')
    expect(pagada.textContent).toContain('22 nov · Santiago')
    expect(pagada.textContent).not.toContain('Registrar pago')

    const antes = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Tarjeta pagada antes',
    )!
    expect(antes.textContent).toContain('30 oct · Camila')
    expect(antes.textContent).not.toContain('Pagado el')
  })

  it('D4: abono en Pagadas con su meta y el mes que cubre', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const abonos = [...contenedor.querySelectorAll<HTMLElement>('li')].filter(
      (li) => li.querySelector('h3')?.textContent === 'Obra cocina',
    )
    expect(abonos).toHaveLength(2)
    expect(abonos[0]!.textContent).toContain('$200.000')
    expect(abonos[0]!.textContent).toContain('Abono · 18 nov · Santiago')
    const cubre = abonos.find((li) => li.textContent?.includes('cubre'))!
    expect(cubre.textContent).toContain('Abono · cubre diciembre')
    const pagadasHeading = contenedor.querySelector('#pagadas-heading')!.closest('section')!
    expect(pagadasHeading.textContent).toContain('$500.000')
  })

  it('D5: el mes no repite tarjetas con ítem, Deuda abierta las lista y el pago libre se ofrece a saldo 0', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const listaMes = contenedor.querySelector<HTMLElement>('#pasivos-activos-heading')!.closest('section')!
    expect(listaMes.textContent).not.toContain('Alkosto')
    expect(listaMes.textContent).not.toContain('Kiri al día')

    const botonDeuda = [...contenedor.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find(
      (b) => b.textContent === 'Deuda abierta',
    )!
    await act(async () => botonDeuda.click())
    const listaDeuda = contenedor.querySelector<HTMLElement>('#pasivos-activos-heading')!.closest('section')!
    expect(listaDeuda.textContent).toContain('Alkosto')
    expect(listaDeuda.textContent).toContain('Kiri al día')
    expect(listaDeuda.textContent).toContain('Pago libre')
    expect(listaDeuda.textContent).not.toContain('Abonos libres')
    const kiri = [...listaDeuda.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Kiri al día',
    )!
    expect(kiri.textContent).toContain('Registrar pago')
  })
})

describe('Editar obligación (D6-D8)', () => {
  it('D6: título, tipo y ámbito de solo lectura, guardar deshabilitado y solo las claves cambiadas', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-alkosto', controlador)
    expect(contenedor.querySelector('h1')?.textContent).toBe('Editar tarjeta')
    expect(contenedor.textContent).toContain('Tarjeta de crédito · Hogar')
    expect(contenedor.textContent).toContain('Deuda a la fecha')
    expect(contenedor.querySelector<HTMLInputElement>('#saldo-inicial-cop')!.value).toBe('$1.240.000')

    const guardar = contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!
    expect(guardar.textContent).toBe('Guardar cambios')
    expect(guardar.disabled).toBe(true)

    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Alkosto hogar'))
    const guardarActivo = contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!
    expect(guardarActivo.disabled).toBe(false)
    await act(async () => guardarActivo.click())

    expect(espias.editarPasivo).toHaveBeenCalledWith({
      pasivoId: 'pas-alkosto',
      baseSeq: 4,
      nombre: 'Alkosto hogar',
    })
  })

  it('D6: un conflicto muestra el mensaje y no pierde lo escrito', async () => {
    const { controlador } = crearControlador({
      editarPasivo: vi.fn(async () => {
        throw new Error('La obligación cambió en otro dispositivo: vuelve a abrirla.')
      }),
    })
    const { contenedor } = await montar('/obligaciones/editar/pas-alkosto', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Alkosto hogar'))
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.click())
    expect(contenedor.textContent).toContain('La obligación cambió en otro dispositivo: vuelve a abrirla.')
    expect(contenedor.querySelector<HTMLInputElement>('#nombre-tarjeta')?.value).toBe('Alkosto hogar')
  })

  it('D7: Pago libre cada mes viene activo en una tarjeta nueva y explica las compras', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/nuevo-pasivo', controlador)
    const interruptor = contenedor.querySelector<HTMLInputElement>('#pago-libre-cada-mes')!
    expect(interruptor.checked).toBe(true)
    expect(contenedor.textContent).toContain(
      'Anotas cuánto pagas cada mes. Las compras suman a la deuda sin crear cuotas.',
    )
  })

  it('D8: tarjeta nueva en modo libre muestra Deuda a la fecha sin origen ni forma de pago', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/nuevo-pasivo', controlador)
    expect(contenedor.textContent).toContain('Deuda a la fecha')
    expect(contenedor.querySelector('#origen-plan')).toBeNull()
    expect(contenedor.querySelector('#sistema-amortizacion')).toBeNull()

    await act(async () => {
      const modalidad = contenedor.querySelector('[role="group"][aria-label="Modalidad de tasa"]')!
      ;[...modalidad.querySelectorAll('button')].find((b) => b.textContent?.trim() === '% E.A.')?.click()
    })
    expect(contenedor.textContent).toContain(
      'Solo queda como dato. La app no calcula intereses con ella.',
    )
  })
})

describe('Actualizar saldo (D9)', () => {
  it('D9: hoja con saldo actual, diferencia, ayuda y guardar deshabilitado al no cambiar', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const menu = await abrirMenu(contenedor, 'Acciones de Alkosto')
    await act(async () => botonPorTexto(menu, 'Actualizar saldo')?.click())

    const hoja = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]')!
    expect(hoja.getAttribute('aria-labelledby')).not.toBeNull()
    expect(hoja.textContent).toContain('Saldo actual')
    expect(hoja.textContent).toContain('$1.240.000')
    expect(hoja.textContent).toContain('No cuenta como compra ni como gasto.')
    const guardar = botonPorTexto(hoja, 'Guardar saldo')!
    expect(guardar.disabled).toBe(true)

    await act(async () => escribir(hoja.querySelector('#saldo-banco')!, '1360000'))
    expect(hoja.textContent).toContain('Sube $120.000')
    expect(guardar.disabled).toBe(false)
    await act(async () => guardar.click())
    expect(espias.actualizarSaldo).toHaveBeenCalledWith({ pasivoId: 'pas-alkosto', saldoNuevo: 1_360_000 })
  })

  it('D9: Escape cierra la hoja y el foco vuelve al botón de acciones', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    await abrirMenu(contenedor, 'Acciones de Alkosto')
    await act(async () => botonPorTexto(document.querySelector<HTMLElement>('[role="menu"]')!, 'Actualizar saldo')?.click())
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await act(async () => { await esperar(200) })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    const enfocado = document.activeElement as HTMLElement | null
    expect(enfocado?.getAttribute('aria-label')).toBe('Acciones de Alkosto')
  })
})

describe('Pago de tarjeta libre (D10)', () => {
  it('D10: título, sin Pagar todo, mes de origen, gasto apagado y periodo solo si difiere', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-alkosto?periodo=2026-12', controlador)

    expect(contenedor.querySelector('h1')?.textContent).toBe('Registrar pago')
    expect(contenedor.textContent).not.toContain('Pagar todo')
    const mes = contenedor.querySelector<HTMLButtonElement>('#pago-mes')!
    expect(mes.textContent).toContain('Diciembre 2026')
    const gasto = contenedor.querySelector<HTMLInputElement>('#pago-incluir-en-gastos')!
    expect(gasto.checked).toBe(false)
    expect(contenedor.textContent).toContain('Déjalo apagado si ya registraste las compras.')

    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '200000'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.click())
    expect(espias.registrarPago).toHaveBeenCalledWith(
      expect.objectContaining({ capital: 200_000, periodoCubierto: '2026-12' }),
      { dividirSobrepago: false },
    )
    const borrador = espias.registrarPago.mock.calls.at(-1)![0] as BorradorPago
    expect(borrador.periodoCubierto).toBe('2026-12')
  })

  it('D10: sin cambio de mes no envía periodo y el aviso de saldo pasado pide actualizar', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => ({
      estado: 'actualizar_saldo',
      moneda: 'COP',
      monto: b.capital,
      tope: 306_299,
      excedente: b.capital - 306_299,
      fecha: '2026-11-20',
    }))
    const { controlador, espias } = crearControlador({
      prepararPagoPasivo: vi.fn(async (pasivoId: string): Promise<BorradorPago> => ({
        pasivoId, cuotaId: null, medioId: 'med-nequi', fecha: '2026-11-20', capital: 0, interes: null, nota: '',
      })),
      evaluarPago,
    })
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-alkosto', controlador)
    expect(contenedor.querySelector<HTMLButtonElement>('#pago-mes')?.textContent).toContain('Noviembre 2026')

    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '400000'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    expect(contenedor.textContent).toContain(
      'El 20 nov la deuda registrada era $306.299. Actualiza el saldo para continuar.',
    )
    const primario = contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!
    expect(primario.disabled).toBe(true)
    expect(espias.registrarPago).not.toHaveBeenCalled()

    await act(async () => botonPorTexto(contenedor, 'Actualizar saldo')?.click())
    const hoja = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(hoja.querySelector<HTMLInputElement>('#saldo-banco')?.value).toBe('$1.333.701')
    await act(async () => escribir(hoja.querySelector('#saldo-banco')!, '1333701'))
    await act(async () => botonPorTexto(hoja, 'Guardar saldo')?.click())
    expect(espias.actualizarSaldo).toHaveBeenCalledWith({
      pasivoId: 'pas-alkosto',
      saldoNuevo: 1_333_701,
      fecha: '2026-11-20',
    })
  })
})

describe('Ajustes de tarjeta no libre (PRESERVE)', () => {
  it('una tarjeta con cuotas no recibe el menú de tarjeta libre en el mes y la deuda conserva su menú', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({
        ...base,
        pendientes: base.pendientes,
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones', controlador)
    const botonDeuda = [...contenedor.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find(
      (b) => b.textContent === 'Deuda abierta',
    )!
    await act(async () => botonDeuda.click())
    const lista = contenedor.querySelector<HTMLElement>('#pasivos-activos-heading')!.closest('section')!
    const visa = [...lista.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Visa ••4521',
    )!
    expect(visa.textContent).not.toContain('Pago libre')
    expect(visa.textContent).not.toContain('Abonos libres')
    expect(visa.querySelector('a')).toBeNull()
    expect(visa.querySelector('button[aria-label="Acciones de Visa ••4521"]')).not.toBeNull()
  })

  it('eliminar sigue pidiendo confirmación (PRESERVE)', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const menu = await abrirMenu(contenedor, 'Acciones de Alkosto')
    await act(async () => botonPorTexto(menu, 'Eliminar')?.click())
    const dialogo = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    expect(dialogo.textContent).toContain('¿Eliminar «Alkosto»?')
    await act(async () => botonPorTexto(dialogo, 'Cancelar')?.click())
    expect((espias as unknown as { eliminarPasivo?: unknown }).eliminarPasivo).toBeUndefined()
    expect(controlador.eliminarPasivo).not.toHaveBeenCalled()
  })
})

describe('Revisión visual y de código, ronda 1', () => {
  it('1: sin $0 en encabezados y leyenda con N sin valor cuando el grupo no tiene montos', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({
        ...base,
        vencidas: [base.vencidas[0]!],
        pendientes: [
          base.pendientes[0]!,
          {
            tipo: 'obligacion' as const, obligacionId: 'obl-epm', nombre: 'Servicios públicos EPM',
            categoriaNombre: 'Servicios', periodo: '2026-11', fechaVencimiento: '2026-11-27',
            montoEstimado: 285_000, estado: 'pendiente' as const, pago: null,
          },
        ],
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones', controlador)
    const vencidas = contenedor.querySelector('#vencidas-heading')!.closest('div')!
    expect(vencidas.textContent).not.toContain('$')
    const pendientes = contenedor.querySelector('#pendientes-heading')!.closest('div')!
    expect(pendientes.textContent).toContain('$285.000')

    const leyenda = contenedor.querySelector<HTMLElement>('[data-leyenda-obligaciones]')!
    expect(leyenda.textContent).toContain('1 sin valor')
    expect(leyenda.textContent).not.toContain('$0')
  })

  it('2: línea mixta N por pagar · M sin valor y aria-label Pagado del mes', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({
        ...base,
        vencidas: [base.vencidas[0]!],
        pendientes: [
          base.pendientes[0]!,
          {
            tipo: 'obligacion' as const, obligacionId: 'obl-epm', nombre: 'Servicios públicos EPM',
            categoriaNombre: 'Servicios', periodo: '2026-11', fechaVencimiento: '2026-11-27',
            montoEstimado: 285_000, estado: 'pendiente' as const, pago: null,
          },
        ],
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones', controlador)
    const hero = contenedor.querySelector<HTMLElement>('.superficie-marca')!
    expect(hero.textContent).toContain('3 por pagar')
    expect(hero.textContent).toContain('2 sin valor')

    const solo = await montar('/obligaciones', crearControlador({
      cargarMes: vi.fn(async () => ({
        ...base,
        vencidas: [base.vencidas[0]!],
        pendientes: [base.pendientes[0]!],
      })) as unknown as ControladorObligaciones['cargarMes'],
    }).controlador)
    expect(solo.contenedor.querySelector('[aria-label="Pagado del mes"]')).not.toBeNull()
  })

  it('3: el menú de 44 px no deja un hueco de 24 px en la fila del título (mes y deudas)', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const botonMes = contenedor.querySelector<HTMLElement>('button[aria-label="Acciones de Alkosto"]')!
    expect(botonMes.parentElement?.className).toContain('-my-2.5')

    const botonDeuda = document.createElement('div')
    await act(async () => {
      ;[...contenedor.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')]
        .find((b) => b.textContent === 'Deuda abierta')!
        .click()
    })
    void botonDeuda
    const botonLista = contenedor.querySelector<HTMLElement>('button[aria-label="Acciones de Alkosto"]')!
    expect(botonLista.parentElement?.className).toContain('-my-2.5')
  })

  it('4 y 5: pagada con monto en la fila del título y pendiente con estado y vencimiento juntos', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const pagada = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Falabella',
    )!
    const filaTitulo = pagada.querySelector('h3')!.parentElement!
    expect(filaTitulo.textContent).toContain('$150.000')
    expect(filaTitulo.querySelector('button[aria-label="Acciones de Falabella"]')).not.toBeNull()
    const filaEstado = [...pagada.querySelectorAll<HTMLElement>('div')].find((div) =>
      div.textContent?.startsWith('Pagado'),
    )!
    expect(filaEstado.textContent).toContain('22 nov · Santiago')

    const pendiente = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Alkosto',
    )!
    const filaPendiente = [...pendiente.querySelectorAll<HTMLElement>('div')].find((div) =>
      div.textContent?.startsWith('Vence mañana'),
    )!
    expect(filaPendiente.textContent).toContain('Vence el 26 nov · Santiago')
    expect(filaPendiente.className).toContain('gap-x-2')
  })

  it('6: pagada desde otro mes en una sola línea con quién pagó', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const antes = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Tarjeta pagada antes',
    )!
    expect(antes.textContent).toContain('30 oct · Camila')
    expect(antes.textContent).not.toContain('Pagado el')
    expect(antes.textContent?.match(/30 oct/g)).toHaveLength(1)
  })

  it('7: la leyenda usa tamano sm bajo 360 px sin perder el de 360 o más', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({
        ...base,
        vencidas: [base.vencidas[0]!],
        pendientes: [
          {
            tipo: 'obligacion' as const, obligacionId: 'obl-epm', nombre: 'Servicios públicos EPM',
            categoriaNombre: 'Servicios', periodo: '2026-11', fechaVencimiento: '2026-11-27',
            montoEstimado: 285_000, estado: 'pendiente' as const, pago: null,
          },
        ],
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones', controlador)
    const leyenda = contenedor.querySelector<HTMLElement>('[data-leyenda-obligaciones]')!
    expect(leyenda.querySelector('[data-leyenda-monto-sm]')).not.toBeNull()
    expect(leyenda.querySelector('[data-leyenda-monto-lista]')).not.toBeNull()
  })

  it('8: el aviso de actualizar saldo va justo después del panel del monto, sin Panel', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => ({
      estado: 'actualizar_saldo', moneda: 'COP', monto: b.capital, tope: 306_299,
      excedente: b.capital - 306_299, fecha: '2026-11-20',
    }))
    const { controlador } = crearControlador({ evaluarPago })
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-alkosto', controlador)
    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '400000'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })

    const aviso = [...contenedor.querySelectorAll<HTMLElement>('[role="alert"]')].find((n) =>
      n.textContent?.includes('Actualiza el saldo para continuar.'),
    )!
    const capital = contenedor.querySelector('#pago-capital')!
    const panelMonto = [...contenedor.querySelectorAll<HTMLElement>('div')].find(
      (div) => div.className.includes('rounded-[var(--radius-card)]') && div.contains(capital),
    )!
    expect(panelMonto.nextElementSibling).toBe(aviso.parentElement)
    expect(aviso.parentElement?.className).not.toContain('rounded-[var(--radius-card)]')
  })

  it('9: la ayuda de contar como gasto vive dentro de la Casilla', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-alkosto', controlador)
    const casilla = contenedor.querySelector('#pago-incluir-en-gastos')!.closest('label')!
    expect(casilla.textContent).toContain('Déjalo apagado si ya registraste las compras.')
    expect(
      [...contenedor.querySelectorAll('p')].filter((p) =>
        p.textContent?.includes('Déjalo apagado'),
      ),
    ).toHaveLength(0)
  })

  it('10: la hoja del pago conserva la línea de fecha y su salida animada', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => ({
      estado: 'actualizar_saldo', moneda: 'COP', monto: b.capital, tope: 306_299,
      excedente: b.capital - 306_299, fecha: '2026-11-20',
    }))
    const { controlador } = crearControlador({ evaluarPago })
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-alkosto', controlador)
    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '400000'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    await act(async () => botonPorTexto(contenedor, 'Actualizar saldo')?.click())
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Se registra con fecha 20 nov.')

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    await act(async () => { await esperar(220) })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('11: nunca pinta No encontramos para una obligación existente', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => base) as unknown as ControladorObligaciones['cargarMes'],
    })
    const vistos: string[] = []
    const observador = new MutationObserver((registros) => {
      for (const registro of registros) {
        for (const nodo of Array.from(registro.addedNodes)) {
          if ((nodo.textContent ?? '').includes('No encontramos')) vistos.push('no-encontramos')
        }
      }
    })
    observador.observe(document.body, { childList: true, subtree: true, characterData: true })
    const { contenedor } = await montar('/obligaciones/editar/pas-alkosto', controlador)
    observador.disconnect()
    await act(async () => { await Promise.resolve() })
    expect(vistos).toEqual([])
    expect(contenedor.textContent).not.toContain('No encontramos')
    expect(contenedor.querySelector('#nombre-tarjeta')).not.toBeNull()
  })

  it('12: una obligación personal no muestra el campo Titular', async () => {
    const personal: ItemPasivoSaldo = {
      pasivoId: 'pas-personal', nombre: 'Deuda de Camila', tipo: 'deuda', ambito: 'personal',
      titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
      saldoPendiente: 100_000, tieneSinCalendario: true, pagoLibreDesde: null, seq: 9,
      editable: {
        nombre: 'Deuda de Camila', titularMiembroId: 'm-camila', tasa: null, tarjeta: null,
        credito: null, deuda: { acreedor: 'Familiar' }, pagoLibre: false,
      },
    }
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({ ...base, pasivos: [personal] })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones/editar/pas-personal', controlador)
    expect(contenedor.querySelector('[role="group"][aria-label="Titular"]')).toBeNull()
    expect(contenedor.textContent).toContain('Deuda externa · Personal')
  })

  it('13: últimos 4 de cuatro dígitos y nombre vacío con foco en el campo', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-alkosto', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, ''))
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.click())
    expect(contenedor.textContent).toContain('Ingresa un nombre o alias.')
    expect(document.activeElement?.id).toBe('nombre-tarjeta')

    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Alkosto'))
    await act(async () => escribir(contenedor.querySelector('#ultimos-4')!, '12'))
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.click())
    expect(contenedor.textContent).toContain('Los últimos 4 son cuatro dígitos')
    expect(document.activeElement?.id).toBe('ultimos-4')
    expect(espias.editarPasivo).not.toHaveBeenCalled()
  })
})


describe('Revisión ronda 2', () => {
  it('1: un solo margen superior comparte la línea base entre monto y N sin valor', async () => {
    const base = agendaTarjetas()
    const { controlador } = crearControlador({
      cargarMes: vi.fn(async () => ({
        ...base,
        vencidas: [base.vencidas[0]!],
        pendientes: [
          {
            tipo: 'obligacion' as const, obligacionId: 'obl-epm', nombre: 'Servicios públicos EPM',
            categoriaNombre: 'Servicios', periodo: '2026-11', fechaVencimiento: '2026-11-27',
            montoEstimado: 285_000, estado: 'pendiente' as const, pago: null,
          },
        ],
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar('/obligaciones', controlador)
    const leyenda = contenedor.querySelector<HTMLElement>('[data-leyenda-obligaciones]')!
    expect(leyenda.querySelectorAll('.mt-1')).toHaveLength(3)
    const wrapperSinValor = [...leyenda.querySelectorAll<HTMLElement>('[data-leyenda-valor]')].find(
      (nodo) => nodo.textContent?.includes('sin valor'),
    )!
    expect(wrapperSinValor.className).toContain('leading-none')
    expect(wrapperSinValor.className).toContain('text-base')
    expect(wrapperSinValor.querySelector('.mt-1')).toBeNull()
  })

  it('2: un pago de otro mes muestra fecha y quién pagó sin repetir Pagado el', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const antes = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Tarjeta pagada antes',
    )!
    expect(antes.textContent).toContain('30 oct · Camila')
    expect(antes.textContent).not.toContain('Pagado el')
  })

  it('3: al guardar el saldo el foco va al monto; al cerrar sin guardar vuelve a Actualizar saldo', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => ({
      estado: 'actualizar_saldo', moneda: 'COP', monto: b.capital, tope: 306_299,
      excedente: b.capital - 306_299, fecha: '2026-11-20',
    }))
    const { controlador, espias } = crearControlador({ evaluarPago })
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-alkosto', controlador)
    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '400000'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })

    await act(async () => botonPorTexto(contenedor, 'Actualizar saldo')?.click())
    await act(async () => escribir(document.querySelector('#saldo-banco')!, '1333701'))
    await act(async () => botonPorTexto(document.querySelector<HTMLElement>('[role="dialog"]')!, 'Guardar saldo')?.click())
    await act(async () => { await esperar(30) })
    expect(espias.actualizarSaldo).toHaveBeenCalled()
    expect(document.activeElement?.id).toBe('pago-capital')

    const abrir = botonPorTexto(contenedor, 'Actualizar saldo')!
    await act(async () => {
      abrir.focus()
      abrir.click()
    })
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    await act(async () => { await esperar(30) })
    const activo = document.activeElement as HTMLElement | null
    expect(activo?.textContent?.trim()).toBe('Actualizar saldo')
  })
})
