import {
  construirLoteCompra,
  ErrorLote,
  VERSION_ESQUEMA,
  type CampoLote,
  type EntradaLoteCompra,
  type LoteCompra,
} from './loteCompra'
import { esSeccionLista, type SeccionLista } from './seccionesLista'

/**
 * Lotes de la lista de mercado (diseño del 29 nov 2026, S5, S8). Los ítems
 * viajan por su propia RPC (`sync_push_lista`): alta, tombstone y cambio de
 * sección con el `base_seq` que vio el cliente. La compra y sus vínculos viajan por el
 * `sync_push` de siempre, que gana un arreglo opcional `compra_item_lista`;
 * así se reutiliza toda la validación e idempotencia de la compra.
 *
 * Los montos son enteros en COP y `precio_referencia` nunca entra a
 * `monto_total` ni a ningún total (L1). El vínculo solo se inserta (L2) y
 * solo se admite con compras del hogar (L3, S8).
 */

export const MAX_ITEMS_LISTA = 50
export const MAX_NOMBRE_LISTA = 80
export const MAX_CANTIDAD_LISTA = 40
export const MAX_ITEMS_COMPRA = 200

export type CampoLoteLista =
  | 'nombre'
  | 'cantidad'
  | 'seccion'
  | 'items'
  | 'ambito'
  | 'seleccion'
  | 'precioReferencia'
  | CampoLote

export class ErrorLoteLista extends Error {
  readonly campo: CampoLoteLista

  constructor(campo: CampoLoteLista, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorLoteLista'
    this.campo = campo
  }
}

export type FilaItemLista = {
  id: string
  nombre: string
  cantidad: string | null
  item_despensa_id: string | null
  seccion: SeccionLista | null
  base_seq: null
}

export type FilaItemListaEliminar = {
  id: string
  base_seq: number
}

/** Mover un ítem de sección: el `base_seq` que vio el cliente detecta el conflicto. */
export type FilaItemListaSeccion = {
  id: string
  seccion: SeccionLista
  base_seq: number
}

export type FilaCompraItemLista = {
  id: string
  compra_id: string
  item_lista_id: string
  precio_referencia: number | null
  base_seq: null
}

export type LoteItemListaAlta = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'item_lista_alta'
  filas: { item_lista: FilaItemLista[] }
}

export type LoteItemListaEliminar = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'item_lista_eliminar'
  filas: { item_lista: FilaItemListaEliminar[] }
}

export type LoteItemListaSeccion = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'item_lista_seccion'
  filas: { item_lista: FilaItemListaSeccion[] }
}

export type LoteLista = LoteItemListaAlta | LoteItemListaEliminar | LoteItemListaSeccion

/**
 * La compra más sus vínculos conserva el sobre de `construirLoteCompra` y solo
 * agrega la clave `compra_item_lista`; así el `sync_push` existente la acepta.
 */
export type LoteCompraLista = LoteCompra & {
  filas: LoteCompra['filas'] & { compra_item_lista: FilaCompraItemLista[] }
}

export type EntradaItemLista = {
  nombre: string
  cantidad?: string | null | undefined
  itemDespensaId?: string | null | undefined
  /** Pasillo de la lista (S2, S3); sin ella el ítem queda en "Otros". */
  seccion?: SeccionLista | null | undefined
}

export type ItemListaConSeq = {
  id: string
  /** `seq` que el cliente vio al eliminar; el servidor detecta el conflicto. */
  seq: number
}

export type ItemListaConSeqYSeccion = {
  id: string
  /** `seq` que el cliente vio; sin `seq` del servidor el ítem no se puede mover. */
  seq: number
  seccion: SeccionLista
}

export type ItemSeleccionado = {
  itemListaId: string
  /** Estimado informativo por ítem; nunca suma a un total (L1). */
  precioReferencia?: number | null | undefined
}

function validarCantidadFilas(cantidad: number): void {
  if (cantidad < 1 || cantidad > MAX_ITEMS_LISTA) {
    throw new ErrorLoteLista('items', `Envía entre 1 y ${MAX_ITEMS_LISTA} ítems`)
  }
}

function verificarIdsUnicos(
  ids: readonly string[],
  campo: CampoLoteLista = 'items',
): void {
  if (new Set(ids).size !== ids.length) {
    throw new ErrorLoteLista(campo, 'Hay ítems repetidos en el lote')
  }
}

function validarNombreItem(nombre: string): string {
  const limpio = nombre.trim()
  // `char_length` en PostgreSQL cuenta puntos de código: un emoji es 1.
  const largo = [...limpio].length
  if (largo < 1 || largo > MAX_NOMBRE_LISTA) {
    throw new ErrorLoteLista(
      'nombre',
      `Ingresa el nombre del ítem entre 1 y ${MAX_NOMBRE_LISTA} caracteres`,
    )
  }
  return limpio
}

function validarCantidad(cantidad: string | null | undefined): string | null {
  if (cantidad === null || cantidad === undefined) return null
  const limpio = cantidad.trim()
  if (limpio === '') return null
  // Paridad con `char_length` (puntos de código), no con unidades UTF-16.
  if ([...limpio].length > MAX_CANTIDAD_LISTA) {
    throw new ErrorLoteLista(
      'cantidad',
      `La cantidad admite hasta ${MAX_CANTIDAD_LISTA} caracteres`,
    )
  }
  return limpio
}

/** Sección obligatoria: debe ser uno de los ids del catálogo (S2). */
function validarSeccion(seccion: unknown): SeccionLista {
  if (!esSeccionLista(seccion)) {
    throw new ErrorLoteLista('seccion', 'Elige una sección válida para el ítem')
  }
  return seccion
}

/** En el alta la sección es opcional: `null` deja el ítem en "Otros". */
function validarSeccionOpcional(seccion: unknown): SeccionLista | null {
  if (seccion === null || seccion === undefined) return null
  return validarSeccion(seccion)
}

export function construirLoteItemListaAlta(
  e: { hogarId: string; items: readonly EntradaItemLista[] },
  nuevoId: () => string,
): LoteItemListaAlta {
  validarCantidadFilas(e.items.length)

  const filas: FilaItemLista[] = e.items.map((item) => ({
    id: nuevoId(),
    nombre: validarNombreItem(item.nombre),
    cantidad: validarCantidad(item.cantidad),
    item_despensa_id: item.itemDespensaId ?? null,
    seccion: validarSeccionOpcional(item.seccion),
    base_seq: null,
  }))
  verificarIdsUnicos(filas.map((fila) => fila.id))

  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'item_lista_alta',
    filas: { item_lista: filas },
  }
}

export function construirLoteItemListaEliminar(
  e: { hogarId: string; items: readonly ItemListaConSeq[] },
  nuevoId: () => string,
): LoteItemListaEliminar {
  validarCantidadFilas(e.items.length)
  verificarIdsUnicos(e.items.map((item) => item.id))

  for (const item of e.items) {
    if (!Number.isSafeInteger(item.seq) || item.seq < 1) {
      throw new ErrorLoteLista('items', 'La versión del ítem no es válida: recarga la lista')
    }
  }

  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'item_lista_eliminar',
    filas: {
      item_lista: e.items.map((item) => ({ id: item.id, base_seq: item.seq })),
    },
  }
}

/**
 * Mueve ítems a otra sección (S3, S5). Viaja por `sync_push_lista` como
 * `item_lista_seccion` con el `base_seq` que vio el cliente: el servidor
 * rechaza el lote completo con `conflicto` si la fila cambió. Un ítem que aún
 * no tiene `seq` del servidor (alta todavía en el outbox) no se puede mover por
 * esta vía y se rechaza con error tipado.
 */
export function construirLoteItemListaSeccion(
  e: { hogarId: string; items: readonly ItemListaConSeqYSeccion[] },
  nuevoId: () => string,
): LoteItemListaSeccion {
  validarCantidadFilas(e.items.length)
  verificarIdsUnicos(e.items.map((item) => item.id))

  const filas: FilaItemListaSeccion[] = e.items.map((item) => {
    if (!Number.isSafeInteger(item.seq) || item.seq < 1) {
      throw new ErrorLoteLista('items', 'La versión del ítem no es válida: recarga la lista')
    }
    return { id: item.id, seccion: validarSeccion(item.seccion), base_seq: item.seq }
  })

  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'item_lista_seccion',
    filas: { item_lista: filas },
  }
}

/**
 * Compra de la salida de mercado: construye el lote de la compra con
 * `construirLoteCompra` (no repite su validación) y le agrega un vínculo por
 * ítem marcado, todos apuntando a la compra del lote.
 */
export function construirLoteCompraLista(
  entrada: EntradaLoteCompra,
  itemsSeleccionados: readonly ItemSeleccionado[],
  nuevoId: () => string,
): LoteCompraLista {
  if (entrada.ambito !== 'hogar') {
    throw new ErrorLoteLista('ambito', 'La lista solo se vincula a compras del hogar')
  }
  if (itemsSeleccionados.length === 0) {
    throw new ErrorLoteLista('seleccion', 'Marca al menos un ítem para registrar la compra')
  }
  if (itemsSeleccionados.length > MAX_ITEMS_COMPRA) {
    throw new ErrorLoteLista('seleccion', `Puedes vincular hasta ${MAX_ITEMS_COMPRA} ítems por compra`)
  }
  verificarIdsUnicos(
    itemsSeleccionados.map((seleccion) => seleccion.itemListaId),
    'seleccion',
  )

  for (const seleccion of itemsSeleccionados) {
    const precio = seleccion.precioReferencia ?? null
    if (precio !== null && (!Number.isSafeInteger(precio) || precio <= 0)) {
      throw new ErrorLoteLista(
        'precioReferencia',
        'El precio de referencia debe ser un entero mayor a $0',
      )
    }
  }

  let base: LoteCompra
  try {
    base = construirLoteCompra(entrada, nuevoId)
  } catch (error) {
    if (error instanceof ErrorLote) {
      throw new ErrorLoteLista(error.campo, error.message)
    }
    throw error
  }

  const compraId = base.filas.compra[0].id
  return {
    ...base,
    filas: {
      ...base.filas,
      compra_item_lista: itemsSeleccionados.map((seleccion) => ({
        id: nuevoId(),
        compra_id: compraId,
        item_lista_id: seleccion.itemListaId,
        precio_referencia: seleccion.precioReferencia ?? null,
        base_seq: null,
      })),
    },
  }
}
