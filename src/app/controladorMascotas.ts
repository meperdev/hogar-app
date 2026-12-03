import { hoyCivil } from '../domain/fechas'
import type { PagoCompra } from '../domain/loteCompra'
import {
  construirLoteAjusteNivel,
  construirLoteEditarMascota,
  construirLoteEliminarMascota,
  construirLoteItemDespensa,
  construirLoteMascota,
  construirLoteRecompra,
  ErrorLoteMascotas,
  type LoteMascotas,
} from '../domain/loteMascotas'
import {
  calcularGastoMascotasMes,
  derivarEstadoItem,
  ordenarInsumosPorUrgencia,
  type CompraResumenMascotas,
  type ColorMascota,
  type EspecieMascota,
  type ItemDespensa,
  type MascotaLeida,
  type ObservacionNivel,
} from '../domain/mascotas'
import type { AlcanceCompra, MedioOpcion } from './compraRapida'
import type {
  ControladorMascotas,
  EntradaAjusteNivel,
  EntradaCrearInsumo,
  EntradaCrearMascota,
  EntradaEditarMascota,
  EntradaEliminarMascota,
  EntradaRecompra,
  ResultadoEditarMascota,
  ResultadoEliminarMascota,
  VistaDespensa,
} from './mascotas'
import { esRechazoLoteAjeno, MENSAJE_LOTE_AJENO } from './loteAjeno'

export type DatosDespensa = {
  mascotas: MascotaLeida[]
  items: ItemDespensa[]
  observaciones: ObservacionNivel[]
  compras: CompraResumenMascotas[]
  categorias: { id: string; nombre: string }[]
  medios: MedioOpcion[]
}

export type ResultadoEnvioMascotas =
  | { estado: 'aplicado'; filas?: { tabla: string; id: string; seq: number }[] }
  | { estado: 'rechazado'; motivo: string; detalle?: string }

export interface MascotasPort {
  leer(): Promise<DatosDespensa>
  leerInstantanea(): Promise<DatosDespensa | null>
  guardarInstantanea(datos: DatosDespensa): Promise<void>
  enviarLote(lote: LoteMascotas): Promise<ResultadoEnvioMascotas>
}

export type DependenciasMascotas = {
  port: MascotasPort
  alcance: AlcanceCompra
  ahora: () => Date
  nuevoId: () => string
}

export class ErrorMascotas extends Error {
  readonly campo: string

  constructor(campo: string, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorMascotas'
    this.campo = campo
  }
}

function mensajeRechazo(r: { motivo: string; detalle?: string }): string {
  const detalle = r.detalle ?? ''
  if (esRechazoLoteAjeno(r)) return MENSAJE_LOTE_AJENO
  if (r.motivo === 'no_autorizado') return 'No tienes permiso para registrar esto.'
  if (r.motivo === 'actualizar_app') return 'Actualiza la app para continuar.'
  if (r.motivo === 'duplicado') return 'Este registro ya fue guardado.'
  if (detalle) return `No pudimos guardar: ${detalle}.`
  return 'El servidor rechazó el registro.'
}

function pagoDesdeMedio(medio: MedioOpcion, cuotas: number): PagoCompra {
  if (medio.tipo === 'medio') {
    return { tipo: 'medio', medioDePagoId: medio.id }
  }
  if (medio.tipo === 'prestamo') {
    return {
      tipo: 'prestamo',
      pasivoId: medio.id,
      ambito: medio.ambito,
      disponible: medio.disponible,
      fechaGiro: medio.fechaGiro,
    }
  }
  return {
    tipo: 'tarjeta',
    pasivoId: medio.id,
    ambito: medio.ambito,
    nCuotas: cuotas,
    diaCorte: medio.diaCorte,
    diaPago: medio.diaPago,
    tasa: medio.tasa,
    pagoLibre: medio.pagoLibre,
  }
}

export function crearControladorMascotas(dep: DependenciasMascotas): ControladorMascotas {
  const { port, alcance, ahora, nuevoId } = dep
  let cache: DatosDespensa | null = null
  /** Last snapshot read, kept for the synchronous view (S11). */
  let instantanea: { datos: DatosDespensa; sinConexion: boolean } | null = null

  async function asegurarDatos(): Promise<{ datos: DatosDespensa; sinConexion: boolean }> {
    try {
      const remotos = await port.leer()
      cache = remotos
      await port.guardarInstantanea(remotos).catch(() => {})
      // Si la pantalla ya tiene una vista en caché, se realinea con lo leído.
      if (instantanea) instantanea = { datos: remotos, sinConexion: false }
      return { datos: remotos, sinConexion: false }
    } catch (error) {
      const locales = cache ?? (await port.leerInstantanea())
      if (locales) {
        cache = locales
        if (instantanea) instantanea = { datos: locales, sinConexion: true }
        return { datos: locales, sinConexion: true }
      }
      throw error instanceof Error
        ? error
        : new ErrorMascotas('carga', 'Sin conexión y sin copia local de mascotas.')
    }
  }

  async function despachar(lote: LoteMascotas): Promise<{ loteId: string }> {
    let resultado: ResultadoEnvioMascotas
    try {
      resultado = await port.enviarLote(lote)
    } catch {
      throw new ErrorMascotas(
        'red',
        'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
      )
    }
    if (resultado.estado === 'rechazado') {
      throw new ErrorMascotas('servidor', mensajeRechazo(resultado))
    }
    return { loteId: lote.lote_id }
  }

  function construirConManejo<T>(fn: () => T): T {
    try {
      return fn()
    } catch (error) {
      if (error instanceof ErrorLoteMascotas) {
        throw new ErrorMascotas(error.campo, error.message)
      }
      throw error
    }
  }

  /**
   * Applies an accepted change to the local copy (memory cache and snapshot) so
   * the screen shows it at once. The next remote read replaces the copy with
   * the server's answer.
   */
  async function parchearLocal(cambio: (datos: DatosDespensa) => DatosDespensa): Promise<void> {
    const base = (await port.leerInstantanea().catch(() => null)) ?? cache
    if (!base) return
    const parchada = cambio(base)
    cache = parchada
    // La vista síncrona (`vistaEnCache`) se deriva de `instantanea`: sin esto el
    // cambio local no aparecería hasta la próxima lectura.
    if (instantanea) instantanea = { ...instantanea, datos: parchada }
    await port.guardarInstantanea(parchada).catch(() => {})
  }

  function cambiarMascotaLocal(
    mascotaId: string,
    cambio: {
      nombre?: string
      especie?: EspecieMascota
      colores?: ColorMascota[]
      activa?: boolean
      seq?: number
    },
  ): Promise<void> {
    return parchearLocal((datos) => ({
      ...datos,
      mascotas: datos.mascotas.map((mascota) =>
        mascota.id === mascotaId ? { ...mascota, ...cambio } : mascota,
      ),
    }))
  }

  /**
   * Vista de un periodo derivada de un snapshot ya cargado (S11): cambiar de
   * mes no vuelve al puerto. Es la misma construcción que usa `cargar`.
   */
  function construirVista(
    datos: DatosDespensa,
    sinConexion: boolean,
    periodo: string,
  ): VistaDespensa {
    const hoy = hoyCivil(ahora())

    const categoriaMascotas = datos.categorias.find(
      (c) => c.nombre.trim().toLowerCase() === 'mascotas',
    )
    const categoriaMascotasId = categoriaMascotas?.id ?? null

    const itemsActivos = datos.items.filter((i) => i.activo)
    const estados = ordenarInsumosPorUrgencia(
      itemsActivos.map((item) => derivarEstadoItem(item, datos.observaciones, hoy)),
    )

    const gastoMes = calcularGastoMascotasMes(
      datos.compras,
      datos.mascotas,
      categoriaMascotasId ?? '',
      periodo,
    )

    return {
      periodo,
      hoy,
      sinConexion,
      mascotas: datos.mascotas,
      mascotasActivas: datos.mascotas.filter((m) => m.activa),
      items: estados,
      gastoMes,
      categoriaMascotasId,
      categorias: datos.categorias,
      medios: datos.medios,
    }
  }

  return {
    async cargar(periodoSolicitado) {
      const { datos, sinConexion } = await asegurarDatos()
      const periodo = periodoSolicitado ?? hoyCivil(ahora()).slice(0, 7)
      instantanea = { datos, sinConexion }
      return construirVista(datos, sinConexion, periodo)
    },

    vistaEnCache(periodoSolicitado) {
      if (!instantanea) return null
      const periodo = periodoSolicitado ?? hoyCivil(ahora()).slice(0, 7)
      return construirVista(instantanea.datos, instantanea.sinConexion, periodo)
    },


    async crearMascota(entrada: EntradaCrearMascota) {
      const lote = construirConManejo(() =>
        construirLoteMascota(
          {
            hogarId: alcance.hogarId,
            nombre: entrada.nombre,
            especie: entrada.especie,
            fechaNacimiento: entrada.fechaNacimiento,
            colores: entrada.colores ?? [],
          },
          nuevoId,
        ),
      )
      return despachar(lote)
    },

    /**
     * Edits a pet (S13). Local first: the change is written to the local copy so
     * the screen shows it at once, then sent with the row version the form saw
     * when it opened. A conflict restores the pre-edit row first and only then
     * tries to refresh it; any other failure restores it too, so the screen
     * never shows an edit the server did not accept.
     */
    async editarMascota(entrada: EntradaEditarMascota): Promise<ResultadoEditarMascota> {
      if (!Number.isSafeInteger(entrada.baseSeq) || entrada.baseSeq < 1) {
        return {
          estado: 'error',
          mensaje: 'La mascota aún no está sincronizada. Intenta de nuevo.',
        }
      }

      let datos = cache ?? (await port.leerInstantanea().catch(() => null))
      let mascota = datos?.mascotas.find((m) => m.id === entrada.mascotaId) ?? null

      // Sin la fila local no hay valores previos que restaurar: se relee una vez.
      if (!mascota) {
        try {
          datos = (await asegurarDatos()).datos
        } catch (error) {
          return {
            estado: 'error',
            mensaje:
              error instanceof Error
                ? error.message
                : 'No pudimos leer la despensa de mascotas.',
          }
        }
        mascota = datos.mascotas.find((m) => m.id === entrada.mascotaId) ?? null
      }

      if (!mascota || !mascota.activa) {
        return { estado: 'error', mensaje: 'Esa mascota ya no está en el hogar.' }
      }

      const lote = construirConManejo(() =>
        construirLoteEditarMascota(
          {
            hogarId: alcance.hogarId,
            mascotaId: mascota.id,
            nombre: entrada.nombre,
            especie: entrada.especie,
            colores: entrada.colores,
            baseSeq: entrada.baseSeq,
          },
          nuevoId,
        ),
      )
      const fila = lote.filas.mascota[0]
      const anterior = {
        nombre: mascota.nombre,
        especie: mascota.especie,
        colores: mascota.colores,
      }
      const restaurar = () => cambiarMascotaLocal(fila.id, anterior)

      await cambiarMascotaLocal(fila.id, {
        nombre: fila.nombre,
        especie: fila.especie,
        colores: fila.colores,
      })

      let resultado: ResultadoEnvioMascotas
      try {
        resultado = await port.enviarLote(lote)
      } catch {
        await restaurar()
        return {
          estado: 'error',
          mensaje:
            'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
        }
      }

      if (resultado.estado === 'aplicado') {
        // El recibo trae el `seq` nuevo: la copia local lo adopta para que una
        // segunda edición no choque con la versión que acaba de cambiar.
        const seqNueva = resultado.filas?.find((f) => f.id === fila.id)?.seq
        if (seqNueva !== undefined) {
          await cambiarMascotaLocal(fila.id, { seq: seqNueva })
        }
        return { estado: 'guardado' }
      }

      // Cualquier rechazo deshace el cambio optimista ANTES de cualquier otra
      // cosa: si la relectura falla, la copia local no puede quedar con un
      // borrador que el servidor no aceptó.
      await restaurar()

      if (resultado.motivo === 'conflicto') {
        // Relee la fila del servidor para que el usuario decida sobre datos
        // actuales. Sin red se conservan los valores restaurados y la versión
        // del formulario sigue siendo la que se vio.
        let refrescada = false
        try {
          refrescada = !(await asegurarDatos()).sinConexion
        } catch {
          refrescada = false
        }
        const actual =
          (cache ?? (await port.leerInstantanea().catch(() => null)))?.mascotas.find(
            (m) => m.id === fila.id,
          ) ?? null
        return {
          estado: 'conflicto',
          mensaje: refrescada
            ? 'La mascota cambió en otro dispositivo. Recargamos sus datos.'
            : 'La mascota cambió en otro dispositivo. Vuelve a intentarlo con conexión.',
          mascota: actual,
        }
      }

      return { estado: 'error', mensaje: mensajeRechazo(resultado) }
    },

    /**
     * Soft-deletes a pet (S5). Local first, like an edit: the pet disappears
     * from the active filters while the request is in flight. A conflict
     * restores it before refreshing so the screen never hides a row the server
     * kept.
     */
    async eliminarMascota(entrada: EntradaEliminarMascota): Promise<ResultadoEliminarMascota> {
      if (!Number.isSafeInteger(entrada.baseSeq) || entrada.baseSeq < 1) {
        return {
          estado: 'error',
          mensaje: 'La mascota aún no está sincronizada. Intenta de nuevo.',
        }
      }

      let datos = cache ?? (await port.leerInstantanea().catch(() => null))
      let mascota = datos?.mascotas.find((m) => m.id === entrada.mascotaId) ?? null

      if (!mascota) {
        try {
          datos = (await asegurarDatos()).datos
        } catch (error) {
          return {
            estado: 'error',
            mensaje:
              error instanceof Error
                ? error.message
                : 'No pudimos leer la despensa de mascotas.',
          }
        }
        mascota = datos.mascotas.find((m) => m.id === entrada.mascotaId) ?? null
      }

      if (!mascota || !mascota.activa) {
        return { estado: 'error', mensaje: 'Esa mascota ya no está en el hogar.' }
      }

      const lote = construirConManejo(() =>
        construirLoteEliminarMascota(
          {
            hogarId: alcance.hogarId,
            mascotaId: mascota.id,
            baseSeq: entrada.baseSeq,
          },
          nuevoId,
        ),
      )
      const id = lote.filas.mascota[0].id
      const restaurar = () => cambiarMascotaLocal(id, { activa: true })

      await cambiarMascotaLocal(id, { activa: false })

      let resultado: ResultadoEnvioMascotas
      try {
        resultado = await port.enviarLote(lote)
      } catch {
        await restaurar()
        return {
          estado: 'error',
          mensaje:
            'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
        }
      }

      if (resultado.estado === 'aplicado') {
        const seqNueva = resultado.filas?.find((f) => f.id === id)?.seq
        if (seqNueva !== undefined) {
          await cambiarMascotaLocal(id, { seq: seqNueva })
        }
        return { estado: 'guardado' }
      }

      await restaurar()

      if (resultado.motivo === 'conflicto') {
        let refrescada = false
        try {
          refrescada = !(await asegurarDatos()).sinConexion
        } catch {
          refrescada = false
        }
        const actual =
          (cache ?? (await port.leerInstantanea().catch(() => null)))?.mascotas.find(
            (m) => m.id === id,
          ) ?? null
        return {
          estado: 'conflicto',
          mensaje: refrescada
            ? 'La mascota cambió en otro dispositivo. Recargamos sus datos.'
            : 'La mascota cambió en otro dispositivo. Vuelve a intentarlo con conexión.',
          mascota: actual,
        }
      }

      return { estado: 'error', mensaje: mensajeRechazo(resultado) }
    },

    async crearInsumo(entrada: EntradaCrearInsumo) {
      const lote = construirConManejo(() =>
        construirLoteItemDespensa(
          {
            hogarId: alcance.hogarId,
            mascotaId: entrada.mascotaId,
            mascotaIds: entrada.mascotaIds,
            nombre: entrada.nombre,
            tipo: entrada.tipo,
            categoriaId: entrada.categoriaId,
            frecuenciaDias: entrada.frecuenciaDias,
            umbralAlertaPct: entrada.umbralAlertaPct,
            montoHabitual: entrada.montoHabitual,
          },
          nuevoId,
        ),
      )
      return despachar(lote)
    },

    async ajustarNivel(entrada: EntradaAjusteNivel) {
      const fecha = entrada.fecha ?? hoyCivil(ahora())
      const lote = construirConManejo(() =>
        construirLoteAjusteNivel(
          {
            hogarId: alcance.hogarId,
            itemDespensaId: entrada.itemDespensaId,
            fecha,
            nivelPct: entrada.nivelPct,
          },
          nuevoId,
        ),
      )
      return despachar(lote)
    },

    async recomprar(entrada: EntradaRecompra) {
      const datos = cache ?? (await port.leer())
      cache = datos

      const item = datos.items.find((i) => i.id === entrada.itemId)
      if (!item) {
        throw new ErrorMascotas('item', 'No encontramos ese insumo en la despensa.')
      }

      const medio = datos.medios.find((m) => m.id === entrada.medioId)
      if (!medio) {
        throw new ErrorMascotas('medio', 'Elige un medio de pago válido.')
      }

      const lote = construirConManejo(() =>
        construirLoteRecompra(
          {
            hogarId: alcance.hogarId,
            actorId: alcance.miembroId,
            itemId: item.id,
            itemMascotaId: item.mascotaId,
            mascotaId: item.mascotaId ?? entrada.mascotaId,
            categoriaId: item.categoriaId,
            fecha: entrada.fecha,
            descripcion: entrada.descripcion || item.nombre,
            monto: entrada.monto,
            ambito: entrada.ambito,
            pago: pagoDesdeMedio(medio, entrada.cuotas),
            actualizarMontoHabitual: entrada.actualizarMontoHabitual,
          },
          nuevoId,
        ),
      )

      return despachar(lote)
    },
  }
}
