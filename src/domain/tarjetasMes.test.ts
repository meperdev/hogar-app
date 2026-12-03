import { describe, expect, it } from 'vitest'
import type { LibroPasivo } from './deuda'
import {
  itemTarjetaMes,
  pagosDelMes,
  periodoCubiertoDePago,
  type LibroMes,
} from './tarjetasMes'

function libro(parcial: Partial<LibroPasivo> = {}): LibroPasivo {
  return {
    planes: [],
    cuotas: [],
    costos: [],
    pagos: [],
    ...parcial,
  }
}

function tarjeta(parcial: Partial<LibroMes> = {}): LibroMes {
  return {
    pasivoId: 'visa',
    tipo: 'tarjeta',
    ambito: 'hogar',
    ownerMiembroId: null,
    diaPago: 25,
    pagoLibreDesde: '2026-11-01',
    libro: libro(),
    ...parcial,
  }
}

const opciones = {
  periodo: '2026-12',
  actorId: 'santiago',
  incluirPersonales: false,
  hoy: '2026-12-03',
}

describe('itemTarjetaMes (C7)', () => {
  it('existe cada mes con su vencimiento y no inventa monto antes del pago', () => {
    const item = itemTarjetaMes(tarjeta(), '2026-12', '2026-12-03')
    expect(item).toEqual({
      periodo: '2026-12',
      fechaVencimiento: '2026-12-25',
      estado: 'pendiente',
      montoPagado: 0,
      pagos: [],
      saldoPendiente: 0,
    })
  })

  it('una tarjeta libre con saldo 0 igual aparece y se puede pagar', () => {
    const item = itemTarjetaMes(tarjeta(), '2026-12', '2026-12-03')
    expect(item).not.toBeNull()
    expect(item?.estado).toBe('pendiente')
  })

  it('ajusta el día 31 al último de febrero', () => {
    const item = itemTarjetaMes(tarjeta({ diaPago: 31 }), '2027-02', '2027-02-01')
    expect(item?.fechaVencimiento).toBe('2027-02-28')
  })

  it('no muestra vencida una fecha anterior a pago_libre_desde', () => {
    const item = itemTarjetaMes(
      tarjeta({ pagoLibreDesde: '2026-12-20', diaPago: 10 }),
      '2026-12',
      '2026-12-25',
    )
    expect(item).toBeNull()
  })

  it('un pago del 3 de diciembre cierra el vencimiento del 2 de diciembre', () => {
    const item = itemTarjetaMes(
      tarjeta({
        diaPago: 2,
        libro: libro({
          planes: [
            { id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'sin_calendario' },
          ],
          pagos: [
            { id: 'a1', tipo: 'abono', cuotaId: null, monto: 100_000, fecha: '2026-12-03', registradoPor: 'santiago' },
          ],
        }),
      }),
      '2026-12',
      '2026-12-03',
    )
    expect(item).toMatchObject({ estado: 'pagada', montoPagado: 100_000, fechaVencimiento: '2026-12-02' })
    expect(item?.pagos.map((p) => p.id)).toEqual(['a1'])
  })

  it('un pago del 30 de noviembre con periodo_cubierto 2026-12 marca diciembre pagada', () => {
    const item = itemTarjetaMes(
      tarjeta({
        libro: libro({
          planes: [
            { id: 'p1', fechaInicio: '2026-11-01', capital: 50_000, sistema: 'sin_calendario' },
          ],
          pagos: [
            {
              id: 'a1',
              tipo: 'abono',
              cuotaId: null,
              monto: 50_000,
              fecha: '2026-11-30',
              registradoPor: 'santiago',
              periodoCubierto: '2026-12',
            },
          ],
        }),
      }),
      '2026-12',
      '2026-12-03',
    )
    expect(item).toMatchObject({ estado: 'pagada', montoPagado: 50_000 })
  })

  it('una tarjeta que no está en modo libre no produce ítem mensual (S9)', () => {
    expect(itemTarjetaMes(tarjeta({ pagoLibreDesde: null }), '2026-12', '2026-12-03')).toBeNull()
  })
})

describe('pagosDelMes (C8)', () => {
  it('cuenta el dinero en la fecha del pago y no lo vuelve a contar al mes cubierto', () => {
    const visa = tarjeta({
      libro: libro({
        planes: [
          { id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'sin_calendario' },
        ],
        pagos: [
          {
            id: 'a1',
            tipo: 'abono',
            cuotaId: null,
            monto: 100_000,
            fecha: '2026-11-30',
            registradoPor: 'santiago',
            periodoCubierto: '2026-12',
          },
        ],
      }),
    })

    const noviembre = pagosDelMes([visa], { ...opciones, periodo: '2026-11' })
    expect(noviembre.total).toBe(100_000)
    expect(noviembre.abonos.map((a) => a.pago.id)).toEqual(['a1'])

    // Diciembre está pagada por el ítem de tarjeta, pero el dinero ya contó en noviembre.
    expect(pagosDelMes([visa], opciones).total).toBe(0)
    expect(pagosDelMes([visa], opciones).abonos).toEqual([])
  })

  it('una deuda sin fecha de vencimiento suma al pagado y nunca aparece pendiente', () => {
    const deuda = tarjeta({
      pasivoId: 'mama',
      tipo: 'deuda',
      diaPago: null,
      pagoLibreDesde: null,
      libro: libro({
        planes: [
          { id: 'p1', fechaInicio: '2026-10-01', capital: 80_000, sistema: 'sin_calendario' },
        ],
        pagos: [
          { id: 'a1', tipo: 'abono', cuotaId: null, monto: 30_000, fecha: '2026-12-10', registradoPor: 'santiago' },
        ],
      }),
    })
    const resultado = pagosDelMes([deuda], opciones)
    expect(resultado.total).toBe(30_000)
    expect(resultado.abonos.map((a) => a.pasivoId)).toEqual(['mama'])
  })

  it('un pago enlazado a una cuota cuenta una vez por su fecha y no genera ítem de abono', () => {
    const visa = tarjeta({
      pasivoId: 'visa-cuotas',
      pagoLibreDesde: null,
      libro: libro({
        planes: [{ id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'capital_fijo' }],
        cuotas: [
          { id: 'c1', planId: 'p1', numero: 1, fechaVencimiento: '2026-12-25', capital: 100_000 },
        ],
        pagos: [
          { id: 'a1', tipo: 'abono', cuotaId: 'c1', monto: 100_000, fecha: '2026-12-20', registradoPor: 'santiago' },
        ],
      }),
    })
    const resultado = pagosDelMes([visa], opciones)
    expect(resultado.total).toBe(100_000)
    expect(resultado.abonos).toEqual([])
  })

  it('un abono libre que cubre una cuota por FIFO cuenta una vez, no capital más pago (C11)', () => {
    const visa = tarjeta({
      pasivoId: 'visa-cuotas',
      pagoLibreDesde: null,
      libro: libro({
        planes: [{ id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'capital_fijo' }],
        cuotas: [
          { id: 'c1', planId: 'p1', numero: 1, fechaVencimiento: '2026-12-25', capital: 100_000 },
        ],
        pagos: [
          { id: 'a1', tipo: 'abono', cuotaId: null, monto: 100_000, fecha: '2026-11-20', registradoPor: 'santiago' },
        ],
      }),
    })
    // El FIFO marca la cuota como pagada, pero el total no suma capital aparte.
    expect(pagosDelMes([visa], { ...opciones, periodo: '2026-11' }).total).toBe(100_000)
  })

  it('un saldo a favor cuenta en el total y aparece como ítem de abono', () => {
    const visa = tarjeta({
      libro: libro({
        planes: [{ id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'sin_calendario' }],
        pagos: [
          { id: 's1', tipo: 'saldo_a_favor', cuotaId: null, monto: 20_000, fecha: '2026-12-05', registradoPor: 'santiago' },
        ],
      }),
    })
    const resultado = pagosDelMes([visa], opciones)
    expect(resultado.total).toBe(20_000)
    expect(resultado.abonos.map((a) => a.pago.id)).toEqual(['s1'])
  })

  it('suma pagos de dos libros visibles y omite el libro personal ajeno', () => {
    const casa = tarjeta({
      pasivoId: 'casa',
      libro: libro({
        planes: [{ id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'sin_calendario' }],
        pagos: [{ id: 'a1', tipo: 'abono', cuotaId: null, monto: 30_000, fecha: '2026-12-05', registradoPor: 'santiago' }],
      }),
    })
    const carro = tarjeta({
      pasivoId: 'carro',
      libro: libro({
        planes: [{ id: 'p2', fechaInicio: '2026-11-01', capital: 80_000, sistema: 'sin_calendario' }],
        pagos: [{ id: 'a2', tipo: 'abono', cuotaId: null, monto: 10_000, fecha: '2026-12-06', registradoPor: 'santiago' }],
      }),
    })
    const ajena = tarjeta({
      pasivoId: 'ajena',
      ambito: 'personal',
      ownerMiembroId: 'camila',
      libro: libro({
        planes: [{ id: 'p3', fechaInicio: '2026-11-01', capital: 80_000, sistema: 'sin_calendario' }],
        pagos: [{ id: 'a3', tipo: 'abono', cuotaId: null, monto: 99_000, fecha: '2026-12-07', registradoPor: 'camila' }],
      }),
    })
    expect(pagosDelMes([casa, carro, ajena], opciones).total).toBe(40_000)
  })

  it('la tarjeta personal queda oculta salvo que la preferencia esté activa', () => {
    const personal = tarjeta({
      pasivoId: 'visa-camila',
      ambito: 'personal',
      ownerMiembroId: 'camila',
      libro: libro({
        planes: [{ id: 'p1', fechaInicio: '2026-11-01', capital: 100_000, sistema: 'sin_calendario' }],
        pagos: [{ id: 'a1', tipo: 'abono', cuotaId: null, monto: 40_000, fecha: '2026-12-10', registradoPor: 'camila' }],
      }),
    })
    expect(pagosDelMes([personal], opciones).total).toBe(0)
    expect(
      pagosDelMes([personal], { ...opciones, actorId: 'camila', incluirPersonales: true }).total,
    ).toBe(40_000)
  })
})

describe('periodoCubiertoDePago (C2)', () => {
  it('usa el mes de la fecha cuando no hay periodo explícito', () => {
    expect(periodoCubiertoDePago({ fecha: '2026-11-30' })).toBe('2026-11')
    expect(periodoCubiertoDePago({ fecha: '2026-11-30', periodoCubierto: '2026-12' })).toBe('2026-12')
  })
})
