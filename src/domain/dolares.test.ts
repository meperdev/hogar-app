import { describe, expect, it } from 'vitest'
import {
  centavosUsd,
  esCentavosUsd,
  estadoTarjetaConDivisas,
  fechaCierreDePeriodo,
  formatearDolares,
  parsearDolares,
  recorrerLibroDivisa,
  saldoDivisaCausado,
  type MovimientoDivisa,
} from './dolares'

describe('CentavosUsd (E8)', () => {
  it('es un entero seguro y rechaza lo que no lo es', () => {
    expect(esCentavosUsd(35000)).toBe(true)
    expect(esCentavosUsd(35.5)).toBe(false)
    expect(esCentavosUsd('350')).toBe(false)
    expect(centavosUsd(35000)).toBe(35000)
    expect(() => centavosUsd(1.5)).toThrow(RangeError)
    expect(() => centavosUsd(Number.MAX_SAFE_INTEGER + 2)).toThrow(RangeError)
  })

  it('formatea con prefijo US$, coma decimal y miles con punto', () => {
    expect(formatearDolares(centavosUsd(35000))).toBe('US$350,00')
    expect(formatearDolares(centavosUsd(-35000))).toBe('-US$350,00')
    expect(formatearDolares(centavosUsd(123456))).toBe('US$1.234,56')
    expect(formatearDolares(centavosUsd(5))).toBe('US$0,05')
    expect(formatearDolares(centavosUsd(0))).toBe('US$0,00')
    expect(() => formatearDolares(centavosUsd(1.5))).toThrow(RangeError)
  })

  it('parsea los formatos aceptados y rechaza más de dos decimales', () => {
    expect(parsearDolares('350')).toBe(35000)
    expect(parsearDolares('350,5')).toBe(35050)
    expect(parsearDolares('350,50')).toBe(35050)
    expect(parsearDolares('1.234,56')).toBe(123456)
    expect(parsearDolares('US$1.234,56')).toBe(123456)
    expect(parsearDolares(' 350 ')).toBe(35000)
    expect(parsearDolares('350,555')).toBeNull()
    expect(parsearDolares('350,5,4')).toBeNull()
    expect(parsearDolares('abc')).toBeNull()
    expect(parsearDolares('')).toBeNull()
    expect(parsearDolares('-350')).toBeNull()
  })

  it('US$350,00 y $350 nunca se suman: son tipos y textos distintos', () => {
    // Una cifra de dólares formateada nunca se ve como pesos.
    expect(formatearDolares(centavosUsd(35000))).not.toBe('$350')
    // y los centavos no se pueden pasar como pesos sin una conversión explícita.
    const dolares = centavosUsd(35000)
    expect(Number.isSafeInteger(dolares)).toBe(true)
    expect(`US$${dolares}`).toBe('US$35000')
  })
})

const mov = (
  id: string,
  tipo: MovimientoDivisa['tipo'],
  fecha: string,
  centavos: number,
): MovimientoDivisa => ({ id, tipo, fecha, centavos: centavosUsd(centavos) })

describe('libro de dólares (E3)', () => {
  it('suma compras y pagos por fecha y ordena compra antes que pago', () => {
    const libro = [
      mov('p1', 'pago', '2026-12-05', 10000),
      mov('c1', 'compra', '2026-12-05', 35000),
    ]
    expect(recorrerLibroDivisa(libro, null)).toEqual({ saldo: 25000, violacion: null })
    expect(saldoDivisaCausado(libro, '2026-12-05')).toBe(25000)
    const posterior = [...libro, mov('p2', 'pago', '2026-12-06', 5000)]
    expect(saldoDivisaCausado(posterior, '2026-12-05')).toBe(25000)
    expect(saldoDivisaCausado(posterior, '2026-12-06')).toBe(20000)
  })

  it('el saldo nunca es negativo y marca la primera fecha que lo intenta', () => {
    const libro = [
      mov('c1', 'compra', '2026-12-05', 35000),
      mov('p1', 'pago', '2026-12-06', 40000),
      mov('p2', 'pago', '2026-12-07', 10000),
    ]
    const recorrido = recorrerLibroDivisa(libro, null)
    expect(recorrido.violacion).toEqual({ fecha: '2026-12-06' })
    expect(recorrerLibroDivisa(libro, '2026-12-05')).toEqual({
      saldo: 35000,
      violacion: null,
    })
    // Un pago que deja el saldo por debajo de 0 no deja tope disponible.
    expect(saldoDivisaCausado(libro, '2026-12-06')).toBe(0)
    // En la fecha de la compra todavía no hay deuda.
    expect(saldoDivisaCausado(libro, '2026-12-04')).toBe(0)
  })

  it('un saldo negativo corrige la deuda y cuenta en la segunda mitad del día', () => {
    const libro = [
      mov('s1', 'saldo', '2026-12-01', 50000),
      mov('s2', 'saldo', '2026-12-02', -20000),
    ]
    expect(recorrerLibroDivisa(libro, null)).toEqual({ saldo: 30000, violacion: null })
  })

  it('el tope de un pago mira la deuda causada a esa fecha, no la de hoy', () => {
    const libro = [
      mov('c1', 'compra', '2026-12-05', 35000),
      mov('c2', 'compra', '2026-12-20', 10000),
    ]
    expect(saldoDivisaCausado(libro, '2026-12-05')).toBe(35000)
    expect(saldoDivisaCausado(libro, '2026-12-31')).toBe(45000)
  })
})

describe('cierre del periodo (E10)', () => {
  it('usa el último día del mes o hoy si es anterior', () => {
    expect(fechaCierreDePeriodo('2026-11', '2026-12-03')).toBe('2026-11-30')
    expect(fechaCierreDePeriodo('2026-02', '2026-03-03')).toBe('2026-02-28')
    expect(fechaCierreDePeriodo('2026-12', '2026-12-03')).toBe('2026-12-03')
    expect(() => fechaCierreDePeriodo('2026-13', '2026-12-03')).toThrow(RangeError)
  })
})

describe('estado del mes con dos deudas (E10, S6)', () => {
  const base = {
    vencimiento: '2026-12-20',
    hoy: '2026-12-03',
    pesos: { liquidada: true, pagoCubreMes: true },
    dolares: { liquidada: false, pagoCubreMes: false },
  }

  it('falta pagar dólares cuando solo se cubrió el peso', () => {
    expect(estadoTarjetaConDivisas(base)).toEqual({
      estado: 'pendiente',
      falta: 'dolares',
    })
  })

  it('falta pagar pesos cuando solo se cubrió el dólar', () => {
    expect(
      estadoTarjetaConDivisas({
        ...base,
        pesos: { liquidada: false, pagoCubreMes: false },
        dolares: { liquidada: true, pagoCubreMes: true },
      }),
    ).toEqual({ estado: 'pendiente', falta: 'pesos' })
  })

  it('sin deuda pendiente y con pago de una deuda queda pagada', () => {
    expect(
      estadoTarjetaConDivisas({
        ...base,
        dolares: { liquidada: true, pagoCubreMes: false },
      }),
    ).toEqual({ estado: 'pagada', falta: null })
  })

  it('sin ningún pago que cubra el mes no nombra una deuda pendiente', () => {
    expect(
      estadoTarjetaConDivisas({
        ...base,
        pesos: { liquidada: false, pagoCubreMes: false },
        dolares: { liquidada: true, pagoCubreMes: false },
      }),
    ).toEqual({ estado: 'pendiente', falta: null })
  })

  it('sin ningún pago que cubra el mes no está pagada aunque el saldo sea 0', () => {
    expect(
      estadoTarjetaConDivisas({
        ...base,
        pesos: { liquidada: true, pagoCubreMes: false },
        dolares: { liquidada: true, pagoCubreMes: false },
      }),
    ).toEqual({ estado: 'pendiente', falta: null })
  })

  it('con el vencimiento pasado y una deuda abierta está vencida', () => {
    expect(
      estadoTarjetaConDivisas({
        ...base,
        vencimiento: '2026-11-20',
        hoy: '2026-12-03',
      }),
    ).toEqual({ estado: 'vencida', falta: 'dolares' })
  })

  it('en un mes pasado, una deuda sin pago en ese mes no queda pagada', () => {
    expect(
      estadoTarjetaConDivisas({
        vencimiento: '2026-11-20',
        hoy: '2026-12-03',
        pesos: { liquidada: false, pagoCubreMes: false },
        dolares: { liquidada: false, pagoCubreMes: false },
      }),
    ).toEqual({ estado: 'vencida', falta: null })
  })
})
