import { esFechaCivil } from './fechas'
import {
  construirLoteCompra,
  ErrorLote,
  VERSION_ESQUEMA,
  type AmbitoCompra,
  type FilaCompra,
  type FilaCosto,
  type FilaCuota,
  type FilaPlan,
  type PagoCompra,
} from './loteCompra'
import type { ColorMascota, EspecieMascota, OrigenNivel, TipoInsumo } from './mascotas'
import {
  esColorMascota,
  esEspecieMascota,
  MAX_COLORES_MASCOTA,
} from './mascotas'

export type CampoLoteMascotas =
  | 'nombre'
  | 'especie'
  | 'colores'
  | 'version'
  | 'fechaNacimiento'
  | 'frecuenciaDias'
  | 'umbralAlertaPct'
  | 'montoHabitual'
  | 'nivelPct'
  | 'fecha'
  | 'mascota'
  | 'monto'
  | 'medio'
  | 'cuotas'
  | 'descripcion'
  | 'ambito'

export class ErrorLoteMascotas extends Error {
  readonly campo: CampoLoteMascotas

  constructor(campo: CampoLoteMascotas, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorLoteMascotas'
    this.campo = campo
  }
}

export type FilaMascota = {
  id: string
  nombre: string
  especie: EspecieMascota
  fecha_nacimiento: string | null
  /** Legacy first color, kept so older servers/clients still read something. */
  color: ColorMascota | null
  colores: ColorMascota[]
  activa: true
}

/** Edit of a pet (S13): the editable fields plus the version the client saw. */
export type FilaMascotaEditar = {
  id: string
  nombre: string
  especie: EspecieMascota
  color: ColorMascota | null
  colores: ColorMascota[]
  base_seq: number
}

/** Delete of a pet (S5): the version guard is the same as an edit. */
export type FilaMascotaEliminar = {
  id: string
  base_seq: number
}

export type FilaItemDespensa = {
  id: string
  mascota_id: string | null
  mascota_ids?: string[] | undefined
  nombre: string
  tipo: TipoInsumo
  categoria_id: string
  frecuencia_dias: number | null
  umbral_alerta_pct: number
  monto_habitual: number | null
  activo: true
}

export type FilaNivelDespensa = {
  id: string
  item_despensa_id: string
  compra_id: string | null
  fecha: string
  nivel_pct: number
  origen: OrigenNivel
}

export type FilaCompraDespensa = FilaCompra & {
  item_despensa_id: string
  mascota_id: string | null
}

export type LoteMascota = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'mascota'
  filas: { mascota: [FilaMascota] }
}

export type LoteMascotaEditar = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'mascota_editar'
  filas: { mascota: [FilaMascotaEditar] }
}

export type LoteMascotaEliminar = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'mascota_eliminar'
  filas: { mascota: [FilaMascotaEliminar] }
}

export type LoteItemDespensa = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'item_despensa'
  filas: { item_despensa: [FilaItemDespensa] }
}

export type LoteAjusteNivel = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'ajuste_nivel'
  filas: { nivel_despensa: [FilaNivelDespensa] }
}

export type LoteRecompra = {
  lote_id: string
  hogar_id: string
  schema_version: typeof VERSION_ESQUEMA
  tipo: 'recompra'
  actualizar_monto_habitual: boolean
  filas: {
    compra: [FilaCompraDespensa]
    plan_de_cuotas: FilaPlan[]
    cuota: FilaCuota[]
    costo_financiero: FilaCosto[]
    nivel_despensa: [FilaNivelDespensa]
  }
}

export type LoteMascotas =
  | LoteMascota
  | LoteMascotaEditar
  | LoteMascotaEliminar
  | LoteItemDespensa
  | LoteAjusteNivel
  | LoteRecompra

function validarNombreVisible(nombre: string, etiqueta: string): string {
  const limpio = nombre.trim()
  if (limpio.length < 1 || limpio.length > 80) {
    throw new ErrorLoteMascotas('nombre', `Ingresa ${etiqueta} entre 1 y 80 caracteres`)
  }
  return limpio
}

/**
 * Fields shared by pet creation and edit: a visible name, a known species and
 * an ordered color profile of at most three known ids. Both lots validate
 * through this one function so the two paths cannot drift apart.
 */
function validarCamposMascota(e: {
  nombre: string
  especie: EspecieMascota
  colores: ColorMascota[]
}): { nombre: string; especie: EspecieMascota; color: ColorMascota | null; colores: ColorMascota[] } {
  if (!esEspecieMascota(e.especie)) {
    throw new ErrorLoteMascotas('especie', 'La especie de la mascota no es válida')
  }
  if (!Array.isArray(e.colores) || e.colores.length > MAX_COLORES_MASCOTA) {
    throw new ErrorLoteMascotas('colores', 'La mascota admite hasta 3 colores')
  }
  for (const color of e.colores) {
    if (!esColorMascota(color)) {
      throw new ErrorLoteMascotas('colores', 'El color de la mascota no es válido')
    }
  }
  if (new Set(e.colores).size !== e.colores.length) {
    throw new ErrorLoteMascotas('colores', 'No repitas el mismo color en la mascota')
  }
  return {
    nombre: validarNombreVisible(e.nombre, 'el nombre de la mascota'),
    especie: e.especie,
    color: e.colores[0] ?? null,
    colores: [...e.colores],
  }
}

export function construirLoteMascota(
  e: {
    hogarId: string
    nombre: string
    especie: EspecieMascota
    fechaNacimiento: string | null
    colores?: ColorMascota[]
  },
  nuevoId: () => string,
): LoteMascota {
  const campos = validarCamposMascota({
    nombre: e.nombre,
    especie: e.especie,
    colores: e.colores ?? [],
  })
  if (e.fechaNacimiento !== null && !esFechaCivil(e.fechaNacimiento)) {
    throw new ErrorLoteMascotas('fechaNacimiento', 'La fecha de nacimiento no es válida')
  }
  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'mascota',
    filas: {
      mascota: [
        {
          id: nuevoId(),
          nombre: campos.nombre,
          especie: campos.especie,
          fecha_nacimiento: e.fechaNacimiento,
          color: campos.color,
          colores: campos.colores,
          activa: true,
        },
      ],
    },
  }
}

/**
 * Edits a pet (S13) through `sync_push_mascotas` with the `base_seq` the client
 * saw: the server rejects the whole lot with `conflicto` if another device
 * changed the row first, the same check the market list uses for its items.
 */
export function construirLoteEditarMascota(
  e: {
    hogarId: string
    mascotaId: string
    nombre: string
    especie: EspecieMascota
    colores: ColorMascota[]
    baseSeq: number
  },
  nuevoId: () => string,
): LoteMascotaEditar {
  if (!Number.isSafeInteger(e.baseSeq) || e.baseSeq < 1) {
    throw new ErrorLoteMascotas('version', 'La versión de la mascota no es válida: recarga la despensa')
  }
  const campos = validarCamposMascota({
    nombre: e.nombre,
    especie: e.especie,
    colores: e.colores,
  })
  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'mascota_editar',
    filas: {
      mascota: [
        {
          id: e.mascotaId,
          nombre: campos.nombre,
          especie: campos.especie,
          color: campos.color,
          colores: campos.colores,
          base_seq: e.baseSeq,
        },
      ],
    },
  }
}

/**
 * Deletes a pet (S5) with the same `base_seq` guard as an edit. The server
 * soft-deletes it and releases its ownership from pantry items; purchases keep
 * their historical pet id.
 */
export function construirLoteEliminarMascota(
  e: {
    hogarId: string
    mascotaId: string
    baseSeq: number
  },
  nuevoId: () => string,
): LoteMascotaEliminar {
  if (!Number.isSafeInteger(e.baseSeq) || e.baseSeq < 1) {
    throw new ErrorLoteMascotas('version', 'La versión de la mascota no es válida: recarga la despensa')
  }
  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'mascota_eliminar',
    filas: {
      mascota: [
        {
          id: e.mascotaId,
          base_seq: e.baseSeq,
        },
      ],
    },
  }
}

export function construirLoteItemDespensa(
  e: {
    hogarId: string
    mascotaId: string | null
    mascotaIds?: string[] | undefined
    nombre: string
    tipo: TipoInsumo
    categoriaId: string
    frecuenciaDias: number | null
    umbralAlertaPct: number
    montoHabitual: number | null
  },
  nuevoId: () => string,
): LoteItemDespensa {
  const nombre = validarNombreVisible(e.nombre, 'el nombre del insumo')
  if (
    e.frecuenciaDias !== null
    && (!Number.isSafeInteger(e.frecuenciaDias) || e.frecuenciaDias <= 0 || e.frecuenciaDias > 32767)
  ) {
    throw new ErrorLoteMascotas('frecuenciaDias', 'La frecuencia en días debe ser mayor a 0')
  }
  if (!Number.isSafeInteger(e.umbralAlertaPct) || e.umbralAlertaPct < 0 || e.umbralAlertaPct > 100) {
    throw new ErrorLoteMascotas('umbralAlertaPct', 'El umbral de alerta debe estar entre 0 y 100 %')
  }
  if (e.montoHabitual !== null && (!Number.isSafeInteger(e.montoHabitual) || e.montoHabitual <= 0)) {
    throw new ErrorLoteMascotas('montoHabitual', 'El monto habitual debe ser un entero mayor a $0')
  }
  const mascotaIds = [
    ...new Set((e.mascotaIds ?? (e.mascotaId ? [e.mascotaId] : [])).filter(Boolean)),
  ]
  const mascotaId = mascotaIds.length === 1 ? mascotaIds[0]! : null

  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'item_despensa',
    filas: {
      item_despensa: [
        {
          id: nuevoId(),
          mascota_id: mascotaId,
          mascota_ids: mascotaIds,
          nombre,
          tipo: e.tipo,
          categoria_id: e.categoriaId,
          frecuencia_dias: e.frecuenciaDias,
          umbral_alerta_pct: e.umbralAlertaPct,
          monto_habitual: e.montoHabitual,
          activo: true,
        },
      ],
    },
  }
}

export function construirLoteAjusteNivel(
  e: {
    hogarId: string
    itemDespensaId: string
    fecha: string
    nivelPct: number
  },
  nuevoId: () => string,
): LoteAjusteNivel {
  if (!esFechaCivil(e.fecha)) {
    throw new ErrorLoteMascotas('fecha', 'La fecha del ajuste no es válida')
  }
  if (!Number.isSafeInteger(e.nivelPct) || e.nivelPct < 0 || e.nivelPct > 100) {
    throw new ErrorLoteMascotas('nivelPct', 'El nivel observado debe estar entre 0 y 100 %')
  }

  return {
    lote_id: nuevoId(),
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'ajuste_nivel',
    filas: {
      nivel_despensa: [
        {
          id: nuevoId(),
          item_despensa_id: e.itemDespensaId,
          compra_id: null,
          fecha: e.fecha,
          nivel_pct: e.nivelPct,
          origen: 'ajuste',
        },
      ],
    },
  }
}

export function construirLoteRecompra(
  e: {
    hogarId: string
    actorId: string
    itemId: string
    itemMascotaId: string | null
    mascotaId: string | null
    categoriaId: string
    fecha: string
    descripcion: string
    monto: number
    ambito: AmbitoCompra
    pago: PagoCompra
    actualizarMontoHabitual: boolean
  },
  nuevoId: () => string,
): LoteRecompra {
  if (e.itemMascotaId !== null && e.mascotaId !== e.itemMascotaId) {
    throw new ErrorLoteMascotas('mascota', 'La mascota debe coincidir con la del insumo')
  }
  // I23: una compra personal nunca actualiza el monto habitual compartido.
  if (e.ambito === 'personal' && e.actualizarMontoHabitual) {
    throw new ErrorLoteMascotas(
      'ambito',
      'Una compra personal no puede modificar el monto habitual compartido del insumo',
    )
  }

  let base
  try {
    base = construirLoteCompra(
      {
        hogarId: e.hogarId,
        actorId: e.actorId,
        fecha: e.fecha,
        descripcion: e.descripcion,
        monto: e.monto,
        categoriaId: e.categoriaId,
        ambito: e.ambito,
        pago: e.pago,
        factura: null,
        alias: null,
      },
      nuevoId,
    )
  } catch (error) {
    if (error instanceof ErrorLote) {
      throw new ErrorLoteMascotas(error.campo, error.message)
    }
    throw error
  }

  const compraBase = base.filas.compra[0]
  return {
    lote_id: base.lote_id,
    hogar_id: e.hogarId,
    schema_version: VERSION_ESQUEMA,
    tipo: 'recompra',
    actualizar_monto_habitual: e.ambito === 'hogar' ? e.actualizarMontoHabitual : false,
    filas: {
      compra: [
        {
          ...compraBase,
          item_despensa_id: e.itemId,
          mascota_id: e.mascotaId,
        },
      ],
      plan_de_cuotas: base.filas.plan_de_cuotas,
      cuota: base.filas.cuota,
      costo_financiero: base.filas.costo_financiero,
      nivel_despensa: [
        {
          id: nuevoId(),
          item_despensa_id: e.itemId,
          compra_id: compraBase.id,
          fecha: compraBase.fecha,
          nivel_pct: 100,
          origen: 'compra',
        },
      ],
    },
  }
}
