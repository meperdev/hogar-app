import { describe, expect, it } from 'vitest'
import {
  agruparPorSeccion,
  derivarEstadoLista,
  insumosParaAjuste,
  seccionDe,
  sugerenciasDespensa,
  type CompraItemLista,
  type ItemLista,
  type ItemListaDerivado,
} from './lista'
import { derivarEstadoItem, type ItemDespensa, type ObservacionNivel } from './mascotas'

function item(overrides: Partial<ItemLista> & Pick<ItemLista, 'id'>): ItemLista {
  return {
    hogarId: 'hogar-1',
    nombre: 'Ítem',
    cantidad: null,
    itemDespensaId: null,
    seccion: null,
    eliminadoEn: null,
    ...overrides,
  }
}

function vinculo(
  overrides: Partial<CompraItemLista> & Pick<CompraItemLista, 'id' | 'itemListaId' | 'compraId'>,
): CompraItemLista {
  return {
    hogarId: 'hogar-1',
    precioReferencia: null,
    eliminadoEn: null,
    ...overrides,
  }
}

const HOY = '2026-11-29'

const insumoConcentrado: ItemDespensa = {
  id: 'insumo-concentrado',
  mascotaId: null,
  nombre: 'Concentrado 15 kg',
  tipo: 'comida',
  categoriaId: 'cat-mascotas',
  frecuenciaDias: 30,
  umbralAlertaPct: 20,
  montoHabitual: 180_000,
  activo: true,
}

const insumoArena: ItemDespensa = {
  id: 'insumo-arena',
  mascotaId: null,
  nombre: 'Arena',
  tipo: 'higiene',
  categoriaId: 'cat-mascotas',
  frecuenciaDias: 20,
  umbralAlertaPct: 25,
  montoHabitual: null,
  activo: true,
}

const insumoJabon: ItemDespensa = {
  id: 'insumo-jabon',
  mascotaId: null,
  nombre: 'Jabón',
  tipo: 'higiene',
  categoriaId: 'cat-mercado',
  frecuenciaDias: 45,
  umbralAlertaPct: 20,
  montoHabitual: null,
  activo: false,
}

function observacion(insumoId: string, nivelPct: number, fecha = '2026-11-20'): ObservacionNivel {
  return {
    id: `obs-${insumoId}`,
    itemDespensaId: insumoId,
    compraId: null,
    fecha,
    nivelPct,
    origen: 'ajuste',
    ambito: 'hogar',
  }
}

describe('derivarEstadoLista', () => {
  it('deriva comprado solo con un vínculo vigente a una compra vigente y devuelve sus compras', () => {
    const items = [
      item({ id: 'item-leche', nombre: 'Leche' }),
      item({ id: 'item-pan', nombre: 'Pan' }),
    ]
    const derivado = derivarEstadoLista({
      items,
      vinculos: [vinculo({ id: 'v1', itemListaId: 'item-leche', compraId: 'compra-1' })],
      comprasVigentesIds: ['compra-1'],
    })

    expect(derivado).toEqual([
      { item: items[0], estado: 'comprado', compraIds: ['compra-1'] },
      { item: items[1], estado: 'pendiente', compraIds: [] },
    ])
  })

  it('anular la compra devuelve el ítem a pendiente sin escribir sobre el ítem', () => {
    const leche = item({ id: 'item-leche' })
    const vinculos = [vinculo({ id: 'v1', itemListaId: 'item-leche', compraId: 'compra-1' })]

    const conCompra = derivarEstadoLista({
      items: [leche],
      vinculos,
      comprasVigentesIds: ['compra-1'],
    })
    const conCompraAnulada = derivarEstadoLista({
      items: [leche],
      vinculos,
      comprasVigentesIds: [],
    })

    expect(conCompra[0]?.estado).toBe('comprado')
    expect(conCompraAnulada[0]?.estado).toBe('pendiente')
    expect(conCompraAnulada[0]?.item).toEqual(leche)
  })

  it('L4: dos compras vigentes con el mismo ítem lo dejan comprado y listan ambas compras', () => {
    const derivado = derivarEstadoLista({
      items: [item({ id: 'item-leche' })],
      vinculos: [
        vinculo({ id: 'v1', itemListaId: 'item-leche', compraId: 'compra-2' }),
        vinculo({ id: 'v2', itemListaId: 'item-leche', compraId: 'compra-1' }),
      ],
      comprasVigentesIds: ['compra-1', 'compra-2'],
    })

    expect(derivado[0]?.estado).toBe('comprado')
    expect(derivado[0]?.compraIds).toEqual(['compra-1', 'compra-2'])
  })

  it('ignora vínculos eliminados y excluye los ítems eliminados', () => {
    const items = [
      item({ id: 'item-leche' }),
      item({ id: 'item-pan', eliminadoEn: '2026-11-28T10:00:00Z' }),
    ]
    const derivado = derivarEstadoLista({
      items,
      vinculos: [
        vinculo({
          id: 'v1',
          itemListaId: 'item-leche',
          compraId: 'compra-1',
          eliminadoEn: '2026-11-28T10:00:00Z',
        }),
      ],
      comprasVigentesIds: ['compra-1'],
    })

    expect(derivado).toHaveLength(1)
    expect(derivado[0]?.item.id).toBe('item-leche')
    expect(derivado[0]?.estado).toBe('pendiente')
    expect(derivado[0]?.compraIds).toEqual([])
  })
})

describe('sugerenciasDespensa', () => {
  const estados = [
    derivarEstadoItem(insumoConcentrado, [observacion('insumo-concentrado', 15)], HOY),
    derivarEstadoItem(insumoArena, [observacion('insumo-arena', 10)], HOY),
    derivarEstadoItem(insumoJabon, [observacion('insumo-jabon', 5)], HOY),
  ]

  it('sugiere solo insumos activos en alerta sin un ítem pendiente que los referencie', () => {
    const lista = derivarEstadoLista({
      items: [item({ id: 'item-arena', itemDespensaId: 'insumo-arena' })],
      vinculos: [],
      comprasVigentesIds: [],
    })

    const sugerencias = sugerenciasDespensa({ estados, lista })

    expect(sugerencias.map((s) => s.id)).toEqual(['insumo-concentrado'])
  })

  it('vuelve a sugerir el insumo cuando el ítem que lo referencia ya está comprado', () => {
    const lista = derivarEstadoLista({
      items: [item({ id: 'item-arena', itemDespensaId: 'insumo-arena' })],
      vinculos: [vinculo({ id: 'v1', itemListaId: 'item-arena', compraId: 'compra-1' })],
      comprasVigentesIds: ['compra-1'],
    })

    const sugerencias = sugerenciasDespensa({ estados, lista })

    expect(sugerencias.map((s) => s.id)).toEqual(['insumo-concentrado', 'insumo-arena'])
  })

  it('nunca sugiere insumos sin alerta, inactivos o sin observación', () => {
    const sinAlerta = derivarEstadoItem(
      { ...insumoConcentrado, id: 'insumo-lleno' },
      [observacion('insumo-lleno', 90)],
      HOY,
    )
    const sinObservacion = derivarEstadoItem(
      { ...insumoConcentrado, id: 'insumo-nuevo' },
      [],
      HOY,
    )

    const sugerencias = sugerenciasDespensa({
      estados: [sinAlerta, sinObservacion, ...estados],
      lista: [],
    })

    expect(sugerencias.map((s) => s.id)).toEqual(['insumo-concentrado', 'insumo-arena'])
  })
})

describe('insumosParaAjuste', () => {
  const insumos = [insumoConcentrado, insumoArena, insumoJabon]

  it('devuelve los item_despensa_id distintos y activos de los ítems comprados', () => {
    const comprados = [
      item({ id: 'item-1', itemDespensaId: 'insumo-concentrado' }),
      item({ id: 'item-2', itemDespensaId: 'insumo-arena' }),
      item({ id: 'item-3', itemDespensaId: 'insumo-concentrado' }),
      item({ id: 'item-4', itemDespensaId: null }),
    ]

    expect(insumosParaAjuste({ itemsComprados: comprados, insumos })).toEqual([
      'insumo-concentrado',
      'insumo-arena',
    ])
  })

  it('excluye insumos inactivos y ítems eliminados', () => {
    const comprados = [
      item({ id: 'item-1', itemDespensaId: 'insumo-jabon' }),
      item({ id: 'item-2', itemDespensaId: 'insumo-arena', eliminadoEn: '2026-11-28T10:00:00Z' }),
    ]

    expect(insumosParaAjuste({ itemsComprados: comprados, insumos })).toEqual([])
  })
})

function derivado(
  id: string,
  seccion: ItemLista['seccion'],
  nombre = id,
): ItemListaDerivado {
  return {
    item: item({ id, nombre, seccion }),
    estado: 'pendiente',
    compraIds: [],
  }
}

describe('seccionDe', () => {
  it('usa la sección del ítem y cae en otros cuando el ítem es anterior a las secciones', () => {
    expect(seccionDe(item({ id: 'item-leche', seccion: 'lacteos' }))).toBe('lacteos')
    expect(seccionDe(item({ id: 'item-viejo', seccion: null }))).toBe('otros')
  })
})

describe('agruparPorSeccion', () => {
  it('agrupa en el orden del catálogo y omite los grupos vacíos', () => {
    const grupos = agruparPorSeccion([
      derivado('item-pan', 'panaderia'),
      derivado('item-tomate', 'frutas_verduras'),
      derivado('item-leche', 'lacteos'),
      derivado('item-arroz', 'despensa'),
    ])

    expect(grupos.map((grupo) => grupo.seccion)).toEqual([
      'frutas_verduras',
      'lacteos',
      'panaderia',
      'despensa',
    ])
    expect(grupos.map((grupo) => grupo.etiqueta)).toEqual([
      'Frutas y verduras',
      'Lácteos y huevos',
      'Panadería',
      'Despensa',
    ])
  })

  it('conserva el orden de entrada dentro de cada grupo', () => {
    const grupos = agruparPorSeccion([
      derivado('item-cebolla', 'frutas_verduras'),
      derivado('item-tomate', 'frutas_verduras'),
      derivado('item-papa', 'frutas_verduras'),
    ])

    expect(grupos).toHaveLength(1)
    expect(grupos[0]?.items.map((d) => d.item.id)).toEqual([
      'item-cebolla',
      'item-tomate',
      'item-papa',
    ])
  })

  it('muestra los ítems sin sección (anteriores a S3) en otros, al final', () => {
    const grupos = agruparPorSeccion([
      derivado('item-viejo', null),
      derivado('item-leche', 'lacteos'),
    ])

    expect(grupos.map((grupo) => grupo.seccion)).toEqual(['lacteos', 'otros'])
    expect(grupos[1]?.etiqueta).toBe('Otros')
    expect(grupos[1]?.items.map((d) => d.item.id)).toEqual(['item-viejo'])
  })

  it('devuelve una lista vacía cuando no hay ítems', () => {
    expect(agruparPorSeccion([])).toEqual([])
  })
})
