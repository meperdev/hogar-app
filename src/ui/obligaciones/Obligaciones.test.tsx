// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Hogar, Servicios, Sesion } from '../../app/fundacion'
import type {
  AgendaMes, BorradorPago, BorradorPasivo, ControladorObligaciones, EvaluacionPago, MedioPagoOpcion,
} from '../../app/obligaciones'
import { RutasFundacion } from '../RutasFundacion'
import { notificarCatalogoActualizado } from '../eventosDatos'

const raices: Root[] = []
const MEDIOS: MedioPagoOpcion[] = [
  { id: 'med-nequi', nombre: 'Nequi · Camila', duenoMiembroId: 'm-camila' },
  { id: 'med-bancolombia', nombre: 'Bancolombia · Santiago', duenoMiembroId: 'm-santiago' },
  { id: 'med-comun', nombre: 'Cuenta común · Hogar', duenoMiembroId: null },
]

function hogarDePrueba(): Hogar {
  const santiago = { id: 'm-santiago', nombre: 'Santiago', rol: 'admin' as const, activo: true }
  const camila = { id: 'm-camila', nombre: 'Camila', rol: 'miembro' as const, activo: true }
  return { id: 'h-1', nombre: 'Casa Santiago y Camila', miembroActual: camila, miembros: [santiago, camila] }
}

function agendaBase(periodo = '2026-11'): AgendaMes {
  return {
    resumen: { periodo, consumoReal: 3_112_000, capitalPagado: 220_000, capitalPendiente: 450_000, costoFinanciero: 68_799 },
    vencidas: [{
      tipo: 'cuota', cuotaId: 'cuota-vencida', pasivoId: 'pas-visa', pasivoNombre: 'Visa ••4521', pasivoTipo: 'tarjeta',
      ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
      descripcion: 'Farmacia', numero: 1, nCuotas: 2, fechaVencimiento: '2026-11-10',
      capital: 50_000, interes: null, interesOrigen: null, estado: 'vencida', restante: 50_000, pagoEnlazado: null,
    }],
    pendientes: [
      {
        tipo: 'cuota', cuotaId: 'cuota-1', pasivoId: 'pas-visa', pasivoNombre: 'Visa ••4521', pasivoTipo: 'tarjeta',
        ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
        descripcion: 'Mercado Éxito', numero: 1, nCuotas: 3, fechaVencimiento: '2026-11-25',
        capital: 100_000, interes: 6_299, interesOrigen: 'calculado', estado: 'pendiente', restante: 106_299, pagoEnlazado: null,
      },
      {
        tipo: 'cuota', cuotaId: 'cuota-cocina', pasivoId: 'pas-cocina', pasivoNombre: 'Deuda Obras & Diseño', pasivoTipo: 'deuda',
        ambito: 'hogar', titular: { tipo: 'hogar' }, descripcion: 'Préstamo remodelación cocina',
        numero: 6, nCuotas: 24, fechaVencimiento: '2026-11-28',
        capital: 350_000, interes: 48_000, interesOrigen: 'calculado', estado: 'pendiente', restante: 398_000, pagoEnlazado: null,
      },
      {
        tipo: 'obligacion', obligacionId: 'obl-epm', nombre: 'Servicios públicos EPM', categoriaNombre: 'Servicios',
        periodo, fechaVencimiento: '2026-11-27', montoEstimado: 285_000, estado: 'pendiente', pago: null,
      },
    ],
    pagadas: [{
      tipo: 'cuota', cuotaId: 'cuota-mc', pasivoId: 'pas-mc', pasivoNombre: 'Mastercard ••8834', pasivoTipo: 'tarjeta',
      ambito: 'hogar', titular: { tipo: 'miembro', miembroId: 'm-camila', nombre: 'Camila' },
      descripcion: 'Cuota Mastercard ••8834', numero: 1, nCuotas: 1, fechaVencimiento: '2026-11-20',
      capital: 220_000, interes: 14_500, interesOrigen: 'manual', estado: 'pagada', restante: 0,
      pagoEnlazado: { fecha: '2026-11-20', monto: 234_500, registradoPor: 'Santiago' },
    }],
  }
}

function crearControladorMock(overrides?: Partial<ControladorObligaciones>) {
  let incluirPersonales = false
  const cargarMes = vi.fn(async (periodo: string) => {
    const base = agendaBase(periodo)
    return incluirPersonales ? { ...base, resumen: { ...base.resumen, consumoReal: base.resumen.consumoReal + 140_000 } } : base
  })
  const guardarIncluirPersonales = vi.fn(async (v: boolean) => { incluirPersonales = v })
  const prepararPagoCuota = vi.fn(async (cuotaId: string): Promise<BorradorPago> =>
    cuotaId === 'cuota-vencida'
      ? { pasivoId: 'pas-visa', cuotaId, medioId: 'med-nequi', fecha: '2026-11-24', capital: 50_000, interes: null, nota: '' }
      : { pasivoId: 'pas-visa', cuotaId, medioId: 'med-nequi', fecha: '2026-11-25', capital: 100_000, interes: 6_299, nota: '' },
  )
  const prepararPagoPasivo = vi.fn(async (pasivoId: string): Promise<BorradorPago> => ({
    pasivoId, cuotaId: null, medioId: 'med-nequi', fecha: '2026-11-27', capital: 0, interes: null, nota: '',
  }))
  const eliminarPasivo = vi.fn(async () => ({
    accion: 'eliminado' as const,
    resumen: 'Obligación eliminada',
  }))
  const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> => {
    const monto = b.capital + (b.interes ?? 0)
    const medio = MEDIOS.find((m) => m.id === b.medioId)
    const aporte = medio?.duenoMiembroId ? { miembroId: medio.duenoMiembroId, monto } : null
    if (monto <= 0) return { estado: 'invalido', campo: 'monto', mensaje: 'El monto debe ser mayor a $0.' }
    const tope = 306_299
    if (monto > tope) return { estado: 'sobrepago', monto, tope, excedente: monto - tope, aporte }
    return { estado: 'valido', monto, montoTotalCop: monto, saldoAntes: tope, saldoDespues: tope - monto, capitalAplicado: b.capital, aporte }
  })
  const registrarPago = vi.fn(async (b: BorradorPago) => ({ loteId: 'lote-1', resumen: `Abono: ${b.capital + (b.interes ?? 0)}` }))
  const registrarPagoObligacion = vi.fn(async () => ({ loteId: 'lote-obl', resumen: 'Obligación pagada' }))
  const equivalenciaTasa = vi.fn((tasa: { tipo: 'EA' | 'MV'; porcentaje: number }) =>
    tasa.tipo === 'EA'
      ? { ea: tasa.porcentaje, mv: (Math.pow(1 + tasa.porcentaje / 100, 1 / 12) - 1) * 100 }
      : { ea: (Math.pow(1 + tasa.porcentaje / 100, 12) - 1) * 100, mv: tasa.porcentaje },
  )
  const validarPasivo = vi.fn((b: BorradorPasivo) =>
    !b.nombre ? { campo: 'nombre', mensaje: 'Ingresa un nombre o alias.' } : null,
  )
  const crearPasivo = vi.fn(async (b: BorradorPasivo) => ({ loteId: 'lote-pas', resumen: `Guardado: ${b.nombre}` }))

  const controlador: ControladorObligaciones = {
    cargarMes, leerIncluirPersonales: vi.fn(async () => incluirPersonales), guardarIncluirPersonales,
    medios: vi.fn(async () => MEDIOS), prepararPagoCuota, prepararPagoPasivo, evaluarPago, registrarPago,
    registrarPagoObligacion, equivalenciaTasa, validarPasivo, crearPasivo, eliminarPasivo, ...overrides,
  }
  return { controlador, espias: { cargarMes, guardarIncluirPersonales, registrarPago, registrarPagoObligacion, equivalenciaTasa, crearPasivo, eliminarPasivo } }
}

async function montar(opts?: { rutaInicial?: string; controlador?: ControladorObligaciones }) {
  const hogar = hogarDePrueba()
  let notificar: (sesion: Sesion | null) => void = () => {}
  const servicios: Servicios = {
    auth: { observarSesion: (cb) => { notificar = cb; return () => {} }, pedirCodigo: vi.fn(async () => {}), verificarCodigo: vi.fn(async () => {}), salir: vi.fn(async () => notificar(null)) },
    hogares: { cargar: vi.fn(async () => hogar), crear: vi.fn(async () => ({ hogarId: hogar.id, miembroId: hogar.miembroActual.id })) },
    ...(opts?.controlador ? { obligaciones: () => opts.controlador! } : {}),
  }
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => { raiz.render(<MemoryRouter initialEntries={[opts?.rutaInicial ?? '/obligaciones']}><RutasFundacion servicios={servicios} /></MemoryRouter>) })
  await act(async () => notificar({ usuarioId: hogar.miembroActual.id }))
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
  return { contenedor }
}

function escribir(input: HTMLInputElement, valor: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, valor)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
async function elegirSelector(id: string, texto: string) {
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
/** Opens a system Selector, returns its option labels and closes it with Escape. */
async function opcionesSelector(id: string): Promise<string[]> {
  await act(async () => {
    document.querySelector<HTMLButtonElement>(`#${id}`)?.click()
  })
  const textos = [...document.querySelectorAll<HTMLElement>('[role="option"]')].map(
    (opcion) => opcion.textContent?.trim() ?? '',
  )
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })
  return textos
}
const botonPorTexto = (c: HTMLElement, texto: string) => [...c.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto)
const segmento = (c: HTMLElement, grupo: string, texto: string) => {
  const contenedorGrupo = c.querySelector(`[role="group"][aria-label="${grupo}"]`)
  return [...(contenedorGrupo?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent?.trim() === texto,
  )
}
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms))

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await act(async () => { for (const r of raices.splice(0)) r.unmount() })
  document.body.innerHTML = ''
})

/** The fixtures live in November 2026: the clock must not depend on the day the suite runs. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-25T15:00:00-05:00'))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Obligaciones del mes UI', () => {
  it('mantiene PantallaObligacionesVacia cuando servicios.obligaciones es undefined', async () => {
    const { contenedor } = await montar({ rutaInicial: '/obligaciones' })
    expect(contenedor.textContent).toContain('Sin cuotas pendientes')
  })

  it('muestra las 3 tarjetas separadas, listas vencidas/pendientes/pagadas, CTA sin scroll y toggle local', async () => {
    const { controlador, espias } = crearControladorMock()
    const { contenedor } = await montar({ rutaInicial: '/obligaciones', controlador })

    expect(contenedor.textContent).toContain('$3.112.000')
    expect(contenedor.textContent).toContain('$220.000')
    expect(contenedor.textContent).toContain('$68.799')
    expect(contenedor.textContent).toContain('Hogar · titular Santiago')
    expect(contenedor.textContent).toContain('Hogar · titular Hogar')

    // T9b: el resumen contable vive en el hero de marca, no en un panel aparte.
    expect(contenedor.querySelector('[aria-labelledby="resumen-contable-heading"]')).toBeNull()
    const hero = contenedor.querySelector('.superficie-marca')
    expect(hero?.textContent).toContain('Consumo real')
    expect(hero?.textContent).toContain('Capital')
    expect(hero?.textContent).toContain('Costo financiero')
    expect(hero?.querySelectorAll('article')).toHaveLength(0)

    const headings = [...contenedor.querySelectorAll('h2')].map((h) => h.textContent?.trim())
    expect(headings.indexOf('Vencidas')).toBeLessThan(headings.indexOf('Pendientes este mes'))
    expect(headings.indexOf('Pendientes este mes')).toBeLessThan(headings.findIndex((t) => t?.startsWith('Pagadas en ')))

    const cta = contenedor.querySelector<HTMLAnchorElement>('a[data-sin-scroll]')
    expect(cta?.className).toContain('min-h-11')
    expect(cta?.textContent).toContain('Nueva obligación')
    expect(cta?.querySelector('svg')).not.toBeNull()
    expect(cta?.textContent).not.toContain('+ Nueva obligación')
    expect(cta?.getAttribute('href')).toBe('/obligaciones/nuevo-pasivo')

    await act(async () => { contenedor.querySelector<HTMLInputElement>('#toggle-incluir-personales')?.click() })
    expect(espias.guardarIncluirPersonales).toHaveBeenCalledWith(true)
    expect(contenedor.textContent).toContain('$3.252.000')

    await act(async () => { contenedor.querySelector<HTMLButtonElement>('button[aria-label="Mes anterior"]')?.click() })
    expect(espias.cargarMes).toHaveBeenCalledTimes(3)
  })

  it('envía interés editado sin recalcularlo, lee aporte desde evaluación y muestra ayuda Sin tasa', async () => {
    const { controlador, espias } = crearControladorMock()
    const { contenedor } = await montar({ rutaInicial: '/obligaciones/pagar/cuota/cuota-1', controlador })

    expect(contenedor.querySelector('nav.hogar-bottom-nav')).toBeNull()
    expect(contenedor.querySelector('.hogar-action-bar--fondo')).not.toBeNull()
    expect(contenedor.textContent).toContain('Aporte de Camila')

    const inputInteres = contenedor.querySelector<HTMLInputElement>('#pago-intereses')!
    await act(async () => escribir(inputInteres, '7100'))
    await act(async () => { await Promise.resolve() })
    expect(inputInteres.value).toBe('$7.100')
    expect(contenedor.textContent).toContain('Interés editado manualmente')

    await elegirSelector('cuenta-origen', 'Cuenta común')
    await act(async () => { await Promise.resolve() })
    expect(contenedor.textContent).toContain('Sin aporte individual ($0)')

    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(espias.registrarPago).toHaveBeenCalledWith(
      expect.objectContaining({ cuotaId: 'cuota-1', capital: 100_000, interes: 7_100, medioId: 'med-comun' }),
      { dividirSobrepago: false },
    )

    const sinTasa = await montar({ rutaInicial: '/obligaciones/pagar/cuota/cuota-vencida', controlador })
    expect(sinTasa.contenedor.querySelector<HTMLInputElement>('#pago-intereses')?.value).toBe('')
    expect(sinTasa.contenedor.textContent).toContain('Solo si tu extracto cobra intereses')
  })

  it('rechaza duplicado de cuota_id y permite adelanto sin cuota', async () => {
    const evaluarPago = vi.fn(async (b: BorradorPago): Promise<EvaluacionPago> =>
      b.cuotaId !== null
        ? { estado: 'duplicado', existente: { fecha: '2026-11-20', monto: 106_299, registradoPor: 'Santiago' } }
        : { estado: 'valido', monto: b.capital + (b.interes ?? 0), montoTotalCop: b.capital + (b.interes ?? 0), saldoAntes: 200_000, saldoDespues: 93_701, capitalAplicado: b.capital, aporte: { miembroId: 'm-camila', monto: b.capital + (b.interes ?? 0) } },
    )
    const { controlador, espias } = crearControladorMock({ evaluarPago })
    const { contenedor } = await montar({ rutaInicial: '/obligaciones/pagar/cuota/cuota-1', controlador })

    expect(contenedor.textContent).toContain('Cuota ya pagada')
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.disabled).toBe(true)

    await act(async () => botonPorTexto(contenedor, 'Registrar adelanto libre')?.click())
    await act(async () => { await Promise.resolve() })
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(espias.registrarPago).toHaveBeenCalledWith(expect.objectContaining({ cuotaId: null }), { dividirSobrepago: false })
  })

  it('exige confirmación explícita para sobrepago y paga obligación recurrente', async () => {
    const { controlador, espias } = crearControladorMock()
    const { contenedor } = await montar({ rutaInicial: '/obligaciones/pagar/cuota/cuota-1', controlador })

    await act(async () => escribir(contenedor.querySelector('#pago-capital')!, '350000'))
    await act(async () => { await Promise.resolve() })
    expect(contenedor.textContent).toContain('El abono ($356.299) supera el saldo actual ($306.299)')

    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(espias.registrarPago).not.toHaveBeenCalled()

    await act(async () => botonPorTexto(contenedor, 'Dividir: abono + saldo a favor')?.click())
    expect(espias.registrarPago).toHaveBeenCalledWith(expect.objectContaining({ capital: 350_000, interes: 6_299 }), { dividirSobrepago: true })

    const obl = await montar({ rutaInicial: '/obligaciones/pagar/obligacion/obl-epm', controlador })
    await act(async () => obl.contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(espias.registrarPagoObligacion).toHaveBeenCalledWith(expect.objectContaining({ obligacionId: 'obl-epm', monto: 285_000 }))
  })

  it('muestra Nuevo pasivo con Sin tasa preseleccionado, conversión E.A.⇄M.V. y reglas de titular/ámbito', async () => {
    const { controlador, espias } = crearControladorMock()
    const { contenedor } = await montar({ rutaInicial: '/obligaciones/nuevo-pasivo', controlador })

    expect(segmento(contenedor, 'Modalidad de tasa', 'Sin tasa')?.getAttribute('aria-pressed')).toBe('true')
    expect(segmento(contenedor, 'Titular', 'Hogar')).toBeUndefined()
    // D8: la tarjeta nueva abre en modo libre y oculta Origen y Forma de pago.
    expect(contenedor.textContent).toContain('Deuda a la fecha')
    expect(contenedor.querySelector('#origen-plan')).toBeNull()
    await act(async () => contenedor.querySelector<HTMLInputElement>('#pago-libre-cada-mes')?.click())
    expect(contenedor.textContent).toContain('Saldo o monto actual')
    expect(contenedor.querySelector<HTMLButtonElement>('#origen-plan')?.textContent).toContain(
      'Deuda previa',
    )
    await act(async () => contenedor.querySelector<HTMLButtonElement>('#origen-plan')?.click())
    const opcionDesembolso = [...document.querySelectorAll<HTMLButtonElement>('[role="option"]')].find(
      (opcion) => opcion.textContent?.includes('Préstamo en efectivo'),
    )
    expect(opcionDesembolso?.disabled).toBe(true)
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    await act(async () => segmento(contenedor, 'Modalidad de tasa', '% E.A.')?.click())
    await act(async () => escribir(contenedor.querySelector('#valor-tasa')!, '28,32'))
    expect(contenedor.textContent).toContain('28,32 % E.A. ⇄ 2,0997 % M.V.')

    await act(async () => segmento(contenedor, 'Tipo de deuda', 'Deuda')?.click())
    await act(async () => segmento(contenedor, 'Titular', 'Hogar')?.click())
    await act(async () => segmento(contenedor, 'Ámbito', 'Personal')?.click())
    expect(segmento(contenedor, 'Titular', 'Hogar')).toBeUndefined()

    await act(async () => segmento(contenedor, 'Tipo de deuda', 'Crédito')?.click())
    await act(async () => botonPorTexto(contenedor, 'Bancolombia')?.click())
    expect((contenedor.querySelector('#entidad-credito') as HTMLInputElement).value).toBe('Bancolombia')

    await act(async () => segmento(contenedor, 'Tipo de deuda', 'Deuda')?.click())
    await act(async () => segmento(contenedor, 'Ámbito', 'Hogar')?.click())
    await act(async () => segmento(contenedor, 'Titular', 'Hogar')?.click())
    await act(async () => escribir(contenedor.querySelector('#nombre-tarjeta')!, 'Préstamo cocina'))
    await act(async () => escribir(contenedor.querySelector('#acreedor-deuda')!, 'Obras & Diseño'))
    await elegirSelector('origen-plan', 'Préstamo en efectivo')
    await act(async () => escribir(contenedor.querySelector('#saldo-inicial-cop')!, '8400000'))
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())

    expect(espias.crearPasivo).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'deuda', nombre: 'Préstamo cocina', ambito: 'hogar', titularMiembroId: null,
        tasa: { tipo: 'EA', porcentaje: 28.32 }, deuda: { acreedor: 'Obras & Diseño' },
        plan: expect.objectContaining({ origen: 'desembolso', capital: 8_400_000, calendario: null }),
      }),
    )
  })

  it('muestra pasivos sin calendario, evita duplicar botón con cuotas abiertas, permite eliminar y prepara abono desde $0', async () => {
    const agendaConPasivo: AgendaMes = {
      ...agendaBase('2026-11'),
      pasivos: [
        {
          pasivoId: 'pas-kiroi',
          nombre: 'Cuenta pendiente Kiroi',
          tipo: 'deuda',
          ambito: 'hogar',
          titular: { tipo: 'hogar' },
          saldoPendiente: 1_426_000,
          tieneSinCalendario: true,
          cuotasAbiertasMes: 0,
          abonos: [
            {
              id: 'abono-1',
              fecha: '2026-11-18',
              monto: 300_000,
              medioNombre: 'Nequi · Camila',
              registradoPor: 'Camila',
              nota: 'Abono quincena',
              tipo: 'abono',
            },
          ],
        },
        {
          pasivoId: 'pas-visa',
          nombre: 'Visa ••4521',
          tipo: 'tarjeta',
          ambito: 'hogar',
          titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
          saldoPendiente: 150_000,
          tieneSinCalendario: false,
          cuotasAbiertasMes: 2,
        },
      ],
    }
    const { controlador, espias } = crearControladorMock({
      cargarMes: vi.fn(async () => agendaConPasivo),
    })
    const { contenedor } = await montar({ rutaInicial: '/obligaciones', controlador })

    expect(contenedor.textContent).toContain('Deudas, tarjetas y créditos')
    expect(contenedor.textContent).toContain('Cuenta pendiente Kiroi')
    expect(contenedor.textContent).toContain('Deuda externa')
    expect(contenedor.textContent).toContain('Tarjeta de crédito')
    expect(contenedor.textContent).toContain('Abonos libres')
    expect(contenedor.textContent).toContain('$1.426.000')
    expect(contenedor.textContent).toContain('Abonos registrados (1)')
    expect(contenedor.textContent).toContain('Camila · Nequi · Camila')
    expect(contenedor.textContent).toContain('Abono quincena')
    expect(contenedor.textContent).toContain('$300.000')
    expect(contenedor.querySelector('a[href="/obligaciones/pagar/pasivo/pas-kiroi"]')).not.toBeNull()
    expect(contenedor.querySelector('a[href="/obligaciones/pagar/pasivo/pas-visa"]')).toBeNull()

    // Every deuda keeps its ⋮ on the title line, and the actions row only
    // renders when it actually has an action.
    const tarjetaVisa = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Visa ••4521',
    )!
    const menuVisa = tarjetaVisa.querySelector<HTMLButtonElement>(
      'button[aria-label="Acciones de Visa ••4521"]',
    )
    expect(menuVisa).not.toBeNull()
    expect(menuVisa!.parentElement!.parentElement!.querySelector('h3')?.textContent).toBe(
      'Visa ••4521',
    )
    expect(tarjetaVisa.querySelector('a')).toBeNull()

    const tarjetaKiroi = [...contenedor.querySelectorAll<HTMLElement>('li')].find(
      (li) => li.querySelector('h3')?.textContent === 'Cuenta pendiente Kiroi',
    )!
    const menuKiroi = tarjetaKiroi.querySelector<HTMLButtonElement>(
      'button[aria-label="Acciones de Cuenta pendiente Kiroi"]',
    )
    expect(menuKiroi).not.toBeNull()
    expect(menuKiroi!.parentElement!.parentElement!.querySelector('h3')?.textContent).toBe(
      'Cuenta pendiente Kiroi',
    )

    const botonAcciones = () =>
      contenedor.querySelector<HTMLButtonElement>(
        'button[aria-label="Acciones de Cuenta pendiente Kiroi"]',
      )
    await act(async () => {
      botonAcciones()?.click()
    })
    const menu = document.querySelector<HTMLElement>('[role="menu"]')
    expect(menu).not.toBeNull()
    await act(async () => botonPorTexto(menu!, 'Eliminar')?.click())

    let dialogo = document.querySelector<HTMLElement>('[role="alertdialog"]')
    expect(dialogo?.textContent).toContain('¿Eliminar «Cuenta pendiente Kiroi»?')
    await act(async () => botonPorTexto(dialogo!, 'Cancelar')?.click())
    expect(espias.eliminarPasivo).not.toHaveBeenCalled()
    expect(contenedor.textContent).toContain('Cuenta pendiente Kiroi')

    await act(async () => {
      botonAcciones()?.click()
    })
    await act(async () =>
      botonPorTexto(document.querySelector<HTMLElement>('[role="menu"]')!, 'Eliminar')?.click(),
    )
    dialogo = document.querySelector<HTMLElement>('[role="alertdialog"]')
    await act(async () => botonPorTexto(dialogo!, 'Eliminar')?.click())
    await act(async () => {
      await esperar(260)
    })
    expect(espias.eliminarPasivo).toHaveBeenCalledWith('pas-kiroi')

    const { contenedor: contAbono } = await montar({
      rutaInicial: '/obligaciones/pagar/pasivo/pas-kiroi',
      controlador,
    })
    expect(contAbono.textContent).toContain('Cuenta pendiente Kiroi')
    expect(contAbono.querySelector<HTMLInputElement>('#pago-capital')?.value).toBe('')
    await act(async () => botonPorTexto(contAbono, 'Pagar todo ($1.426.000)')?.click())
    expect(contAbono.querySelector<HTMLInputElement>('#pago-capital')?.value).toBe('$1.426.000')
  })

  it('preactiva Contar como gasto del mes en deudas sin compras y permite editar/eliminar abonos inline', async () => {
    const agendaConAbono: AgendaMes = {
      ...agendaBase('2026-11'),
      categorias: [
        { id: 'cat-otros', nombre: 'Otros' },
        { id: 'cat-hogar', nombre: 'Hogar' },
      ],
      pasivos: [
        {
          pasivoId: 'pas-ext',
          nombre: 'Deuda Sofía',
          tipo: 'deuda',
          ambito: 'hogar',
          titular: { tipo: 'hogar' },
          saldoPendiente: 500_000,
          tieneSinCalendario: true,
          tieneComprasRegistradas: false,
          cuotasAbiertasMes: 0,
          abonos: [
            {
              id: 'ab-edit-1',
              fecha: '2026-11-20',
              monto: 100_000,
              medioDePagoId: 'med-nequi',
              medioNombre: 'Nequi · Camila',
              registradoPor: 'Santiago',
              nota: 'Primera cuota',
              tipo: 'abono',
              incluirEnGastos: true,
              categoriaGastoId: 'cat-otros',
              categoriaGastoNombre: 'Otros',
            },
          ],
        },
      ],
    }

    const editarPago = vi.fn(async () => {})
    const eliminarPago = vi.fn(async () => {})
    const { controlador, espias } = crearControladorMock({
      cargarMes: vi.fn(async () => agendaConAbono),
      prepararPagoPasivo: vi.fn(async (pasivoId: string): Promise<BorradorPago> => ({
        pasivoId,
        cuotaId: null,
        medioId: 'med-nequi',
        fecha: '2026-11-27',
        capital: 0,
        interes: null,
        nota: '',
        incluirEnGastos: true,
        categoriaGastoId: 'cat-otros',
      })),
      editarPago,
      eliminarPago,
    })

    const { contenedor: contPagar } = await montar({
      rutaInicial: '/obligaciones/pagar/pasivo/pas-ext',
      controlador,
    })
    const chkGasto = contPagar.querySelector<HTMLInputElement>('#pago-incluir-en-gastos')
    expect(chkGasto?.checked).toBe(true)
    await act(async () => chkGasto?.click())
    expect(chkGasto?.checked).toBe(false)
    await act(async () => chkGasto?.click())
    expect(chkGasto?.checked).toBe(true)

    const capInput = contPagar.querySelector<HTMLInputElement>('#pago-capital')!
    await act(async () => escribir(capInput, '150000'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    await act(async () => contPagar.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(espias.registrarPago).toHaveBeenCalledWith(
      expect.objectContaining({
        incluirEnGastos: true,
        categoriaGastoId: 'cat-otros',
      }),
      { dividirSobrepago: false },
    )

    const { contenedor: contLista } = await montar({
      rutaInicial: '/obligaciones',
      controlador,
    })
    expect(contLista.textContent).toContain('En gastos · Otros')
    const btnEditar = contLista.querySelector<HTMLButtonElement>(
      'button[aria-label^="Editar abono de"]',
    )
    await act(async () => btnEditar?.click())

    const btnGuardarAbono = botonPorTexto(contLista, 'Guardar abono')
    expect(btnGuardarAbono).toBeDefined()
    await act(async () => btnGuardarAbono?.click())
    expect(editarPago).toHaveBeenCalledWith({
      pagoId: 'ab-edit-1',
      monto: 100_000,
      fecha: '2026-11-20',
      medioId: 'med-nequi',
      nota: 'Primera cuota',
      incluirEnGastos: true,
      categoriaGastoId: 'cat-otros',
    })

    await act(async () => btnEditar?.click())
    await act(async () => botonPorTexto(contLista, 'Eliminar abono')?.click())
    await act(async () => {
      const dialogo = document.querySelector<HTMLElement>('[role="alertdialog"]')
      botonPorTexto(dialogo!, 'Eliminar')?.click()
    })
    expect(eliminarPago).toHaveBeenCalledWith('ab-edit-1')
  })

  it('recarga medios secuencialmente tras cargarMes cuando se actualiza el catálogo', async () => {
    let versionCatalogo = 1
    let cargadoEnMemoria = 1
    const medioNuevo = {
      id: 'med-sofia-nuevo',
      nombre: 'Efectivo Sofía',
      duenoMiembroId: 'm-camila',
    }
    const { controlador } = crearControladorMock({
      cargarMes: vi.fn(async (periodo: string) => {
        cargadoEnMemoria = versionCatalogo
        return agendaBase(periodo)
      }),
      medios: vi.fn(async () =>
        cargadoEnMemoria >= 2 ? [...MEDIOS, medioNuevo] : MEDIOS,
      ),
    })

    const { contenedor } = await montar({
      rutaInicial: '/obligaciones/pagar/cuota/cuota-1',
      controlador,
    })

    expect(contenedor.querySelector('#cuenta-origen')).not.toBeNull()
    expect((await opcionesSelector('cuenta-origen')).some((t) => t.includes('Efectivo Sofía'))).toBe(false)

    versionCatalogo = 2
    await act(async () => {
      notificarCatalogoActualizado()
    })
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect((await opcionesSelector('cuenta-origen')).some((t) => t.includes('Efectivo Sofía'))).toBe(true)
  })
})

describe('Hero de obligaciones (S10.4)', () => {
  it('resume por pagar, el estado en una línea, la pista de 3 partes y el pie de 3 columnas', async () => {
    const { controlador } = crearControladorMock()
    const { contenedor } = await montar({ rutaInicial: '/obligaciones', controlador })

    expect(contenedor.querySelector('h1')?.textContent).toBe('Obligaciones')
    const filaTitulo = contenedor.querySelector('.hogar-titulo-grande')
    expect(filaTitulo?.querySelector('[aria-label="Cambiar mes calendario"]')).not.toBeNull()
    expect(filaTitulo?.textContent).toContain('Casa Santiago y Camila')

    const heroes = contenedor.querySelectorAll('.superficie-marca')
    expect(heroes).toHaveLength(1)
    const hero = heroes[0]!

    expect(hero.textContent).toContain('Por pagar en noviembre')
    expect(hero.querySelector('[data-monto-display]')?.textContent).toBe('$839.299')
    expect(hero.textContent).toContain('3 pendientes · 1 vencida')

    // Pista de 3 partes: 8px de alto, 3px de separación, un segmento por estado.
    const pista = hero.querySelector<HTMLElement>('[data-barra-segmentada]')!
    expect(pista.style.height).toBe('8px')
    expect(pista.style.gap).toBe('3px')
    expect(pista.querySelectorAll('[data-segmento]')).toHaveLength(3)

    // Leyenda en 3 columnas iguales con su punto y su monto.
    const leyenda = hero.querySelector<HTMLElement>('[data-leyenda-obligaciones]')!
    expect(leyenda.className).toContain('grid-cols-3')
    expect(leyenda.querySelectorAll('[data-punto-estado]')).toHaveLength(3)
    expect(leyenda.textContent).toContain('Pagado')
    expect(leyenda.textContent).toContain('$234.500')
    expect(leyenda.textContent).toContain('Pendiente')
    expect(leyenda.textContent).toContain('$789.299')
    expect(leyenda.textContent).toContain('Vencido')
    expect(leyenda.textContent).toContain('$50.000')

    // Pie con las palabras completas en 3 columnas.
    const pie = hero.querySelector<HTMLElement>('[data-pie-obligaciones]')!
    expect(pie.querySelectorAll('[data-celda-dato]')).toHaveLength(3)
    expect(pie.textContent).toContain('Costo financiero')
    expect(pie.textContent).toContain('$68.799')
  })

  it('cambia la misma superficie a Deuda abierta, sin selector de mes y con el saldo repartido', async () => {
    const base = agendaBase()
    const { controlador } = crearControladorMock({
      cargarMes: vi.fn(async () => ({
        ...base,
        pasivos: [
          {
            pasivoId: 'pas-kiroi', nombre: 'Cuenta pendiente Kiroi', tipo: 'deuda', ambito: 'hogar',
            titular: { tipo: 'hogar' }, saldoPendiente: 1_426_000, saldoEnCuotas: 0, saldoFueraCalendario: 1_426_000,
            tieneSinCalendario: true, cuotasAbiertasMes: 0,
          },
          {
            pasivoId: 'pas-visa', nombre: 'Visa ••4521', tipo: 'tarjeta', ambito: 'hogar',
            titular: { tipo: 'miembro', miembroId: 'm-santiago', nombre: 'Santiago' },
            saldoPendiente: 306_299, saldoEnCuotas: 306_299, saldoFueraCalendario: 0,
            tieneSinCalendario: false, cuotasAbiertasMes: 2,
          },
        ],
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar({ rutaInicial: '/obligaciones', controlador })
    const selectorMes = () => contenedor.querySelector('[aria-label="Cambiar mes calendario"]')
    const boton = (texto: string) =>
      [...contenedor.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find((b) => b.textContent === texto)!

    expect(boton('Noviembre').getAttribute('aria-pressed')).toBe('true')
    expect(selectorMes()).not.toBeNull()
    expect(contenedor.querySelector('[data-vista-deuda]')?.hasAttribute('inert')).toBe(true)
    // The hidden view takes no height: the card fits the active view, never the taller one.
    const colapsada = (selector: string) => {
      const clases = contenedor.querySelector<HTMLElement>(selector)!.className.split(/\s+/)
      return clases.includes('h-0') && clases.includes('overflow-hidden')
    }
    expect(colapsada('[data-vista-deuda]')).toBe(true)
    expect(colapsada('[data-vista-mes]')).toBe(false)

    await act(async () => boton('Deuda abierta').click())
    expect(colapsada('[data-vista-mes]')).toBe(true)
    expect(colapsada('[data-vista-deuda]')).toBe(false)

    // Una sola superficie de marca: cambia su contenido, no se pinta otra.
    expect(contenedor.querySelectorAll('.superficie-marca')).toHaveLength(1)
    expect(selectorMes()).toBeNull()
    expect(contenedor.querySelector('[data-vista-mes]')?.hasAttribute('inert')).toBe(true)
    const deuda = contenedor.querySelector<HTMLElement>('[data-vista-deuda]')!
    expect(deuda.hasAttribute('inert')).toBe(false)
    expect(deuda.textContent).toContain('Deuda abierta')
    expect(deuda.querySelector('[data-monto-display]')?.textContent).toBe('$1.732.299')
    expect(deuda.textContent).toContain('2 deudas abiertas · 1 sin cuotas')
    const leyenda = deuda.querySelector<HTMLElement>('[data-leyenda-deuda]')!
    expect(leyenda.textContent).toContain('Con cuotas')
    expect(leyenda.textContent).toContain('$306.299')
    expect(leyenda.textContent).toContain('Sin cuotas')
    expect(leyenda.textContent).toContain('$1.426.000')
    expect(deuda.textContent).not.toContain('por eso no cambia con el mes')
    // Solo la lista de deudas: las secciones del mes se ocultan con el selector de mes.
    expect(contenedor.textContent).toContain('Deudas, tarjetas y créditos')
    expect(contenedor.querySelector('#pagadas-heading')).toBeNull()
    expect(contenedor.querySelector('#pendientes-heading')).toBeNull()

    await act(async () => boton('Noviembre').click())
    expect(selectorMes()).not.toBeNull()
    expect(contenedor.querySelector('#pagadas-heading')).not.toBeNull()
  })

  it('anuncia el estado al día cuando no hay nada abierto', async () => {
    const base = agendaBase()
    const { controlador } = crearControladorMock({
      cargarMes: vi.fn(async () => ({
        ...base,
        vencidas: [],
        pendientes: [],
      })) as unknown as ControladorObligaciones['cargarMes'],
    })
    const { contenedor } = await montar({ rutaInicial: '/obligaciones', controlador })
    const hero = contenedor.querySelector('.superficie-marca')!
    expect(hero.textContent).toContain('Por pagar en noviembre')
    expect(hero.textContent).toContain('Sin pagos abiertos')
  })
})
