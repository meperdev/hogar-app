// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Hogar, Servicios, Sesion } from '../../app/fundacion'
import type {
  AgendaMes,
  BorradorPago,
  BorradorPasivo,
  ControladorObligaciones,
  EditarPagoDivisaEntrada,
  EditarPasivoEntrada,
  EvaluacionPago,
  ItemPasivoSaldo,
  MedioPagoOpcion,
} from '../../app/obligaciones'
import { centavosUsd, restar } from '../../domain/dolares'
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

function pasivo(overrides: Partial<ItemPasivoSaldo> & { pasivoId: string; nombre: string }): ItemPasivoSaldo {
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
      tarjeta: { diaCorte: 5, diaPago: 26, ultimos4: '9012', cupo: 3_000_000, dolares: false },
      credito: null,
      deuda: null,
      pagoLibre: true,
    },
    ...overrides,
  }
}

const PAGO_DOLAR = {
  id: 'div-pago',
  tipo: 'pago' as const,
  fecha: '2026-11-18',
  centavos: centavosUsd(35_000),
  montoCop: 1_400_000,
  nota: null,
  registradoPor: 'Camila',
  periodoCubierto: '2026-11',
  seq: 2,
  medioDePagoId: 'med-comun',
  incluirEnGastos: false,
  categoriaGastoId: null,
}

function agendaDolares(): AgendaMes {
  return {
    resumen: { periodo: '2026-11', consumoReal: 0, capitalPagado: 0, capitalPendiente: 0, costoFinanciero: 0 },
    vencidas: [
      {
        tipo: 'tarjeta', pasivoId: 'pas-vencida', nombre: 'Vencida dólares',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
        periodo: '2026-11', fechaVencimiento: '2026-11-20', estado: 'vencida',
        montoPagado: 0, pagos: [], pagosDolares: [], saldoPendiente: 1_500_000, falta: 'dolares',
      },
    ],
    pendientes: [
      {
        tipo: 'tarjeta', pasivoId: 'pas-sin-pagos', nombre: 'Tarjeta sin pagos',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        periodo: '2026-11', fechaVencimiento: '2026-11-26', estado: 'pendiente',
        montoPagado: 0, pagos: [], pagosDolares: [], saldoPendiente: 1_240_000,
      },
      {
        tipo: 'tarjeta', pasivoId: 'pas-falta-dolares', nombre: 'Falta dólares',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
        periodo: '2026-11', fechaVencimiento: '2026-11-26', estado: 'pendiente',
        montoPagado: 850_000,
        pagos: [{ id: 'p-1', fecha: '2026-11-12', monto: 850_000, registradoPor: 'Santiago' }],
        pagosDolares: [], saldoPendiente: 1_240_000, falta: 'dolares',
      },
      {
        tipo: 'tarjeta', pasivoId: 'pas-falta-pesos', nombre: 'Falta pesos',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        periodo: '2026-11', fechaVencimiento: '2026-11-26', estado: 'pendiente',
        montoPagado: 1_400_000, pagos: [],
        pagosDolares: [{ id: 'pd-1', fecha: '2026-11-14', centavos: centavosUsd(35_000), montoCop: 1_400_000, registradoPor: 'Camila' }],
        saldoPendiente: 1_240_000, falta: 'pesos',
      },
    ],
    pagadas: [
      {
        tipo: 'tarjeta', pasivoId: 'pas-pagada', nombre: 'Pagada dólares',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        periodo: '2026-11', fechaVencimiento: '2026-11-26', estado: 'pagada',
        montoPagado: 1_400_000, pagos: [],
        pagosDolares: [{ id: 'pd-2', fecha: '2026-11-18', centavos: centavosUsd(35_000), montoCop: 1_400_000, registradoPor: 'Camila' }],
        saldoPendiente: 0, falta: null,
      },
      {
        tipo: 'abono', pagoId: 'ab-dolares', pasivoId: 'pas-abono', pasivoNombre: 'Tarjeta con abono',
        pasivoTipo: 'tarjeta', ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        fecha: '2026-11-18', fechaVencimiento: '2026-11-18', monto: 1_400_000,
        medioNombre: 'Cuenta común · Hogar', registradoPor: 'Camila', periodoCubierto: null,
        estado: 'pagada', centavosUsd: centavosUsd(35_000),
      },
    ],
    pasivos: [
      pasivo({
        pasivoId: 'pas-dolares', nombre: 'Tarjeta dólares', saldoPendiente: 1_240_000, seq: 4,
        dolares: { saldoCentavos: centavosUsd(75_000), movimientos: [PAGO_DOLAR] },
        editable: {
          nombre: 'Tarjeta dólares', titularMiembroId: 'm-santiago', tasa: null,
          tarjeta: { diaCorte: 5, diaPago: 26, ultimos4: '9012', cupo: 3_000_000, dolares: true },
          credito: null, deuda: null, pagoLibre: true,
        },
      }),
      pasivo({
        pasivoId: 'pas-cero', nombre: 'Tarjeta al día dólares', saldoPendiente: 0, seq: 5,
        dolares: { saldoCentavos: centavosUsd(0), movimientos: [] },
        editable: {
          nombre: 'Tarjeta al día dólares', titularMiembroId: 'm-santiago', tasa: null,
          tarjeta: { diaCorte: 5, diaPago: 26, ultimos4: '1111', cupo: 1_000_000, dolares: true },
          credito: null, deuda: null, pagoLibre: true,
        },
      }),
      pasivo({ pasivoId: 'pas-pesos', nombre: 'Tarjeta pesos', saldoPendiente: 900_000, seq: 6 }),
      pasivo({
        pasivoId: 'pas-cuotas', nombre: 'Visa cuotas', saldoPendiente: 500_000, seq: 12,
        pagoLibreDesde: null,
        editable: {
          nombre: 'Visa cuotas', titularMiembroId: 'm-santiago', tasa: null,
          tarjeta: { diaCorte: 10, diaPago: 20, ultimos4: '1122', cupo: 1_000_000, dolares: false },
          credito: null, deuda: null, pagoLibre: false,
        },
      }),
      {
        pasivoId: 'pas-credito', nombre: 'Crédito libre', tipo: 'credito', ambito: 'hogar',
        titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
        saldoPendiente: 2_000_000, tieneSinCalendario: true, cuotasAbiertasMes: 0,
        pagoLibreDesde: null, seq: 7,
        editable: {
          nombre: 'Crédito libre', titularMiembroId: 'm-santiago', tasa: null, tarjeta: null,
          credito: { entidad: 'Bancolombia', referencia: '004192' }, deuda: null, pagoLibre: false,
        },
      },
      {
        pasivoId: 'pas-deuda', nombre: 'Deuda externa', tipo: 'deuda', ambito: 'hogar',
        titular: { tipo: 'hogar' }, saldoPendiente: 300_000, tieneSinCalendario: true,
        cuotasAbiertasMes: 0, pagoLibreDesde: null, seq: 8,
        editable: {
          nombre: 'Deuda externa', titularMiembroId: null, tasa: null, tarjeta: null,
          credito: null, deuda: { acreedor: 'Familiar' }, pagoLibre: false,
        },
      },
    ],
    totalPagadoMes: 1_400_000,
    totalDeudaDolares: centavosUsd(75_000),
  }
}

function crearControlador(overrides?: Partial<ControladorObligaciones>) {
  const crearPasivo = vi.fn(async (_b: BorradorPasivo) => ({ loteId: 'lote', resumen: 'Guardado' }))
  const editarPasivo = vi.fn(async (_e: EditarPasivoEntrada) => {})
  const actualizarSaldo = vi.fn(async (_e: { pasivoId: string; saldoNuevo: number; fecha?: string }) => {})
  const actualizarSaldoDolares = vi.fn(async (_e: { pasivoId: string; saldoNuevo: import('../../domain/dolares').CentavosUsd; fecha?: string }) => {})
  const editarPagoDolares = vi.fn(async (_e: EditarPagoDivisaEntrada) => {})
  const eliminarPagoDolares = vi.fn(async (_id: string) => {})
  const prepararPagoPasivo = vi.fn(async (pasivoId: string): Promise<BorradorPago> => ({
    pasivoId, cuotaId: null, medioId: 'med-nequi', fecha: '2026-11-27', capital: 0, interes: null, nota: '',
  }))
  const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => {
    const monto = b.capital + (b.interes ?? 0)
    const usdCop = b.dolares?.montoCop ?? 0
    const dolares = b.dolares ?? null
    if (monto <= 0 && usdCop <= 0) {
      return { estado: 'invalido', campo: 'monto', mensaje: 'El monto debe ser mayor a $0.' }
    }
    return {
      estado: 'valido', monto, montoTotalCop: monto + usdCop, saldoAntes: 1_240_000,
      saldoDespues: 1_240_000 - monto, capitalAplicado: b.capital, aporte: null,
      ...(dolares
        ? { saldoDolaresAntes: centavosUsd(75_000), saldoDolaresDespues: restar(centavosUsd(75_000), dolares.centavos) }
        : {}),
    }
  })
  const registrarPago = vi.fn(async (_b: BorradorPago) => ({ loteId: 'lote-1', resumen: 'Pago registrado' }))
  const controlador: ControladorObligaciones = {
    cargarMes: vi.fn(async () => agendaDolares()),
    leerIncluirPersonales: vi.fn(async () => false),
    guardarIncluirPersonales: vi.fn(async () => {}),
    medios: vi.fn(async () => MEDIOS),
    prepararPagoCuota: vi.fn(async (): Promise<BorradorPago> => ({ pasivoId: 'pas-dolares', cuotaId: 'c', medioId: 'med-nequi', fecha: '2026-11-27', capital: 10_000, interes: null, nota: '' })),
    prepararPagoPasivo,
    evaluarPago,
    registrarPago,
    registrarPagoObligacion: vi.fn(async () => ({ loteId: 'lote-obl', resumen: 'Obligación pagada' })),
    equivalenciaTasa: vi.fn((t) => ({ ea: t.porcentaje, mv: t.porcentaje })),
    validarPasivo: vi.fn(() => null),
    crearPasivo,
    eliminarPasivo: vi.fn(async () => ({ accion: 'eliminado' as const, resumen: 'Obligación eliminada' })),
    editarPasivo,
    actualizarSaldo,
    actualizarSaldoDolares,
    editarPagoDolares,
    eliminarPagoDolares,
    ...overrides,
  }
  return { controlador, espias: { crearPasivo, editarPasivo, actualizarSaldo, actualizarSaldoDolares, editarPagoDolares, eliminarPagoDolares, prepararPagoPasivo, evaluarPago, registrarPago } }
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
const liConTitulo = (c: HTMLElement, titulo: string) =>
  [...c.querySelectorAll<HTMLElement>('li')].find((li) => li.querySelector('h3')?.textContent === titulo)
const abrirMenu = async (contenedor: HTMLElement, etiqueta: string) => {
  await act(async () => {
    contenedor.querySelector<HTMLButtonElement>(`button[aria-label="${etiqueta}"]`)?.click()
  })
  return document.querySelector<HTMLElement>('[role="menu"]')!
}
const irADeuda = async (contenedor: HTMLElement) => {
  const boton = [...contenedor.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find(
    (b) => b.textContent === 'Deuda abierta',
  )!
  await act(async () => boton.click())
}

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

describe('Formulario de tarjeta con dólares (D2)', () => {
  it('D2: el interruptor vive en Pago libre, con su ayuda, y se oculta al apagarlo', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/nuevo-pasivo', controlador)
    const interruptor = contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!
    expect(interruptor).not.toBeNull()
    expect(contenedor.textContent).toContain('También tiene deuda en dólares')
    expect(contenedor.textContent).toContain('Se lleva aparte de los pesos.')
    await act(async () => contenedor.querySelector<HTMLInputElement>('#pago-libre-cada-mes')!.click())
    expect(contenedor.querySelector('#tarjeta-dolares')).toBeNull()
  })

  it('D2: tarjeta nueva con dólares envía el saldo y la misma fecha de la deuda', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/nuevo-pasivo', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Visa dólares'))
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    expect(contenedor.textContent).toContain('En dólares')
    expect(contenedor.querySelector('label[for="saldo-inicial-cop"]')?.textContent).toBe('En pesos')
    expect(contenedor.querySelector('label[for="deuda-dolares"]')?.textContent).toBe('En dólares')
    await act(async () => escribir(contenedor.querySelector('#saldo-inicial-cop')!, '100000'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '350,50'))
    await act(async () => botonPorTexto(contenedor, 'Guardar obligación')!.click())
    expect(espias.crearPasivo).toHaveBeenCalledTimes(1)
    const borrador = espias.crearPasivo.mock.calls[0]![0]
    expect(borrador.tarjeta).toMatchObject({
      pagoLibre: true,
      dolares: { centavos: centavosUsd(35_050), fecha: '2026-11-25' },
    })
  })

  it('D2: apagar Pago libre con dólares encendidos avisa y no guarda', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/nuevo-pasivo', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Visa dólares'))
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    await act(async () => contenedor.querySelector<HTMLInputElement>('#pago-libre-cada-mes')!.click())
    await act(async () => botonPorTexto(contenedor, 'Guardar obligación')!.click())
    expect(contenedor.textContent).toContain('Apaga primero la deuda en dólares.')
    expect(espias.crearPasivo).not.toHaveBeenCalled()
  })

  it('D2: apagar Pago libre con dólares mantiene el interruptor, avisa junto a él y lo enfoca', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/nuevo-pasivo', controlador)
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    await act(async () => contenedor.querySelector<HTMLInputElement>('#pago-libre-cada-mes')!.click())
    await act(async () => { await new Promise((resolver) => setTimeout(resolver, 0)) })
    const interruptor = contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')
    expect(interruptor).not.toBeNull()
    expect(interruptor!.checked).toBe(true)
    expect(contenedor.textContent).toContain('Apaga primero la deuda en dólares.')
    expect(document.activeElement).toBe(interruptor)
  })

  it('D2: la edición también conserva el interruptor y muestra el aviso junto a él', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => contenedor.querySelector<HTMLInputElement>('#pago-libre-cada-mes')!.click())
    await act(async () => { await new Promise((resolver) => setTimeout(resolver, 0)) })
    expect(contenedor.querySelector('#tarjeta-dolares')).not.toBeNull()
    expect(contenedor.textContent).toContain('Apaga primero la deuda en dólares.')
    expect(document.activeElement).toBe(contenedor.querySelector('#tarjeta-dolares'))
  })

  it('D2: apagar dólares con saldo distinto de cero avisa y no guarda', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(contenedor.textContent).toContain('Lleva la deuda en dólares a cero para apagarla.')
    expect(espias.editarPasivo).not.toHaveBeenCalled()
  })

  it('D2: editar envía solo la clave de dólares que cambió', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-cero', controlador)
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.editarPasivo).toHaveBeenCalledWith({
      pasivoId: 'pas-cero',
      baseSeq: 5,
      tarjeta: { dolares: false },
    })
  })
})

describe('Deuda abierta y héroe (D3, D4)', () => {
  it('D3: cada deuda se ve aparte, también en cero, y la tarjeta sin dólares no cambia', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    await irADeuda(contenedor)
    const dolares = liConTitulo(contenedor, 'Tarjeta dólares')!
    expect(dolares.textContent).toContain('Deuda en dólares')
    expect(dolares.textContent).toContain('US$750,00')
    expect(dolares.textContent).toContain('$1.240.000')
    const cero = liConTitulo(contenedor, 'Tarjeta al día dólares')!
    expect(cero.textContent).toContain('US$0,00')
    const pesos = liConTitulo(contenedor, 'Tarjeta pesos')!
    expect(pesos.textContent).not.toContain('Deuda en dólares')
    expect(pesos.textContent).not.toContain('US$')
  })

  it('D3: la línea de dólares va pegada al monto, un tamaño menor y antes del meta', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    await irADeuda(contenedor)
    const tarjeta = liConTitulo(contenedor, 'Tarjeta dólares')!
    const usd = tarjeta.querySelector<HTMLElement>('[data-monto-usd]')!
    expect(usd.className).toContain('text-lg')
    const linea = usd.parentElement!
    expect(linea.textContent).toContain('Deuda en dólares')
    expect(linea.textContent!.indexOf('US$')).toBeLessThan(linea.textContent!.indexOf('Deuda en dólares'))
    const texto = tarjeta.textContent!
    expect(texto.indexOf('$1.240.000')).toBeLessThan(texto.indexOf('US$750,00'))
    expect(texto.indexOf('US$750,00')).toBeLessThan(texto.indexOf('Tarjeta de crédito'))
  })

  it('D4: el héroe de Deuda abierta agrega la línea de dólares y el del mes nunca los muestra', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const mes = contenedor.querySelector<HTMLElement>('[data-vista-mes]')!
    expect(mes.textContent).not.toContain('US$')
    await irADeuda(contenedor)
    const deuda = contenedor.querySelector<HTMLElement>('[data-vista-deuda]')!
    expect(deuda.textContent).toContain('y US$750,00 en dólares')
    expect(deuda.textContent).not.toContain('$1.240.750')
  })
})

describe('Tarjeta del mes con dólares (D5)', () => {
  it('D5: sin pagos se ve como hoy, sin línea de pago ni falta', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const tarjeta = liConTitulo(contenedor, 'Tarjeta sin pagos')!
    expect(tarjeta.textContent).toContain('Vence mañana')
    expect(tarjeta.textContent).not.toContain('Pagaste')
    expect(tarjeta.textContent).not.toContain('Falta pagar')
  })

  it('D5: solo pesos pagados dice Falta pagar dólares y cuánto se pagó', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const tarjeta = liConTitulo(contenedor, 'Falta dólares')!
    expect(tarjeta.textContent).toContain('Falta pagar dólares')
    expect(tarjeta.textContent).toContain('Pagaste $850.000')
    expect(tarjeta.textContent).toContain('Registrar pago')
    expect(tarjeta.textContent).toContain('Vence el 26 nov · Santiago')
  })

  it('D5: solo dólares pagados dice Falta pagar pesos y el pago en US$', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const tarjeta = liConTitulo(contenedor, 'Falta pesos')!
    expect(tarjeta.textContent).toContain('Falta pagar pesos')
    expect(tarjeta.textContent).toContain('Pagaste US$350,00')
  })

  it('D5: una deuda vencida usa el tono vencido y sigue nombrando la que falta', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const tarjeta = liConTitulo(contenedor, 'Vencida dólares')!
    expect(tarjeta.textContent).toContain('Falta pagar dólares')
    expect(tarjeta.querySelector('.bg-hogar-peligro')).not.toBeNull()
  })

  it('D5: pagada muestra el total COP que salió e incluye los dólares en el meta', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const tarjeta = liConTitulo(contenedor, 'Pagada dólares')!
    expect(tarjeta.textContent).toContain('$1.400.000')
    expect(tarjeta.textContent).toContain('incluye US$350,00')
    expect(tarjeta.textContent).not.toContain('Registrar pago')
  })
})

describe('Abonos en dólares (D6)', () => {
  it('D6: el abono de Pagadas nombra los dólares y muestra su valor COP', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const abono = liConTitulo(contenedor, 'Tarjeta con abono')!
    expect(abono.textContent).toContain('Abono en dólares · US$350,00 · 18 nov · Camila')
    expect(abono.textContent).toContain('$1.400.000')
  })

  it('D6: se edita con los dos números y guarda el pago en dólares', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    await irADeuda(contenedor)
    const tarjeta = liConTitulo(contenedor, 'Tarjeta dólares')!
    expect(tarjeta.textContent).toContain('Abono en dólares · US$350,00 · 18 nov · Camila')
    await act(async () => tarjeta.querySelector<HTMLButtonElement>('button[aria-label="Editar abono en dólares de US$350,00"]')!.click())
    expect(tarjeta.textContent).toContain('Dólares pagados')
    expect(tarjeta.textContent).toContain('Pesos que salieron')
    await act(async () => escribir(tarjeta.querySelector('#editar-abono-div-pago-centavos')!, '400,00'))
    await act(async () => escribir(tarjeta.querySelector('#editar-abono-div-pago-monto')!, '1600000'))
    await act(async () => botonPorTexto(tarjeta, 'Guardar abono')!.click())
    expect(espias.editarPagoDolares).toHaveBeenCalledWith({
      pagoDivisaId: 'div-pago', baseSeq: 2, centavos: centavosUsd(40_000), montoCop: 1_600_000,
      fecha: '2026-11-18', medioId: 'med-comun', periodoCubierto: '2026-11', nota: '',
      incluirEnGastos: false, categoriaGastoId: null,
    })
  })

  it('D6: se elimina con la confirmación de siempre', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    await irADeuda(contenedor)
    const tarjeta = liConTitulo(contenedor, 'Tarjeta dólares')!
    await act(async () => tarjeta.querySelector<HTMLButtonElement>('button[aria-label="Editar abono en dólares de US$350,00"]')!.click())
    await act(async () => botonPorTexto(tarjeta, 'Eliminar abono')!.click())
    const dialogo = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    await act(async () => botonPorTexto(dialogo, 'Eliminar')!.click())
    expect(espias.eliminarPagoDolares).toHaveBeenCalledWith('div-pago')
  })
})

describe('Pantalla de pago con dólares (D7, D8)', () => {
  it('D7: muestra los dos paneles, la equivalencia y bloquea con un solo valor', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-dolares', controlador)
    expect(contenedor.textContent).toContain('Pesos')
    expect(contenedor.textContent).toContain('Dólares')
    expect(contenedor.textContent).toContain('Dólares que pagas')
    expect(contenedor.textContent).toContain('Pesos que salieron')

    await act(async () => escribir(contenedor.querySelector('#pago-dolares-centavos')!, '350,00'))
    expect(contenedor.textContent).toContain('Completa los dos valores de los dólares.')
    expect(espias.registrarPago).not.toHaveBeenCalled()

    await act(async () => escribir(contenedor.querySelector('#pago-dolares-cop')!, '1400000'))
    expect(contenedor.textContent).toContain('Equivale a $4.000 por dólar')
    expect(contenedor.textContent).not.toContain('Completa los dos valores de los dólares.')
    expect(botonPorTexto(contenedor, 'Confirmar pago ($1.400.000)')).not.toBeUndefined()
  })

  it('D7: registra los dos números en un solo pago y el botón muestra los pesos que salen', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '850000'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-centavos')!, '350,00'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-cop')!, '1400000'))
    await act(async () => botonPorTexto(contenedor, 'Confirmar pago ($2.250.000)')!.click())
    expect(espias.registrarPago).toHaveBeenCalledTimes(1)
    expect(espias.registrarPago.mock.calls[0]![0]).toMatchObject({
      capital: 850_000,
      dolares: { centavos: centavosUsd(35_000), montoCop: 1_400_000 },
    })
  })

  it('D7: cualquier panel puede quedar vacío', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-centavos')!, '350,00'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-cop')!, '1400000'))
    await act(async () => botonPorTexto(contenedor, 'Confirmar pago ($1.400.000)')!.click())
    expect(espias.registrarPago.mock.calls[0]![0]).toMatchObject({
      capital: 0,
      dolares: { centavos: centavosUsd(35_000), montoCop: 1_400_000 },
    })
  })

  it('D8: sobrepago en dólares avisa con US$ y Actualizar saldo abre la hoja en dólares sin perder lo escrito', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => {
      const tope = centavosUsd(75_000)
      if (b.dolares) {
        const resultado: Extract<EvaluacionPago, { estado: 'actualizar_saldo'; moneda: 'USD' }> = {
          estado: 'actualizar_saldo', monto: 0, tope,
          excedente: restar(b.dolares.centavos, tope), fecha: b.fecha, moneda: 'USD',
        }
        return resultado
      }
      return { estado: 'invalido', campo: 'monto', mensaje: 'El monto debe ser mayor a $0.' }
    })
    const { controlador, espias } = crearControlador({ evaluarPago })
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '500000'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-centavos')!, '900,00'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-cop')!, '3600000'))
    expect(contenedor.textContent).toContain('US$750,00')
    await act(async () => botonPorTexto(contenedor, 'Actualizar saldo')!.click())
    const hoja = document.querySelector<HTMLElement>('[role="dialog"]')!
    const dolares = [...hoja.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find((b) => b.textContent === 'Dólares')!
    expect(dolares.getAttribute('aria-pressed')).toBe('true')
    await act(async () => escribir(hoja.querySelector('#saldo-banco-dolares')!, '950,00'))
    await act(async () => botonPorTexto(hoja, 'Guardar saldo')!.click())
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledWith(
      expect.objectContaining({ pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(95_000) }),
    )
    expect(contenedor.querySelector<HTMLInputElement>('#pago-capital')!.value).toBe('$500.000')
    expect(contenedor.querySelector<HTMLInputElement>('#pago-dolares-centavos')!.value).toBe('900,00')
  })
})

describe('Actualizar saldo con dos monedas (D9)', () => {
  it('D9: la hoja segmenta Pesos y Dólares, empieza en Pesos y la diferencia va en dólares', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones', controlador)
    const menu = await abrirMenu(contenedor, 'Acciones de Tarjeta dólares')
    await act(async () => botonPorTexto(menu, 'Actualizar saldo')!.click())
    const hoja = document.querySelector<HTMLElement>('[role="dialog"]')!
    const segmento = hoja.querySelector('[role="group"][aria-label="Deuda que actualizas"]')!
    expect(segmento.textContent).toContain('Pesos')
    expect(segmento.textContent).toContain('Dólares')
    expect([...segmento.querySelectorAll('button')].find((b) => b.textContent === 'Pesos')!.getAttribute('aria-pressed')).toBe('true')

    await act(async () => [...segmento.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Dólares')!.click())
    expect(hoja.textContent).toContain('US$750,00')
    await act(async () => escribir(hoja.querySelector('#saldo-banco-dolares')!, '700,00'))
    expect(hoja.textContent).toContain('Baja US$50,00')
    await act(async () => botonPorTexto(hoja, 'Guardar saldo')!.click())
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares',
      saldoNuevo: centavosUsd(70_000),
    })
  })
})


describe('Pantalla de pago: líneas condicionales (D7)', () => {
  it('D7: sin pesos escritos no hay Saldo restante; los dólares muestran la deuda restante junto a la equivalencia y el aporte va una vez', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => {
      const dolares = b.dolares ?? null
      return {
        estado: 'valido', monto: b.capital, montoTotalCop: b.capital + (dolares?.montoCop ?? 0),
        saldoAntes: 850_000, saldoDespues: 850_000 - b.capital, capitalAplicado: b.capital,
        aporte: b.capital > 0 ? { miembroId: 'm-camila', monto: b.capital } : null,
        ...(dolares
          ? { saldoDolaresAntes: centavosUsd(75_000), saldoDolaresDespues: restar(centavosUsd(75_000), dolares.centavos) }
          : {}),
      }
    })
    const { controlador } = crearControlador({ evaluarPago })
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-dolares', controlador)
    expect(contenedor.textContent).not.toContain('Saldo restante')

    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '850000'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-centavos')!, '350,00'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-cop')!, '1400000'))

    expect(contenedor.textContent).toContain('Saldo restante')
    const resumenDolares = contenedor.querySelector<HTMLElement>('[data-resumen-dolares]')!
    expect(resumenDolares.textContent).toContain('Equivale a $4.000 por dólar')
    expect(resumenDolares.textContent).toContain('Deuda restante')
    expect(resumenDolares.querySelector('[data-monto-usd]')?.textContent).toBe('US$400,00')
    expect(contenedor.querySelectorAll('[data-aporte-pago]')).toHaveLength(1)
    const panelPesos = [...contenedor.querySelectorAll('h2')].find((h) => h.textContent === 'Pesos')!.parentElement!
    expect(panelPesos.textContent).not.toContain('Aporte de')
  })

  it('D7: una equivalencia menor a $1 no se muestra', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-centavos')!, '350,00'))
    await act(async () => escribir(contenedor.querySelector('#pago-dolares-cop')!, '1'))
    expect(contenedor.textContent).not.toContain('Equivale a')
    expect(contenedor.textContent).not.toContain('$0 por dólar')
  })
})

describe('Correcciones del verificador (P5, P7, N2)', () => {
  it('P7: un pasivo sin dólares conserva el panel original con Saldo restante y aporte juntos', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => ({
      estado: 'valido', monto: b.capital, montoTotalCop: b.capital,
      saldoAntes: 900_000, saldoDespues: 900_000 - b.capital, capitalAplicado: b.capital,
      aporte: null,
    }))
    const { controlador } = crearControlador({ evaluarPago })
    const { contenedor } = await montar('/obligaciones/pagar/pasivo/pas-pesos', controlador)
    expect(contenedor.textContent).not.toContain('Dólares')
    const fila = [...contenedor.querySelectorAll<HTMLElement>('div')].find(
      (div) => div.className.includes('border-t') && div.textContent?.includes('Saldo restante'),
    )!
    expect(fila.textContent).toContain('Sin aporte individual ($0)')
  })

  it('P5: un pasivo con dolares null no muestra panel, selector ni línea de dólares', async () => {
    const agenda = agendaDolares()
    agenda.pasivos = [
      ...(agenda.pasivos ?? []),
      pasivo({ pasivoId: 'pas-null', nombre: 'Tarjeta sin dólares', saldoPendiente: 500_000, seq: 11, dolares: null }),
    ]
    const { controlador } = crearControlador({ cargarMes: vi.fn(async () => agenda) })
    const { contenedor } = await montar('/obligaciones', controlador)
    await irADeuda(contenedor)
    const tarjeta = liConTitulo(contenedor, 'Tarjeta sin dólares')!
    expect(tarjeta.textContent).not.toContain('US$')
    expect(tarjeta.textContent).not.toContain('Deuda en dólares')

    const pago = await montar('/obligaciones/pagar/pasivo/pas-null', controlador)
    expect(pago.contenedor.textContent).not.toContain('Dólares')
    expect(pago.contenedor.querySelector('#pago-dolares-centavos')).toBeNull()
  })

  it('N2: un abono en dólares de otro mes dice cubre diciembre y N pagos cuenta dólares', async () => {
    const agenda = agendaDolares()
    agenda.pagadas = [
      ...agenda.pagadas,
      {
        tipo: 'tarjeta', pasivoId: 'pas-mixta', nombre: 'Tarjeta mixta',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        periodo: '2026-11', fechaVencimiento: '2026-11-26', estado: 'pagada',
        montoPagado: 1_250_000,
        pagos: [{ id: 'p-mix', fecha: '2026-11-10', monto: 850_000, registradoPor: 'Camila' }],
        pagosDolares: [{ id: 'pd-mix', fecha: '2026-11-18', centavos: centavosUsd(35_000), montoCop: 1_400_000, registradoPor: 'Camila' }],
        saldoPendiente: 0, falta: null,
      },
      {
        tipo: 'abono', pagoId: 'ab-dic', pasivoId: 'pas-abono', pasivoNombre: 'Tarjeta con abono',
        pasivoTipo: 'tarjeta', ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
        fecha: '2026-11-18', fechaVencimiento: '2026-11-18', monto: 1_400_000,
        medioNombre: 'Cuenta común · Hogar', registradoPor: 'Camila', periodoCubierto: '2026-12',
        estado: 'pagada', centavosUsd: centavosUsd(35_000),
      },
    ]
    const { controlador } = crearControlador({ cargarMes: vi.fn(async () => agenda) })
    const { contenedor } = await montar('/obligaciones', controlador)
    const mixta = liConTitulo(contenedor, 'Tarjeta mixta')!
    expect(mixta.textContent).toContain('2 pagos')
    const abono = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.textContent?.includes('Abono en dólares') && li.textContent?.includes('cubre diciembre'),
    )!
    expect(abono.textContent).toContain('Abono en dólares · US$350,00 · cubre diciembre')
  })
})


describe('Editar la deuda en dólares (S2-S6)', () => {
  it('S2: el campo aparece al encender el switch y viene precargado si ya estaba encendido', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    const campo = contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!
    expect(campo.value).toBe('750,00')
    expect(contenedor.textContent).toContain('Deuda a la fecha')
    expect(contenedor.querySelector('label[for="saldo-inicial-cop"]')?.textContent).toBe('En pesos')
    expect(contenedor.querySelector('label[for="deuda-dolares"]')?.textContent).toBe('En dólares')
    expect(contenedor.textContent).not.toContain('Cuánto debes hoy en dólares')

    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    expect(contenedor.querySelector('#deuda-dolares')).toBeNull()
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    const otraVez = contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!
    expect(otraVez.value).toBe('750,00')
  })

  it('S3: un campo vacío no es un cambio de saldo y no habilita el guardado', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, ''))
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.disabled).toBe(true)
  })

  it('S4: primero edita la tarjeta y después el saldo, en ese orden y con sus argumentos', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Tarjeta editada'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.editarPasivo).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', baseSeq: 4, nombre: 'Tarjeta editada',
    })
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(70_000), fecha: '2026-11-25',
    })
    expect(espias.editarPasivo.mock.invocationCallOrder[0]!).toBeLessThan(
      espias.actualizarSaldoDolares.mock.invocationCallOrder[0]!,
    )
  })

  it('S4: solo cambió el saldo, solo se guarda el saldo', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.editarPasivo).not.toHaveBeenCalled()
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(70_000), fecha: '2026-11-25',
    })
  })

  it('S2: apagar el switch esconde el campo y descarta lo escrito', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-cero', controlador)
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '100,00'))
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    expect(contenedor.querySelector('#deuda-dolares')).toBeNull()
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    expect(contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!.value).toBe('0,00')
  })

  it('S5: si falla la tarjeta no se llama al saldo y se conserva lo escrito', async () => {
    const editarPasivo = vi.fn(async () => {
      throw new Error('No pudimos guardar la tarjeta.')
    })
    const { controlador, espias } = crearControlador({ editarPasivo })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Tarjeta editada'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.actualizarSaldoDolares).not.toHaveBeenCalled()
    expect(contenedor.textContent).toContain('No pudimos guardar la tarjeta.')
    expect(contenedor.querySelector<HTMLInputElement>('#nombre-tarjeta')!.value).toBe('Tarjeta editada')
    expect(contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!.value).toBe('700,00')
  })

  it('S5: si falla el saldo avisa, enfoca el campo y el reintento manda solo el saldo sin repetir la edición', async () => {
    const editarPasivo = vi.fn(async () => {})
    const actualizarSaldoDolares = vi
      .fn()
      .mockRejectedValueOnce(new Error('El saldo cambió en otro dispositivo.'))
      .mockResolvedValue(undefined)
    const { controlador } = crearControlador({ editarPasivo, actualizarSaldoDolares })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Tarjeta editada'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())

    expect(contenedor.textContent).toContain('Guardamos la tarjeta, pero no el saldo en dólares.')
    expect(contenedor.textContent).toContain('El saldo cambió en otro dispositivo.')
    expect(document.activeElement?.id).toBe('deuda-dolares')
    expect(contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!.value).toBe('700,00')

    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(editarPasivo).toHaveBeenCalledTimes(1)
    expect(actualizarSaldoDolares).toHaveBeenCalledTimes(2)
    expect(actualizarSaldoDolares.mock.calls[1]![0]).toEqual({
      pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(70_000), fecha: '2026-11-25',
    })
    expect(contenedor.querySelector('h1')?.textContent).toBe('Obligaciones')
  })

  it('S6: tarjeta sin dólares, crédito y deuda no muestran el campo y envían solo lo de siempre', async () => {
    const { controlador, espias } = crearControlador()
    for (const [ruta, nombre, entrada] of [
      ['/obligaciones/editar/pas-pesos', 'Tarjeta pesos', { pasivoId: 'pas-pesos', baseSeq: 6 }],
      ['/obligaciones/editar/pas-credito', 'Crédito libre', { pasivoId: 'pas-credito', baseSeq: 7 }],
      ['/obligaciones/editar/pas-deuda', 'Deuda externa', { pasivoId: 'pas-deuda', baseSeq: 8 }],
    ] as const) {
      const { contenedor } = await montar(ruta, controlador)
      expect(contenedor.querySelector('#deuda-dolares')).toBeNull()
      await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, `${nombre} nuevo`))
      await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
      expect(espias.editarPasivo).toHaveBeenLastCalledWith({ ...entrada, nombre: `${nombre} nuevo` })
    }
    expect(espias.actualizarSaldoDolares).not.toHaveBeenCalled()
  })
})

describe('Editar deuda en dólares: rebase y relleno (F1, F2)', () => {
  const agendaConSeq = (seqDolares: number, seqCero = 5) => {
    const base = agendaDolares()
    return {
      ...base,
      pasivos: (base.pasivos ?? []).map((p) =>
        p.pasivoId === 'pas-dolares'
          ? { ...p, seq: seqDolares }
          : p.pasivoId === 'pas-cero'
            ? { ...p, seq: seqCero }
            : p,
      ),
    }
  }

  it('F1: si falla el saldo, cambiar el nombre reenvía solo el nombre con el seq fresco y luego el saldo', async () => {
    let seqFresco = 4
    const editarPasivo = vi.fn(async () => { seqFresco = 5 })
    const actualizarSaldoDolares = vi
      .fn()
      .mockRejectedValueOnce(new Error('El saldo cambió en otro dispositivo.'))
      .mockResolvedValue(undefined)
    const { controlador } = crearControlador({
      editarPasivo,
      actualizarSaldoDolares,
      cargarMes: vi.fn(async () => agendaConSeq(seqFresco)),
    })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Primer nombre'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(contenedor.textContent).toContain('Guardamos la tarjeta, pero no el saldo en dólares.')

    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Segundo nombre'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())

    expect(editarPasivo).toHaveBeenCalledTimes(2)
    expect(editarPasivo).toHaveBeenLastCalledWith({
      pasivoId: 'pas-dolares', baseSeq: 5, nombre: 'Segundo nombre',
    })
    expect(actualizarSaldoDolares).toHaveBeenCalledTimes(2)
    expect(actualizarSaldoDolares.mock.calls[1]![0]).toEqual({
      pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(70_000), fecha: '2026-11-25',
    })
  })

  it('F1: si falla el saldo, apagar dólares envía dolares false con el seq fresco y no llama al saldo', async () => {
    let seqCero = 5
    const editarPasivo = vi.fn(async () => { seqCero = 6 })
    const actualizarSaldoDolares = vi.fn().mockRejectedValueOnce(new Error('El saldo cambió.'))
    const { controlador } = crearControlador({
      editarPasivo,
      actualizarSaldoDolares,
      cargarMes: vi.fn(async () => agendaConSeq(4, seqCero)),
    })
    const { contenedor } = await montar('/obligaciones/editar/pas-cero', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Nombre guardado'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '100,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(contenedor.textContent).toContain('Guardamos la tarjeta, pero no el saldo en dólares.')

    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())

    expect(editarPasivo).toHaveBeenCalledTimes(2)
    expect(editarPasivo).toHaveBeenLastCalledWith({
      pasivoId: 'pas-cero', baseSeq: 6, tarjeta: { dolares: false },
    })
    expect(actualizarSaldoDolares).toHaveBeenCalledTimes(1)
  })

  it('F2: apagar y volver a encender dólares vuelve a mostrar el saldo actual y deshabilita guardar', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    expect(contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!.value).toBe('750,00')
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    await act(async () => contenedor.querySelector<HTMLInputElement>('#tarjeta-dolares')!.click())
    expect(contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!.value).toBe('750,00')
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.disabled).toBe(true)
  })
})

describe('Mensaje al fallar solo el saldo (F3)', () => {
  it('F3: sin haber guardado la tarjeta, el aviso no dice que la guardamos', async () => {
    const actualizarSaldoDolares = vi.fn().mockRejectedValue(new Error('El saldo cambió en otro dispositivo.'))
    const { controlador } = crearControlador({ actualizarSaldoDolares })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(contenedor.textContent).toContain('No pudimos guardar el saldo en dólares.')
    expect(contenedor.textContent).toContain('El saldo cambió en otro dispositivo.')
    expect(contenedor.textContent).not.toContain('Guardamos la tarjeta')
    expect(document.activeElement?.id).toBe('deuda-dolares')
    expect(contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!.value).toBe('700,00')
  })

  it('F3: un reintento fallido tras guardar la tarjeta conserva el mensaje actual', async () => {
    const actualizarSaldoDolares = vi.fn().mockRejectedValue(new Error('El saldo cambió.'))
    const { controlador } = crearControlador({ actualizarSaldoDolares })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Nombre guardado'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(contenedor.textContent).toContain('Guardamos la tarjeta, pero no el saldo en dólares.')
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(contenedor.textContent).toContain('Guardamos la tarjeta, pero no el saldo en dólares.')
  })

  it('F3: un error sin mensaje repite la frase una sola vez', async () => {
    const actualizarSaldoDolares = vi.fn().mockRejectedValue(new Error(''))
    const { controlador } = crearControlador({ actualizarSaldoDolares })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    const texto = contenedor.textContent ?? ''
    expect(texto.split('No pudimos guardar el saldo en dólares.').length - 1).toBe(1)
    expect(texto).not.toContain('Guardamos la tarjeta')
  })
})


describe('Editar igual que crear (S2-S7)', () => {
  const hoy = '2026-11-25'

  it('S2: la tarjeta en Pago libre muestra el panel de crear después de la tasa', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    const titulo = [...contenedor.querySelectorAll('h2')].find((h) => h.textContent === 'Deuda a la fecha')
    expect(titulo).not.toBeUndefined()
    const tasa = [...contenedor.querySelectorAll('h2')].find((h) =>
      h.textContent?.includes('Tasa de interés'),
    )!
    expect(tasa.compareDocumentPosition(titulo!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(contenedor.querySelector('label[for="saldo-inicial-cop"]')?.textContent).toBe('En pesos')
    expect(contenedor.querySelector('label[for="deuda-dolares"]')?.textContent).toBe('En dólares')
    expect(contenedor.querySelector('label[for="fecha-saldo-inicial"]')?.textContent).toBe('Fecha')
    expect(contenedor.textContent).not.toContain('Cuánto debes hoy en dólares')
  })

  it('S3: llega con los saldos de hoy, la fecha de hoy como máximo y la fecha sola no cambia nada', async () => {
    const { controlador } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    expect(contenedor.querySelector<HTMLInputElement>('#saldo-inicial-cop')!.value).toBe('$1.240.000')
    expect(contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!.value).toBe('750,00')
    const fecha = contenedor.querySelector<HTMLInputElement>('#fecha-saldo-inicial')!
    expect(fecha.value).toBe(hoy)
    expect(fecha.max).toBe(hoy)
    await act(async () => escribir(fecha, '2026-11-20'))
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.disabled).toBe(true)
  })

  it('S4: pesos en cero y dólares vacíos no cambian nada; solo los dólares se guardan', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#saldo-inicial-cop')!, '0'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, ''))
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.disabled).toBe(true)
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.actualizarSaldo).not.toHaveBeenCalled()
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(70_000), fecha: hoy,
    })
  })

  it('S5: guarda tarjeta, pesos y dólares en orden, ambos saldos con la fecha elegida', async () => {
    const { controlador, espias } = crearControlador()
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Tarjeta editada'))
    await act(async () => escribir(contenedor.querySelector('#saldo-inicial-cop')!, '1000000'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => escribir(contenedor.querySelector('#fecha-saldo-inicial')!, '2026-11-20'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.editarPasivo).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', baseSeq: 4, nombre: 'Tarjeta editada',
    })
    expect(espias.actualizarSaldo).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', saldoNuevo: 1_000_000, fecha: '2026-11-20',
    })
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(70_000), fecha: '2026-11-20',
    })
    const orden = [
      espias.editarPasivo.mock.invocationCallOrder[0]!,
      espias.actualizarSaldo.mock.invocationCallOrder[0]!,
      espias.actualizarSaldoDolares.mock.invocationCallOrder[0]!,
    ]
    expect(orden).toEqual([...orden].sort((a, b) => a - b))
  })

  it('S6: si falla el saldo en pesos, no llama a dólares, avisa, enfoca y el reintento no repite la tarjeta', async () => {
    const actualizarSaldo = vi
      .fn()
      .mockRejectedValueOnce(new Error('El saldo cambió en el servidor.'))
      .mockResolvedValue(undefined)
    const { controlador, espias } = crearControlador({ actualizarSaldo })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Tarjeta editada'))
    await act(async () => escribir(contenedor.querySelector('#saldo-inicial-cop')!, '1000000'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.actualizarSaldoDolares).not.toHaveBeenCalled()
    expect(contenedor.textContent).toContain('Guardamos la tarjeta, pero no el saldo en pesos.')
    expect(contenedor.textContent).toContain('El saldo cambió en el servidor.')
    expect(document.activeElement?.id).toBe('saldo-inicial-cop')
    expect(contenedor.querySelector<HTMLInputElement>('#saldo-inicial-cop')!.value).toBe('$1.000.000')

    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.editarPasivo).toHaveBeenCalledTimes(1)
    expect(actualizarSaldo).toHaveBeenCalledTimes(2)
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledTimes(1)
    expect(espias.actualizarSaldoDolares).toHaveBeenCalledWith({
      pasivoId: 'pas-dolares', saldoNuevo: centavosUsd(70_000), fecha: hoy,
    })
  })

  it('S6: si falla el saldo en dólares tras guardar tarjeta y pesos, el reintento no repite los dos guardados', async () => {
    const actualizarSaldoDolares = vi
      .fn()
      .mockRejectedValueOnce(new Error('El saldo cambió.'))
      .mockResolvedValue(undefined)
    const { controlador, espias } = crearControlador({ actualizarSaldoDolares })
    const { contenedor } = await montar('/obligaciones/editar/pas-dolares', controlador)
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Tarjeta editada'))
    await act(async () => escribir(contenedor.querySelector('#saldo-inicial-cop')!, '1000000'))
    await act(async () => escribir(contenedor.querySelector('#deuda-dolares')!, '700,00'))
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(contenedor.textContent).toContain('Guardamos la tarjeta y el saldo en pesos, pero no el saldo en dólares.')
    expect(document.activeElement?.id).toBe('deuda-dolares')
    await act(async () => botonPorTexto(contenedor, 'Guardar cambios')!.click())
    expect(espias.editarPasivo).toHaveBeenCalledTimes(1)
    expect(espias.actualizarSaldo).toHaveBeenCalledTimes(1)
    expect(actualizarSaldoDolares).toHaveBeenCalledTimes(2)
  })

  it('S7: una tarjeta fuera de Pago libre no muestra el panel y crear conserva su fecha sin máximo', async () => {
    const { controlador } = crearControlador()
    const cuotas = await montar('/obligaciones/editar/pas-cuotas', controlador)
    expect(cuotas.contenedor.textContent).not.toContain('Deuda a la fecha')
    expect(cuotas.contenedor.querySelector('#saldo-inicial-cop')).toBeNull()

    const crear = await montar('/obligaciones/nuevo-pasivo', controlador)
    const fechaCrear = crear.contenedor.querySelector<HTMLInputElement>('#fecha-saldo-inicial')!
    expect(fechaCrear.getAttribute('max')).toBeNull()
  })
})
