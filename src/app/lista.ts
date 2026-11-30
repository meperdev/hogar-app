import type { GrupoSeccionLista, ItemListaDerivado } from '../domain/lista'
import type { CategoriaEstadoDespensa, ItemDespensa } from '../domain/mascotas'
import type { SeccionLista } from '../domain/seccionesLista'

/**
 * Contrato de la capa `app` para la lista de mercado (S1, S5, S7, S8).
 *
 * La UI (`src/ui/**`) solo habla con `ControladorLista`; nunca con Dexie ni
 * Supabase. La lista es intención: ningún ítem tiene monto y nada de aquí suma
 * a un total. `precioReferencia` es solo informativo (L1) y el carrito es
 * estado local del dispositivo, no replicado (S5).
 */

/** Vínculo del carrito con el precio estimado que el usuario anotó (opcional). */
export type LineaCarrito = {
  itemListaId: string
  nombre: string
  cantidad: string | null
  itemDespensaId: string | null
  /** Pesos enteros `> 0` o `null`; nunca entra en ningún total (L1). */
  precioReferencia: number | null
}

/**
 * Ítem de la lista con su estado derivado (comprado ⇔ ≥1 vínculo a una compra
 * vigente) y su estado local de carrito.
 */
export type ItemListaVista = ItemListaDerivado & {
  /** `seq` del servidor; `null` si el alta aún no salió del outbox local. */
  seq: number | null
  enCarrito: boolean
  precioReferencia: number | null
}

/** Insumo de despensa en alerta que todavía no está pendiente en la lista (S7). */
export type SugerenciaLista = {
  item: ItemDespensa
  nivelActual: number | null
  estado: CategoriaEstadoDespensa
}

/** Estado del outbox de la lista, para que la UI muestre el aviso de sincronización. */
export type EstadoSincronizacionLista = {
  pendientes: number
  /** Lotes rechazados por el servidor, con su motivo en español. */
  rechazados: { loteId: string; motivo: string }[]
}

export type VistaLista = {
  /** Hoy civil en America/Bogota. */
  hoy: string
  /** `true` cuando los datos vienen de la copia local. */
  sinConexion: boolean
  pendientes: ItemListaVista[]
  /**
   * Pendientes agrupados por pasillo en el orden del catálogo (S5), sin grupos
   * vacíos. `pendientes` se conserva para compatibilidad y suma los mismos ítems.
   */
  secciones: GrupoSeccionLista<ItemListaVista>[]
  /** Comprados con al menos un vínculo vigente, ordenados por nombre. */
  comprados: ItemListaVista[]
  sugerencias: SugerenciaLista[]
  carrito: LineaCarrito[]
  sincronizacion: EstadoSincronizacionLista
}

export type EntradaAgregarItem = {
  nombre: string
  /** Texto libre corto, por ejemplo "2 kg". */
  cantidad?: string | null | undefined
  /** Insumo de despensa del mismo hogar al que se refiere el ítem. */
  itemDespensaId?: string | null | undefined
  /**
   * Pasillo de la lista. Sin ella se usa `sugerirSeccion(nombre)`; `null`
   * explícito deja el ítem en "Otros".
   */
  seccion?: SeccionLista | null | undefined
}

export type ResultadoAgregarItem = {
  itemListaId: string
  /** `true` si el alta quedó en el outbox y se enviará al recuperar red. */
  sinConexion: boolean
}

/**
 * Resultado de eliminar un ítem (S8). Un conflicto de versión nunca se
 * resuelve en silencio: la UI debe refrescar la lista y mostrar el aviso.
 */
export type ResultadoEliminarItem =
  | { estado: 'eliminado'; sinConexion: boolean }
  | { estado: 'conflicto'; mensaje: string }
  | { estado: 'error'; mensaje: string }

/**
 * Resultado de mover un ítem de sección (S5). Es local primero: el movimiento
 * queda visible al instante y su lote sale en segundo plano; un `conflicto` del
 * servidor aparece después en `sincronizacion.rechazados`.
 */
export type ResultadoMoverSeccion =
  | { estado: 'movido'; sinConexion: boolean }
  | { estado: 'error'; mensaje: string }

/** Resultado por insumo del ajuste al 100 % ofrecido después de la compra (S4). */
export type ResultadoAjuste = {
  itemDespensaId: string
  estado: 'aplicado' | 'rechazado'
  mensaje?: string
}

export class ErrorLista extends Error {
  readonly campo: string

  constructor(campo: string, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorLista'
    this.campo = campo
  }
}

/**
 * Lo que usa la UI. Se obtiene con `servicios.lista(alcance)`.
 */
export interface ControladorLista {
  /** Datos remotos (o la copia local sin red) con estado derivado y carrito local. */
  cargar(): Promise<VistaLista>
  /**
   * Vista armada solo con la copia local (instantánea + outbox + carrito), sin
   * red: la pantalla la pinta al instante tras cada cambio y mientras `cargar`
   * revalida. `null` si todavía no hay copia local.
   */
  vistaLocal(): Promise<VistaLista | null>
  /** Agrega un ítem a la lista; el alta queda visible incluso sin red. */
  agregarItem(entrada: EntradaAgregarItem): Promise<ResultadoAgregarItem>
  /** Un toque: agrega a la lista el insumo de despensa sugerido. */
  agregarSugerencia(item: ItemDespensa): Promise<ResultadoAgregarItem>
  /** Tombstone con el `seq` observado; un conflicto se devuelve tipado (S8). */
  eliminarItem(itemListaId: string): Promise<ResultadoEliminarItem>
  /**
   * Mueve el ítem a otro pasillo (S5). Decide con la copia local: si el alta aún
   * no salió, reescribe su sección; si ya tiene `seq`, encola el lote
   * `item_lista_seccion` y la revalidación lo envía en segundo plano.
   */
  moverSeccion(itemListaId: string, seccion: SeccionLista): Promise<ResultadoMoverSeccion>
  /** Marca el ítem en el carrito local (S5); el precio es opcional y estimado. */
  marcarEnCarrito(itemListaId: string, precioReferencia?: number | null): Promise<void>
  desmarcarCarrito(itemListaId: string): Promise<void>
  /** Cambia el precio estimado de una línea ya marcada; `null` lo borra (L1). */
  fijarPrecioReferencia(itemListaId: string, precioReferencia: number | null): Promise<void>
  /** Vacía el carrito local; la UI lo llama al confirmar el guardado de la compra. */
  limpiarCarrito(): Promise<void>
  /**
   * Insumos de despensa a los que ofrecer el ajuste al 100 % después de
   * guardar la compra (S4). Derivado de los ítems comprados y de los insumos
   * activos; no escribe nada.
   */
  insumosParaAjusteTrasCompra(itemListaIds: readonly string[]): Promise<string[]>
  /**
   * Envía un lote `ajuste` al 100 % por cada insumo, cada uno en su propio lote
   * por el camino de despensa (`sync_push_mascotas`). Informa el resultado por
   * insumo: un fallo no cancela los demás.
   */
  ajustarInsumos(itemDespensaIds: readonly string[]): Promise<ResultadoAjuste[]>
}
