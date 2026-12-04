import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type {
  AlcanceCompra,
  Ambito,
  CatalogoCompra,
  CategoriaOpcion,
  CodigoRechazoCompra,
  ComentarioRapidoOpcion,
  ComercioOpcion,
  MedioOpcion,
  ObligacionDeCompra,
  TasaPasivo,
} from '../app/compraRapida'
import { compararOrdenDeCompra } from '../app/compraRapida'
import type { CompraRapidaPort } from '../app/controladorCompraRapida'
import { disponiblePrestamo, type LoteCompra } from '../domain/loteCompra'
import type { BaseActorDexie, EntradaOutbox, LoteCompraEnOutbox } from './db'
import { esRechazoLoteAjeno, MENSAJE_LOTE_AJENO } from '../app/loteAjeno'

/**
 * Adaptador de datos del núcleo 1 (compra rápida): Dexie como copia local por
 * actor (outbox, registros, catálogo) y Supabase como origen remoto (lectura
 * por RLS y `sync_push`). Este módulo solo almacena, lee, mapea y transporta:
 * las reglas viven en `src/domain` y `src/app`. Nada derivado se guarda ni se
 * envía: el servidor fija ids de secuencia y estado.
 */

// ---------------------------------------------------------------------------
// Contrato del remoto
// ---------------------------------------------------------------------------

export type FilaCategoria = {
  id: string
  nombre: string
  icono: string | null
  orden: number
  activa: boolean
}

export type FilaMedio = {
  id: string
  nombre: string
  tipo: 'efectivo' | 'cuenta'
  owner_miembro_id?: string | null | undefined
  activo: boolean
  /** Ausente en una base sin la columna nueva; nulo = sin elección. */
  marca?: string | null | undefined
  orden?: number | undefined
}

export type FilaComercio = {
  id: string
  nombre: string
  categoria_sugerida_id: string | null
  activo: boolean
  /** Ausente en una base sin la columna nueva; nulo = sin elección. */
  marca?: string | null | undefined
  orden?: number | undefined
}

export type FilaComentarioRapido = {
  id: string
  categoria_id: string
  texto: string
  activo: boolean
  orden?: number | undefined
}

export type FilaPasivo = {
  id: string
  tipo: 'tarjeta' | 'credito' | 'deuda'
  nombre: string
  ambito: Ambito
  owner_miembro_id?: string | null | undefined
  tasa_tipo: 'EA' | 'MV' | null
  tasa_ppm: number | null
  activo: boolean
  /** Ausente en una base sin la columna nueva; nulo = sin posición guardada. */
  orden?: number | null | undefined
}

export type FilaTarjeta = {
  pasivo_id: string
  ultimos_4: string | null
  dia_corte: number
  dia_pago: number
  /** Ausente en una base sin la columna nueva (C10). */
  pago_libre_desde?: string | null | undefined
  /** `true` cuando la tarjeta tiene deuda en dólares habilitada (S1, E12). */
  dolares?: boolean | undefined
}

/** Un desembolso es un `plan_de_cuotas` con `origen = 'desembolso'`. */
export type FilaDesembolso = {
  pasivo_id: string
  capital: number
  fecha_inicio: string
}

/** Compra ya vinculada al pasivo: su `monto_total` consume el desembolso. */
export type FilaCompraVinculada = {
  financiada_por_pasivo_id: string
  monto_total: number
}

export type FilasCatalogo = {
  categorias: FilaCategoria[]
  medios: FilaMedio[]
  pasivos: FilaPasivo[]
  tarjetas: FilaTarjeta[]
  desembolsos: FilaDesembolso[]
  comprasVinculadas: FilaCompraVinculada[]
  comercios?: FilaComercio[] | undefined
  comentariosRapidos?: FilaComentarioRapido[] | undefined
}

export type ResultadoPush =
  | { estado: 'aplicado'; filas: { tabla: string; id: string; seq: number }[] }
  | {
      estado: 'rechazado'
      motivo: 'duplicado' | 'invalido' | 'no_autorizado' | 'actualizar_app'
      detalle?: string
    }

export interface RemotoCompraRapida {
  leerCatalogo(hogarId: string): Promise<FilasCatalogo>
  buscarAlias(
    hogarId: string,
    nit: string,
  ): Promise<{ nombre: string; categoria_sugerida_id: string | null } | null>
  buscarPorCufe(
    hogarId: string,
    cufe: string,
  ): Promise<{ fecha: string; monto_total: number; descripcion: string } | null>
  syncPush(lote: LoteCompra): Promise<ResultadoPush>
}

// ---------------------------------------------------------------------------
// Catálogo: de filas a opciones de la UI (puro)
// ---------------------------------------------------------------------------

function tasaDe(pasivo: FilaPasivo): TasaPasivo | null {
  return pasivo.tasa_tipo !== null && pasivo.tasa_ppm !== null
    ? { tipo: pasivo.tasa_tipo, ppm: pasivo.tasa_ppm }
    : null
}

function ordenDe(pasivo: FilaPasivo): { orden?: number } {
  return typeof pasivo.orden === 'number' ? { orden: pasivo.orden } : {}
}

function esPrestamo(pasivo: FilaPasivo): boolean {
  return pasivo.tipo === 'credito' || pasivo.tipo === 'deuda'
}

/**
 * Arma el catálogo de la pantalla con lo que el actor puede usar: categorías
 * activas por `orden`; y, en un solo orden (`compararOrdenDeCompra`), medios de
 * contado, tarjetas con su fila `tarjeta` y préstamos (crédito o deuda) que ya tengan al menos un desembolso, porque un
 * saldo inicial no es dinero disponible. El disponible de un préstamo se
 * deriva con `disponiblePrestamo`; nunca se guarda.
 */
export function armarCatalogo(f: FilasCatalogo): CatalogoCompra {
  const categorias: CategoriaOpcion[] = f.categorias
    .filter((categoria) => categoria.activa)
    .map((categoria) => ({
      id: categoria.id,
      nombre: categoria.nombre,
      icono: categoria.icono,
      orden: categoria.orden,
    }))
    .sort((a, b) => a.orden - b.orden)

  const medios: { opcion: MedioOpcion; orden: number | null | undefined }[] = f.medios
    .filter((medio) => medio.activo)
    .map((medio) => ({
      opcion: {
        tipo: 'medio',
        id: medio.id,
        nombre: medio.nombre,
        ambito: null,
        ownerMiembroId: medio.owner_miembro_id ?? null,
        ...(medio.marca ? { marca: medio.marca } : {}),
      },
      orden: medio.orden,
    }))

  const obligaciones: ObligacionDeCompra[] = []
  for (const pasivo of f.pasivos) {
    if (!pasivo.activo) continue
    if (pasivo.tipo === 'tarjeta') {
      const tarjeta = f.tarjetas.find((fila) => fila.pasivo_id === pasivo.id)
      if (!tarjeta) continue
      obligaciones.push({
        tipo: 'tarjeta',
        id: pasivo.id,
        nombre: tarjeta.ultimos_4
          ? `${pasivo.nombre} ••${tarjeta.ultimos_4}`
          : pasivo.nombre,
        ambito: pasivo.ambito,
        ownerMiembroId: pasivo.owner_miembro_id ?? null,
        ultimos4: tarjeta.ultimos_4,
        diaCorte: tarjeta.dia_corte,
        diaPago: tarjeta.dia_pago,
        tasa: tasaDe(pasivo),
        pagoLibre: (tarjeta.pago_libre_desde ?? null) !== null,
        dolares: tarjeta.dolares === true,
        ...ordenDe(pasivo),
      })
      continue
    }
    if (!esPrestamo(pasivo)) continue
    const desembolsos = f.desembolsos.filter((fila) => fila.pasivo_id === pasivo.id)
    if (desembolsos.length === 0) continue
    const vinculadas = f.comprasVinculadas.filter(
      (fila) => fila.financiada_por_pasivo_id === pasivo.id,
    )
    obligaciones.push({
      tipo: 'prestamo',
      id: pasivo.id,
      nombre: pasivo.nombre,
      ambito: pasivo.ambito,
      ownerMiembroId: pasivo.owner_miembro_id ?? null,
      disponible: disponiblePrestamo(
        desembolsos.map((fila) => fila.capital),
        vinculadas.map((fila) => fila.monto_total),
      ),
      fechaGiro: desembolsos
        .map((fila) => fila.fecha_inicio)
        .reduce((primera, fecha) => (fecha < primera ? fecha : primera)),
      ...ordenDe(pasivo),
    })
  }

  const comercios: ComercioOpcion[] | undefined = f.comercios
    ? f.comercios
        .filter((comercio) => comercio.activo)
        .slice()
        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, 'es'))
        .map((comercio) => ({
          id: comercio.id,
          nombre: comercio.nombre,
          categoriaSugeridaId: comercio.categoria_sugerida_id,
          ...(comercio.marca ? { marca: comercio.marca } : {}),
        }))
    : undefined

  const comentariosRapidos: ComentarioRapidoOpcion[] | undefined = f.comentariosRapidos
    ? f.comentariosRapidos
        .filter((comentario) => comentario.activo)
        .slice()
        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.texto.localeCompare(b.texto, 'es'))
        .map((comentario) => ({
          id: comentario.id,
          categoriaId: comentario.categoria_id,
          texto: comentario.texto,
        }))
    : undefined

  return {
    categorias,
    medios: [...medios, ...obligaciones.map((opcion) => ({ opcion, orden: opcion.orden }))]
      .sort((a, b) =>
        compararOrdenDeCompra({ ...a.opcion, orden: a.orden }, { ...b.opcion, orden: b.orden }),
      )
      .map(({ opcion }) => opcion),
    ...(comercios !== undefined ? { comercios } : {}),
    ...(comentariosRapidos !== undefined ? { comentariosRapidos } : {}),
  }
}

// ---------------------------------------------------------------------------
// Puerto local (Dexie) + remoto
// ---------------------------------------------------------------------------

const CLAVE_CATALOGO = 'catalogo'
const SIN_CATALOGO = 'Sin conexión y sin copia local del catálogo'

export type DependenciasPuertoCompraRapida = {
  /** Abre (o reutiliza) la base del actor; se llama en cada operación. */
  base: () => Promise<BaseActorDexie>
  remoto: RemotoCompraRapida
  alcance: AlcanceCompra
  ahora?: () => Date
  /**
   * Ordena la compra con el outbox de la lista (S8): antes de enviar un lote
   * con `compra_item_lista`, drena las altas pendientes por su propio camino y
   * quita los vínculos de altas rechazadas. Opcional: sin lista el enviador se
   * comporta exactamente como antes.
   */
  lista?: OrdenListaCompra
}

/**
 * Coordinación con el outbox de la lista. La implementa `src/data/lista.ts`
 * reutilizando el mismo puerto y remoto de la lista (no reimplementa la RPC).
 */
export type OrdenListaCompra = {
  /** Drena los lotes pendientes de la lista hasta la marca, en su orden. */
  enviarPendientes(creadosAntesDeIso: string): Promise<void>
  /** Altas de lista pendientes o rechazadas para los ítems indicados. */
  altasDe(itemListaIds: readonly string[]): Promise<{
    pendientes: string[]
    rechazados: string[]
  }>
  /**
   * Ids de ítems vivos según el servidor (o la copia local sin red). Se usa
   * solo al reintentar una compra rechazada por un vínculo inexistente; si el
   * adaptador no la implementa, el rechazo se conserva.
   */
  vigentes?(): Promise<ReadonlySet<string> | null>
}

function rechazoDe(
  resultado: Extract<ResultadoPush, { estado: 'rechazado' }>,
): { motivo: string; codigo?: CodigoRechazoCompra } {
  switch (resultado.motivo) {
    case 'duplicado': {
      const detalle = resultado.detalle?.toLowerCase() ?? ''
      if (detalle.includes('cufe')) return { motivo: 'Esta factura ya está registrada' }
      if (esRechazoLoteAjeno(resultado)) return { motivo: MENSAJE_LOTE_AJENO }
      return { motivo: 'Ya estaba registrada' }
    }
    case 'no_autorizado':
      return { motivo: 'No tienes permiso para registrar esta compra' }
    case 'actualizar_app':
      return { motivo: 'Actualiza la app para sincronizar' }
    case 'invalido':
      // S8: el servidor revalida los vínculos; si el ítem se eliminó entre la
      // prelectura y el push, el lote entero se rechaza y la UI lo explica.
      if (resultado.detalle?.toLowerCase().includes('lista inexistente')) {
        return {
          motivo: 'Un ítem de la lista se eliminó en otro dispositivo. Vuelve a intentar.',
          codigo: 'item_lista_inexistente',
        }
      }
      return { motivo: 'El servidor rechazó la compra' }
  }
}

export function crearPuertoCompraRapida(d: DependenciasPuertoCompraRapida): CompraRapidaPort {
  const ahora = d.ahora ?? (() => new Date())
  let envioEnCurso: Promise<void> | null = null

  /** Quita los vínculos de los ids indicados; sin vínculos, omite la clave. */
  function quitarVinculos(
    lote: LoteCompraEnOutbox,
    ids: ReadonlySet<string>,
  ): LoteCompraEnOutbox {
    const vinculos = lote.filas.compra_item_lista ?? []
    const restantes = vinculos.filter((vinculo) => !ids.has(vinculo.item_lista_id))
    if (restantes.length === vinculos.length) return lote
    const filas: LoteCompraEnOutbox['filas'] = {
      compra: lote.filas.compra,
      plan_de_cuotas: lote.filas.plan_de_cuotas,
      cuota: lote.filas.cuota,
      costo_financiero: lote.filas.costo_financiero,
      alias_comercio: lote.filas.alias_comercio,
      ...(lote.filas.movimiento_divisa !== undefined
        ? { movimiento_divisa: lote.filas.movimiento_divisa }
        : {}),
    }
    if (restantes.length > 0) filas.compra_item_lista = restantes
    return { ...lote, filas }
  }

  /**
   * Deja un lote listo para enviar coordinando con el outbox de la lista (S8).
   * `'esperar'` significa que el alta vinculada sigue pendiente: la compra no
   * se envía ni se rechaza, y el orden local se conserva para el próximo
   * disparador.
   */
  async function prepararLoteConLista(
    entrada: EntradaOutbox,
  ): Promise<{ lote: LoteCompraEnOutbox; descartados: string[] } | 'esperar'> {
    const vinculos = entrada.lote.filas.compra_item_lista ?? []
    if (vinculos.length === 0) {
      // Un reintento tras un fallo de red conserva los ids ya descartados.
      return { lote: entrada.lote, descartados: entrada.itemListaIds ?? [] }
    }
    if (!d.lista) return { lote: entrada.lote, descartados: [] }

    const itemListaIds = [...new Set(vinculos.map((vinculo) => vinculo.item_lista_id))]
    // Solo lo escrito antes de la compra: un tombstone posterior no puede
    // adelantarse y tumbar un hecho de dinero anterior. El +1 ms incluye lotes
    // del mismo milisegundo en que se creó la compra.
    const creado = Date.parse(entrada.creadoEn)
    const marca = Number.isNaN(creado)
      ? entrada.creadoEn
      : new Date(creado + 1).toISOString()
    await d.lista.enviarPendientes(marca)

    const { pendientes, rechazados } = await d.lista.altasDe(itemListaIds)
    if (pendientes.length > 0) return 'esperar'
    const previos = entrada.itemListaIds ?? []
    if (rechazados.length === 0) {
      return { lote: entrada.lote, descartados: previos }
    }

    // Un alta rechazada nunca existirá en el servidor: se quitan sus vínculos
    // para que la compra, que es el hecho de dinero, sobreviva.
    return {
      lote: quitarVinculos(entrada.lote, new Set(rechazados)),
      descartados: [...new Set([...previos, ...rechazados])],
    }
  }

  /** Deja un lote rechazado con su motivo y libera el registro local. */
  async function marcarRechazado(
    base: BaseActorDexie,
    entrada: EntradaOutbox,
    resultado: Extract<ResultadoPush, { estado: 'rechazado' }>,
  ): Promise<void> {
    await base.transaction('rw', base.outbox, base.registros, async () => {
      const rechazo = rechazoDe(resultado)
      await base.outbox.update(entrada.loteId, {
        estado: 'rechazado',
        motivo: rechazo.motivo,
        ...(rechazo.codigo !== undefined ? { codigo: rechazo.codigo } : {}),
      })
      // El servidor no registró nada: el registro local ya no debe bloquear
      // un reescaneo del mismo CUFE.
      await base.registros.where('loteId').equals(entrada.loteId).delete()
    })
  }

  /**
   * Deja un aviso en el mismo canal de rechazos que la UI ya muestra: la
   * compra se guardó, pero algunos vínculos de la lista no se pudieron
   * registrar (S8). Es un aviso, no un lote rechazado.
   */
  async function registrarAvisoDescartados(
    base: BaseActorDexie,
    entrada: EntradaOutbox,
    loteEnviado: LoteCompraEnOutbox,
    itemListaIds: readonly string[],
  ): Promise<void> {
    const cantidad = itemListaIds.length
    const sustantivo =
      cantidad === 1 ? 'ítem de la lista ya no existía' : 'ítems de la lista ya no existían'
    const verbo = cantidad === 1 ? 'se vinculó' : 'se vincularon'
    await base.outbox.put({
      loteId: `${entrada.loteId}:aviso-lista`,
      creadoEn: ahora().toISOString(),
      lote: loteEnviado,
      estado: 'rechazado',
      motivo: `La compra se guardó, pero ${cantidad} ${sustantivo} y no ${verbo}.`,
      codigo: 'vinculos_lista_descartados',
      itemListaIds: [...itemListaIds],
    })
  }

  /**
   * El servidor rechazó la compra porque un ítem vinculado ya no existe. El
   * hecho de dinero sobrevive: se refrescan los ids vivos, se quitan los
   * vínculos muertos y se reenvía una sola vez.
   */
  async function reintentarSinVinculosMuertos(
    base: BaseActorDexie,
    entrada: EntradaOutbox,
    lote: LoteCompraEnOutbox,
    descartadosPrevios: readonly string[],
  ): Promise<boolean> {
    if (!d.lista?.vigentes) return false
    const vinculos = lote.filas.compra_item_lista ?? []
    if (vinculos.length === 0) return false

    const vigentes = await d.lista.vigentes().catch(() => null)
    if (!vigentes) return false

    const faltantes = [...new Set(vinculos.map((vinculo) => vinculo.item_lista_id))]
      .filter((itemListaId) => !vigentes.has(itemListaId))
    if (faltantes.length === 0) return false

    const sinFaltantes = quitarVinculos(lote, new Set(faltantes))
    const descartados = [...new Set([...descartadosPrevios, ...faltantes])]

    // Si el usuario descartó la compra mientras se resolvía el rechazo, no se
    // resucita el lote.
    const actual = await base.outbox.get(entrada.loteId)
    if (!actual || actual.estado !== 'pendiente') return true

    await base.outbox.put({ ...actual, lote: sinFaltantes, itemListaIds: descartados })
    const reintento = await d.remoto.syncPush(sinFaltantes)
    if (reintento.estado === 'aplicado') {
      await base.outbox.delete(entrada.loteId)
      await registrarAvisoDescartados(base, entrada, sinFaltantes, descartados)
    } else {
      await marcarRechazado(base, entrada, reintento)
    }
    return true
  }

  async function enviarUnaVez(antesIso: string): Promise<void> {
    const base = await d.base()
    const candidatas = await base.outbox.where('creadoEn').below(antesIso).toArray()
    const pendientes = candidatas
      .filter((entrada) => entrada.estado === 'pendiente')
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))

    for (const entrada of pendientes) {
      const preparado = await prepararLoteConLista(entrada)
      if (preparado === 'esperar') return

      // El Deshacer del usuario puede borrar el lote mientras se prepara el
      // envío (p. ej. esperando el drenaje de la lista): se relee y se omite.
      const actual = await base.outbox.get(entrada.loteId)
      if (!actual || actual.estado !== 'pendiente') continue

      if (preparado.descartados.length > 0) {
        // Persistir el lote ya sin los vínculos huérfanos y los ids descartados:
        // un reintento tras un fallo de red no debe re-incluirlos ni perder el
        // aviso.
        await base.outbox.put({
          ...actual,
          lote: preparado.lote,
          itemListaIds: preparado.descartados,
        })
      }

      // Si `syncPush` falla (sin red) la excepción corta el bucle y el lote
      // sigue pendiente para el próximo disparador.
      const resultado = await d.remoto.syncPush(preparado.lote)
      if (resultado.estado === 'aplicado') {
        await base.outbox.delete(entrada.loteId)
        if (preparado.descartados.length > 0) {
          await registrarAvisoDescartados(base, entrada, preparado.lote, preparado.descartados)
        }
        continue
      }

      const vinculoInexistente =
        resultado.motivo === 'invalido' &&
        (resultado.detalle?.toLowerCase().includes('lista inexistente') ?? false)
      if (
        vinculoInexistente &&
        (await reintentarSinVinculosMuertos(
          base,
          entrada,
          preparado.lote,
          preparado.descartados,
        ))
      ) {
        continue
      }

      await marcarRechazado(base, entrada, resultado)
    }
  }

  return {
    async cargarCatalogo() {
      const base = await d.base()
      try {
        const filas = await d.remoto.leerCatalogo(d.alcance.hogarId)
        const catalogo = armarCatalogo(filas)
        await base.catalogo.put({
          clave: CLAVE_CATALOGO,
          valor: catalogo,
          actualizadoEn: ahora().toISOString(),
        })
        return catalogo
      } catch {
        const cache = await base.catalogo.get(CLAVE_CATALOGO)
        if (!cache) throw new Error(SIN_CATALOGO)
        return cache.valor
      }
    },

    async buscarAlias(nit) {
      try {
        const fila = await d.remoto.buscarAlias(d.alcance.hogarId, nit)
        if (!fila) return null
        return { nombreComercio: fila.nombre, categoriaId: fila.categoria_sugerida_id }
      } catch {
        return null
      }
    },

    async buscarPorCufe(cufe) {
      const base = await d.base()
      const local = await base.registros.where('cufe').equals(cufe).first()
      if (local) {
        return { fecha: local.fecha, montoTotal: local.montoTotal, descripcion: local.descripcion }
      }
      try {
        const remota = await d.remoto.buscarPorCufe(d.alcance.hogarId, cufe)
        if (!remota) return null
        return {
          fecha: remota.fecha,
          montoTotal: remota.monto_total,
          descripcion: remota.descripcion,
        }
      } catch {
        return null
      }
    },

    async guardarLote(lote, registro) {
      const base = await d.base()
      await base.transaction('rw', base.outbox, base.registros, async () => {
        await base.outbox.put({
          loteId: lote.lote_id,
          creadoEn: registro.creadoEn,
          lote,
          estado: 'pendiente',
          motivo: null,
        })
        await base.registros.put(registro)
      })
    },

    async descartarLote(loteId) {
      const base = await d.base()
      return base.transaction('rw', base.outbox, base.registros, async () => {
        const entrada = await base.outbox.get(loteId)
        if (!entrada || entrada.estado !== 'pendiente') return false
        await base.outbox.delete(loteId)
        await base.registros.where('loteId').equals(loteId).delete()
        return true
      })
    },

    async registrosDesde(desdeIso) {
      const base = await d.base()
      return base.registros.where('creadoEn').aboveOrEqual(desdeIso).toArray()
    },

    enviarPendientes(antesIso) {
      // Un solo envío a la vez: el segundo disparador (ventana vencida, vuelta
      // a la pantalla) espera el mismo resultado y no duplica el push.
      if (envioEnCurso) return envioEnCurso
      envioEnCurso = enviarUnaVez(antesIso).finally(() => {
        envioEnCurso = null
      })
      return envioEnCurso
    },

    async estadoSincronizacion() {
      const base = await d.base()
      const [pendientes, rechazadas] = await Promise.all([
        base.outbox.where('estado').equals('pendiente').count(),
        base.outbox.where('estado').equals('rechazado').toArray(),
      ])
      return {
        pendientes,
        rechazados: rechazadas.map((entrada) => {
          const rechazo: {
            loteId: string
            motivo: string
            codigo?: CodigoRechazoCompra
            itemListaIds?: string[]
          } = {
            loteId: entrada.loteId,
            motivo: entrada.motivo ?? '',
          }
          if (entrada.codigo) rechazo.codigo = entrada.codigo
          if (entrada.itemListaIds) rechazo.itemListaIds = entrada.itemListaIds
          return rechazo
        }),
      }
    },

    async leerPreferencia(clave) {
      const base = await d.base()
      const preferencia = await base.preferencias.get(clave)
      return preferencia?.valor ?? null
    },

    async guardarPreferencia(clave, valor) {
      const base = await d.base()
      await base.preferencias.put({ clave, valor, actualizadoEn: ahora().toISOString() })
    },
  }
}

// ---------------------------------------------------------------------------
// Remoto Supabase: lecturas por RLS y `sync_push`
// ---------------------------------------------------------------------------

const esquemaCategoria = z.object({
  id: z.uuid(),
  nombre: z.string(),
  icono: z.string().nullable(),
  orden: z.number().int(),
  activa: z.boolean(),
})

const esquemaMedio = z.object({
  id: z.uuid(),
  nombre: z.string(),
  tipo: z.enum(['efectivo', 'cuenta']),
  owner_miembro_id: z.uuid().nullable().optional(),
  activo: z.boolean(),
  marca: z.string().nullable().optional(),
  orden: z.number().int().optional(),
})

const esquemaPasivo = z.object({
  id: z.uuid(),
  tipo: z.enum(['tarjeta', 'credito', 'deuda']),
  nombre: z.string(),
  ambito: z.enum(['hogar', 'personal']),
  owner_miembro_id: z.uuid().nullable().optional(),
  tasa_tipo: z.enum(['EA', 'MV']).nullable(),
  tasa_ppm: z.number().int().nullable(),
  activo: z.boolean(),
  orden: z.number().int().nullable().optional(),
})

const esquemaTarjeta = z.object({
  pasivo_id: z.uuid(),
  ultimos_4: z.string().regex(/^[0-9]{4}$/).nullable(),
  dia_corte: z.number().int(),
  dia_pago: z.number().int(),
  pago_libre_desde: z.string().nullable().optional(),
  dolares: z.boolean().optional(),
})

const esquemaDesembolso = z.object({
  pasivo_id: z.uuid(),
  capital: z.number().int(),
  fecha_inicio: z.string(),
})

const esquemaCompraVinculada = z.object({
  financiada_por_pasivo_id: z.uuid(),
  monto_total: z.number().int(),
})

const esquemaAlias = z.object({
  nombre: z.string(),
  categoria_sugerida_id: z.uuid().nullable(),
})

const esquemaCompraPorCufe = z.object({
  fecha: z.string(),
  monto_total: z.number().int(),
  descripcion: z.string(),
})

const esquemaComercio = z.object({
  id: z.uuid(),
  nombre: z.string(),
  categoria_sugerida_id: z.uuid().nullable(),
  activo: z.boolean(),
  marca: z.string().nullable().optional(),
  orden: z.number().int().optional(),
})

const esquemaComentarioRapido = z.object({
  id: z.uuid(),
  categoria_id: z.uuid(),
  texto: z.string(),
  activo: z.boolean(),
  orden: z.number().int().optional(),
})

function esTablaInexistente(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205'
}

const esquemaResultadoPush = z.discriminatedUnion('estado', [
  z.object({
    estado: z.literal('aplicado'),
    filas: z.array(
      z.object({ tabla: z.string(), id: z.uuid(), seq: z.number().int() }),
    ),
  }),
  z.object({
    estado: z.literal('rechazado'),
    motivo: z.enum(['duplicado', 'invalido', 'no_autorizado', 'actualizar_app']),
    detalle: z.string().optional(),
  }),
])

export function crearRemotoSupabase(cliente: SupabaseClient): RemotoCompraRapida {
  return {
    async leerCatalogo(hogarId) {
      // Una base sin `marca` sigue ofreciendo medios y comercios.
      const leerConMarca = async (tabla: string, columnas: string) => {
        const leer = (texto: string) =>
          cliente.from(tabla).select(texto).eq('hogar_id', hogarId).is('eliminado_en', null)
        const nueva = await leer(`${columnas},marca`)
        return nueva.error?.code === '42703' ? leer(columnas) : nueva
      }
      const [categorias, medios, pasivos, tarjetas, desembolsos, compras, comercios, comentarios] =
        await Promise.all([
          cliente.from('categoria').select('id,nombre,icono,orden,activa')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
          leerConMarca('medio_de_pago', 'id,nombre,tipo,owner_miembro_id,activo,orden'),
          (async () => {
            const nueva = await cliente.from('pasivo')
              .select('id,tipo,nombre,ambito,owner_miembro_id,tasa_tipo,tasa_ppm,activo,orden')
              .eq('hogar_id', hogarId).is('eliminado_en', null)
            // Una base sin `pasivo.orden` sigue ofreciendo las obligaciones.
            if (nueva.error?.code === '42703') {
              return cliente.from('pasivo')
                .select('id,tipo,nombre,ambito,owner_miembro_id,tasa_tipo,tasa_ppm,activo')
                .eq('hogar_id', hogarId).is('eliminado_en', null)
            }
            return nueva
          })(),
          (async () => {
            // C10/E12: una base vieja sin `dolares` o `pago_libre_desde` sigue
            // ofreciendo tarjetas como antes.
            const conDolares = await cliente.from('tarjeta')
              .select('pasivo_id,ultimos_4,dia_corte,dia_pago,pago_libre_desde,dolares')
              .eq('hogar_id', hogarId).is('eliminado_en', null)
            const faltaColumna =
              conDolares.error?.code === '42703' ||
              conDolares.error?.code === '42P01' ||
              conDolares.error?.code === 'PGRST205'
            if (faltaColumna) {
              const sinDolares = await cliente.from('tarjeta')
                .select('pasivo_id,ultimos_4,dia_corte,dia_pago,pago_libre_desde')
                .eq('hogar_id', hogarId).is('eliminado_en', null)
              if (
                sinDolares.error?.code === '42703' ||
                sinDolares.error?.code === '42P01' ||
                sinDolares.error?.code === 'PGRST205'
              ) {
                return cliente.from('tarjeta').select('pasivo_id,ultimos_4,dia_corte,dia_pago')
                  .eq('hogar_id', hogarId).is('eliminado_en', null)
              }
              return sinDolares
            }
            return conDolares
          })(),
          cliente.from('plan_de_cuotas').select('pasivo_id,capital,fecha_inicio')
            .eq('hogar_id', hogarId).eq('origen', 'desembolso').is('eliminado_en', null),
          cliente.from('compra').select('financiada_por_pasivo_id,monto_total')
            .eq('hogar_id', hogarId).not('financiada_por_pasivo_id', 'is', null)
            .is('eliminado_en', null),
          leerConMarca('comercio_frecuente', 'id,nombre,categoria_sugerida_id,activo,orden'),
          cliente.from('comentario_rapido').select('id,categoria_id,texto,activo,orden')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
        ])

      for (const respuesta of [categorias, medios, pasivos, tarjetas, desembolsos, compras, comercios]) {
        if (respuesta.error) throw respuesta.error
      }
      if (comentarios.error && !esTablaInexistente(comentarios.error)) {
        throw comentarios.error
      }

      return {
        categorias: z.array(esquemaCategoria).parse(categorias.data),
        medios: z.array(esquemaMedio).parse(medios.data),
        pasivos: z.array(esquemaPasivo).parse(pasivos.data),
        tarjetas: z.array(esquemaTarjeta).parse(tarjetas.data),
        desembolsos: z.array(esquemaDesembolso).parse(desembolsos.data),
        comprasVinculadas: z.array(esquemaCompraVinculada).parse(compras.data),
        comercios: z.array(esquemaComercio).parse(comercios.data),
        comentariosRapidos: comentarios.error
          ? []
          : z.array(esquemaComentarioRapido).parse(comentarios.data),
      }
    },

    async buscarAlias(hogarId, nit) {
      const { data, error } = await cliente.from('alias_comercio')
        .select('nombre,categoria_sugerida_id')
        .eq('hogar_id', hogarId).eq('nit_comercio', nit)
        .is('eliminado_en', null)
        .maybeSingle()
      if (error) throw error
      return data === null ? null : esquemaAlias.parse(data)
    },

    async buscarPorCufe(hogarId, cufe) {
      // RLS ya acota a compras del hogar y a las personales del actor.
      const { data, error } = await cliente.from('compra')
        .select('fecha,monto_total,descripcion')
        .eq('hogar_id', hogarId).eq('cufe', cufe)
        .is('eliminado_en', null)
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data === null ? null : esquemaCompraPorCufe.parse(data)
    },

    async syncPush(lote) {
      const { data, error } = await cliente.rpc('sync_push', { p_lote: lote })
      if (error) throw error
      const resultado = esquemaResultadoPush.parse(data)
      if (resultado.estado === 'aplicado') {
        return { estado: 'aplicado', filas: resultado.filas }
      }
      return resultado.detalle === undefined
        ? { estado: 'rechazado', motivo: resultado.motivo }
        : { estado: 'rechazado', motivo: resultado.motivo, detalle: resultado.detalle }
    },
  }
}
