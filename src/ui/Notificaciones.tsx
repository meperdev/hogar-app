import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import { Alerta, Check, ChevronArriba, Cerrar, Info } from './Iconos'
import './notificaciones.css'

export type VarianteNotificacion = 'exito' | 'info' | 'peligro'

export type AccionNotificacion =
  | { tipo: 'enlace'; etiqueta: string; to: string }
  | {
      tipo: 'boton'
      etiqueta: string
      onClick: () => void
      cerrarAlPulsar?: boolean | undefined
    }

export type EntradaNotificacion = {
  id?: string | undefined
  mensaje: string
  variante?: VarianteNotificacion | undefined
  duracionMs?: number | null | undefined
  acciones?: readonly AccionNotificacion[] | undefined
  onCerrar?: (() => void) | undefined
}

type NotificacionInterna = {
  id: string
  mensaje: string
  variante: VarianteNotificacion
  duracionMs: number | null
  acciones: readonly AccionNotificacion[]
  onCerrar?: (() => void) | undefined
  /** La píldora ya se está yendo: sigue montada lo que dura la salida. */
  saliendo: boolean
}

type ValorContextoNotificaciones = {
  publicar: (entrada: EntradaNotificacion) => string
  cerrar: (id: string) => void
  limpiar: () => void
}

const ContextoNotificaciones = createContext<ValorContextoNotificaciones | null>(null)

const DURACION_DEFECTO_MS = 4200
const MAX_NOTIFICACIONES = 5
/** Píldoras dibujadas en la pila colapsada: la frontal y dos detrás. */
const VISIBLES_APILADAS = 3
const DURACION_SALIDA_MS = 180
/** Un toque no mueve el puntero más que esto. */
const UMBRAL_TOQUE_PX = 8
/** Deslizar hacia arriba más que esto cierra el aviso al soltar. */
const UMBRAL_DESCARTE_ARRIBA_PX = 40
/** Un gesto ascendente más rápido que esto también lo cierra. */
const VELOCIDAD_DESCARTE_PX_MS = 0.5
/** Hacia abajo el arrastre resiste y no pasa de este tope. */
const TOPE_ARRASTRE_ABAJO_PX = 12
const AMORTIGUACION_ABAJO = 0.25
/** La pila abierta se vuelve a apilar sola tras este tiempo sin interacción. */
const INACTIVIDAD_PILA_MS = 4000
const BANDEJA = '[data-notificaciones-bandeja]'

const PREFIERE_MENOS_MOVIMIENTO =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const DURACION_SALIDA = PREFIERE_MENOS_MOVIMIENTO ? 0 : DURACION_SALIDA_MS

const estilosIcono: Record<VarianteNotificacion, { fondo: string; simbolo: ReactNode }> = {
  exito: { fondo: 'bg-hogar-primario/55 text-white', simbolo: <Check className="size-4" /> },
  info: { fondo: 'bg-white/16 text-white', simbolo: <Info className="size-4" /> },
  peligro: { fondo: 'bg-hogar-peligro/55 text-white', simbolo: <Alerta className="size-4" /> },
}

/**
 * Pila colapsada: cada aviso viejo asoma 8 px por debajo del anterior y un
 * paso más pequeño. El borde inferior es lo único que se ve de las de atrás.
 */
function geometriaApilada(indice: number): { transform: string; opacity: number } {
  if (indice === 1) return { transform: 'translateY(8px) scale(0.95)', opacity: 0.85 }
  if (indice >= 2) return { transform: 'translateY(16px) scale(0.9)', opacity: 0.7 }
  return { transform: 'translateY(0) scale(1)', opacity: 1 }
}

type GestoArrastre = {
  x: number
  y: number
  pointerId: number
  eje: 'x' | 'vertical' | null
  /** Desplazamiento vertical ya amortiguado que sigue al dedo. */
  desplazamiento: number
  ultimoY: number
  ultimoMs: number
  /** px por ms del último tramo: negativo es hacia arriba. */
  velocidad: number
}

/** Cuenta atrás que se puede pausar y reanudar sin perder lo transcurrido. */
type Reloj = {
  restanteMs: number
  desde: number | null
  timer: ReturnType<typeof setTimeout> | null
}

function CapsulaNotificacion({
  item,
  extrasApiladas = 0,
  onExpandir,
  onDescartar,
  onArrastrar,
}: {
  item: NotificacionInterna
  extrasApiladas?: number | undefined
  onExpandir?: (() => void) | undefined
  onDescartar: (id: string) => void
  onArrastrar?: (() => void) | undefined
}) {
  const icono = estilosIcono[item.variante]
  const puedeExpandir = extrasApiladas > 0
  const gestoRef = useRef<GestoArrastre | null>(null)
  const [dy, setDy] = useState(0)
  /** Se va por un deslizamiento: la salida la dibuja el gesto, no el CSS. */
  const [haciaFuera, setHaciaFuera] = useState<number | null>(null)
  const interactiva = !item.saliendo

  const alBajar = (evento: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactiva) return
    if ((evento.target as HTMLElement).closest('button, a')) return
    gestoRef.current = {
      x: evento.clientX,
      y: evento.clientY,
      pointerId: evento.pointerId,
      eje: null,
      desplazamiento: 0,
      ultimoY: evento.clientY,
      ultimoMs: evento.timeStamp,
      velocidad: 0,
    }
    try {
      evento.currentTarget.setPointerCapture(evento.pointerId)
    } catch {
      // Navegadores sin captura de puntero: el gesto sigue funcionando.
    }
  }

  const alMover = (evento: ReactPointerEvent<HTMLDivElement>) => {
    const gesto = gestoRef.current
    if (!gesto) return
    const diferenciaX = evento.clientX - gesto.x
    const diferenciaY = evento.clientY - gesto.y
    if (gesto.eje === null) {
      if (
        Math.abs(diferenciaX) > UMBRAL_TOQUE_PX &&
        Math.abs(diferenciaX) > Math.abs(diferenciaY)
      ) {
        // Ya no es un toque: un arrastre de lado no hace nada.
        gesto.eje = 'x'
        onArrastrar?.()
        return
      }
      if (Math.abs(diferenciaY) > UMBRAL_TOQUE_PX) {
        gesto.eje = 'vertical'
        onArrastrar?.()
      } else {
        return
      }
    }
    if (gesto.eje !== 'vertical') return
    const transcurrido = evento.timeStamp - gesto.ultimoMs
    if (transcurrido >= 8) {
      gesto.velocidad = (evento.clientY - gesto.ultimoY) / transcurrido
      gesto.ultimoY = evento.clientY
      gesto.ultimoMs = evento.timeStamp
    }
    // Hacia arriba sigue al dedo; hacia abajo resiste y no pasa del tope.
    const amortiguado = Math.min(TOPE_ARRASTRE_ABAJO_PX, diferenciaY * AMORTIGUACION_ABAJO)
    gesto.desplazamiento = diferenciaY < 0 ? diferenciaY : amortiguado
    if (!PREFIERE_MENOS_MOVIMIENTO) setDy(gesto.desplazamiento)
  }

  const alSoltar = (evento: ReactPointerEvent<HTMLDivElement>) => {
    const gesto = gestoRef.current
    gestoRef.current = null
    if (!gesto) return
    try {
      evento.currentTarget.releasePointerCapture(gesto.pointerId)
    } catch {
      // Sin captura no hay nada que liberar.
    }
    const ascendenteRapido = gesto.velocidad <= -VELOCIDAD_DESCARTE_PX_MS
    if (
      gesto.eje === 'vertical' &&
      (gesto.desplazamiento <= -UMBRAL_DESCARTE_ARRIBA_PX || ascendenteRapido)
    ) {
      setHaciaFuera(Math.min(gesto.desplazamiento, -UMBRAL_DESCARTE_ARRIBA_PX))
      onDescartar(item.id)
      return
    }
    setDy(0)
    // Un toque sin arrastre lo atiende la pila: la expande o la apila.
  }

  const alCancelar = () => {
    gestoRef.current = null
    setDy(0)
  }

  const desplazamiento = haciaFuera !== null ? haciaFuera * 2.2 : dy
  const opacidad =
    haciaFuera !== null ? 0 : dy !== 0 ? Math.max(0.15, 1 - Math.abs(dy) / 240) : undefined
  const transicion =
    haciaFuera !== null
      ? 'transform var(--dur-fast) var(--ease-out), opacity var(--dur-fast) var(--ease-out)'
      : dy !== 0
        ? 'none'
        : 'transform var(--dur-base) var(--ease-out), opacity var(--dur-base) var(--ease-out)'

  return (
    <div
      data-notificacion-capsula
      data-notificacion-frente
      data-saliendo={item.saliendo && haciaFuera === null ? 'true' : undefined}
      inert={item.saliendo}
      onPointerDown={alBajar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alCancelar}
      style={{
        transform: desplazamiento !== 0 ? `translateY(${desplazamiento}px)` : undefined,
        opacity: opacidad,
        transition: transicion,
        touchAction: 'none',
      }}
      className={`hogar-aviso-deck flex min-h-12 items-center gap-2.5 rounded-full bg-hogar-tinta/95 px-3.5 py-2 text-sm font-semibold text-white shadow-[var(--elev-2)] ring-1 ring-white/10 ${
        interactiva ? 'pointer-events-auto cursor-pointer select-none' : 'pointer-events-none'
      }`.trim()}
    >
      <span
        className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full ${icono.fondo}`}
        aria-hidden="true"
      >
        {icono.simbolo}
      </span>

      <span className="min-w-0 flex-1 leading-snug break-words">{item.mensaje}</span>

      <div className="flex shrink-0 items-center gap-1">
        {item.acciones.map((accion) =>
          accion.tipo === 'enlace' ? (
            <Link
              key={accion.etiqueta}
              to={accion.to}
              onClick={() => onDescartar(item.id)}
              className="inline-flex min-h-9 items-center justify-center rounded-full px-2.5 py-1 text-xs font-semibold text-white/90 no-underline transition-colors duration-150 hover:bg-white/12"
            >
              {accion.etiqueta}
            </Link>
          ) : (
            <button
              key={accion.etiqueta}
              type="button"
              onClick={() => {
                accion.onClick()
                if (accion.cerrarAlPulsar !== false) onDescartar(item.id)
              }}
              className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full border-0 bg-white/12 px-2.5 py-1 text-xs font-semibold text-white transition-colors duration-150 hover:bg-white/22"
            >
              {accion.etiqueta}
            </button>
          ),
        )}

        {puedeExpandir ? (
          <button
            type="button"
            onClick={onExpandir}
            aria-label={`Ver ${extrasApiladas} notificaciones más`}
            className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-full border border-white/16 bg-white/12 px-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-white/22"
          >
            +{extrasApiladas}
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => onDescartar(item.id)}
          aria-label="Cerrar notificación"
          className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-white/70 transition-colors duration-150 hover:bg-white/12 hover:text-white"
        >
          <Cerrar className="size-4" />
        </button>
      </div>
    </div>
  )
}

export function ProveedorNotificaciones({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<NotificacionInterna[]>([])
  const [expandido, setExpandido] = useState(false)
  const [sobre, setSobre] = useState(false)
  const [enfocado, setEnfocado] = useState(false)
  const [oculto, setOculto] = useState(false)
  /** Un dedo sobre la bandeja: los cierres automáticos esperan. */
  const [conDedo, setConDedo] = useState(false)
  const secuenciaRef = useRef(0)
  const listaRef = useRef<NotificacionInterna[]>([])
  const relojesRef = useRef(new Map<string, Reloj>())
  const salidasRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const bandejaRef = useRef<HTMLDivElement>(null)
  const frenadoRef = useRef(false)
  /** Un arrastre anterior no debe contar como toque al soltar. */
  const arrastreRef = useRef(false)
  const inactividadRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  listaRef.current = lista

  const frenado = expandido || sobre || enfocado || oculto || conDedo
  frenadoRef.current = frenado

  const fijarLista = useCallback((siguiente: NotificacionInterna[]) => {
    listaRef.current = siguiente
    setLista(siguiente)
  }, [])

  const olvidarReloj = useCallback((id: string) => {
    const reloj = relojesRef.current.get(id)
    if (!reloj) return
    if (reloj.timer !== null) clearTimeout(reloj.timer)
    relojesRef.current.delete(id)
  }, [])

  const detenerReloj = useCallback((id: string) => {
    const reloj = relojesRef.current.get(id)
    if (!reloj) return
    if (reloj.timer !== null) {
      clearTimeout(reloj.timer)
      reloj.timer = null
    }
    if (reloj.desde !== null) {
      reloj.restanteMs = Math.max(0, reloj.restanteMs - (Date.now() - reloj.desde))
      reloj.desde = null
    }
  }, [])

  const quitar = useCallback(
    (id: string) => {
      fijarLista(listaRef.current.filter((n) => n.id !== id))
    },
    [fijarLista],
  )

  const cerrar = useCallback(
    (id: string) => {
      const item = listaRef.current.find((n) => n.id === id)
      if (!item || item.saliendo) return
      olvidarReloj(id)
      item.onCerrar?.()
      const siguiente = listaRef.current.map((n) =>
        n.id === id ? { ...n, saliendo: true } : n,
      )
      fijarLista(siguiente)
      // Al quedar una sola píldora ya no hay pila que mantener abierta.
      if (siguiente.filter((n) => !n.saliendo).length <= 1) setExpandido(false)
      const salida = setTimeout(() => {
        salidasRef.current.delete(id)
        quitar(id)
      }, DURACION_SALIDA)
      salidasRef.current.set(id, salida)
    },
    [fijarLista, olvidarReloj, quitar],
  )

  const avanzarReloj = useCallback(
    (id: string) => {
      if (frenadoRef.current) return
      const reloj = relojesRef.current.get(id)
      if (!reloj || reloj.timer !== null) return
      if (reloj.restanteMs <= 0) {
        cerrar(id)
        return
      }
      reloj.desde = Date.now()
      reloj.timer = setTimeout(() => {
        reloj.timer = null
        reloj.desde = null
        cerrar(id)
      }, reloj.restanteMs)
    },
    [cerrar],
  )

  const programarReloj = useCallback(
    (id: string, duracionMs: number) => {
      relojesRef.current.set(id, { restanteMs: duracionMs, desde: null, timer: null })
      avanzarReloj(id)
    },
    [avanzarReloj],
  )

  const publicar = useCallback(
    (entrada: EntradaNotificacion): string => {
      secuenciaRef.current += 1
      const id = entrada.id ?? `noti-${secuenciaRef.current}`
      const duracionMs =
        entrada.duracionMs === undefined ? DURACION_DEFECTO_MS : entrada.duracionMs
      const salida = salidasRef.current.get(id)
      if (salida !== undefined) {
        clearTimeout(salida)
        salidasRef.current.delete(id)
      }
      olvidarReloj(id)
      const nuevo: NotificacionInterna = {
        id,
        mensaje: entrada.mensaje,
        variante: entrada.variante ?? 'exito',
        duracionMs,
        acciones: entrada.acciones ?? [],
        onCerrar: entrada.onCerrar,
        saliendo: false,
      }
      const candidatas = [nuevo, ...listaRef.current.filter((n) => n.id !== id)]
      fijarLista(candidatas.slice(0, MAX_NOTIFICACIONES))
      for (const descartada of candidatas.slice(MAX_NOTIFICACIONES)) {
        olvidarReloj(descartada.id)
        const salidaDescartada = salidasRef.current.get(descartada.id)
        if (salidaDescartada !== undefined) {
          clearTimeout(salidaDescartada)
          salidasRef.current.delete(descartada.id)
        }
        descartada.onCerrar?.()
      }
      if (duracionMs !== null && duracionMs > 0) programarReloj(id, duracionMs)
      return id
    },
    [fijarLista, olvidarReloj, programarReloj],
  )

  const limpiar = useCallback(() => {
    for (const reloj of relojesRef.current.values()) {
      if (reloj.timer !== null) clearTimeout(reloj.timer)
    }
    relojesRef.current.clear()
    for (const salida of salidasRef.current.values()) clearTimeout(salida)
    salidasRef.current.clear()
    fijarLista([])
    setExpandido(false)
  }, [fijarLista])

  // La pila expandida, el puntero encima, el foco dentro y la pestaña oculta
  // congelan los cierres automáticos; al salir siguen con lo que restaba.
  useEffect(() => {
    if (frenado) {
      for (const id of relojesRef.current.keys()) detenerReloj(id)
    } else {
      for (const id of relojesRef.current.keys()) avanzarReloj(id)
    }
  }, [frenado, detenerReloj, avanzarReloj])

  useEffect(() => {
    // Red de seguridad: una pila de una sola píldora no tiene nada que apilar.
    if (expandido && lista.length <= 1) setExpandido(false)
  }, [expandido, lista.length])

  useEffect(() => {
    const alCambiar = () => setOculto(document.visibilityState === 'hidden')
    alCambiar()
    document.addEventListener('visibilitychange', alCambiar)
    return () => document.removeEventListener('visibilitychange', alCambiar)
  }, [])

  // Cuando la píldora bajo el puntero o el foco desaparece, el navegador no
  // siempre avisa: este barrido evita quedarse pausado para siempre.
  useEffect(() => {
    if (!sobre) return
    const alEntrarOtro = (evento: Event) => {
      const destino = evento.target as Element | null
      if (!destino?.closest?.(BANDEJA)) setSobre(false)
    }
    document.addEventListener('pointerover', alEntrarOtro, true)
    return () => document.removeEventListener('pointerover', alEntrarOtro, true)
  }, [sobre])

  useEffect(() => {
    if (!enfocado) return
    if (!bandejaRef.current?.contains(document.activeElement)) setEnfocado(false)
  }, [lista, enfocado])

  useEffect(() => {
    const relojes = relojesRef.current
    const salidas = salidasRef.current
    return () => {
      for (const reloj of relojes.values()) {
        if (reloj.timer !== null) clearTimeout(reloj.timer)
      }
      relojes.clear()
      for (const salida of salidas.values()) clearTimeout(salida)
      salidas.clear()
    }
  }, [])

  // La pila abierta se cierra sola a los 4 s sin interacción y con cualquier
  // toque fuera de ella: nunca queda pegada, que era el bug de la pila vieja.
  useEffect(() => {
    if (!expandido) return
    const armar = () => {
      if (inactividadRef.current !== null) clearTimeout(inactividadRef.current)
      inactividadRef.current = setTimeout(() => setExpandido(false), INACTIVIDAD_PILA_MS)
    }
    const alFuera = (evento: Event) => {
      const destino = evento.target as Node | null
      if (destino && bandejaRef.current?.contains(destino)) return
      setExpandido(false)
    }
    const alInteractuar = (evento: Event) => {
      const destino = evento.target as Node | null
      if (destino && bandejaRef.current?.contains(destino)) armar()
    }
    armar()
    document.addEventListener('pointerdown', alFuera, true)
    document.addEventListener('pointerdown', alInteractuar, true)
    document.addEventListener('keydown', alInteractuar, true)
    return () => {
      if (inactividadRef.current !== null) {
        clearTimeout(inactividadRef.current)
        inactividadRef.current = null
      }
      document.removeEventListener('pointerdown', alFuera, true)
      document.removeEventListener('pointerdown', alInteractuar, true)
      document.removeEventListener('keydown', alInteractuar, true)
    }
  }, [expandido])

  // Si el dedo se levanta fuera de la bandeja, el navegador no siempre avisa.
  useEffect(() => {
    if (!conDedo) return
    const alSoltar = () => setConDedo(false)
    window.addEventListener('pointerup', alSoltar)
    window.addEventListener('pointercancel', alSoltar)
    return () => {
      window.removeEventListener('pointerup', alSoltar)
      window.removeEventListener('pointercancel', alSoltar)
    }
  }, [conDedo])

  const alTocarPila = (evento: ReactMouseEvent<HTMLDivElement>) => {
    if (arrastreRef.current) {
      arrastreRef.current = false
      return
    }
    const destino = evento.target as HTMLElement | null
    if (destino?.closest?.('button, a')) return
    // Un solo aviso no tiene pila que abrir: el toque lo cierra.
    if (listaRef.current.length <= 1) {
      const unico = listaRef.current[0]
      if (unico) cerrar(unico.id)
      return
    }
    setExpandido((previo) => !previo)
  }

  const valor = useMemo(() => ({ publicar, cerrar, limpiar }), [publicar, cerrar, limpiar])

  const frente = lista[0]
  const apiladas = lista.slice(0, VISIBLES_APILADAS)
  const extrasApiladas = Math.max(0, lista.length - 1)
  const desplegada = expandido && lista.length > 1

  return (
    <ContextoNotificaciones.Provider value={valor}>
      {lista.length > 0 ? (
        <div
          ref={bandejaRef}
          data-notificaciones-bandeja
          onPointerDown={() => {
            arrastreRef.current = false
            setConDedo(true)
          }}
          onPointerUp={() => setConDedo(false)}
          onPointerCancel={() => setConDedo(false)}
          onPointerOver={() => setSobre(true)}
          onPointerOut={(evento) => {
            const destino = evento.relatedTarget as Element | null
            if (!destino?.closest?.(BANDEJA)) setSobre(false)
          }}
          onFocus={() => setEnfocado(true)}
          onBlur={(evento) => {
            const destino = evento.relatedTarget as Element | null
            if (!destino?.closest?.(BANDEJA)) setEnfocado(false)
          }}
          className="pointer-events-none fixed top-[calc(env(safe-area-inset-top,0px)+10px)] left-1/2 z-[60] w-[min(calc(100vw-32px),420px)] -translate-x-1/2"
        >
          <div role="status" aria-live="polite" aria-atomic="false">
            <div
              data-notificaciones-pila
              aria-expanded={desplegada}
              onClick={alTocarPila}
              className={
                desplegada
                  ? 'pointer-events-auto'
                  : 'relative grid [grid-template-columns:minmax(0,1fr)]'
              }
            >
              {desplegada ? (
                <div className="flex flex-col gap-2">
                  <div className="flex max-h-[60svh] flex-col gap-2 overflow-y-auto overscroll-contain">
                    {lista.map((item) => (
                      <CapsulaNotificacion
                        key={item.id}
                        item={item}
                        onDescartar={cerrar}
                        onArrastrar={() => {
                          arrastreRef.current = true
                        }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandido(false)}
                    className="mx-auto inline-flex cursor-pointer items-center gap-1 rounded-full bg-hogar-tinta/90 px-3 py-1.5 text-xs font-semibold text-white/85 shadow-[var(--elev-2)] ring-1 ring-white/10 backdrop-blur"
                  >
                    <ChevronArriba className="size-3.5" />
                    Apilar avisos
                  </button>
                </div>
              ) : frente ? (
                <>
                  {apiladas.slice(1).map((item, posicion) => {
                    const indice = posicion + 1
                    const capa = geometriaApilada(indice)
                    return (
                      <div
                        key={item.id}
                        data-apilada={indice}
                        aria-hidden="true"
                        className="hogar-aviso-deck-fondo pointer-events-none col-start-1 row-start-1 min-h-12 rounded-full bg-hogar-tinta/95 shadow-[var(--elev-2)] ring-1 ring-white/10 transition-[transform,opacity] duration-[var(--dur-base)] ease-[var(--ease-out)]"
                        style={{
                          zIndex: 30 - indice * 10,
                          transform: capa.transform,
                          opacity: capa.opacity,
                        }}
                      />
                    )
                  })}
                  <div className="col-start-1 row-start-1 z-30">
                    <CapsulaNotificacion
                      item={frente}
                      extrasApiladas={extrasApiladas}
                      onExpandir={() => setExpandido(true)}
                      onDescartar={cerrar}
                      onArrastrar={() => {
                        arrastreRef.current = true
                      }}
                    />
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {children}
    </ContextoNotificaciones.Provider>
  )
}

export function useNotificaciones(): ValorContextoNotificaciones {
  const ctx = useContext(ContextoNotificaciones)
  if (!ctx) throw new Error('useNotificaciones debe usarse dentro de ProveedorNotificaciones')
  return ctx
}

export function useNotificacionesOpcional(): ValorContextoNotificaciones | null {
  return useContext(ContextoNotificaciones)
}
