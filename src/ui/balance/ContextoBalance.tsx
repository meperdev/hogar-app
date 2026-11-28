import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ControladorBalance, VistaBalanceMes } from '../../app/balance'
import type { Hogar } from '../../app/fundacion'
import { hoyCivil } from '../../domain/fechas'
import { EVENTO_COMPRAS_ACTUALIZADAS } from '../eventosDatos'
import { useNotificacionesOpcional } from '../Notificaciones'
import { firmaDatos, lecturaSincrona, VENTANA_FRESCURA_MS } from '../vistasCache'

type ValorContextoBalance = {
  hogar: Hogar
  controlador: ControladorBalance
  periodo: string
  vista: VistaBalanceMes | null
  cargando: boolean
  errorCarga: string
  toast: string
  cambiarPeriodo: (nuevoPeriodo: string) => void
  alternarMostrarPctIngreso: (valor: boolean) => Promise<boolean>
  alternarIncluirPersonales: (valor: boolean) => Promise<void>
  recargar: () => void
  notificar: (mensaje: string) => void
  limpiarToast: () => void
}

const ContextoBalance = createContext<ValorContextoBalance | null>(null)

export function ProveedorBalance({
  hogar,
  crearControlador,
  children,
}: {
  hogar: Hogar
  crearControlador: (alcance: { hogarId: string; miembroId: string }) => ControladorBalance
  children: ReactNode
}) {
  const [controlador] = useState(() =>
    crearControlador({ hogarId: hogar.id, miembroId: hogar.miembroActual.id }),
  )
  const [periodo, setPeriodo] = useState(() => hoyCivil(new Date()).slice(0, 7))
  const [vistaCargada, setVistaCargada] = useState<VistaBalanceMes | null>(null)
  /** Bumped when a revalidation brings different data, to re-derive the view. */
  const [version, setVersion] = useState(0)
  const [pidiendo, setPidiendo] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [toast, setToast] = useState('')
  const [revision, setRevision] = useState(0)
  const momentoRef = useRef(0)
  const revisionVistaRef = useRef(0)
  const notificaciones = useNotificacionesOpcional()
  const vistaRef = useRef<VistaBalanceMes | null>(null)

  const leerCache = useCallback(
    (siguientePeriodo: string) =>
      lecturaSincrona(controlador.vistaEnCache?.(siguientePeriodo) ?? null),
    [controlador],
  )

  // The month navigator paints from the raw snapshot, never from a new load (S11).
  const vistaEnCache = useMemo(() => leerCache(periodo), [leerCache, periodo, version])
  const vista = vistaEnCache ?? vistaCargada
  vistaRef.current = vista
  const cargando = vista === null && pidiendo

  useEffect(() => {
    function recargarPorCompras() {
      setRevision((r) => r + 1)
    }
    window.addEventListener(EVENTO_COMPRAS_ACTUALIZADAS, recargarPorCompras)
    return () => window.removeEventListener(EVENTO_COMPRAS_ACTUALIZADAS, recargarPorCompras)
  }, [])

  const recargar = useCallback(() => setRevision((r) => r + 1), [])
  const notificar = useCallback(
    (mensaje: string) => {
      setToast(mensaje)
      notificaciones?.publicar({ mensaje, variante: 'exito' })
    },
    [notificaciones],
  )

  useEffect(() => {
    let vigente = true
    const forzada = revision !== revisionVistaRef.current
    revisionVistaRef.current = revision
    const cacheada = leerCache(periodo)
    const fresca = cacheada !== null && Date.now() - momentoRef.current < VENTANA_FRESCURA_MS
    if (cacheada && fresca && !forzada) {
      setPidiendo(false)
      return () => {
        vigente = false
      }
    }
    if (!cacheada) setPidiendo(true)
    setErrorCarga('')
    void controlador.cargarMes(periodo).then(
      (datos) => {
        if (!vigente) return
        momentoRef.current = Date.now()
        const anterior = vistaRef.current
        // Stale-while-revalidate: an unchanged answer never re-renders the screen.
        if (!anterior || firmaDatos(datos) !== firmaDatos(anterior)) {
          if (leerCache(periodo)) setVersion((actual) => actual + 1)
          else setVistaCargada(datos)
        }
        setPidiendo(false)
      },
      (causa: unknown) => {
        if (!vigente) return
        setErrorCarga(
          causa instanceof Error ? causa.message : 'No pudimos cargar el balance del mes.',
        )
        setPidiendo(false)
      },
    )
    return () => {
      vigente = false
    }
  }, [controlador, periodo, revision, leerCache])

  const alternarMostrarPctIngreso = useCallback(
    async (valor: boolean): Promise<boolean> => {
      setErrorCarga('')
      try {
        const actualizada = await controlador.cambiarMostrarPctIngreso(valor, periodo)
        setVistaCargada(actualizada)
        setVersion((actual) => actual + 1)
        return true
      } catch (causa) {
        setErrorCarga(
          causa instanceof Error ? causa.message : 'No pudimos actualizar la preferencia.',
        )
        return false
      }
    },
    [controlador, periodo],
  )

  const alternarIncluirPersonales = useCallback(
    async (valor: boolean) => {
      await controlador.guardarIncluirPersonales(valor)
      recargar()
    },
    [controlador, recargar],
  )

  return (
    <ContextoBalance.Provider
      value={{
        hogar,
        controlador,
        periodo,
        vista,
        cargando,
        errorCarga,
        toast,
        cambiarPeriodo: setPeriodo,
        alternarMostrarPctIngreso,
        alternarIncluirPersonales,
        recargar,
        notificar,
        limpiarToast: () => setToast(''),
      }}
    >
      {children}
    </ContextoBalance.Provider>
  )
}

export function useBalance(): ValorContextoBalance {
  const ctx = useContext(ContextoBalance)
  if (!ctx) {
    throw new Error('useBalance debe usarse dentro de ProveedorBalance')
  }
  return ctx
}
