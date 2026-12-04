import { describe, expect, it } from 'vitest'
import { centavosUsd } from './dolares'
import { construirLoteCompra, type EntradaLoteCompra } from './loteCompra'
import { construirLotePago, construirLotePasivo, type EntradaPago } from './loteObligaciones'

function ids() {
  let n = 0
  return () => `id-${++n}`
}

const pagoBase: EntradaPago = {
  hogarId: 'hogar',
  pasivoId: 'visa',
  medioId: 'nequi',
  fecha: '2026-12-05',
  cuotaId: null,
  monto: 100_000,
  interes: null,
  nota: '',
  division: null,
}

describe('lote de pago con dólares (S7, E5)', () => {
  it('sin dólares el lote queda exactamente como antes', () => {
    const lote = construirLotePago(pagoBase, ids())
    expect(Object.keys(lote.filas)).toEqual(['pago_de_deuda'])
    expect(lote.filas).not.toHaveProperty('movimiento_divisa')
  })

  it('acepta solo dólares, sin fila de pesos', () => {
    const lote = construirLotePago(
      { ...pagoBase, monto: 0, dolares: { centavos: centavosUsd(10_000), montoCop: 40_000 } },
      ids(),
    )
    expect(lote.filas.pago_de_deuda).toBeUndefined()
    expect(lote.filas.movimiento_divisa).toHaveLength(1)
    expect(lote.filas.movimiento_divisa?.[0]).toMatchObject({
      tipo: 'pago',
      pasivo_id: 'visa',
      fecha: '2026-12-05',
      centavos: centavosUsd(10_000),
      monto_cop: 40_000,
      medio_de_pago_id: 'nequi',
    })
  })

  it('acepta las dos partes en un solo guardado', () => {
    const lote = construirLotePago(
      { ...pagoBase, dolares: { centavos: centavosUsd(10_000), montoCop: 40_000 } },
      ids(),
    )
    expect(lote.filas.pago_de_deuda).toHaveLength(1)
    expect(lote.filas.movimiento_divisa).toHaveLength(1)
  })

  it('cumple la forma cerrada de un movimiento de pago', () => {
    const lote = construirLotePago(
      { ...pagoBase, dolares: { centavos: centavosUsd(10_000), montoCop: 40_000 } },
      ids(),
    )
    expect(lote.filas.movimiento_divisa?.[0]).toMatchObject({
      tipo: 'pago',
      compra_id: null,
      medio_de_pago_id: 'nequi',
      incluir_en_gastos: false,
    })
    expect(lote.filas.movimiento_divisa?.[0]).not.toHaveProperty('categoria_gasto_id')
  })

  it('rechaza un pago sin pesos ni dólares', () => {
    expect(() => construirLotePago({ ...pagoBase, monto: 0 }, ids())).toThrow(
      'Ingresa un monto mayor a $0',
    )
  })

  it('exige los dos números tipados del pago en dólares', () => {
    expect(() =>
      construirLotePago({ ...pagoBase, dolares: { centavos: centavosUsd(0), montoCop: 40_000 } }, ids()),
    ).toThrow('Ingresa un monto en dólares mayor a US$0')
    expect(() =>
      construirLotePago({ ...pagoBase, dolares: { centavos: centavosUsd(10_000), montoCop: 0 } }, ids()),
    ).toThrow('Ingresa el valor en pesos de los dólares')
  })

  it('exige medio para la parte en dólares', () => {
    expect(() =>
      construirLotePago(
        { ...pagoBase, medioId: '', dolares: { centavos: centavosUsd(10_000), montoCop: 40_000 } },
        ids(),
      ),
    ).toThrow('Elige con qué pagaste')
  })
})

const compraBase: EntradaLoteCompra = {
  hogarId: 'hogar',
  actorId: 'santiago',
  fecha: '2026-12-05',
  descripcion: 'Compra en dólares',
  monto: 1_400_000,
  categoriaId: 'cat-hogar',
  ambito: 'hogar',
  pago: {
    tipo: 'tarjeta',
    pasivoId: 'visa',
    ambito: 'hogar',
    nCuotas: 1,
    diaCorte: 5,
    diaPago: 10,
    tasa: null,
    pagoLibre: false,
    dolares: true,
  },
  factura: null,
  alias: null,
}

describe('lote de compra en dólares (S4, E4)', () => {
  it('sin dólares el lote no cambia en nada', () => {
    const conDolaresNulo = construirLoteCompra({ ...compraBase, dolares: null }, ids())
    const sinLaClave = construirLoteCompra(compraBase, ids())
    expect(JSON.stringify({ ...conDolaresNulo, lote_id: 'x' })).toBe(
      JSON.stringify({ ...sinLaClave, lote_id: 'x' }),
    )
    expect(conDolaresNulo.filas).not.toHaveProperty('movimiento_divisa')
  })

  it('una compra en dólares no crea cuotas aunque la tarjeta no esté en pago libre', () => {
    const lote = construirLoteCompra({ ...compraBase, dolares: { centavos: centavosUsd(35_000) } }, ids())
    expect(lote.filas.plan_de_cuotas).toEqual([])
    expect(lote.filas.cuota).toEqual([])
    expect(lote.filas.compra[0].pago_tipo).toBe('financiado')
    // compra_pago_check: financiado exige medio y pasivo financiador nulos.
    expect(lote.filas.compra[0].medio_de_pago_id).toBeNull()
    expect(lote.filas.compra[0].financiada_por_pasivo_id).toBeNull()
    expect(lote.filas.movimiento_divisa?.[0]).toMatchObject({
      tipo: 'compra',
      pasivo_id: 'visa',
      fecha: '2026-12-05',
      centavos: centavosUsd(35_000),
      monto_cop: 1_400_000,
      compra_id: lote.filas.compra[0].id,
    })
  })

  it('también funciona en una tarjeta en pago libre sin inventar planes de pesos', () => {
    const lote = construirLoteCompra(
      {
        ...compraBase,
        pago: {
          tipo: 'tarjeta',
          pasivoId: 'visa',
          ambito: 'hogar',
          nCuotas: 1,
          diaCorte: 5,
          diaPago: 10,
          tasa: null,
          pagoLibre: true,
          dolares: true,
        },
        dolares: { centavos: centavosUsd(35_000) },
      },
      ids(),
    )
    expect(lote.filas.plan_de_cuotas).toEqual([])
    expect(lote.filas.movimiento_divisa).toHaveLength(1)
  })

  it('cumple la forma cerrada de movimiento_divisa y compra_pago_check', () => {
    const lote = construirLoteCompra({ ...compraBase, dolares: { centavos: centavosUsd(35_000) } }, ids())
    const compra = lote.filas.compra[0]
    expect(compra.pago_tipo).toBe('financiado')
    expect(compra.medio_de_pago_id).toBeNull()
    expect(compra.financiada_por_pasivo_id).toBeNull()
    const movimiento = lote.filas.movimiento_divisa?.[0]
    expect(movimiento).toMatchObject({
      tipo: 'compra',
      compra_id: compra.id,
      medio_de_pago_id: null,
      incluir_en_gastos: false,
    })
    expect(movimiento?.monto_cop).toBe(compra.monto_total)
    expect(movimiento?.centavos).toBeGreaterThan(0)
    expect(movimiento).not.toHaveProperty('periodo_cubierto')
    expect(movimiento).not.toHaveProperty('categoria_gasto_id')
  })

  it('rechaza dólares si la tarjeta no declara expresamente el soporte', () => {
    expect(() =>
      construirLoteCompra(
        {
          ...compraBase,
          pago: {
            tipo: 'tarjeta',
            pasivoId: 'visa',
            ambito: 'hogar',
            nCuotas: 1,
            diaCorte: 5,
            diaPago: 10,
            tasa: null,
            pagoLibre: false,
          },
          dolares: { centavos: centavosUsd(35_000) },
        },
        ids(),
      ),
    ).toThrow('Esa tarjeta no tiene deuda en dólares')
  })

  it('rechaza dólares en un medio que no es tarjeta o en una tarjeta sin soporte', () => {
    expect(() =>
      construirLoteCompra(
        { ...compraBase, pago: { tipo: 'medio', medioDePagoId: 'nequi' }, dolares: { centavos: centavosUsd(35_000) } },
        ids(),
      ),
    ).toThrow('Solo una tarjeta puede tener compras en dólares')
    expect(() =>
      construirLoteCompra(
        {
          ...compraBase,
          pago: {
            tipo: 'tarjeta',
            pasivoId: 'visa',
            ambito: 'hogar',
            nCuotas: 1,
            diaCorte: 5,
            diaPago: 10,
            tasa: null,
            pagoLibre: false,
            dolares: false,
          },
          dolares: { centavos: centavosUsd(35_000) },
        },
        ids(),
      ),
    ).toThrow('Esa tarjeta no tiene deuda en dólares')
    expect(() =>
      construirLoteCompra({ ...compraBase, dolares: { centavos: centavosUsd(0) } }, ids()),
    ).toThrow('Ingresa un monto en dólares mayor a US$0')
  })
})

describe('lote de pasivo con dólares (E5)', () => {
  it('habilita la tarjeta y crea el saldo inicial en dólares', () => {
    const lote = construirLotePasivo(
      {
        hogarId: 'hogar',
        tipo: 'tarjeta',
        nombre: 'Visa',
        ambito: 'hogar',
        titularMiembroId: 'santiago',
        tasa: null,
        tarjeta: {
          diaCorte: 5,
          diaPago: 10,
          ultimos4: '4521',
          cupo: null,
          dolares: { centavos: centavosUsd(50_000), fecha: '2026-12-01' },
        },
        credito: null,
        deuda: null,
        plan: null,
      },
      ids(),
    )
    expect(lote.filas.tarjeta?.[0]).toMatchObject({ dolares: true })
    expect(lote.filas.movimiento_divisa?.[0]).toMatchObject({
      tipo: 'saldo',
      centavos: centavosUsd(50_000),
      fecha: '2026-12-01',
    })
  })

  it('sin dólares la fila de tarjeta no gana la clave', () => {
    const lote = construirLotePasivo(
      {
        hogarId: 'hogar',
        tipo: 'tarjeta',
        nombre: 'Visa',
        ambito: 'hogar',
        titularMiembroId: 'santiago',
        tasa: null,
        tarjeta: { diaCorte: 5, diaPago: 10, ultimos4: '4521', cupo: null },
        credito: null,
        deuda: null,
        plan: null,
      },
      ids(),
    )
    expect(lote.filas.tarjeta?.[0]).not.toHaveProperty('dolares')
    expect(lote.filas).not.toHaveProperty('movimiento_divisa')
  })
})
