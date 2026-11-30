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
import type { ControladorLista, VistaLista } from '../../app/lista'
import { EVENTO_COMPRAS_ACTUALIZADAS } from '../eventosDatos'
import { useNotificacionesOpcional } from '../Notificaciones'

type ValorContextoLista = {
  hogar: Hogar
  controlador: ControladorLista
  vista: VistaLista | null
  cargando: boolean
  errorCarga: string
  /** Revalida con el servidor en segundo plano; la vista visible se mantiene. */
  recargar: () => void
  /** Repinta al instante con la copia local (sin red) tras un cambio. */
  refrescarLocal: () => Promise<void>
  mostrarToast: (mensaje: string) => void
}

const ContextoLista = createContext<ValorContextoLista | null>(null)

/**
 * Lista de mercado del hogar (S1, S7, S8): carga la vista derivada una vez y la
 * revalida en silencio ante cambios de compras. La lista es intención: nada de
 * aquí suma a un total.
 */
export function ProveedorLista({
  hogar,
  crearControlador,
  children,
}: {
  hogar: Hogar
  crearControlador: (alcance: AlcanceCompra) => ControladorLista
  children: ReactNode
}) {
  const hogarId = hogar.id
  const miembroId = hogar.miembroActual.id
  const controlador = useMemo(
    () => crearControlador({ hogarId, miembroId }),
    [crearControlador, hogarId, miembroId],
  )

  const [vista, setVista] = useState<VistaLista | null>(null)
  const [pidiendo, setPidiendo] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [revision, setRevision] = useState(0)
  const vistaRef = useRef<VistaLista | null>(null)
  const notificaciones = useNotificacionesOpcional()

  const mostrarToast = useCallback(
    (mensaje: string) => {
      notificaciones?.publicar({ mensaje, variante: 'exito' })
    },
    [notificaciones],
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const recargarPorCompras = () => setRevision((actual) => actual + 1)
    window.addEventListener(EVENTO_COMPRAS_ACTUALIZADAS, recargarPorCompras)
    return () => window.removeEventListener(EVENTO_COMPRAS_ACTUALIZADAS, recargarPorCompras)
  }, [])

  useEffect(() => {
    let vigente = true
    // A revalidation keeps the visible list: only the first load shows a skeleton.
    if (vistaRef.current === null) {
      setPidiendo(true)
      // Local first: paint the saved copy while the server answers.
      void controlador
        .vistaLocal()
        .then((local) => {
          if (!vigente || !local || vistaRef.current !== null) return
          vistaRef.current = local
          setVista(local)
        })
        .catch(() => {})
    }
    setErrorCarga('')
    void controlador
      .cargar()
      .then((cargada) => {
        if (!vigente) return
        vistaRef.current = cargada
        setVista(cargada)
        setPidiendo(false)
      })
      .catch(() => {
        if (!vigente) return
        setErrorCarga('No pudimos cargar la lista de mercado.')
        setPidiendo(false)
      })
    return () => {
      vigente = false
    }
  }, [controlador, revision])

  const recargar = useCallback(() => setRevision((actual) => actual + 1), [])

  const refrescarLocal = useCallback(async () => {
    const local = await controlador.vistaLocal().catch(() => null)
    if (!local) return
    vistaRef.current = local
    setVista(local)
  }, [controlador])

  return (
    <ContextoLista.Provider
      value={{
        hogar,
        controlador,
        vista,
        cargando: vista === null && pidiendo,
        errorCarga,
        recargar,
        refrescarLocal,
        mostrarToast,
      }}
    >
      {children}
    </ContextoLista.Provider>
  )
}

export function useLista(): ValorContextoLista {
  const ctx = useContext(ContextoLista)
  if (!ctx) throw new Error('useLista debe usarse dentro de ProveedorLista')
  return ctx
}

/** Optional access for screens that also work without the shopping list. */
export function useListaOpcional(): ValorContextoLista | null {
  return useContext(ContextoLista)
}
