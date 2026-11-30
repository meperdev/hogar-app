import type { EstadoItemDespensa, ItemDespensa } from './mascotas'
import {
  SECCION_POR_DEFECTO,
  SECCIONES_LISTA,
  type SeccionLista,
} from './seccionesLista'

/**
 * Lista de mercado compartida del hogar (diseño del 29 nov 2026, S5). La lista
 * es intención: ningún ítem tiene monto y nada de aquí suma a un total.
 *
 * Comprado/pendiente es **derivado** (P4): se calcula con los vínculos y las
 * compras vigentes que el actor ve, nunca se guarda sobre el ítem. Un vínculo
 * solo se inserta (L2); anular la compra devuelve sus ítems a pendientes sin
 * escribir sobre ellos.
 */

export type ItemLista = {
  id: string
  hogarId: string
  nombre: string
  /** Texto libre corto, por ejemplo "2 kg". */
  cantidad: string | null
  /** Insumo de despensa del mismo hogar al que se refiere el ítem. */
  itemDespensaId: string | null
  /**
   * Pasillo de la lista (S2, S3); `null` en los ítems anteriores a las secciones,
   * que se muestran en "Otros". La sección es editable y no es la categoría de gasto.
   */
  seccion: SeccionLista | null
  /** Tombstone: con fecha, el ítem está eliminado y no aparece en la lista. */
  eliminadoEn: string | null
}

export type CompraItemLista = {
  id: string
  hogarId: string
  compraId: string
  itemListaId: string
  /** Pesos enteros `> 0`, solo informativo (L1). */
  precioReferencia: number | null
  eliminadoEn: string | null
}

export type EstadoItemLista = 'pendiente' | 'comprado'

export type ItemListaDerivado = {
  item: ItemLista
  estado: EstadoItemLista
  /** Compras vigentes que incluyeron el ítem, ordenadas por id. */
  compraIds: string[]
}

export type EntradaEstadoLista = {
  items: readonly ItemLista[]
  vinculos: readonly CompraItemLista[]
  /** Compras que no están anuladas; una anulada simplemente no entra al conjunto. */
  comprasVigentesIds: Iterable<string>
}

/**
 * Deriva el estado de cada ítem no eliminado (S6): comprado si al menos un
 * vínculo vigente apunta a una compra vigente. Devuelve las compras vinculadas
 * por ítem para que la UI pueda mostrar dónde se compró.
 */
export function derivarEstadoLista(e: EntradaEstadoLista): ItemListaDerivado[] {
  const vigentes = new Set(e.comprasVigentesIds)
  const comprasPorItem = new Map<string, Set<string>>()

  for (const vinculo of e.vinculos) {
    if (vinculo.eliminadoEn !== null) continue
    if (!vigentes.has(vinculo.compraId)) continue
    const compras = comprasPorItem.get(vinculo.itemListaId) ?? new Set<string>()
    compras.add(vinculo.compraId)
    comprasPorItem.set(vinculo.itemListaId, compras)
  }

  const derivados: ItemListaDerivado[] = []
  for (const item of e.items) {
    if (item.eliminadoEn !== null) continue
    const compraIds = [...(comprasPorItem.get(item.id) ?? [])].sort()
    derivados.push({
      item,
      estado: compraIds.length > 0 ? 'comprado' : 'pendiente',
      compraIds,
    })
  }
  return derivados
}

/** Sección visible de un ítem: la suya o "Otros" cuando es anterior a S3. */
export function seccionDe(item: Pick<ItemLista, 'seccion'>): SeccionLista {
  return item.seccion ?? SECCION_POR_DEFECTO
}

export type GrupoSeccionLista<T extends ItemListaDerivado = ItemListaDerivado> = {
  seccion: SeccionLista
  etiqueta: string
  items: T[]
}

/**
 * Agrupa la lista por pasillo (S5): grupos en el orden de `SECCIONES_LISTA`,
 * sin grupos vacíos y conservando el orden de entrada dentro de cada uno. Los
 * ítems sin sección caen en "Otros", que es el último del catálogo.
 */
export function agruparPorSeccion<T extends ItemListaDerivado>(
  items: readonly T[],
): GrupoSeccionLista<T>[] {
  const porSeccion = new Map<SeccionLista, T[]>()

  for (const derivado of items) {
    const seccion = seccionDe(derivado.item)
    const grupo = porSeccion.get(seccion)
    if (grupo === undefined) porSeccion.set(seccion, [derivado])
    else grupo.push(derivado)
  }

  const grupos: GrupoSeccionLista<T>[] = []
  for (const { id, etiqueta } of SECCIONES_LISTA) {
    const delGrupo = porSeccion.get(id)
    if (delGrupo === undefined || delGrupo.length === 0) continue
    grupos.push({ seccion: id, etiqueta, items: delGrupo })
  }
  return grupos
}

export type EntradaSugerenciasDespensa = {
  /** Estados derivados con `derivarEstadoItem` (incluyen `alerta`). */
  estados: readonly EstadoItemDespensa[]
  /** Lista derivada con `derivarEstadoLista`. */
  lista: readonly ItemListaDerivado[]
}

/**
 * Sugerencias de la lista (S7): insumos de despensa activos en alerta que
 * ningún ítem pendiente referencia. Derivado: no se guarda nada.
 */
export function sugerenciasDespensa(e: EntradaSugerenciasDespensa): ItemDespensa[] {
  const pendientes = new Set<string>()
  for (const derivado of e.lista) {
    if (derivado.estado !== 'pendiente') continue
    if (derivado.item.itemDespensaId !== null) pendientes.add(derivado.item.itemDespensaId)
  }

  return e.estados
    .filter((estado) => estado.item.activo && estado.alerta && !pendientes.has(estado.item.id))
    .map((estado) => estado.item)
}

export type EntradaInsumosParaAjuste = {
  /** Filas `ItemLista` incluidas en la compra recién guardada. */
  itemsComprados: readonly ItemLista[]
  /** Insumos de despensa del hogar, para saber cuáles siguen activos. */
  insumos: readonly ItemDespensa[]
}

/**
 * Insumos a los que se les puede ofrecer el ajuste al 100 % después de la
 * compra (S4, diseño del 29 nov 2026): los `item_despensa_id` distintos y
 * activos de los ítems comprados. Armar el ajuste es de `construirLoteAjusteNivel`.
 */
export function insumosParaAjuste(e: EntradaInsumosParaAjuste): string[] {
  const activos = new Set(e.insumos.filter((insumo) => insumo.activo).map((insumo) => insumo.id))
  const vistos = new Set<string>()
  const ids: string[] = []

  for (const item of e.itemsComprados) {
    if (item.eliminadoEn !== null) continue
    const insumoId = item.itemDespensaId
    if (insumoId === null || !activos.has(insumoId) || vistos.has(insumoId)) continue
    vistos.add(insumoId)
    ids.push(insumoId)
  }
  return ids
}
