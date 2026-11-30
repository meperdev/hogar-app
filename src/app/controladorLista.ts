import { hoyCivil } from '../domain/fechas'
import {
  agruparPorSeccion,
  derivarEstadoLista,
  insumosParaAjuste,
  sugerenciasDespensa,
  type CompraItemLista,
  type ItemLista,
  type ItemListaDerivado,
} from '../domain/lista'
import { construirLoteAjusteNivel, ErrorLoteMascotas } from '../domain/loteMascotas'
import {
  construirLoteItemListaAlta,
  construirLoteItemListaEliminar,
  construirLoteItemListaSeccion,
  ErrorLoteLista,
  type LoteLista,
} from '../domain/loteLista'
import { derivarEstadoItem, type ItemDespensa, type ObservacionNivel } from '../domain/mascotas'
import { esSeccionLista, sugerirSeccion, type SeccionLista } from '../domain/seccionesLista'
import type { AlcanceCompra } from './compraRapida'
import {
  ErrorLista,
  type ControladorLista,
  type EntradaAgregarItem,
  type EstadoSincronizacionLista,
  type ItemListaVista,
  type LineaCarrito,
  type ResultadoAgregarItem,
  type ResultadoAjuste,
  type ResultadoEliminarItem,
  type ResultadoMoverSeccion,
  type VistaLista,
} from './lista'
import type { MascotasPort } from './controladorMascotas'

/**
 * Controlador de la lista de mercado (S5, S7, S8). Deriva comprado/pendiente
 * con `domain/lista`, arma un lote de alta/tombstone por intención y reutiliza
 * el camino de despensa para los ajustes al 100 % posteriores a la compra.
 */

/** Fila `item_lista` leída con su `seq`, necesario para el tombstone (S5). */
export type ItemListaLeido = ItemLista & { seq: number }

/**
 * Movimiento pedido mientras el alta aún no tenía `seq` del servidor. Se
 * resuelve en la siguiente carga, cuando la relectura ya conoce la versión.
 */
export type IntencionSeccionLista = {
  itemListaId: string
  seccion: SeccionLista
}

/** Lo que el puerto devuelve: filas vivas y los insumos para sugerencias. */
export type DatosLista = {
  items: ItemListaLeido[]
  vinculos: CompraItemLista[]
  /** Ids de compras vigentes (no anuladas) que el actor puede ver. */
  comprasVigentesIds: string[]
  insumos: ItemDespensa[]
  observaciones: ObservacionNivel[]
  /** Movimientos locales pendientes de resolver con el `seq` real (S5). */
  intencionesSeccion?: IntencionSeccionLista[]
}

export type ResultadoReescrituraSeccion = 'reescrito' | 'intentado' | 'ninguno'

/** Línea del carrito tal como se persiste en el dispositivo (S5). */
export type LineaCarritoGuardada = {
  itemListaId: string
  precioReferencia: number | null
}

export type MotivoRechazoLista =
  | 'conflicto'
  | 'invalido'
  | 'no_autorizado'
  | 'actualizar_app'
  | 'duplicado'

export type ResultadoEnvioLista =
  | { estado: 'aplicado' }
  /** Sin red: el lote quedó en el outbox y saldrá al recuperar conexión. */
  | { estado: 'pendiente' }
  | { estado: 'rechazado'; motivo: MotivoRechazoLista; detalle?: string }

/**
 * Puerto de datos de la lista. Lo implementa `src/data` con Dexie (copia
 * local por actor, outbox de la lista, carrito en `preferencias`) y Supabase
 * (lecturas por RLS y `sync_push_lista`).
 */
export interface ListaPort {
  leer(): Promise<DatosLista>
  leerInstantanea(): Promise<DatosLista | null>
  guardarInstantanea(datos: DatosLista): Promise<void>
  /** Guarda el lote en el outbox y lo intenta enviar de inmediato. */
  enviarLote(lote: LoteLista): Promise<ResultadoEnvioLista>
  /** Solo guarda el lote en el outbox; sale en el próximo `enviarPendientes`. */
  encolarLote(lote: LoteLista): Promise<void>
  /** Reintenta los lotes pendientes creados antes de la marca. */
  enviarPendientes(creadosAntesDeIso: string): Promise<void>
  /** Cancela un alta aún no enviada (ítem creado sin red que se elimina). */
  descartarAltaPendiente(itemListaId: string): Promise<boolean>
  /**
   * Reescribe la sección de un alta aún no enviada; `false` si ya no está
   * pendiente (el alta salió y hay que moverla con su `seq` del servidor).
   */
  moverAltaPendiente(itemListaId: string, seccion: SeccionLista): Promise<boolean>
  /**
   * Reescribe el movimiento aún no intentado de ese ítem para no encolar dos
   * lotes con el mismo `base_seq`; `'intentado'` obliga a releer la versión.
   */
  reescribirMovimientoPendiente(
    itemListaId: string,
    seccion: SeccionLista,
  ): Promise<ResultadoReescrituraSeccion>
  estadoSincronizacion(): Promise<EstadoSincronizacionLista>
  leerCarrito(): Promise<LineaCarritoGuardada[]>
  guardarCarrito(lineas: readonly LineaCarritoGuardada[]): Promise<void>
}

export type DependenciasLista = {
  port: ListaPort
  /** Despensa de mascotas: el ajuste al 100 % viaja por su mismo camino (S4). */
  mascotas: MascotasPort
  alcance: AlcanceCompra
  ahora: () => Date
  nuevoId: () => string
}

/** Aplica al instante los movimientos que esperan el `seq` real del servidor. */
function conIntenciones(datos: DatosLista): DatosLista {
  const intenciones = datos.intencionesSeccion
  if (!intenciones || intenciones.length === 0) return datos
  const porId = new Map(intenciones.map((intencion) => [intencion.itemListaId, intencion.seccion]))
  return {
    ...datos,
    items: datos.items.map((item) => {
      const seccion = porId.get(item.id)
      return seccion === undefined || seccion === item.seccion ? item : { ...item, seccion }
    }),
  }
}

function mensajeRechazo(resultado: { motivo: MotivoRechazoLista; detalle?: string }): string {
  if (resultado.motivo === 'conflicto') {
    return 'El ítem cambió en otro dispositivo. Recarga la lista.'
  }
  if (resultado.motivo === 'no_autorizado') return 'No tienes permiso para cambiar la lista.'
  if (resultado.motivo === 'actualizar_app') return 'Actualiza la app para sincronizar.'
  if (resultado.motivo === 'duplicado') return 'Ese ítem ya estaba en la lista.'
  return resultado.detalle
    ? `No pudimos guardar: ${resultado.detalle}.`
    : 'El servidor rechazó el cambio.'
}

function mensajeRechazoMascotas(resultado: {
  motivo: string
  detalle?: string | undefined
}): string {
  if (resultado.motivo === 'no_autorizado') return 'No tienes permiso para ajustar ese insumo.'
  if (resultado.motivo === 'actualizar_app') return 'Actualiza la app para continuar.'
  if (resultado.motivo === 'duplicado') return 'Ese ajuste ya estaba registrado.'
  return resultado.detalle
    ? `No pudimos guardar: ${resultado.detalle}.`
    : 'El servidor rechazó el ajuste.'
}

function validarPrecioReferencia(precio: number | null): void {
  if (precio === null) return
  if (!Number.isSafeInteger(precio) || precio <= 0) {
    throw new ErrorLista('precioReferencia', 'El precio estimado debe ser un entero mayor a $0')
  }
}

export function crearControladorLista(d: DependenciasLista): ControladorLista {
  const { port, mascotas, alcance, ahora, nuevoId } = d
  let cache: DatosLista | null = null
  let carrito: LineaCarritoGuardada[] = []
  let ultimoSinConexion = false

  /** Copia local más reciente: la instantánea ya fusiona el outbox pendiente. */
  async function datosLocales(): Promise<DatosLista | null> {
    const instantanea = await port.leerInstantanea().catch(() => null)
    return instantanea ?? cache
  }

  /**
   * Aplica un cambio ya aceptado a la copia local (caché e instantánea) para
   * que la vista local lo muestre sin esperar la revalidación. La próxima
   * lectura remota reemplaza esta copia por la del servidor.
   */
  async function parchearLocal(cambio: (datos: DatosLista) => DatosLista): Promise<void> {
    const base = (await port.leerInstantanea().catch(() => null)) ?? cache
    if (!base) return
    const parchada = cambio(base)
    cache = parchada
    await port.guardarInstantanea(parchada).catch(() => {})
  }

  function construirConManejo<T>(fn: () => T): T {
    try {
      return fn()
    } catch (error) {
      if (error instanceof ErrorLoteLista) {
        throw new ErrorLista(error.campo, error.message)
      }
      throw error
    }
  }

  async function asegurarDatos(
    flush: boolean,
  ): Promise<{ datos: DatosLista; sinConexion: boolean }> {
    if (flush) {
      const marca = new Date(ahora().getTime() + 1).toISOString()
      await port.enviarPendientes(marca).catch(() => {
        // Sin red: los lotes siguen en el outbox y salen en el próximo intento.
      })
    }
    try {
      const remotos = await port.leer()
      // La intención de mover vive solo en la instantánea local; se conserva
      // al reemplazarla por la lectura remota para resolverla con su `seq`.
      const locales = await port.leerInstantanea().catch(() => null)
      const intenciones = locales?.intencionesSeccion
      const datos =
        intenciones && intenciones.length > 0
          ? { ...remotos, intencionesSeccion: intenciones }
          : remotos
      cache = datos
      ultimoSinConexion = false
      await port.guardarInstantanea(datos).catch(() => {})
      return { datos, sinConexion: false }
    } catch (error) {
      // La instantánea fusiona el outbox pendiente, así que siempre refleja una
      // escritura local (alta, tombstone o carrito) hecha en esta sesión; la
      // caché en memoria puede ser anterior a esa escritura.
      const instantanea = await port.leerInstantanea().catch(() => null)
      const locales = instantanea ?? cache
      if (locales) {
        cache = locales
        ultimoSinConexion = true
        return { datos: locales, sinConexion: true }
      }
      throw error instanceof Error
        ? error
        : new ErrorLista('carga', 'Sin conexión y sin copia local de la lista.')
    }
  }

  async function guardarCarrito(lineas: readonly LineaCarritoGuardada[]): Promise<void> {
    carrito = [...lineas]
    await port.guardarCarrito(lineas)
  }

  function construirVista(
    datosEntrada: DatosLista,
    sinConexion: boolean,
    sincronizacion: EstadoSincronizacionLista,
  ): VistaLista {
    const datos = conIntenciones(datosEntrada)
    const hoy = hoyCivil(ahora())
    const derivados = derivarEstadoLista({
      items: datos.items,
      vinculos: datos.vinculos,
      comprasVigentesIds: datos.comprasVigentesIds,
    })

    const estados = datos.insumos
      .filter((insumo) => insumo.activo)
      .map((insumo) => derivarEstadoItem(insumo, datos.observaciones, hoy))
    const estadoPorInsumo = new Map(estados.map((estado) => [estado.item.id, estado]))
    const sugerencias = sugerenciasDespensa({ estados, lista: derivados }).flatMap((item) => {
      const estado = estadoPorInsumo.get(item.id)
      return estado ? [{ item, nivelActual: estado.nivelActual, estado: estado.estado }] : []
    })

    const seqPorId = new Map(datos.items.map((item) => [item.id, item.seq]))
    const carritoPorId = new Map(carrito.map((linea) => [linea.itemListaId, linea.precioReferencia]))
    const itemPorId = new Map(datos.items.map((item) => [item.id, item]))

    const vistaDe = (derivado: ItemListaDerivado): ItemListaVista => {
      const seq = seqPorId.get(derivado.item.id)
      return {
        ...derivado,
        // Un alta del outbox todavía no tiene `seq` del servidor.
        seq: seq !== undefined && seq > 0 ? seq : null,
        enCarrito: carritoPorId.has(derivado.item.id),
        precioReferencia: carritoPorId.get(derivado.item.id) ?? null,
      }
    }

    const pendientes = derivados
      .filter((derivado) => derivado.estado === 'pendiente')
      .map(vistaDe)
    const secciones = agruparPorSeccion(pendientes)
    const comprados = derivados
      .filter((derivado) => derivado.estado === 'comprado')
      .map(vistaDe)
      .sort((a, b) => a.item.nombre.localeCompare(b.item.nombre, 'es'))

    const lineas: LineaCarrito[] = carrito.flatMap((linea) => {
      const item = itemPorId.get(linea.itemListaId)
      return item
        ? [{
            itemListaId: item.id,
            nombre: item.nombre,
            cantidad: item.cantidad,
            itemDespensaId: item.itemDespensaId,
            precioReferencia: linea.precioReferencia,
          }]
        : []
    })

    return {
      hoy,
      sinConexion,
      pendientes,
      secciones,
      comprados,
      sugerencias,
      carrito: lineas,
      sincronizacion,
    }
  }

  async function agregarItem(entrada: EntradaAgregarItem): Promise<ResultadoAgregarItem> {
    // Sin sección explícita, el nombre sugiere el pasillo (S4). Un `null`
    // explícito deja el ítem en "Otros".
    const seccion =
      entrada.seccion === undefined ? sugerirSeccion(entrada.nombre) : entrada.seccion
    const lote = construirConManejo(() =>
      construirLoteItemListaAlta(
        {
          hogarId: alcance.hogarId,
          items: [{
            nombre: entrada.nombre,
            cantidad: entrada.cantidad,
            itemDespensaId: entrada.itemDespensaId,
            seccion,
          }],
        },
        nuevoId,
      ),
    )
    const fila = lote.filas.item_lista[0]
    if (!fila) throw new ErrorLista('items', 'No pudimos preparar el ítem.')

    // Local primero: el alta queda en el outbox y en la copia local, así la
    // pantalla la muestra al instante; `cargar` la envía en segundo plano y un
    // rechazo aparece en `sincronizacion.rechazados`.
    await port.encolarLote(lote)
    await parchearLocal((datos) =>
      datos.items.some((item) => item.id === fila.id)
        ? datos
        : {
            ...datos,
            items: [
              ...datos.items,
              {
                id: fila.id,
                hogarId: alcance.hogarId,
                nombre: fila.nombre,
                cantidad: fila.cantidad,
                itemDespensaId: fila.item_despensa_id,
                seccion: fila.seccion,
                eliminadoEn: null,
                seq: 0,
              },
            ],
          },
    )
    return { itemListaId: fila.id, sinConexion: ultimoSinConexion }
  }

  function quitarDeLaCopia(itemListaId: string): Promise<void> {
    return parchearLocal((datos) => ({
      ...datos,
      items: datos.items.filter((item) => item.id !== itemListaId),
    }))
  }

  function cambiarSeccionLocal(itemListaId: string, seccion: SeccionLista): Promise<void> {
    return parchearLocal((datos) => ({
      ...datos,
      items: datos.items.map((item) =>
        item.id === itemListaId ? { ...item, seccion } : item,
      ),
    }))
  }

  /**
   * Anota un movimiento que todavía no se puede enviar porque el alta no tiene
   * `seq`. La vista local lo muestra ya y la próxima carga lo convierte en un
   * lote `item_lista_seccion` con la versión real.
   */
  function anotarIntencion(itemListaId: string, seccion: SeccionLista): Promise<void> {
    return parchearLocal((datos) => {
      const previas = (datos.intencionesSeccion ?? []).filter(
        (intencion) => intencion.itemListaId !== itemListaId,
      )
      return {
        ...datos,
        intencionesSeccion: [...previas, { itemListaId, seccion }],
        items: datos.items.map((item) =>
          item.id === itemListaId ? { ...item, seccion } : item,
        ),
      }
    })
  }

  /**
   * Convierte las intenciones en lotes cuando la lectura ya trae el `seq`. Sin
   * conexión se conservan: usar una versión vieja chocaría al enviar.
   */
  async function resolverIntenciones(
    datosEntrada: DatosLista,
    sinConexion: boolean,
  ): Promise<DatosLista> {
    const intenciones = datosEntrada.intencionesSeccion ?? []
    if (intenciones.length === 0) return datosEntrada

    const pendientes: IntencionSeccionLista[] = []
    let items = datosEntrada.items

    for (const intencion of intenciones) {
      if (sinConexion) {
        pendientes.push(intencion)
        continue
      }
      const item = items.find((candidato) => candidato.id === intencion.itemListaId)
      if (!item) continue
      if (item.seq < 1) {
        pendientes.push(intencion)
        continue
      }
      const lote = construirConManejo(() =>
        construirLoteItemListaSeccion(
          {
            hogarId: alcance.hogarId,
            items: [{ id: item.id, seq: item.seq, seccion: intencion.seccion }],
          },
          nuevoId,
        ),
      )
      await port.encolarLote(lote)
      items = items.map((candidato) =>
        candidato.id === item.id ? { ...candidato, seccion: intencion.seccion } : candidato,
      )
    }

    const resultado: DatosLista = {
      ...datosEntrada,
      items,
      intencionesSeccion: pendientes,
    }
    cache = resultado
    await port.guardarInstantanea(resultado).catch(() => {})
    return resultado
  }

  async function eliminarItem(itemListaId: string): Promise<ResultadoEliminarItem> {
    // Se decide con la copia local (el `seq` que el usuario vio); el servidor
    // sigue siendo la autoridad y rechaza con `conflicto` si cambió.
    let datos = await datosLocales()
    if (!datos) {
      try {
        datos = (await asegurarDatos(true)).datos
      } catch (error) {
        return {
          estado: 'error',
          mensaje: error instanceof Error ? error.message : 'No pudimos leer la lista.',
        }
      }
    }

    let item = datos.items.find((candidato) => candidato.id === itemListaId)
    if (!item) return { estado: 'error', mensaje: 'Ese ítem ya no está en la lista.' }

    // Alta todavía en el outbox: no hay `seq` del servidor; se cancela el lote.
    if (item.seq < 1) {
      const cancelado = await port.descartarAltaPendiente(itemListaId).catch(() => false)
      if (cancelado) {
        await quitarDeLaCopia(itemListaId)
        return { estado: 'eliminado', sinConexion: false }
      }
      // El alta ya salió (la copia local aún no tiene su `seq`): se relee una
      // vez para obtenerlo y se elimina como cualquier ítem sincronizado.
      try {
        datos = (await asegurarDatos(true)).datos
      } catch {
        return { estado: 'error', mensaje: 'No pudimos quitar ese ítem.' }
      }
      item = datos.items.find((candidato) => candidato.id === itemListaId)
      if (!item || item.seq < 1) return { estado: 'error', mensaje: 'No pudimos quitar ese ítem.' }
    }

    const lote = construirConManejo(() =>
      construirLoteItemListaEliminar(
        { hogarId: alcance.hogarId, items: [{ id: item.id, seq: item.seq }] },
        nuevoId,
      ),
    )
    const resultado = await port.enviarLote(lote)
    if (resultado.estado === 'aplicado' || resultado.estado === 'pendiente') {
      await quitarDeLaCopia(itemListaId)
      return { estado: 'eliminado', sinConexion: resultado.estado === 'pendiente' }
    }
    if (resultado.motivo === 'conflicto') {
      return { estado: 'conflicto', mensaje: mensajeRechazo(resultado) }
    }
    return { estado: 'error', mensaje: mensajeRechazo(resultado) }
  }

  async function moverSeccion(
    itemListaId: string,
    seccion: SeccionLista,
  ): Promise<ResultadoMoverSeccion> {
    if (!esSeccionLista(seccion)) {
      throw new ErrorLista('seccion', 'Elige una sección válida para el ítem')
    }

    // Local primero: se decide con la copia que el usuario vio y el envío va
    // detrás. Un conflicto del servidor aparece al revalidar.
    let datos = await datosLocales()
    if (!datos) {
      try {
        datos = (await asegurarDatos(true)).datos
      } catch (error) {
        return {
          estado: 'error',
          mensaje: error instanceof Error ? error.message : 'No pudimos leer la lista.',
        }
      }
    }

    let item = datos.items.find((candidato) => candidato.id === itemListaId)
    if (!item) return { estado: 'error', mensaje: 'Ese ítem ya no está en la lista.' }

    if (item.seq < 1) {
      // Alta todavía en el outbox y nunca enviada: se reescribe su sección y no
      // se envía un lote de movimiento aparte.
      const reescrita = await port.moverAltaPendiente(itemListaId, seccion).catch(() => false)
      if (reescrita) {
        await cambiarSeccionLocal(itemListaId, seccion)
        return { estado: 'movido', sinConexion: ultimoSinConexion }
      }
      // El alta ya se intentó enviar (o su respuesta se perdió): no se puede
      // reescribir. No se espera la red; la carga siguiente resuelve el `seq`.
      await anotarIntencion(itemListaId, seccion)
      return { estado: 'movido', sinConexion: ultimoSinConexion }
    }

    // Dos toques seguidos comparten `base_seq`: el segundo reescribe el lote
    // pendiente en vez de encolar otro que chocaría. Si el anterior ya salió,
    // hay que releer su versión antes de mover.
    const reescritura = await port
      .reescribirMovimientoPendiente(itemListaId, seccion)
      .catch(() => 'ninguno' as const)
    if (reescritura === 'reescrito') {
      await cambiarSeccionLocal(itemListaId, seccion)
      return { estado: 'movido', sinConexion: ultimoSinConexion }
    }

    if (reescritura === 'intentado') {
      let leida: { datos: DatosLista; sinConexion: boolean }
      try {
        leida = await asegurarDatos(true)
      } catch {
        return { estado: 'error', mensaje: 'No pudimos mover ese ítem.' }
      }
      if (leida.sinConexion) {
        await anotarIntencion(itemListaId, seccion)
        return { estado: 'movido', sinConexion: true }
      }
      const actual = leida.datos.items.find((candidato) => candidato.id === itemListaId)
      if (!actual) return { estado: 'error', mensaje: 'Ese ítem ya no está en la lista.' }
      if (actual.seq < 1) {
        await anotarIntencion(itemListaId, seccion)
        return { estado: 'movido', sinConexion: false }
      }
      item = actual
    }

    const lote = construirConManejo(() =>
      construirLoteItemListaSeccion(
        {
          hogarId: alcance.hogarId,
          items: [{ id: itemListaId, seq: item.seq, seccion }],
        },
        nuevoId,
      ),
    )
    await port.encolarLote(lote)
    await cambiarSeccionLocal(itemListaId, seccion)
    return { estado: 'movido', sinConexion: ultimoSinConexion }
  }

  return {
    async cargar() {
      const { datos, sinConexion } = await asegurarDatos(true)
      const resueltos = await resolverIntenciones(datos, sinConexion)
      carrito = await port.leerCarrito()
      const sincronizacion = await port.estadoSincronizacion().catch(() => ({
        pendientes: 0,
        rechazados: [],
      }))
      return construirVista(resueltos, sinConexion, sincronizacion)
    },

    async vistaLocal() {
      const datos = await datosLocales()
      if (!datos) return null
      carrito = await port.leerCarrito()
      const sincronizacion = await port.estadoSincronizacion().catch(() => ({
        pendientes: 0,
        rechazados: [],
      }))
      return construirVista(datos, ultimoSinConexion, sincronizacion)
    },

    agregarItem,

    async agregarSugerencia(item) {
      return agregarItem({ nombre: item.nombre, itemDespensaId: item.id, seccion: 'mascotas' })
    },

    eliminarItem,

    moverSeccion,

    async marcarEnCarrito(itemListaId, precioReferencia = null) {
      validarPrecioReferencia(precioReferencia)
      const sinDuplicados = carrito.filter((linea) => linea.itemListaId !== itemListaId)
      await guardarCarrito([...sinDuplicados, { itemListaId, precioReferencia }])
    },

    async desmarcarCarrito(itemListaId) {
      await guardarCarrito(carrito.filter((linea) => linea.itemListaId !== itemListaId))
    },

    async fijarPrecioReferencia(itemListaId, precioReferencia) {
      validarPrecioReferencia(precioReferencia)
      if (!carrito.some((linea) => linea.itemListaId === itemListaId)) {
        throw new ErrorLista('carrito', 'Marca el ítem en el carrito primero.')
      }
      await guardarCarrito(
        carrito.map((linea) =>
          linea.itemListaId === itemListaId ? { ...linea, precioReferencia } : linea,
        ),
      )
    },

    async limpiarCarrito() {
      await guardarCarrito([])
    },

    async insumosParaAjusteTrasCompra(itemListaIds) {
      const datos = cache ?? (await asegurarDatos(false)).datos
      const porId = new Map(datos.items.map((item) => [item.id, item]))
      const itemsComprados = itemListaIds.flatMap((id) => {
        const item = porId.get(id)
        return item ? [item] : []
      })
      return insumosParaAjuste({ itemsComprados, insumos: datos.insumos })
    },

    async ajustarInsumos(itemDespensaIds) {
      const fecha = hoyCivil(ahora())
      const resultados: ResultadoAjuste[] = []

      for (const itemDespensaId of new Set(itemDespensaIds)) {
        let lote
        try {
          lote = construirLoteAjusteNivel(
            { hogarId: alcance.hogarId, itemDespensaId, fecha, nivelPct: 100 },
            nuevoId,
          )
        } catch (error) {
          resultados.push({
            itemDespensaId,
            estado: 'rechazado',
            mensaje:
              error instanceof ErrorLoteMascotas
                ? error.message
                : 'No pudimos preparar el ajuste.',
          })
          continue
        }

        try {
          const resultado = await mascotas.enviarLote(lote)
          if (resultado.estado === 'aplicado') {
            resultados.push({ itemDespensaId, estado: 'aplicado' })
          } else {
            resultados.push({
              itemDespensaId,
              estado: 'rechazado',
              mensaje: mensajeRechazoMascotas(resultado),
            })
          }
        } catch {
          resultados.push({
            itemDespensaId,
            estado: 'rechazado',
            mensaje: 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
          })
        }
      }

      return resultados
    },
  }
}
