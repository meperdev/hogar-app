import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type {
  DatosLista,
  ItemListaLeido,
  LineaCarritoGuardada,
  ListaPort,
  MotivoRechazoLista,
} from '../app/controladorLista'
import type { EstadoSincronizacionLista } from '../app/lista'
import type { CompraItemLista } from '../domain/lista'
import type { LoteLista } from '../domain/loteLista'
import type { ItemDespensa, ObservacionNivel } from '../domain/mascotas'
import { esSeccionLista } from '../domain/seccionesLista'
import type { OrdenListaCompra } from './compraRapida'
import type { BaseActorDexie, EntradaOutbox, EntradaOutboxLista } from './db'
import { esRechazoLoteAjeno, MENSAJE_LOTE_AJENO } from '../app/loteAjeno'

/**
 * Adaptador de datos de la lista de mercado (S5, S8): Supabase por RLS con la
 * RPC `sync_push_lista` para altas y tombstones de ítems; Dexie como copia
 * local por actor con outbox propio de la lista y el carrito en
 * `preferencias` (estado local, no replicado).
 *
 * Los vínculos de compra viajan dentro del lote de la compra (`sync_push`) y
 * solo se leen aquí: los lotes de compra aún pendientes en el outbox se
 * fusionan para que sus ítems aparezcan comprados al instante.
 */

// ---------------------------------------------------------------------------
// Contrato del remoto
// ---------------------------------------------------------------------------

export type ResultadoRemotoLista =
  | { estado: 'aplicado' }
  | { estado: 'rechazado'; motivo: MotivoRechazoLista; detalle?: string }

export interface RemotoLista {
  leer(hogarId: string): Promise<DatosLista>
  enviarLote(lote: LoteLista): Promise<ResultadoRemotoLista>
}

const esquemaItemLista = z.object({
  id: z.uuid(),
  hogar_id: z.uuid(),
  nombre: z.string(),
  cantidad: z.string().nullable(),
  item_despensa_id: z.uuid().nullable(),
  seccion: z.string().nullable(),
  eliminado_en: z.string().nullable(),
  seq: z.number().int(),
})

const esquemaCompraItemLista = z.object({
  id: z.uuid(),
  hogar_id: z.uuid(),
  compra_id: z.uuid(),
  item_lista_id: z.uuid(),
  precio_referencia: z.number().int().nullable(),
  eliminado_en: z.string().nullable(),
})

const esquemaCompraAmbito = z.object({
  id: z.uuid(),
  ambito: z.enum(['hogar', 'personal']),
})

const esquemaItemDespensa = z.object({
  id: z.uuid(),
  mascota_id: z.uuid().nullable(),
  nombre: z.string(),
  tipo: z.enum(['comida', 'higiene', 'salud', 'otro']),
  categoria_id: z.uuid(),
  frecuencia_dias: z.number().int().nullable(),
  umbral_alerta_pct: z.number().int(),
  monto_habitual: z.number().int().nullable(),
  activo: z.boolean(),
})

const esquemaNivelDespensa = z.object({
  id: z.uuid(),
  item_despensa_id: z.uuid(),
  compra_id: z.uuid().nullable(),
  fecha: z.string(),
  nivel_pct: z.number().int(),
  origen: z.enum(['compra', 'ajuste']),
})

const esquemaResultadoLista = z.discriminatedUnion('estado', [
  z.object({
    estado: z.literal('aplicado'),
    filas: z.array(z.object({ tabla: z.string(), id: z.uuid(), seq: z.number().int() })),
  }),
  z.object({
    estado: z.literal('rechazado'),
    motivo: z.enum(['conflicto', 'invalido', 'no_autorizado', 'actualizar_app', 'duplicado']),
    detalle: z.string().optional(),
  }),
])

export function crearRemotoLista(cliente: SupabaseClient): RemotoLista {
  return {
    async leer(hogarId) {
      const [itemsRes, vinculosRes, comprasRes, insumosRes, nivelesRes] = await Promise.all([
        cliente.from('item_lista')
          .select('id,hogar_id,nombre,cantidad,item_despensa_id,seccion,eliminado_en,seq')
          .eq('hogar_id', hogarId).is('eliminado_en', null),
        cliente.from('compra_item_lista')
          .select('id,hogar_id,compra_id,item_lista_id,precio_referencia,eliminado_en')
          .eq('hogar_id', hogarId).is('eliminado_en', null),
        cliente.from('compra').select('id,ambito')
          .eq('hogar_id', hogarId).is('eliminado_en', null),
        cliente.from('item_despensa')
          .select('id,mascota_id,nombre,tipo,categoria_id,frecuencia_dias,umbral_alerta_pct,monto_habitual,activo')
          .eq('hogar_id', hogarId).is('eliminado_en', null),
        cliente.from('nivel_despensa')
          .select('id,item_despensa_id,compra_id,fecha,nivel_pct,origen')
          .eq('hogar_id', hogarId).is('eliminado_en', null),
      ])

      for (const respuesta of [itemsRes, vinculosRes, comprasRes, insumosRes, nivelesRes]) {
        if (respuesta.error) throw respuesta.error
      }

      const compras = z.array(esquemaCompraAmbito).parse(comprasRes.data)
      const ambitoPorCompra = new Map(compras.map((compra) => [compra.id, compra.ambito]))

      // Una compra personal solo alimenta observaciones personales; la despensa
      // compartida deriva únicamente de hechos del hogar (I25, `derivarEstadoItem`).
      const observaciones: ObservacionNivel[] = z.array(esquemaNivelDespensa)
        .parse(nivelesRes.data)
        .flatMap<ObservacionNivel>((nivel) => {
          const ambito = nivel.compra_id === null ? 'hogar' : ambitoPorCompra.get(nivel.compra_id)
          if (!ambito) return []
          return [{
            id: nivel.id,
            itemDespensaId: nivel.item_despensa_id,
            compraId: nivel.compra_id,
            fecha: nivel.fecha,
            nivelPct: nivel.nivel_pct,
            origen: nivel.origen,
            ambito,
          }]
        })

      return {
        items: z.array(esquemaItemLista).parse(itemsRes.data).map<ItemListaLeido>((fila) => ({
          id: fila.id,
          hogarId: fila.hogar_id,
          nombre: fila.nombre,
          cantidad: fila.cantidad,
          itemDespensaId: fila.item_despensa_id,
          // Un valor fuera del catálogo (o un NULL anterior a S3) se muestra en "Otros".
          seccion: esSeccionLista(fila.seccion) ? fila.seccion : null,
          eliminadoEn: fila.eliminado_en,
          seq: fila.seq,
        })),
        vinculos: z.array(esquemaCompraItemLista)
          .parse(vinculosRes.data)
          .map<CompraItemLista>((fila) => ({
            id: fila.id,
            hogarId: fila.hogar_id,
            compraId: fila.compra_id,
            itemListaId: fila.item_lista_id,
            precioReferencia: fila.precio_referencia,
            eliminadoEn: fila.eliminado_en,
          })),
        comprasVigentesIds: compras.map((compra) => compra.id),
        insumos: z.array(esquemaItemDespensa).parse(insumosRes.data).map<ItemDespensa>((fila) => ({
          id: fila.id,
          mascotaId: fila.mascota_id,
          nombre: fila.nombre,
          tipo: fila.tipo,
          categoriaId: fila.categoria_id,
          frecuenciaDias: fila.frecuencia_dias,
          umbralAlertaPct: fila.umbral_alerta_pct,
          montoHabitual: fila.monto_habitual,
          activo: fila.activo,
        })),
        observaciones,
      }
    },

    async enviarLote(lote) {
      const { data, error } = await cliente.rpc('sync_push_lista', { p_lote: lote })
      if (error) throw error
      const resultado = esquemaResultadoLista.parse(data)
      if (resultado.estado === 'aplicado') return { estado: 'aplicado' }
      return resultado.detalle === undefined
        ? { estado: 'rechazado', motivo: resultado.motivo }
        : { estado: 'rechazado', motivo: resultado.motivo, detalle: resultado.detalle }
    },
  }
}

// ---------------------------------------------------------------------------
// Fusión de pendientes locales
// ---------------------------------------------------------------------------

function mensajeDeRechazo(resultado: { motivo: MotivoRechazoLista; detalle?: string }): string {
  if (resultado.motivo === 'conflicto') return 'El ítem cambió en otro dispositivo'
  if (resultado.motivo === 'no_autorizado') return 'No tienes permiso para cambiar la lista'
  if (resultado.motivo === 'actualizar_app') return 'Actualiza la app para sincronizar'
  if (esRechazoLoteAjeno(resultado)) return MENSAJE_LOTE_AJENO
  if (resultado.motivo === 'duplicado') return 'Ese ítem ya estaba en la lista'
  return resultado.detalle ?? 'El servidor rechazó el cambio'
}

/**
 * Refleja al instante los lotes locales de la lista: las altas pendientes se
 * ven como pendientes de compra y los tombstones pendientes ocultan el ítem.
 * También fusiona los vínculos de compras que aún están en el outbox de compra
 * para que sus ítems aparezcan comprados sin esperar al servidor.
 */
export function combinarPendientesLista(
  datos: DatosLista,
  pendientesLista: readonly EntradaOutboxLista[],
  pendientesCompra: readonly EntradaOutbox[],
  hogarId: string,
): DatosLista {
  const items = new Map(datos.items.map((item) => [item.id, item]))
  const vinculos = new Map(datos.vinculos.map((vinculo) => [vinculo.id, vinculo]))
  const comprasVigentes = new Set(datos.comprasVigentesIds)
  let cambio = false

  for (const entrada of pendientesLista) {
    if (entrada.estado !== 'pendiente' || entrada.lote.hogar_id !== hogarId) continue
    if (entrada.lote.tipo === 'item_lista_alta') {
      for (const fila of entrada.lote.filas.item_lista) {
        const existente = items.get(fila.id)
        if (existente) {
          // Un alta pendiente es la verdad para su propio ítem: si el nombre o
          // la sección se corrigieron en el outbox (mover antes de enviar), se
          // reflejan sin tocar un ítem que ya tiene `seq` del servidor.
          if (existente.seq === 0 && existente.seccion !== fila.seccion) {
            items.set(fila.id, { ...existente, seccion: fila.seccion })
            cambio = true
          }
          continue
        }
        cambio = true
        items.set(fila.id, {
          id: fila.id,
          hogarId,
          nombre: fila.nombre,
          cantidad: fila.cantidad,
          itemDespensaId: fila.item_despensa_id,
          seccion: fila.seccion,
          eliminadoEn: null,
          // Alta local: todavía no tiene `seq` del servidor.
          seq: 0,
        })
      }
    } else if (entrada.lote.tipo === 'item_lista_seccion') {
      for (const fila of entrada.lote.filas.item_lista) {
        const existente = items.get(fila.id)
        if (!existente || existente.seccion === fila.seccion) continue
        items.set(fila.id, { ...existente, seccion: fila.seccion })
        cambio = true
      }
    } else {
      for (const fila of entrada.lote.filas.item_lista) {
        if (items.delete(fila.id)) cambio = true
      }
    }
  }

  for (const entrada of pendientesCompra) {
    if (entrada.estado !== 'pendiente' || entrada.lote.hogar_id !== hogarId) continue
    for (const fila of entrada.lote.filas.compra_item_lista ?? []) {
      if (vinculos.has(fila.id)) continue
      cambio = true
      vinculos.set(fila.id, {
        id: fila.id,
        hogarId,
        compraId: fila.compra_id,
        itemListaId: fila.item_lista_id,
        precioReferencia: fila.precio_referencia,
        eliminadoEn: null,
      })
      comprasVigentes.add(fila.compra_id)
    }
  }

  if (!cambio) return datos
  return {
    ...datos,
    items: [...items.values()],
    vinculos: [...vinculos.values()],
    comprasVigentesIds: [...comprasVigentes],
  }
}

// ---------------------------------------------------------------------------
// Puerto local (Dexie) + remoto
// ---------------------------------------------------------------------------

const CLAVE_INSTANTANEA = 'lista'
const CLAVE_CARRITO = 'lista_carrito'

const esquemaCarrito = z.array(
  z.object({
    itemListaId: z.string().min(1),
    precioReferencia: z.number().int().nullable(),
  }),
)

export type DependenciasPuertoLista = {
  /** Abre (o reutiliza) la base del actor; se llama en cada operación. */
  base: () => Promise<BaseActorDexie>
  remoto: RemotoLista
  hogarId: string
  ahora?: () => Date
}

/**
 * Drenaje único por base de actor. La base es la misma para todos los puertos
 * de un alcance (`AdministradorBaseActor`), así que un `WeakMap` compartido
 * evita que dos llamadores pongan el mismo lote dos veces en la RPC.
 */
const drenajesEnCurso = new WeakMap<BaseActorDexie, { promesa: Promise<void>; marca: string }>()

export function crearPuertoLista(d: DependenciasPuertoLista): ListaPort {
  const ahora = d.ahora ?? (() => new Date())

  async function pendientes(): Promise<{
    base: BaseActorDexie
    lista: EntradaOutboxLista[]
    compra: EntradaOutbox[]
    altasRechazadas: Set<string>
  }> {
    const base = await d.base()
    const [lista, compra, rechazadas] = await Promise.all([
      base.outboxLista.where('estado').equals('pendiente').toArray(),
      base.outbox.where('estado').equals('pendiente').toArray(),
      base.outboxLista.where('estado').equals('rechazado').toArray(),
    ])
    const altasRechazadas = new Set(
      rechazadas.flatMap((entrada) =>
        entrada.lote.tipo === 'item_lista_alta'
          ? entrada.lote.filas.item_lista.map((fila) => fila.id)
          : [],
      ),
    )
    return { base, lista, compra, altasRechazadas }
  }

  /**
   * La copia local puede guardar un alta que el servidor después rechazó (la
   * vista local la mostró al instante): ese ítem nunca existirá, así que no se
   * muestra aunque la lectura remota siguiente falle.
   */
  function sinAltasRechazadas(datos: DatosLista, altasRechazadas: ReadonlySet<string>): DatosLista {
    if (altasRechazadas.size === 0) return datos
    const items = datos.items.filter((item) => !altasRechazadas.has(item.id))
    return items.length === datos.items.length ? datos : { ...datos, items }
  }

  async function encolar(base: BaseActorDexie, lote: LoteLista): Promise<void> {
    await base.outboxLista.put({
      loteId: lote.lote_id,
      creadoEn: ahora().toISOString(),
      lote,
      estado: 'pendiente',
      motivo: null,
    })
  }

  async function ejecutarDrenaje(
    base: BaseActorDexie,
    creadosAntesDeIso: string,
  ): Promise<void> {
    const candidatas = await base.outboxLista.where('creadoEn').below(creadosAntesDeIso).toArray()
    const ordenadas = candidatas
      .filter((entrada) => entrada.estado === 'pendiente')
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))

    for (const entrada of ordenadas) {
      // Se marca antes de enviar: si la respuesta se pierde, el alta pudo
      // aplicarse y su sección ya no se puede reescribir (el reenvío devolvería
      // el recibo original). `modify` re-chequea que siga pendiente.
      const marcadas = await base.outboxLista
        .where('loteId')
        .equals(entrada.loteId)
        .modify({ intentadoEn: ahora().toISOString() })
      // Otra operación lo borró (por ejemplo, cancelar el alta): no se envía.
      if (marcadas === 0) continue

      let resultado: ResultadoRemotoLista
      try {
        resultado = await d.remoto.enviarLote(entrada.lote)
      } catch {
        // Sin red: se conserva el orden y se reintenta más tarde.
        return
      }
      if (resultado.estado === 'aplicado') {
        await base.outboxLista.delete(entrada.loteId)
        continue
      }
      await base.outboxLista.update(entrada.loteId, {
        estado: 'rechazado',
        motivo: mensajeDeRechazo(resultado),
      })
    }
  }

  /**
   * Un solo drenaje en vuelo por base de actor: el controlador de la lista y
   * el enviador de compras comparten la base, y dos drenajes simultáneos
   * pondrían el mismo lote dos veces en la RPC.
   */
  async function drenar(base: BaseActorDexie, creadosAntesDeIso: string): Promise<void> {
    for (;;) {
      const enCurso = drenajesEnCurso.get(base)
      if (enCurso) {
        await enCurso.promesa.catch(() => {})
        if (enCurso.marca >= creadosAntesDeIso) return
        continue
      }

      const promesa = ejecutarDrenaje(base, creadosAntesDeIso)
      drenajesEnCurso.set(base, { promesa, marca: creadosAntesDeIso })
      try {
        await promesa
      } finally {
        const actual = drenajesEnCurso.get(base)
        if (actual?.promesa === promesa) drenajesEnCurso.delete(base)
      }
      return
    }
  }

  return {
    async leer() {
      // El outbox se lee después de la red: un alta o un movimiento encolado
      // mientras la lectura estaba en vuelo debe entrar en la misma vista.
      const datos = await d.remoto.leer(d.hogarId)
      const locales = await pendientes()
      return combinarPendientesLista(datos, locales.lista, locales.compra, d.hogarId)
    },

    async leerInstantanea() {
      const locales = await pendientes()
      const fila = await locales.base.instantaneas.get(CLAVE_INSTANTANEA)
      const datos = (fila?.valor as DatosLista | undefined) ?? null
      return datos
        ? combinarPendientesLista(
            sinAltasRechazadas(datos, locales.altasRechazadas),
            locales.lista,
            locales.compra,
            d.hogarId,
          )
        : null
    },

    async guardarInstantanea(datos) {
      const base = await d.base()
      await base.instantaneas.put({
        clave: CLAVE_INSTANTANEA,
        valor: datos,
        actualizadoEn: ahora().toISOString(),
      })
    },

    async encolarLote(lote) {
      await encolar(await d.base(), lote)
    },

    async enviarLote(lote) {
      const base = await d.base()
      await encolar(base, lote)
      await base.outboxLista
        .where('loteId')
        .equals(lote.lote_id)
        .modify({ intentadoEn: ahora().toISOString() })

      let resultado: ResultadoRemotoLista
      try {
        resultado = await d.remoto.enviarLote(lote)
      } catch {
        // Sin red: el lote queda pendiente y sale en el próximo disparador.
        return { estado: 'pendiente' }
      }

      if (resultado.estado === 'aplicado') {
        await base.outboxLista.delete(lote.lote_id)
        return { estado: 'aplicado' }
      }

      await base.outboxLista.update(lote.lote_id, {
        estado: 'rechazado',
        motivo: mensajeDeRechazo(resultado),
      })
      return resultado
    },

    async enviarPendientes(creadosAntesDeIso) {
      const base = await d.base()
      await drenar(base, creadosAntesDeIso)
    },

    async descartarAltaPendiente(itemListaId) {
      const base = await d.base()
      // Un alta que ya está en vuelo no se cancela: se espera el drenaje en
      // curso. Si salió, el lote ya no está pendiente y quien llama la elimina
      // con su `seq` del servidor en vez de dar por cancelado lo que se creó.
      for (let enCurso = drenajesEnCurso.get(base); enCurso; enCurso = drenajesEnCurso.get(base)) {
        await enCurso.promesa.catch(() => {})
        if (drenajesEnCurso.get(base) === enCurso) break
      }
      const pendientesLista = await base.outboxLista.where('estado').equals('pendiente').toArray()
      const entrada = pendientesLista.find(
        (candidata) =>
          candidata.lote.tipo === 'item_lista_alta' &&
          candidata.lote.filas.item_lista.some((fila) => fila.id === itemListaId),
      )
      if (
        !entrada ||
        entrada.lote.tipo !== 'item_lista_alta' ||
        entrada.lote.filas.item_lista.length !== 1
      ) {
        return false
      }
      await base.outboxLista.delete(entrada.loteId)
      return true
    },

    async moverAltaPendiente(itemListaId, seccion) {
      const base = await d.base()
      // No se espera a un drenaje en curso: mover es local primero. Si el alta
      // ya se intentó enviar (aunque su respuesta se perdiera), no se reescribe:
      // el llamador anota la intención y la resuelve al leer el `seq` real.
      const pendientesLista = await base.outboxLista.where('estado').equals('pendiente').toArray()
      const entrada = pendientesLista.find(
        (candidata) =>
          candidata.lote.tipo === 'item_lista_alta' &&
          candidata.lote.filas.item_lista.some((fila) => fila.id === itemListaId),
      )
      if (
        !entrada ||
        entrada.lote.tipo !== 'item_lista_alta' ||
        entrada.intentadoEn !== undefined
      ) {
        return false
      }

      const lote: LoteLista = {
        ...entrada.lote,
        filas: {
          item_lista: entrada.lote.filas.item_lista.map((fila) =>
            fila.id === itemListaId ? { ...fila, seccion } : fila,
          ),
        },
      }
      const actualizadas = await base.outboxLista.update(entrada.loteId, { lote })
      if (actualizadas !== 1) return false

      // Re-chequeo posterior a la escritura: el drenaje pudo marcarla o
      // borrarla en paralelo. Si sigue pendiente y sin intentar, el rewrite es
      // autoritativo; si no, se devuelve el lote anterior y el llamador mueve
      // con el `seq` real.
      const actual = await base.outboxLista.get(entrada.loteId)
      if (actual && actual.estado === 'pendiente' && actual.intentadoEn === undefined) {
        return true
      }
      if (actual) await base.outboxLista.update(entrada.loteId, { lote: entrada.lote })
      return false
    },

    async reescribirMovimientoPendiente(itemListaId, seccion) {
      const base = await d.base()
      const pendientesLista = await base.outboxLista.where('estado').equals('pendiente').toArray()
      const movimientos = pendientesLista
        .filter(
          (entrada) =>
            entrada.lote.tipo === 'item_lista_seccion' &&
            entrada.lote.filas.item_lista.some((fila) => fila.id === itemListaId),
        )
        .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
      if (movimientos.length === 0) return 'ninguno' as const

      // Si el movimiento anterior ya se intentó enviar, no se puede reescribir:
      // su `base_seq` quedó viejo y el llamador necesita releer el `seq` real.
      if (movimientos.some((entrada) => entrada.intentadoEn !== undefined)) {
        return 'intentado' as const
      }

      const entrada = movimientos[movimientos.length - 1]!
      if (entrada.lote.tipo !== 'item_lista_seccion') return 'ninguno' as const
      const lote: LoteLista = {
        ...entrada.lote,
        filas: {
          item_lista: entrada.lote.filas.item_lista.map((fila) =>
            fila.id === itemListaId ? { ...fila, seccion } : fila,
          ),
        },
      }
      const actualizadas = await base.outboxLista.update(entrada.loteId, { lote })
      if (actualizadas !== 1) return 'ninguno' as const

      // Los movimientos anteriores del mismo ítem quedaron superados: se
      // descartan para no enviar `base_seq` viejos que chocarían entre sí.
      for (const anterior of movimientos.slice(0, -1)) {
        await base.outboxLista.delete(anterior.loteId)
      }

      const actual = await base.outboxLista.get(entrada.loteId)
      if (actual && actual.estado === 'pendiente' && actual.intentadoEn === undefined) {
        return 'reescrito' as const
      }
      if (actual) await base.outboxLista.update(entrada.loteId, { lote: entrada.lote })
      return 'intentado' as const
    },

    async estadoSincronizacion(): Promise<EstadoSincronizacionLista> {
      const base = await d.base()
      const [pendientesLista, rechazadas] = await Promise.all([
        base.outboxLista.where('estado').equals('pendiente').count(),
        base.outboxLista.where('estado').equals('rechazado').toArray(),
      ])
      return {
        pendientes: pendientesLista,
        rechazados: rechazadas.map((entrada) => ({
          loteId: entrada.loteId,
          motivo: entrada.motivo ?? '',
        })),
      }
    },

    async leerCarrito(): Promise<LineaCarritoGuardada[]> {
      const base = await d.base()
      const fila = await base.preferencias.get(CLAVE_CARRITO)
      if (!fila) return []
      try {
        return esquemaCarrito.parse(JSON.parse(fila.valor))
      } catch {
        return []
      }
    },

    async guardarCarrito(lineas) {
      const base = await d.base()
      await base.preferencias.put({
        clave: CLAVE_CARRITO,
        valor: JSON.stringify(lineas),
        actualizadoEn: ahora().toISOString(),
      })
    },
  }
}

/**
 * Altas de lista pendientes o rechazadas para los ítems indicados (S8). Con
 * esto el enviador de compras decide si esperar (sin red) o quitar el vínculo
 * de un alta que nunca existirá en el servidor.
 */
export async function altasDeLista(
  base: BaseActorDexie,
  itemListaIds: readonly string[],
): Promise<{ pendientes: string[]; rechazados: string[] }> {
  if (itemListaIds.length === 0) return { pendientes: [], rechazados: [] }

  const ids = new Set(itemListaIds)
  const pendientes = new Set<string>()
  const rechazados = new Set<string>()

  const entradas = await base.outboxLista.toArray()
  for (const entrada of entradas) {
    if (entrada.lote.tipo !== 'item_lista_alta') continue
    const destino = entrada.estado === 'pendiente' ? pendientes : rechazados
    for (const fila of entrada.lote.filas.item_lista) {
      if (ids.has(fila.id)) destino.add(fila.id)
    }
  }

  return { pendientes: [...pendientes], rechazados: [...rechazados] }
}

/**
 * Adaptador para que compra rápida ordene el envío contra la lista (S8):
 * reutiliza el puerto de la lista, incluido su remoto y su outbox, sin
 * reimplementar `sync_push_lista`.
 */
export function crearOrdenListaCompra(
  puerto: Pick<ListaPort, 'enviarPendientes' | 'leer' | 'leerInstantanea'>,
  base: () => Promise<BaseActorDexie>,
): OrdenListaCompra {
  return {
    enviarPendientes: (creadosAntesDeIso) => puerto.enviarPendientes(creadosAntesDeIso),
    altasDe: async (itemListaIds) => altasDeLista(await base(), itemListaIds),
    vigentes: () => vigentesDeLista(puerto),
  }
}

/**
 * Ids vivos de la lista para descartar vínculos huérfanos antes de armar la
 * compra (S8). `null` cuando no hay ni red ni copia local: sin datos no se
 * descarta nada y el servidor sigue siendo la autoridad.
 */
export async function vigentesDeLista(
  puerto: Pick<ListaPort, 'leer' | 'leerInstantanea'>,
): Promise<ReadonlySet<string> | null> {
  const conDatos = (datos: DatosLista) =>
    new Set(datos.items.filter((item) => item.eliminadoEn === null).map((item) => item.id))

  try {
    return conDatos(await puerto.leer())
  } catch {
    const datos = await puerto.leerInstantanea().catch(() => null)
    return datos ? conDatos(datos) : null
  }
}
