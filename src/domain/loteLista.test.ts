import { describe, expect, it } from 'vitest'
import {
  construirLoteCompra,
  consumoDelHogar,
  type EntradaLoteCompra,
} from './loteCompra'
import { calcularResumenGastos } from './gastos'
import { calcularGastoMascotasMes } from './mascotas'
import {
  construirLoteCompraLista,
  construirLoteItemListaAlta,
  construirLoteItemListaEliminar,
  construirLoteItemListaSeccion,
  ErrorLoteLista,
  type ItemListaConSeq,
} from './loteLista'

function generadorIds() {
  let n = 0
  return () => `id-${++n}`
}

const baseCompra: EntradaLoteCompra = {
  hogarId: 'hogar-1',
  actorId: 'miembro-ana',
  fecha: '2026-11-22',
  descripcion: 'Mercado',
  monto: 120_000,
  categoriaId: 'cat-mercado',
  ambito: 'hogar',
  pago: { tipo: 'medio', medioDePagoId: 'medio-efectivo-ana' },
  factura: null,
  alias: null,
}

function campoDelErrorLista(fn: () => unknown): string {
  try {
    fn()
  } catch (error) {
    return error instanceof ErrorLoteLista ? error.campo : 'otro-error'
  }
  return 'sin-error'
}

describe('lotes de la lista de mercado', () => {
  it('construye el alta de ítems con nombres y cantidades normalizados', () => {
    const lote = construirLoteItemListaAlta(
      {
        hogarId: 'hogar-1',
        items: [
          { nombre: '  Leche  ', cantidad: ' 2 L ', itemDespensaId: 'insumo-1' },
          { nombre: 'Pan', cantidad: '   ' },
        ],
      },
      generadorIds(),
    )

    expect(lote.tipo).toBe('item_lista_alta')
    expect(lote.hogar_id).toBe('hogar-1')
    expect(lote.schema_version).toBe(1)
    expect(lote.filas.item_lista).toEqual([
      {
        id: 'id-1',
        nombre: 'Leche',
        cantidad: '2 L',
        item_despensa_id: 'insumo-1',
        seccion: null,
        base_seq: null,
      },
      {
        id: 'id-2',
        nombre: 'Pan',
        cantidad: null,
        item_despensa_id: null,
        seccion: null,
        base_seq: null,
      },
    ])
  })

  it('valida nombre visible, cantidad corta, cantidad de filas e ids repetidos en el alta', () => {
    const alta = (items: Parameters<typeof construirLoteItemListaAlta>[0]['items']) => () =>
      construirLoteItemListaAlta({ hogarId: 'hogar-1', items }, generadorIds())

    expect(campoDelErrorLista(alta([{ nombre: '   ' }]))).toBe('nombre')
    expect(campoDelErrorLista(alta([{ nombre: 'a'.repeat(81) }]))).toBe('nombre')
    expect(campoDelErrorLista(alta([{ nombre: 'Leche', cantidad: 'a'.repeat(41) }]))).toBe('cantidad')
    expect(campoDelErrorLista(alta([]))).toBe('items')
    expect(
      campoDelErrorLista(alta(Array.from({ length: 51 }, (_, i) => ({ nombre: `Ítem ${i}` })))),
    ).toBe('items')
    expect(
      campoDelErrorLista(() =>
        construirLoteItemListaAlta(
          { hogarId: 'hogar-1', items: [{ nombre: 'Leche' }, { nombre: 'Pan' }] },
          () => 'mismo-id',
        ),
      ),
    ).toBe('items')
  })

  it('construye la eliminación con el base_seq que vio el cliente', () => {
    const lote = construirLoteItemListaEliminar(
      { hogarId: 'hogar-1', items: [{ id: 'item-leche', seq: 4 }] },
      generadorIds(),
    )

    expect(lote.tipo).toBe('item_lista_eliminar')
    expect(lote.schema_version).toBe(1)
    expect(lote.filas.item_lista).toEqual([{ id: 'item-leche', base_seq: 4 }])
  })

  it('valida cantidad de filas, ids repetidos y versión en la eliminación', () => {
    const eliminar = (items: ItemListaConSeq[]) => () =>
      construirLoteItemListaEliminar({ hogarId: 'hogar-1', items }, generadorIds())

    expect(campoDelErrorLista(eliminar([]))).toBe('items')
    expect(
      campoDelErrorLista(
        eliminar(Array.from({ length: 51 }, (_, i) => ({ id: `item-${i}`, seq: 1 }))),
      ),
    ).toBe('items')
    expect(
      campoDelErrorLista(
        eliminar([
          { id: 'item-leche', seq: 1 },
          { id: 'item-leche', seq: 2 },
        ]),
      ),
    ).toBe('items')
    expect(campoDelErrorLista(eliminar([{ id: 'item-leche', seq: 0 }]))).toBe('items')
    expect(campoDelErrorLista(eliminar([{ id: 'item-leche', seq: 1.5 }]))).toBe('items')
  })

  it('construye la compra con un vínculo por ítem apuntando a la compra del lote', () => {
    const lote = construirLoteCompraLista(
      baseCompra,
      [
        { itemListaId: 'item-leche', precioReferencia: 4_500 },
        { itemListaId: 'item-pan' },
      ],
      generadorIds(),
    )

    const compra = lote.filas.compra[0]
    expect(lote.hogar_id).toBe('hogar-1')
    expect(lote.schema_version).toBe(1)
    expect(compra.monto_total).toBe(120_000)
    expect(lote.filas.compra_item_lista).toEqual([
      {
        id: expect.any(String),
        compra_id: compra.id,
        item_lista_id: 'item-leche',
        precio_referencia: 4_500,
        base_seq: null,
      },
      {
        id: expect.any(String),
        compra_id: compra.id,
        item_lista_id: 'item-pan',
        precio_referencia: null,
        base_seq: null,
      },
    ])
    expect(lote.filas.compra_item_lista[0]?.id).not.toBe(lote.filas.compra_item_lista[1]?.id)
  })

  it('L3: rechaza vincular ítems a una compra personal', () => {
    expect(
      campoDelErrorLista(() =>
        construirLoteCompraLista(
          { ...baseCompra, ambito: 'personal' },
          [{ itemListaId: 'item-leche' }],
          generadorIds(),
        ),
      ),
    ).toBe('ambito')
  })

  it('rechaza selección vacía, ítems repetidos, más de 200 ítems y precios inválidos', () => {
    const armar = (items: Parameters<typeof construirLoteCompraLista>[1]) => () =>
      construirLoteCompraLista(baseCompra, items, generadorIds())

    expect(campoDelErrorLista(armar([]))).toBe('seleccion')
    expect(
      campoDelErrorLista(
        armar([{ itemListaId: 'item-leche' }, { itemListaId: 'item-leche' }]),
      ),
    ).toBe('seleccion')
    expect(
      campoDelErrorLista(
        armar(Array.from({ length: 201 }, (_, i) => ({ itemListaId: `item-${i}` }))),
      ),
    ).toBe('seleccion')
    expect(campoDelErrorLista(armar([{ itemListaId: 'item-leche', precioReferencia: 0 }]))).toBe(
      'precioReferencia',
    )
    expect(campoDelErrorLista(armar([{ itemListaId: 'item-leche', precioReferencia: -1 }]))).toBe(
      'precioReferencia',
    )
    expect(campoDelErrorLista(armar([{ itemListaId: 'item-leche', precioReferencia: 10.5 }]))).toBe(
      'precioReferencia',
    )
  })

  it('L1: los precios de referencia no entran en ningún total del mes', () => {
    const lote = construirLoteCompraLista(
      baseCompra,
      [
        { itemListaId: 'item-leche', precioReferencia: 900_000 },
        { itemListaId: 'item-pan', precioReferencia: 800_000 },
      ],
      generadorIds(),
    )

    const compra = lote.filas.compra[0]
    const referencias = lote.filas.compra_item_lista.reduce(
      (total, fila) => total + (fila.precio_referencia ?? 0),
      0,
    )
    expect(referencias).toBe(1_700_000)
    expect(consumoDelHogar(lote.filas.compra)).toBe(120_000)

    const resumen = calcularResumenGastos({
      periodo: '2026-11',
      actorId: 'miembro-ana',
      ambito: 'hogar',
      compras: [
        {
          id: compra.id,
          fecha: compra.fecha,
          descripcion: compra.descripcion,
          montoTotal: compra.monto_total,
          categoriaId: compra.categoria_id,
          ambito: compra.ambito,
          miembroId: compra.miembro_id,
          pagoTipo: compra.pago_tipo,
          medioDePagoId: compra.medio_de_pago_id,
          financiadaPorPasivoId: compra.financiada_por_pasivo_id,
          obligacionId: null,
          registradoPor: 'miembro-ana',
          origen: compra.origen,
        },
      ],
      categorias: [{ id: 'cat-mercado', nombre: 'Mercado', icono: null, orden: 1 }],
      medios: [],
      pasivos: [],
      planes: [],
      miembros: [],
    })
    expect(resumen.total).toBe(120_000)

    const gastoDespensa = calcularGastoMascotasMes(
      [
        {
          id: compra.id,
          fecha: compra.fecha,
          descripcion: compra.descripcion,
          montoTotal: compra.monto_total,
          categoriaId: compra.categoria_id,
          ambito: compra.ambito,
          mascotaId: null,
          itemDespensaId: null,
        },
      ],
      [],
      'cat-mercado',
      '2026-11',
    )
    expect(gastoDespensa.total).toBe(120_000)
  })

  it('L4: dos compras con el mismo ítem son válidas y suman solo sus montos', () => {
    const generar = generadorIds()
    const primera = construirLoteCompraLista(
      baseCompra,
      [{ itemListaId: 'item-leche' }],
      generar,
    )
    const segunda = construirLoteCompraLista(
      { ...baseCompra, monto: 80_000 },
      [{ itemListaId: 'item-leche' }],
      generar,
    )

    expect(primera.filas.compra_item_lista).toHaveLength(1)
    expect(segunda.filas.compra_item_lista).toHaveLength(1)
    expect(segunda.filas.compra_item_lista[0]?.compra_id).not.toBe(
      primera.filas.compra_item_lista[0]?.compra_id,
    )
    expect(consumoDelHogar([primera.filas.compra[0], segunda.filas.compra[0]])).toBe(200_000)
  })

  it('construirLoteCompra sin vínculos sigue devolviendo el mismo lote de antes', () => {
    const lote = construirLoteCompra(baseCompra, generadorIds())

    expect(lote).toEqual({
      lote_id: 'id-2',
      hogar_id: 'hogar-1',
      schema_version: 1,
      filas: {
        compra: [
          {
            id: 'id-1',
            fecha: '2026-11-22',
            descripcion: 'Mercado',
            monto_total: 120_000,
            categoria_id: 'cat-mercado',
            ambito: 'hogar',
            miembro_id: null,
            pago_tipo: 'contado',
            medio_de_pago_id: 'medio-efectivo-ana',
            financiada_por_pasivo_id: null,
            cufe: null,
            nit_comercio: null,
            iva: null,
            origen: 'manual',
          },
        ],
        plan_de_cuotas: [],
        cuota: [],
        costo_financiero: [],
        alias_comercio: [],
      },
    })
    expect(Object.keys(lote.filas)).not.toContain('compra_item_lista')
  })
})

it('S1/S2/S6: valid boundaries and receipt rows are identical with estimated prices', () => {
  const items = Array.from({ length: 50 }, () => ({ nombre: 'ó'.repeat(80), cantidad: 'ñ'.repeat(40) }))
  const alta = construirLoteItemListaAlta({ hogarId: baseCompra.hogarId, items }, generadorIds())
  expect(alta.filas.item_lista).toHaveLength(50)
  expect(alta.filas.item_lista[0]).toMatchObject({ ...items[0], base_seq: null })
  const borrar = construirLoteItemListaEliminar({ hogarId: baseCompra.hogarId,
    items: alta.filas.item_lista.map(({ id }, i) => ({ id, seq: i + 1 })),
  }, generadorIds())
  expect(borrar.filas.item_lista[49]).toEqual({ id: 'id-50', base_seq: 50 })
  const plano = construirLoteCompra(baseCompra, generadorIds())
  const enlazado = construirLoteCompraLista(baseCompra, Array.from({ length: 200 }, (_, i) => ({
    itemListaId: `producto-${i}`, precioReferencia: 2500,
  })), generadorIds())
  const { compra_item_lista, ...filas } = enlazado.filas
  expect(compra_item_lista).toHaveLength(200)
  expect(filas).toEqual(plano.filas)
})

it('S1: cuenta los mismos caracteres Unicode que PostgreSQL para cantidad', () => {
  const texto = '3 bolsas medianas (pollo) 🐶🐾🐕🦴 para Max'
  expect(construirLoteItemListaAlta({ hogarId: baseCompra.hogarId,
    items: [{ nombre: 'Concentrado', cantidad: texto }],
  }, generadorIds()).filas.item_lista[0]?.cantidad).toBe(texto)
})

describe('sección en el alta de ítems (S3)', () => {
  it('incluye la sección elegida y deja null cuando no se indica', () => {
    const lote = construirLoteItemListaAlta(
      {
        hogarId: 'hogar-1',
        items: [
          { nombre: 'Leche', seccion: 'lacteos' },
          { nombre: 'Sin sección' },
          { nombre: 'Otros explícito', seccion: 'otros' },
        ],
      },
      generadorIds(),
    )

    expect(lote.filas.item_lista.map((fila) => fila.seccion)).toEqual([
      'lacteos',
      null,
      'otros',
    ])
  })

  it('rechaza una sección que no está en el catálogo', () => {
    const alta = (seccion: string) => () =>
      construirLoteItemListaAlta(
        {
          hogarId: 'hogar-1',
          items: [{ nombre: 'Leche', seccion: seccion as never }],
        },
        generadorIds(),
      )

    expect(campoDelErrorLista(alta('lacteoss'))).toBe('seccion')
    expect(campoDelErrorLista(alta(''))).toBe('seccion')
  })
})

describe('lote para mover un ítem de sección (S3)', () => {
  it('arma el lote item_lista_seccion con el base_seq que vio el cliente', () => {
    const lote = construirLoteItemListaSeccion(
      {
        hogarId: 'hogar-1',
        items: [
          { id: 'item-leche', seq: 4, seccion: 'lacteos' },
          { id: 'item-pan', seq: 9, seccion: 'panaderia' },
        ],
      },
      generadorIds(),
    )

    expect(lote.tipo).toBe('item_lista_seccion')
    expect(lote.hogar_id).toBe('hogar-1')
    expect(lote.schema_version).toBe(1)
    expect(lote.lote_id).toBe('id-1')
    expect(lote.filas.item_lista).toEqual([
      { id: 'item-leche', seccion: 'lacteos', base_seq: 4 },
      { id: 'item-pan', seccion: 'panaderia', base_seq: 9 },
    ])
  })

  it('valida cantidad de filas, ids repetidos y versión del ítem', () => {
    const mover = (items: Parameters<typeof construirLoteItemListaSeccion>[0]['items']) => () =>
      construirLoteItemListaSeccion({ hogarId: 'hogar-1', items }, generadorIds())

    expect(campoDelErrorLista(mover([]))).toBe('items')
    expect(
      campoDelErrorLista(
        mover(Array.from({ length: 51 }, (_, i) => ({
          id: `item-${i}`,
          seq: 1,
          seccion: 'otros' as const,
        }))),
      ),
    ).toBe('items')
    expect(
      campoDelErrorLista(
        mover([
          { id: 'item-leche', seq: 1, seccion: 'lacteos' },
          { id: 'item-leche', seq: 2, seccion: 'despensa' },
        ]),
      ),
    ).toBe('items')
    expect(
      campoDelErrorLista(mover([{ id: 'item-leche', seq: 0, seccion: 'lacteos' }])),
    ).toBe('items')
    expect(
      campoDelErrorLista(mover([{ id: 'item-leche', seq: 1.5, seccion: 'lacteos' }])),
    ).toBe('items')
  })

  it('exige una sección válida: un ítem sin servidor seq o con sección inválida no se mueve', () => {
    const mover = (seccion: unknown) => () =>
      construirLoteItemListaSeccion(
        {
          hogarId: 'hogar-1',
          items: [{ id: 'item-leche', seq: 3, seccion: seccion as never }],
        },
        generadorIds(),
      )

    expect(campoDelErrorLista(mover(undefined))).toBe('seccion')
    expect(campoDelErrorLista(mover(null))).toBe('seccion')
    expect(campoDelErrorLista(mover('lacteoss'))).toBe('seccion')
  })

  it('S3: un ítem que aún no tiene seq del servidor no se puede mover', () => {
    expect(
      campoDelErrorLista(() =>
        construirLoteItemListaSeccion(
          {
            hogarId: 'hogar-1',
            items: [{ id: 'item-leche', seq: 0, seccion: 'lacteos' }],
          },
          generadorIds(),
        ),
      ),
    ).toBe('items')
  })
})
