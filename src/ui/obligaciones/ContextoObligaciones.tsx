import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AlcanceCompra } from '../../app/compraRapida'
import type { Hogar } from '../../app/fundacion'
import type {
  AgendaMes,
  ControladorObligaciones,
  EditarPagoEntrada,
  ItemCuota,
  ItemObligacion,
  ItemPasivoSaldo,
  MedioPagoOpcion,
} from '../../app/obligaciones'
import { hoyCivil } from '../../domain/fechas'
import {
  EVENTO_CATALOGO_ACTUALIZADO,
  EVENTO_COMPRAS_ACTUALIZADAS,
  notificarComprasActualizadas,
} from '../eventosDatos'
import { useNotificacionesOpcional } from '../Notificaciones'
import { firmaDatos, lecturaSincrona, VENTANA_FRESCURA_MS } from '../vistasCache'

type ValorContextoObligaciones = {
  hogar: Hogar
  controlador: ControladorObligaciones
  periodo: string
  agenda: AgendaMes | null
  medios: MedioPagoOpcion[]
  incluirPersonales: boolean
  cargando: boolean
  errorCarga: string
  cambiarPeriodo: (siguiente: string) => void
  alternarIncluirPersonales: (valor: boolean) => Promise<void>
  recargar: () => void
  mostrarToast: (mensaje: string) => void
  buscarCuota: (cuotaId: string) => ItemCuota | null
  buscarObligacion: (obligacionId: string) => ItemObligacion | null
  buscarPasivo: (pasivoId: string) => ItemPasivoSaldo | null
  editarPago: (entrada: EditarPagoEntrada) => Promise<void>
  eliminarPago: (pagoId: string) => Promise<void>
}

const ContextoObligaciones = createContext<ValorContextoObligaciones | null>(null)

export function ProveedorObligaciones({
  hogar, crearControlador, periodoInicial, children,
}: {
  hogar: Hogar
  crearControlador: (alcance: AlcanceCompra) => ControladorObligaciones
  periodoInicial?: string | undefined
  children: ReactNode
}) {
  const hogarId = hogar.id
  const miembroId = hogar.miembroActual.id
  const controlador = useMemo(() => crearControlador({ hogarId, miembroId }), [crearControlador, hogarId, miembroId])

  const [periodo, setPeriodo] = useState(() => periodoInicial ?? hoyCivil(new Date()).slice(0, 7))
  const [agendaCargada, setAgendaCargada] = useState<AgendaMes | null>(null)
  const [mediosCargados, setMediosCargados] = useState<MedioPagoOpcion[]>([])
  const [incluirPersonales, setIncluirPersonales] = useState(false)
  /** Bumped when a revalidation brings different data, to re-derive the view. */
  const [version, setVersion] = useState(0)
  const [pidiendo, setPidiendo] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [revision, setRevision] = useState(0)
  const momentoRef = useRef(0)
  const revisionVistaRef = useRef(0)
  const agendaRef = useRef<AgendaMes | null>(null)

  const leerCache = useCallback(
    (siguientePeriodo: string) =>
      lecturaSincrona(controlador.vistaEnCache?.(siguientePeriodo) ?? null),
    [controlador],
  )

  // The month navigator paints from the raw snapshot, never from a new load (S11).
  const cache = useMemo(() => leerCache(periodo), [leerCache, periodo, version])
  const agenda = cache?.agenda ?? agendaCargada
  const medios = cache?.medios ?? mediosCargados
  agendaRef.current = agenda
  const cargando = agenda === null && pidiendo
  const notificaciones = useNotificacionesOpcional()
  const mostrarToast = useCallback(
    (mensaje: string) => {
      notificaciones?.publicar({ mensaje, variante: 'exito' })
    },
    [notificaciones],
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const recargarPorActualizacion = () => setRevision((actual) => actual + 1)
    window.addEventListener(EVENTO_COMPRAS_ACTUALIZADAS, recargarPorActualizacion)
    window.addEventListener(EVENTO_CATALOGO_ACTUALIZADO, recargarPorActualizacion)
    return () => {
      window.removeEventListener(EVENTO_COMPRAS_ACTUALIZADAS, recargarPorActualizacion)
      window.removeEventListener(EVENTO_CATALOGO_ACTUALIZADO, recargarPorActualizacion)
    }
  }, [])

  useEffect(() => {
    let vigente = true
    const forzada = revision !== revisionVistaRef.current
    revisionVistaRef.current = revision
    const cacheada = leerCache(periodo)
    const fresca = cacheada !== null && Date.now() - momentoRef.current < VENTANA_FRESCURA_MS
    if (cacheada && fresca && !forzada) {
      setPidiendo(false)
      return () => { vigente = false }
    }
    if (!cacheada) setPidiendo(true)
    setErrorCarga('')
    void (async () => {
      const [agendaNueva, prefPersonales] = await Promise.all([
        controlador.cargarMes(periodo),
        controlador.leerIncluirPersonales(),
      ])
      // `medios()` lee el estado cargado por `cargarMes`, por eso debe ejecutarse después.
      const mediosNuevos = await controlador.medios()
      return [agendaNueva, prefPersonales, mediosNuevos] as const
    })()
      .then(([agendaNueva, prefPersonales, mediosNuevos]) => {
        if (!vigente) return
        momentoRef.current = Date.now()
        const derivada = leerCache(periodo)
        const anterior = agendaRef.current
        const cambio = derivada
          ? !anterior || firmaDatos(derivada.agenda) !== firmaDatos(anterior)
          : !anterior || firmaDatos(agendaNueva) !== firmaDatos(anterior)
        // Stale-while-revalidate: an unchanged answer never re-renders the screen.
        if (cambio && derivada) setVersion((actual) => actual + 1)
        if (!derivada) {
          setAgendaCargada(agendaNueva)
          setMediosCargados(mediosNuevos)
        }
        setIncluirPersonales(prefPersonales)
        setPidiendo(false)
      })
      .catch(() => {
        if (!vigente) return
        setErrorCarga('No pudimos cargar las obligaciones del mes.')
        setPidiendo(false)
      })
    return () => { vigente = false }
  }, [controlador, periodo, revision, leerCache])

  const alternarIncluirPersonales = useCallback(async (valor: boolean) => {
    setIncluirPersonales(valor)
    try {
      await controlador.guardarIncluirPersonales(valor)
      const agendaNueva = await controlador.cargarMes(periodo)
      setAgendaCargada(agendaNueva)
      setVersion((actual) => actual + 1)
    } catch {
      setIncluirPersonales(!valor)
      setErrorCarga('No pudimos actualizar la preferencia local.')
    }
  }, [controlador, periodo])

  const todos = useMemo(() => (agenda ? [...agenda.vencidas, ...agenda.pendientes, ...agenda.pagadas] : []), [agenda])
  const buscarCuota = useCallback(
    (cuotaId: string) => todos.find((i): i is ItemCuota => i.tipo === 'cuota' && i.cuotaId === cuotaId) ?? null,
    [todos],
  )
  const buscarObligacion = useCallback(
    (obligacionId: string) => todos.find((i): i is ItemObligacion => i.tipo === 'obligacion' && i.obligacionId === obligacionId) ?? null,
    [todos],
  )
  const buscarPasivo = useCallback(
    (pasivoId: string) => agenda?.pasivos?.find((p) => p.pasivoId === pasivoId) ?? null,
    [agenda],
  )

  const recargar = useCallback(() => setRevision((actual) => actual + 1), [])

  const editarPago = useCallback(
    async (entrada: EditarPagoEntrada) => {
      if (!controlador.editarPago) {
        throw new Error('La edición de abonos no está disponible.')
      }
      await controlador.editarPago(entrada)
      mostrarToast('Abono actualizado')
      notificarComprasActualizadas()
      recargar()
    },
    [controlador, mostrarToast, recargar],
  )

  const eliminarPago = useCallback(
    async (pagoId: string) => {
      if (!controlador.eliminarPago) {
        throw new Error('La eliminación de abonos no está disponible.')
      }
      await controlador.eliminarPago(pagoId)
      mostrarToast('Abono eliminado')
      notificarComprasActualizadas()
      recargar()
    },
    [controlador, mostrarToast, recargar],
  )

  return (
    <ContextoObligaciones.Provider
      value={{
        hogar, controlador, periodo, agenda, medios, incluirPersonales, cargando, errorCarga,
        cambiarPeriodo: setPeriodo, alternarIncluirPersonales,
        recargar,
        mostrarToast,
        buscarCuota, buscarObligacion, buscarPasivo,
        editarPago,
        eliminarPago,
      }}
    >
      {children}
    </ContextoObligaciones.Provider>
  )
}

export function useObligaciones(): ValorContextoObligaciones {
  const ctx = useContext(ContextoObligaciones)
  if (!ctx) throw new Error('useObligaciones debe usarse dentro de ProveedorObligaciones')
  return ctx
}
