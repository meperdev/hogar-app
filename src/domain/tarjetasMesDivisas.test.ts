import { describe, expect, it } from 'vitest'
import { centavosUsd, type MovimientoDivisa } from './dolares'
import {
  itemTarjetaMes,
  pagosDelMes,
  type LibroMes,
  type PagoDivisaMes,
} from './tarjetasMes'

function tarjetaConDolares(extra: {
  movimientos?: MovimientoDivisa[]
  pagosDolares?: PagoDivisaMes[]
  habilitado?: boolean
}): LibroMes {
  return {
    pasivoId: 'visa',
    tipo: 'tarjeta',
    ambito: 'hogar',
    ownerMiembroId: null,
    diaPago: 20,
    pagoLibreDesde: '2026-01-01',
    libro: {
      planes: [
        { id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'sin_calendario' },
      ],
      cuotas: [],
      costos: [],
      pagos: [],
    },
    dolares: {
      habilitado: extra.habilitado ?? true,
      movimientos: extra.movimientos ?? [
        { id: 'c1', tipo: 'compra', fecha: '2026-11-15', centavos: centavosUsd(35_000) },
      ],
      pagos: extra.pagosDolares ?? [],
    },
  }
}

const opciones = {
  periodo: '2026-12',
  actorId: 'santiago',
  incluirPersonales: false,
  hoy: '2026-12-03',
}

describe('tarjeta con deuda en dólares (E9, E10, S5)', () => {
  it('montoPagado suma el montoCop de los pagos en dólares que cubren el mes', () => {
    const item = itemTarjetaMes(
      tarjetaConDolares({
        pagosDolares: [
          {
            id: 'pd1',
            fecha: '2026-12-02',
            centavos: centavosUsd(10_000),
            montoCop: 40_000,
            registradoPor: 'santiago',
          },
        ],
      }),
      '2026-12',
      '2026-12-03',
    )
    expect(item?.montoPagado).toBe(40_000)
    expect(item?.pagosDolares?.map((pago) => pago.id)).toEqual(['pd1'])
  })

  it('un pago en dólares con periodo cubierto de otro mes cierra ese mes, no el de su fecha', () => {
    const tarjeta = tarjetaConDolares({
      pagosDolares: [
        {
          id: 'pd1',
          fecha: '2026-12-05',
          centavos: centavosUsd(35_000),
          montoCop: 140_000,
          registradoPor: 'santiago',
          periodoCubierto: '2026-11',
        },
      ],
    })
    expect(itemTarjetaMes(tarjeta, '2026-11', '2026-12-03')?.montoPagado).toBe(140_000)
    expect(itemTarjetaMes(tarjeta, '2026-12', '2026-12-03')?.montoPagado).toBe(0)
  })

  it('sin ningún pago que cubra el mes no nombra una deuda pendiente', () => {
    const tarjeta = tarjetaConDolares({ movimientos: [] })
    const item = itemTarjetaMes(tarjeta, '2026-12', '2026-12-03')
    expect(item?.falta).toBeNull()
    expect(item?.estado).toBe('pendiente')
  })

  it('un pago en dólares que cubre el mes hace existir el ítem, como uno en pesos', () => {
    const tarjeta = tarjetaConDolares({
      pagosDolares: [
        {
          id: 'pd1',
          fecha: '2026-12-05',
          centavos: centavosUsd(35_000),
          montoCop: 140_000,
          registradoPor: 'santiago',
          periodoCubierto: '2026-12',
        },
      ],
    })
    tarjeta.pagoLibreDesde = '2026-12-31'
    const item = itemTarjetaMes(tarjeta, '2026-12', '2026-12-15')
    expect(item).not.toBeNull()
    expect(item?.montoPagado).toBe(140_000)
  })

  it('con los dólares apagados la deuda en dólares cuenta como liquidada y el mes pagado queda pagado', () => {
    const tarjeta = tarjetaConDolares({ habilitado: false })
    tarjeta.libro.pagos = [
      { id: 'pesos-1', tipo: 'abono', cuotaId: null, monto: 100_000, fecha: '2026-12-02', registradoPor: 'santiago', periodoCubierto: '2026-12' },
    ]
    const item = itemTarjetaMes(tarjeta, '2026-12', '2026-12-03')
    expect(item?.estado).toBe('pagada')
    expect(item?.falta).toBeNull()
  })

  it('sin dólares el resultado no trae campos nuevos ni cambia el estado', () => {
    const tarjeta: LibroMes = {
      ...tarjetaConDolares({}),
      dolares: null,
    }
    const item = itemTarjetaMes(tarjeta, '2026-12', '2026-12-03')
    expect(item).toEqual({
      periodo: '2026-12',
      fechaVencimiento: '2026-12-20',
      estado: 'pendiente',
      montoPagado: 0,
      pagos: [],
      saldoPendiente: 100_000,
    })
  })
})

describe('pagos del mes con dólares (E11, S5)', () => {
  it('suma el valor en pesos del pago en dólares y lo lista como abono', () => {
    const tarjeta = tarjetaConDolares({
      pagosDolares: [
        {
          id: 'pd1',
          fecha: '2026-12-02',
          centavos: centavosUsd(10_000),
          montoCop: 40_000,
          registradoPor: 'santiago',
          periodoCubierto: '2026-11',
        },
      ],
    })
    const resultado = pagosDelMes([tarjeta], opciones)
    expect(resultado.total).toBe(40_000)
    expect(resultado.abonosDivisa).toEqual([
      { pasivoId: 'visa', pago: tarjeta.dolares?.pagos[0] },
    ])
  })

  it('un pago en dólares de otro mes no suma al mes consultado', () => {
    const tarjeta = tarjetaConDolares({
      pagosDolares: [
        {
          id: 'pd1',
          fecha: '2026-11-28',
          centavos: centavosUsd(10_000),
          montoCop: 40_000,
          registradoPor: 'santiago',
        },
      ],
    })
    expect(pagosDelMes([tarjeta], opciones).total).toBe(0)
  })

  it('un pago en dólares ya representado por el ítem de la tarjeta no se lista dos veces', () => {
    const tarjeta = tarjetaConDolares({
      pagosDolares: [
        {
          id: 'pd1',
          fecha: '2026-12-02',
          centavos: centavosUsd(10_000),
          montoCop: 40_000,
          registradoPor: 'santiago',
          periodoCubierto: '2026-12',
        },
      ],
    })
    const resultado = pagosDelMes([tarjeta], opciones)
    expect(resultado.total).toBe(40_000)
    expect(resultado.abonosDivisa).toEqual([])
  })

  it('sin dólares devuelve exactamente el mismo total y abonos que antes', () => {
    const tarjeta: LibroMes = { ...tarjetaConDolares({}), dolares: null }
    const resultado = pagosDelMes([tarjeta], opciones)
    expect(resultado.total).toBe(0)
    expect(resultado.abonos).toEqual([])
    expect(resultado.abonosDivisa).toEqual([])
  })
})
