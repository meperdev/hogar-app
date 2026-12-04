import { describe, expect, it, vi } from 'vitest'
import { centavosUsd } from '../domain/dolares'
import type { LoteObligaciones } from '../domain/loteObligaciones'
import type { LoteBalance } from '../domain/loteBalance'
import { mensajeRechazo } from './controladorObligaciones'
import {
  crearControladorObligaciones,
  type DatosObligaciones,
  type ObligacionesPort,
  type ResultadoEnvio,
} from './controladorObligaciones'
import { crearControladorGastos, type DatosGastos, type GastosPort } from './controladorGastos'
import { crearControladorBalance, type BalancePort, type DatosBalance } from './controladorBalance'

const ALCANCE = { hogarId: 'hogar', miembroId: 'camila' }
const HOY = '2026-12-15T15:00:00Z'

function datosObligaciones(): DatosObligaciones {
  return {
    miembros: [{ id: 'santiago', nombre: 'Santiago' }, { id: 'camila', nombre: 'Camila' }],
    categorias: [{ id: 'cat-hogar', nombre: 'Hogar' }],
    medios: [
      { id: 'nequi-camila', nombre: 'Nequi · Camila', owner_miembro_id: 'camila' },
      { id: 'cuenta-comun', nombre: 'Cuenta común · Hogar', owner_miembro_id: null },
    ],
    pasivos: [
      {
        id: 'visa', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: 'santiago',
        ultimos_4: '4521', dia_pago: 20, pago_libre_desde: '2026-01-01', dolares: true,
      },
      {
        id: 'visa-personal', tipo: 'tarjeta', nombre: 'Visa personal', ambito: 'personal',
        owner_miembro_id: 'camila', ultimos_4: '9900', dia_pago: 20,
        pago_libre_desde: '2026-01-01', dolares: true,
      },
    ],
    planes: [
      { id: 'plan', pasivo_id: 'visa', compra_id: null, fecha_inicio: '2026-11-01', capital: 100_000, sistema: 'sin_calendario', n_cuotas: null },
    ],
    cuotas: [],
    costos: [],
    pagos: [
      { id: 'pago-cop', pasivo_id: 'visa', tipo: 'abono', cuota_id: null, monto: 100_000, fecha: '2026-12-02', medio_de_pago_id: 'nequi-camila', registrado_por: 'camila', periodo_cubierto: '2026-12' },
    ],
    obligaciones: [],
    compras: [
      { id: 'compra-usd', fecha: '2026-12-05', monto_total: 1_400_000, ambito: 'hogar', miembro_id: 'santiago', descripcion: 'Compra en dólares', obligacion_id: null, periodo: null },
    ],
    movimientosDivisa: [
      { id: 'div-compra', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-05', centavos: centavosUsd(35_000), monto_cop: 1_400_000, compra_id: 'compra-usd', registrado_por: 'santiago' },
      { id: 'div-pago', pasivo_id: 'visa', tipo: 'pago', fecha: '2026-12-10', centavos: centavosUsd(10_000), monto_cop: 400_000, medio_de_pago_id: 'nequi-camila', periodo_cubierto: '2026-12', registrado_por: 'camila' },
      { id: 'div-personal', pasivo_id: 'visa-personal', tipo: 'saldo', fecha: '2026-12-01', centavos: centavosUsd(20_000), monto_cop: null, registrado_por: 'camila' },
    ],
  }
}

class PuertoObligaciones implements ObligacionesPort {
  enviados: LoteObligaciones[] = []
  preferencias = new Map<string, string>()
  constructor(public datos: DatosObligaciones) {}
  async cargar() {
    return structuredClone(this.datos)
  }
  async enviar(lote: LoteObligaciones): Promise<ResultadoEnvio> {
    this.enviados.push(lote)
    return { estado: 'aplicado' }
  }
  async eliminarPasivo() {
    return { accion: 'eliminado' as const }
  }
  async leerPreferencia(clave: string) {
    return this.preferencias.get(clave) ?? null
  }
  async guardarPreferencia(clave: string, valor: string) {
    this.preferencias.set(clave, valor)
  }
}

function obligaciones(datos = datosObligaciones()) {
  const port = new PuertoObligaciones(datos)
  let n = 0
  const controlador = crearControladorObligaciones({
    port,
    alcance: ALCANCE,
    ahora: () => new Date(HOY),
    nuevoId: () => `id-${++n}`,
  })
  return { port, controlador }
}

describe('agenda con una tarjeta en dólares (S3, S5, E10)', () => {
  it('la compra en dólares cuenta una vez en COP y el pago en dólares una vez en Pagado', async () => {
    const { controlador } = obligaciones()
    const agenda = await controlador.cargarMes('2026-12')
    expect(agenda.resumen.consumoReal).toBe(1_400_000)
    expect(agenda.totalPagadoMes).toBe(500_000)
    // El pago ya está representado por el ítem de la tarjeta del mes (C11).
    const abonos = agenda.pagadas.filter(
      (item): item is Extract<typeof item, { tipo: 'abono' }> => item.tipo === 'abono',
    )
    expect(abonos).toHaveLength(0)
  })

  it('la tarjeta muestra la deuda en dólares aparte y el mes pagado con sus dos partes', async () => {
    const { controlador } = obligaciones()
    const agenda = await controlador.cargarMes('2026-12')
    expect(agenda.totalDeudaDolares).toBe(25_000)
    const visa = agenda.pasivos?.find((pasivo) => pasivo.pasivoId === 'visa')
    expect(visa?.dolares?.saldoCentavos).toBe(25_000)
    expect(visa?.dolares?.movimientos.map((movimiento) => movimiento.tipo)).toEqual([
      'compra',
      'pago',
    ])
    expect(visa?.dolares?.movimientos[1]).toMatchObject({
      seq: expect.any(Number),
      medioDePagoId: 'nequi-camila',
      incluirEnGastos: false,
      categoriaGastoId: null,
    })
    const tarjeta = agenda.pagadas.find(
      (item): item is Extract<typeof item, { tipo: 'tarjeta' }> => item.tipo === 'tarjeta',
    )
    expect(tarjeta).toMatchObject({ estado: 'pagada', montoPagado: 500_000, falta: null })
    expect(tarjeta?.pagosDolares.map((pago) => pago.id)).toEqual(['div-pago'])
  })

  it('un pago en dólares que cubre otro mes cierra ese mes y no el de su fecha', async () => {
    const datos = datosObligaciones()
    datos.movimientosDivisa = datos.movimientosDivisa?.map((movimiento) =>
      movimiento.id === 'div-pago' ? { ...movimiento, periodo_cubierto: '2026-11' } : movimiento,
    )
    const { controlador } = obligaciones(datos)
    const noviembre = await controlador.cargarMes('2026-11')
    const tarjetaNov = noviembre.vencidas
      .concat(noviembre.pendientes, noviembre.pagadas)
      .find(
        (item): item is Extract<typeof item, { tipo: 'tarjeta' }> => item.tipo === 'tarjeta',
      )
    expect(tarjetaNov?.montoPagado).toBe(400_000)
    expect(tarjetaNov?.falta).toBe('pesos')
    const diciembre = await controlador.cargarMes('2026-12')
    // El dinero cuenta por su fecha; solo el mes cubierto queda pagado.
    expect(diciembre.totalPagadoMes).toBe(500_000)
    const tarjetaDic = diciembre.pendientes.concat(diciembre.vencidas).find(
      (item): item is Extract<typeof item, { tipo: 'tarjeta' }> => item.tipo === 'tarjeta',
    )
    expect(tarjetaDic?.montoPagado).toBe(100_000)
    expect(tarjetaDic?.falta).toBe('dolares')
    const abonoDic = diciembre.pagadas.find(
      (item): item is Extract<typeof item, { tipo: 'abono' }> => item.tipo === 'abono',
    )
    expect(abonoDic).toMatchObject({ pagoId: 'div-pago', monto: 400_000, centavosUsd: 10_000 })
  })

  it('el ámbito personal deja fuera la deuda en dólares salvo que se incluyan personales', async () => {
    const { controlador, port } = obligaciones()
    const propio = await controlador.cargarMes('2026-12')
    expect(propio.totalDeudaDolares).toBe(25_000)
    await controlador.guardarIncluirPersonales(true)
    expect(port.preferencias.get('incluir_personales:camila')).toBe('true')
    const conPersonales = await controlador.cargarMes('2026-12')
    expect(conPersonales.totalDeudaDolares).toBe(45_000)
  })

  it('una tarjeta sin dólares produce la misma agenda que antes', async () => {
    const sinSoporte = datosObligaciones()
    sinSoporte.pasivos = sinSoporte.pasivos.map((pasivo) => ({ ...pasivo, dolares: false }))
    sinSoporte.movimientosDivisa = []
    const sinLaClave = structuredClone(sinSoporte)
    sinLaClave.pasivos = sinLaClave.pasivos.map(({ dolares: _dolares, ...pasivo }) => pasivo)
    delete sinLaClave.movimientosDivisa
    const a = await obligaciones(sinSoporte).controlador.cargarMes('2026-12')
    const b = await obligaciones(sinLaClave).controlador.cargarMes('2026-12')
    // Explícitamente apagados: el panel se oculta con `null` (P5).
    expect(a.pasivos?.[0]?.dolares).toBeNull()
    expect(b.pasivos?.[0]).not.toHaveProperty('dolares')
    expect(a.resumen).toEqual(b.resumen)
    expect(a.totalPagadoMes).toEqual(b.totalPagadoMes)
    expect(a.totalDeudaDolares).toBeUndefined()
    expect(b.totalDeudaDolares).toBeUndefined()
  })
})

describe('P5: dólares apagados', () => {
  function apagada(movimientos: NonNullable<DatosObligaciones['movimientosDivisa']>) {
    const datos = datosObligaciones()
    datos.pasivos = datos.pasivos.map((pasivo) => ({ ...pasivo, dolares: false }))
    datos.movimientosDivisa = movimientos
    return datos
  }

  it('oculta el panel con saldo cero pero conservaPagado y el mes pagado', async () => {
    const datos = apagada([
      { id: 'div-compra', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-05', centavos: centavosUsd(10_000), monto_cop: 400_000, compra_id: 'compra-usd', registrado_por: 'santiago' },
      { id: 'div-pago', pasivo_id: 'visa', tipo: 'pago', fecha: '2026-12-10', centavos: centavosUsd(10_000), monto_cop: 400_000, medio_de_pago_id: 'nequi-camila', periodo_cubierto: '2026-12', registrado_por: 'camila' },
    ])
    const { controlador } = obligaciones(datos)
    const agenda = await controlador.cargarMes('2026-12')
    expect(agenda.pasivos?.[0]?.dolares).toBeNull()
    expect(agenda.totalDeudaDolares).toBeUndefined()
    expect(agenda.totalPagadoMes).toBe(500_000)
    const tarjeta = agenda.pagadas.find(
      (item): item is Extract<typeof item, { tipo: 'tarjeta' }> => item.tipo === 'tarjeta',
    )
    expect(tarjeta).toMatchObject({ estado: 'pagada', montoPagado: 500_000, falta: null })
  })

  it('muestra una deuda en dólares que quedó abierta aunque estén apagados', async () => {
    const datos = apagada([
      { id: 'div-compra', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-05', centavos: centavosUsd(35_000), monto_cop: 1_400_000, compra_id: 'compra-usd', registrado_por: 'santiago' },
    ])
    const { controlador } = obligaciones(datos)
    const agenda = await controlador.cargarMes('2026-12')
    expect(agenda.totalDeudaDolares).toBe(35_000)
    expect(agenda.pasivos?.[0]?.dolares?.saldoCentavos).toBe(35_000)
    const tarjeta = agenda.pendientes.concat(agenda.vencidas, agenda.pagadas).find(
      (item): item is Extract<typeof item, { tipo: 'tarjeta' }> => item.tipo === 'tarjeta',
    )
    expect(tarjeta?.falta).not.toBe('dolares')
  })
})

describe('N4: crear una tarjeta con dólares en una base sin la columna', () => {
  it('falla con el mensaje de función no disponible y no envía el lote', async () => {
    const datos = datosObligaciones()
    datos.capacidades = { dolares: false }
    const { controlador, port } = obligaciones(datos)
    await expect(
      controlador.crearPasivo({
        tipo: 'tarjeta',
        nombre: 'Visa nueva',
        ambito: 'hogar',
        titularMiembroId: 'santiago',
        tasa: null,
        tarjeta: { diaCorte: 5, diaPago: 10, ultimos4: null, cupo: null, dolares: { centavos: centavosUsd(0), fecha: '2026-12-01' } },
        credito: null,
        deuda: null,
        plan: null,
      }),
    ).rejects.toThrow('Esta función aún no está disponible. Intenta más tarde.')
    expect(port.enviados).toHaveLength(0)
  })
})

describe('evaluar y registrar pagos con dólares (S7, E3)', () => {
  const borrador = {
    pasivoId: 'visa', cuotaId: null, medioId: 'nequi-camila', fecha: '2026-12-06',
    capital: 0, interes: null, nota: '',
  }

  it('las dos mitades del tope en dólares dependen de la fecha', async () => {
    const { controlador } = obligaciones()
    const antes = await controlador.evaluarPago({
      ...borrador, fecha: '2026-12-04', dolares: { centavos: centavosUsd(5_000), montoCop: 20_000 },
    })
    expect(antes).toMatchObject({ estado: 'actualizar_saldo', moneda: 'USD', tope: 0 })
    const porActual = await controlador.evaluarPago({
      ...borrador, dolares: { centavos: centavosUsd(30_000), montoCop: 120_000 },
    })
    expect(porActual).toMatchObject({ estado: 'actualizar_saldo', moneda: 'USD', tope: 25_000 })
    const despues = await controlador.evaluarPago({
      ...borrador, dolares: { centavos: centavosUsd(20_000), montoCop: 80_000 },
    })
    expect(despues).toMatchObject({ estado: 'valido', montoTotalCop: 80_000 })
  })

  it('un pago solo en dólares se registra con un único movimiento y sin fila de pesos', async () => {
    const { controlador, port } = obligaciones()
    const resultado = await controlador.registrarPago(
      { ...borrador, dolares: { centavos: centavosUsd(5_000), montoCop: 20_000 } },
      { dividirSobrepago: false },
    )
    expect(resultado.resumen).toContain('US$50,00')
    expect(port.enviados).toHaveLength(1)
    const lote = port.enviados[0]!
    expect(lote.filas.pago_de_deuda).toBeUndefined()
    expect(lote.filas.movimiento_divisa).toHaveLength(1)
  })

  it('el tope en dólares es el menor entre la fecha del pago y el saldo actual', async () => {
    const datos = datosObligaciones()
    datos.pagos = []
    datos.movimientosDivisa = [
      { id: 'div-compra', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-01', centavos: centavosUsd(100_000), monto_cop: 400_000, compra_id: 'compra-usd', registrado_por: 'santiago' },
      { id: 'div-posterior', pasivo_id: 'visa', tipo: 'pago', fecha: '2026-12-20', centavos: centavosUsd(40_000), monto_cop: 160_000, medio_de_pago_id: 'nequi-camila', registrado_por: 'camila' },
    ]
    const { controlador } = obligaciones(datos)
    const porFecha = await controlador.evaluarPago({
      ...borrador, fecha: '2026-12-05', dolares: { centavos: centavosUsd(90_000), montoCop: 360_000 },
    })
    expect(porFecha).toMatchObject({ estado: 'actualizar_saldo', moneda: 'USD', tope: 60_000 })
    const porActual = await controlador.evaluarPago({
      ...borrador, fecha: '2026-12-05', dolares: { centavos: centavosUsd(70_000), montoCop: 280_000 },
    })
    expect(porActual).toMatchObject({ estado: 'actualizar_saldo', moneda: 'USD', tope: 60_000 })
    const valido = await controlador.evaluarPago({
      ...borrador, fecha: '2026-12-05', dolares: { centavos: centavosUsd(50_000), montoCop: 200_000 },
    })
    expect(valido).toMatchObject({
      estado: 'valido',
      montoTotalCop: 200_000,
      saldoAntes: 100_000,
      saldoDespues: 100_000,
      saldoDolaresAntes: 60_000,
      saldoDolaresDespues: 10_000,
    })
  })

  it('las dos partes viajan en un solo lote atómico', async () => {
    const datos = datosObligaciones()
    datos.pagos = []
    const { controlador, port } = obligaciones(datos)
    await controlador.registrarPago(
      { ...borrador, capital: 50_000, dolares: { centavos: centavosUsd(5_000), montoCop: 20_000 } },
      { dividirSobrepago: false },
    )
    const lote = port.enviados[0]!
    expect(lote.filas.pago_de_deuda).toHaveLength(1)
    expect(lote.filas.movimiento_divisa).toHaveLength(1)
  })

  it('un pago solo en dólares deja el saldo en pesos intacto y reporta el de dólares', async () => {
    const datos = datosObligaciones()
    datos.pagos = []
    datos.movimientosDivisa = datos.movimientosDivisa?.filter(
      (movimiento) => movimiento.id !== 'div-pago',
    )
    const { controlador } = obligaciones(datos)
    const evaluacion = await controlador.evaluarPago({
      ...borrador,
      capital: 0,
      dolares: { centavos: centavosUsd(5_000), montoCop: 20_000 },
    })
    expect(evaluacion).toMatchObject({
      estado: 'valido',
      monto: 20_000,
      montoTotalCop: 20_000,
      saldoAntes: 100_000,
      saldoDespues: 100_000,
      saldoDolaresAntes: 35_000,
      saldoDolaresDespues: 30_000,
    })
  })

  it('un pago retroactivo que rompería un saldo posterior pide actualizar con el tope que cabe', async () => {
    const datos = datosObligaciones()
    datos.pagos = []
    datos.movimientosDivisa = [
      { id: 'c1', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-01', centavos: centavosUsd(100_000), monto_cop: 400_000, compra_id: 'compra-usd', registrado_por: 'santiago' },
      { id: 'p1', pasivo_id: 'visa', tipo: 'pago', fecha: '2026-12-08', centavos: centavosUsd(80_000), monto_cop: 320_000, medio_de_pago_id: 'nequi-camila', registrado_por: 'camila' },
      { id: 'c2', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-12', centavos: centavosUsd(50_000), monto_cop: 200_000, compra_id: 'compra-usd', registrado_por: 'santiago' },
    ]
    const { controlador } = obligaciones(datos)
    const evaluacion = await controlador.evaluarPago({
      ...borrador,
      fecha: '2026-12-05',
      dolares: { centavos: centavosUsd(60_000), montoCop: 240_000 },
    })
    expect(evaluacion).toMatchObject({
      estado: 'actualizar_saldo',
      moneda: 'USD',
      tope: 20_000,
      excedente: 40_000,
    })
  })

  it('el rechazo del servidor por fecha usa el mensaje del libro de dólares', () => {
    expect(
      mensajeRechazo({ motivo: 'invalido', detalle: 'el pago supera la deuda en dólares de su fecha' }),
    ).toBe('El pago en dólares supera la deuda en dólares a esa fecha.')
  })

  it('un pago mixto reporta el total en COP y el saldo en dólares que queda', async () => {
    const datos = datosObligaciones()
    datos.pagos = []
    datos.movimientosDivisa = datos.movimientosDivisa?.filter(
      (movimiento) => movimiento.id !== 'div-pago',
    )
    const { controlador } = obligaciones(datos)
    const evaluacion = await controlador.evaluarPago({
      ...borrador,
      capital: 50_000,
      dolares: { centavos: centavosUsd(5_000), montoCop: 20_000 },
    })
    expect(evaluacion).toMatchObject({
      estado: 'valido',
      montoTotalCop: 70_000,
      saldoDolaresAntes: 35_000,
      saldoDolaresDespues: 30_000,
    })
  })
})

function datosGastos(incluir: boolean): DatosGastos {
  return {
    compras: [
      {
        id: 'compra-usd', fecha: '2026-12-05', descripcion: 'Compra en dólares', monto_total: 1_400_000,
        categoria_id: 'cat-hogar', ambito: 'hogar', miembro_id: 'santiago', pago_tipo: 'financiado',
        medio_de_pago_id: null, financiada_por_pasivo_id: 'visa', obligacion_id: null,
        registrado_por: 'camila', origen: 'manual',
      },
    ],
    categorias: [{ id: 'cat-hogar', nombre: 'Hogar', icono: null, orden: 1, activa: true }],
    medios: [],
    pasivos: [{ id: 'visa', nombre: 'Visa', tipo: 'tarjeta', ambito: 'hogar', owner_miembro_id: 'santiago' }],
    planes: [],
    pagosDeuda: [],
    miembros: [{ id: 'santiago', nombre: 'Santiago' }, { id: 'camila', nombre: 'Camila' }],
    movimientosDivisa: [
      { id: 'div-compra', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-05', centavos: centavosUsd(35_000), monto_cop: 1_400_000, compra_id: 'compra-usd', registrado_por: 'santiago' },
      { id: 'div-pago', pasivo_id: 'visa', tipo: 'pago', fecha: '2026-12-10', centavos: centavosUsd(10_000), monto_cop: 400_000, medio_de_pago_id: null, registrado_por: 'camila', incluir_en_gastos: incluir, categoria_gasto_id: incluir ? 'cat-hogar' : null },
    ],
  }
}

function gastos(incluir = false) {
  const port: GastosPort = {
    async cargar() {
      return { datos: datosGastos(incluir), sinConexion: false }
    },
    async editarCompra() {},
    async anularCompra() {},
    async leerPreferencia() {
      return null
    },
    async guardarPreferencia() {},
  }
  return crearControladorGastos({ port, alcance: ALCANCE })
}

describe('Gastos con dólares (S4, S5, E11)', () => {
  it('la compra en dólares aparece una vez con su valor en COP y sus centavos', async () => {
    const vista = await gastos().cargarMes('2026-12', 'hogar')
    expect(vista.total).toBe(1_400_000)
    const compra = vista.movimientos.filter((movimiento) => movimiento.id === 'compra-usd')
    expect(compra).toHaveLength(1)
    expect(compra[0]).toMatchObject({ montoTotal: 1_400_000, centavosUsd: 35_000 })
  })

  it('la compra en dólares muestra la tarjeta y su titular, no el medio genérico', async () => {
    const vista = await gastos().cargarMes('2026-12', 'hogar')
    const compra = vista.movimientos.find((movimiento) => movimiento.id === 'compra-usd')
    expect(compra).toMatchObject({
      medioNombre: 'Visa',
      medioTipo: 'tarjeta',
      pagadoPorNombre: 'Camila',
    })
  })

  it('el pago en dólares se lista como abono con su valor en COP y sin sumar dos veces', async () => {
    const vista = await gastos().cargarMes('2026-12', 'hogar')
    expect(vista.total).toBe(1_400_000)
    expect(vista.abonosDeuda).toHaveLength(1)
    expect(vista.abonosDeuda?.[0]).toMatchObject({ monto: 400_000, centavosUsd: 10_000 })
  })

  it('con "Contar como gasto del mes" el pago en dólares entra una sola vez', async () => {
    const vista = await gastos(true).cargarMes('2026-12', 'hogar')
    expect(vista.total).toBe(1_800_000)
    expect(vista.movimientos.filter((movimiento) => movimiento.id === 'div-pago')).toHaveLength(1)
    expect(vista.abonosDeuda).toHaveLength(0)
  })
})

describe('P3: Gastos no edita pagos en dólares', () => {
  function gastosConEspias() {
    const editarAbono = vi.fn(async () => {})
    const eliminarAbono = vi.fn(async () => {})
    const port: GastosPort = {
      async cargar() {
        return { datos: datosGastos(false), sinConexion: false }
      },
      async editarCompra() {},
      async anularCompra() {},
      editarAbono,
      eliminarAbono,
      async leerPreferencia() {
        return null
      },
      async guardarPreferencia() {},
    }
    return { controlador: crearControladorGastos({ port, alcance: ALCANCE }), editarAbono, eliminarAbono }
  }

  it('editarAbono rechaza un pago en dólares y no llama a la RPC de pesos', async () => {
    const { controlador, editarAbono } = gastosConEspias()
    await controlador.cargarMes('2026-12', 'hogar')
    await expect(
      controlador.editarAbono!({
        pagoId: 'div-pago',
        monto: 1,
        fecha: '2026-12-10',
        medioId: 'x',
        nota: '',
        incluirEnGastos: false,
        categoriaGastoId: null,
      }),
    ).rejects.toThrow('Edita este pago en Obligaciones.')
    expect(editarAbono).not.toHaveBeenCalled()
  })

  it('eliminarAbono rechaza un pago en dólares y no llama a la RPC de pesos', async () => {
    const { controlador, eliminarAbono } = gastosConEspias()
    await controlador.cargarMes('2026-12', 'hogar')
    await expect(controlador.eliminarAbono!('div-pago')).rejects.toThrow(
      'Edita este pago en Obligaciones.',
    )
    expect(eliminarAbono).not.toHaveBeenCalled()
  })
})

describe('SE1: el pagador de una compra con tarjeta es quien la registró', () => {
  function datosPayer(): DatosGastos {
    return {
      compras: [
        { id: 'cuotas', fecha: '2026-12-02', descripcion: 'Cuotas', monto_total: 300_000, categoria_id: 'cat-hogar', ambito: 'hogar', miembro_id: null, pago_tipo: 'financiado', medio_de_pago_id: null, financiada_por_pasivo_id: null, obligacion_id: null, registrado_por: 'camila', origen: 'manual' },
        { id: 'libre', fecha: '2026-12-03', descripcion: 'Libre', monto_total: 200_000, categoria_id: 'cat-hogar', ambito: 'hogar', miembro_id: null, pago_tipo: 'financiado', medio_de_pago_id: null, financiada_por_pasivo_id: null, obligacion_id: null, registrado_por: 'camila', origen: 'manual' },
        { id: 'prestamo', fecha: '2026-12-04', descripcion: 'Préstamo', monto_total: 100_000, categoria_id: 'cat-hogar', ambito: 'hogar', miembro_id: null, pago_tipo: 'contado', medio_de_pago_id: null, financiada_por_pasivo_id: 'deuda-hogar', obligacion_id: null, registrado_por: 'camila', origen: 'manual' },
        { id: 'usd', fecha: '2026-12-05', descripcion: 'USD', monto_total: 1_400_000, categoria_id: 'cat-hogar', ambito: 'hogar', miembro_id: null, pago_tipo: 'financiado', medio_de_pago_id: null, financiada_por_pasivo_id: null, obligacion_id: null, registrado_por: 'camila', origen: 'manual' },
      ],
      categorias: [{ id: 'cat-hogar', nombre: 'Hogar', icono: null, orden: 1, activa: true }],
      medios: [],
      pasivos: [
        { id: 'visa', nombre: 'Visa', tipo: 'tarjeta', ambito: 'hogar', owner_miembro_id: 'santiago' },
        { id: 'libre', nombre: 'Libre', tipo: 'tarjeta', ambito: 'hogar', owner_miembro_id: 'santiago' },
        { id: 'deuda-hogar', nombre: 'Deuda hogar', tipo: 'deuda', ambito: 'hogar', owner_miembro_id: null },
      ],
      planes: [
        { compra_id: 'cuotas', pasivo_id: 'visa', n_cuotas: 3 },
        { compra_id: 'libre', pasivo_id: 'libre', n_cuotas: null },
      ],
      pagosDeuda: [],
      miembros: [{ id: 'santiago', nombre: 'Santiago' }, { id: 'camila', nombre: 'Camila' }],
      movimientosDivisa: [
        { id: 'mov-usd', pasivo_id: 'visa', tipo: 'compra', fecha: '2026-12-05', centavos: centavosUsd(35_000), monto_cop: 1_400_000, compra_id: 'usd', registrado_por: 'camila' },
      ],
    }
  }
  function gastosPayer() {
    const port: GastosPort = {
      async cargar() { return { datos: datosPayer(), sinConexion: false } },
      async editarCompra() {}, async anularCompra() {},
      async leerPreferencia() { return null }, async guardarPreferencia() {},
    }
    return crearControladorGastos({ port, alcance: ALCANCE })
  }
  it('peso (cuotas, libre y préstamo) y dólares dan el mismo pagador: quien registró', async () => {
    const vista = await gastosPayer().cargarMes('2026-12', 'hogar')
    for (const id of ['cuotas', 'libre', 'prestamo', 'usd']) {
      expect(vista.movimientos.find((m) => m.id === id)?.pagadoPorNombre).toBe('Camila')
    }
    expect(vista.movimientos.find((m) => m.id === 'usd')).toMatchObject({ medioNombre: 'Visa', medioTipo: 'tarjeta' })
  })
})

function datosBalance(medioPago: string): DatosBalance {
  return {
    hogar: { id: 'hogar', nombre: 'Casa', mostrar_pct_ingreso: false, seq: 1 },
    miembros: [{ id: 'santiago', nombre: 'Santiago', activo: true }, { id: 'camila', nombre: 'Camila', activo: true }],
    medios: [
      { id: 'nequi-camila', nombre: 'Nequi', tipo: 'efectivo', owner_tipo: 'miembro', owner_miembro_id: 'camila', activo: true },
      { id: 'cuenta-comun', nombre: 'Cuenta común', tipo: 'cuenta', owner_tipo: 'hogar', owner_miembro_id: null, activo: true },
    ],
    compras: [],
    pasivos: [
      { id: 'visa', ambito: 'hogar', owner_miembro_id: 'santiago' },
      { id: 'visa-personal', ambito: 'personal', owner_miembro_id: 'camila' },
    ],
    planes: [],
    costos: [],
    pagos: [],
    aportes: [],
    ingresos: [],
    recepciones: [],
    movimientosDivisa: [
      { id: 'div-pago', pasivo_id: 'visa', tipo: 'pago', fecha: '2026-12-10', centavos: centavosUsd(10_000), monto_cop: 400_000, medio_de_pago_id: medioPago },
      { id: 'div-personal', pasivo_id: 'visa-personal', tipo: 'pago', fecha: '2026-12-11', centavos: centavosUsd(10_000), monto_cop: 900_000, medio_de_pago_id: 'nequi-camila' },
    ],
  }
}

function balance(medioPago = 'nequi-camila') {
  const port: BalancePort = {
    async cargar() {
      return datosBalance(medioPago)
    },
    async enviar(_lote: LoteBalance) {
      return { estado: 'aplicado' as const }
    },
    async leerPreferencia() {
      return null
    },
    async guardarPreferencia() {},
    async estadoLocal() {
      return { pendientesOutbox: 0, ultimaCopiaLocal: null, ultimoMedioNombre: null, historial: [] }
    },
    async exportarAlcances() {
      return {
        hogar: { alcance: 'hogar' as const, fecha: '2026-12-15', tablas: {} },
        personal: { alcance: 'personal' as const, fecha: '2026-12-15', tablas: {} },
      }
    },
  }
  let n = 0
  return crearControladorBalance({ port, alcance: ALCANCE, ahora: () => new Date(HOY), nuevoId: () => `b-${++n}` })
}

describe('Balance con dólares (S5, E11)', () => {
  it('el pago en dólares del hogar suma su COP a los aportes del dueño del medio', async () => {
    const vista = await balance().cargarMes('2026-12')
    const camila = vista.miembros.find((miembro) => miembro.miembroId === 'camila')
    expect(camila?.aporte).toBe(400_000)
    expect(camila?.desglose.pagosDeuda).toBe(400_000)
    expect(vista.salidasFondoComun).toBe(0)
  })

  it('si el medio es del fondo común, el pago en dólares sale del fondo común', async () => {
    const vista = await balance('cuenta-comun').cargarMes('2026-12')
    expect(vista.totalAportes).toBe(0)
    expect(vista.salidasFondoComun).toBe(400_000)
  })

  it('un pago en dólares de un pasivo personal no entra al balance del hogar', async () => {
    const vista = await balance().cargarMes('2026-12')
    expect(vista.totalAportes).toBe(400_000)
  })
})
