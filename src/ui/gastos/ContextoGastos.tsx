import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { AlcanceCompra } from '../../app/compraRapida'
import type { Hogar } from '../../app/fundacion'
import { useNotificacionesOpcional } from '../Notificaciones'
import type { ControladorGastos, FiltroAmbitoGastos, VistaGastosMes } from '../../app/gastos'
import { hoyCivil } from '../../domain/fechas'
import { EVENTO_COMPRAS_ACTUALIZADAS, notificarComprasActualizadas } from '../eventosDatos'
import { firmaDatos, lecturaSincrona, VENTANA_FRESCURA_MS } from '../vistasCache'

type ValorContextoGastos = {
  hogar: Hogar
  controlador: ControladorGastos
  periodo: string
  /** Derived from the shared personal-expenses preference (S10). */
  ambito: FiltroAmbitoGastos
  incluirPersonales: boolean
  vista: VistaGastosMes | null
  cargando: boolean
  errorCarga: string
  cambiarPeriodo: (siguiente: string) => void
  alternarIncluirPersonales: (valor: boolean) => Promise<void>
  recargar: () => void
  editarCompra: ControladorGastos['editarCompra']
  anularCompra: ControladorGastos['anularCompra']
  editarAbono: NonNullable<ControladorGastos['editarAbono']>
  eliminarAbono: NonNullable<ControladorGastos['eliminarAbono']>
}

const ContextoGastos = createContext<ValorContextoGastos | null>(null)

export function ProveedorGastos({
  hogar,
  crearControlador,
  periodoInicial,
  children,
}: {
  hogar: Hogar
  crearControlador: (alcance: AlcanceCompra) => ControladorGastos
  periodoInicial?: string | undefined
  children: ReactNode
}) {
  const hogarId = hogar.id
  const miembroId = hogar.miembroActual.id
  const controlador = useMemo(
    () => crearControlador({ hogarId, miembroId }),
    [crearControlador, hogarId, miembroId],
  )

  const [periodo, setPeriodo] = useState(
    () => periodoInicial ?? hoyCivil(new Date()).slice(0, 7),
  )
  /**
   * `null` until the shared preference is read (S10): the first month load
   * waits for it, so a preference set in Balance never paints the wrong scope.
   */
  const [incluirPersonales, setIncluirPersonales] = useState<boolean | null>(
    // A warm controller already knows it: no first frame in the wrong scope.
    () => lecturaSincrona(controlador.incluirPersonalesConocido?.()),
  )
  const ambito: FiltroAmbitoGastos = incluirPersonales ? 'todos' : 'hogar'
  const [vistaCargada, setVistaCargada] = useState<VistaGastosMes | null>(null)
  /** Bumped when a revalidation brings different data, to re-derive the view. */
  const [version, setVersion] = useState(0)
  const [pidiendo, setPidiendo] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [revision, setRevision] = useState(0)
  const momentoRef = useRef(0)
  const revisionVistaRef = useRef(0)
  const vistaRef = useRef<VistaGastosMes | null>(null)
  const notificaciones = useNotificacionesOpcional()

  const leerCache = useCallback(
    (siguientePeriodo: string, siguienteAmbito: FiltroAmbitoGastos) =>
      lecturaSincrona(controlador.vistaEnCache?.(siguientePeriodo, siguienteAmbito) ?? null),
    [controlador],
  )

  // One shared preference per member (S10): Balance and Obligaciones read and
  // write the same key, so the switch never disagrees between screens.
  useEffect(() => {
    let vigente = true
    void controlador
      .leerIncluirPersonales()
      .then((valor) => {
        if (vigente) setIncluirPersonales(valor)
      })
      .catch(() => {
        if (vigente) setIncluirPersonales(false)
      })
    return () => {
      vigente = false
    }
  }, [controlador])

  // Derived synchronously from the raw snapshot: a scope or month switch paints
  // in the same commit, with no port round trip and no skeleton (S11).
  const vistaEnCache = useMemo(
    () => leerCache(periodo, ambito),
    [leerCache, periodo, ambito, version],
  )
  const vista = vistaEnCache ?? vistaCargada
  vistaRef.current = vista

  useEffect(() => {
    if (incluirPersonales === null) return
    let vigente = true
    const forzada = revision !== revisionVistaRef.current
    revisionVistaRef.current = revision
    const cacheada = leerCache(periodo, ambito)
    const fresca = cacheada !== null && Date.now() - momentoRef.current < VENTANA_FRESCURA_MS
    if (cacheada && fresca && !forzada) {
      setPidiendo(false)
      return () => {
        vigente = false
      }
    }
    if (!cacheada) setPidiendo(true)
    setErrorCarga('')
    void controlador
      .cargarMes(periodo, ambito)
      .then((res) => {
        if (!vigente) return
        momentoRef.current = Date.now()
        const anterior = vistaRef.current
        const derivada = leerCache(periodo, ambito)
        const nueva = derivada ?? res
        // Stale-while-revalidate: an unchanged answer never re-renders the screen.
        if (!anterior || firmaDatos(nueva) !== firmaDatos(anterior)) {
          if (derivada) setVersion((actual) => actual + 1)
          else setVistaCargada(nueva)
        }
        setPidiendo(false)
      })
      .catch((causa: unknown) => {
        if (!vigente) return
        setErrorCarga(
          causa instanceof Error ? causa.message : 'No pudimos cargar los gastos del mes.',
        )
        setPidiendo(false)
      })
    return () => {
      vigente = false
    }
  }, [controlador, periodo, ambito, incluirPersonales, revision, leerCache])

  const recargar = useCallback(() => {
    setRevision((actual) => actual + 1)
  }, [])

  const alternarIncluirPersonales = useCallback(
    async (valor: boolean) => {
      await controlador.guardarIncluirPersonales(valor)
      setIncluirPersonales(valor)
    },
    [controlador],
  )

  // Until the preference arrives the screen has no scope yet: keep the skeleton
  // and the disabled switch, never a flash of the household total.
  const cargando = vista === null && (pidiendo || incluirPersonales === null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const manejarActualizacion = () => recargar()
    window.addEventListener(EVENTO_COMPRAS_ACTUALIZADAS, manejarActualizacion)
    return () => {
      window.removeEventListener(EVENTO_COMPRAS_ACTUALIZADAS, manejarActualizacion)
    }
  }, [recargar])

  const mostrarToast = useCallback(
    (mensaje: string) => {
      notificaciones?.publicar({ mensaje, variante: 'exito' })
    },
    [notificaciones],
  )

  const editarCompra: ControladorGastos['editarCompra'] = useCallback(
    async (entrada) => {
      await controlador.editarCompra(entrada)
      mostrarToast('Compra actualizada')
      notificarComprasActualizadas()
      recargar()
    },
    [controlador, mostrarToast, recargar],
  )

  const anularCompra: ControladorGastos['anularCompra'] = useCallback(
    async (compraId) => {
      await controlador.anularCompra(compraId)
      mostrarToast('Compra anulada')
      notificarComprasActualizadas()
      recargar()
    },
    [controlador, mostrarToast, recargar],
  )

  const editarAbono: NonNullable<ControladorGastos['editarAbono']> = useCallback(
    async (entrada) => {
      if (!controlador.editarAbono) {
        throw new Error('La edición de abonos no está disponible.')
      }
      await controlador.editarAbono(entrada)
      mostrarToast('Abono actualizado')
      notificarComprasActualizadas()
      recargar()
    },
    [controlador, mostrarToast, recargar],
  )

  const eliminarAbono: NonNullable<ControladorGastos['eliminarAbono']> = useCallback(
    async (pagoId) => {
      if (!controlador.eliminarAbono) {
        throw new Error('La eliminación de abonos no está disponible.')
      }
      await controlador.eliminarAbono(pagoId)
      mostrarToast('Abono eliminado')
      notificarComprasActualizadas()
      recargar()
    },
    [controlador, mostrarToast, recargar],
  )

  return (
    <ContextoGastos.Provider
      value={{
        hogar,
        controlador,
        periodo,
        ambito,
        incluirPersonales: incluirPersonales ?? false,
        vista,
        cargando,
        errorCarga,
        cambiarPeriodo: setPeriodo,
        alternarIncluirPersonales,
        recargar,
        editarCompra,
        anularCompra,
        editarAbono,
        eliminarAbono,
      }}
    >
      {children}
    </ContextoGastos.Provider>
  )
}

export function useGastos(): ValorContextoGastos {
  const ctx = useContext(ContextoGastos)
  if (!ctx) throw new Error('useGastos debe usarse dentro de ProveedorGastos')
  return ctx
}
