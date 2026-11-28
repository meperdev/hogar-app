import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { BotonIconoEnlace, TituloGrande } from './sistema'
import {
  Atras,
  IconoBalance,
  IconoCompra,
  IconoGastos,
  IconoHogar,
  IconoMascotas,
  IconoObligaciones,
} from './Iconos'
import { useInsetTeclado } from './shell/useTeclado'

const destinosNavegacion = [
  { to: '/compra', etiqueta: 'Compra', Icono: IconoCompra },
  { to: '/gastos', etiqueta: 'Gastos', Icono: IconoGastos },
  { to: '/obligaciones', etiqueta: 'Obligaciones', Icono: IconoObligaciones },
  { to: '/balance', etiqueta: 'Balance', Icono: IconoBalance },
  { to: '/mascotas', etiqueta: 'Mascotas', Icono: IconoMascotas },
] as const

export function NavegacionInferior() {
  const { pathname } = useLocation()
  const indiceActivo = destinosNavegacion.findIndex(
    ({ to }) => pathname === to || pathname.startsWith(`${to}/`),
  )
  const estiloPista = {
    '--nav-indice': indiceActivo >= 0 ? indiceActivo : 0,
  } as CSSProperties

  return (
    <nav className="hogar-bottom-nav" aria-label="Navegación principal">
      <div className="hogar-nav-pista" style={estiloPista}>
        <span
          aria-hidden="true"
          className={`hogar-nav-indicador${
            indiceActivo < 0 ? ' hogar-nav-indicador--oculto' : ''
          }`}
        />
        {destinosNavegacion.map(({ to, etiqueta, Icono }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `hogar-nav-enlace${isActive ? ' hogar-nav-enlace--activo' : ''}`
            }
          >
            <Icono className="size-[22px] shrink-0" />
            <span className="hogar-nav-etiqueta">{etiqueta}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function ShellApp({
  titulo,
  subtitulo,
  accionDerecha,
  volverA,
  etiquetaVolver,
  marcaInicio = false,
  mostrarNavegacion = false,
  compacto = false,
  tituloGrande = false,
  subtituloGrande,
  accionTitulo,
  etiquetaBarraAccion = 'Acción principal de la pantalla',
  barraAccion,
  superposicion,
  pie,
  children,
}: {
  titulo: string
  subtitulo?: ReactNode | undefined
  accionDerecha?: ReactNode | undefined
  volverA?: string | undefined
  etiquetaVolver?: string | undefined
  marcaInicio?: boolean | undefined
  mostrarNavegacion?: boolean | undefined
  compacto?: boolean | undefined
  /**
   * Root tabs start with the large title (S10.3). It becomes the screen's only
   * `h1` and the compact header title stays decorative until it collapses.
   */
  tituloGrande?: boolean | undefined
  /** One-fact subtitle under the large title. */
  subtituloGrande?: ReactNode | undefined
  /** Trailing slot of the large title row (the month navigator). */
  accionTitulo?: ReactNode | undefined
  etiquetaBarraAccion?: string | undefined
  barraAccion?: ReactNode | undefined
  superposicion?: ReactNode | undefined
  pie?: string | undefined
  children: ReactNode
}) {
  const { pathname } = useLocation()
  const tecladoAbierto = useInsetTeclado() > 0
  const mostrarAccesoPerfil =
    mostrarNavegacion && !volverA && !marcaInicio && pathname !== '/hogar'
  const [tituloContraido, setTituloContraido] = useState(false)
  const desplazadorRef = useRef<HTMLElement>(null)
  const tituloGrandeRef = useRef<HTMLDivElement>(null)

  // Scroll-to-top contract without remounting the shell: a root tab paints the
  // new screen in place and starts at its top (S11).
  useEffect(() => {
    if (desplazadorRef.current) desplazadorRef.current.scrollTop = 0
  }, [pathname])

  useEffect(() => {
    if (!tituloGrande) {
      setTituloContraido(false)
      return
    }
    const objetivo = tituloGrandeRef.current
    const raiz = desplazadorRef.current
    if (!objetivo || !raiz || typeof IntersectionObserver === 'undefined') return
    const observador = new IntersectionObserver(
      (entradas) => {
        const entrada = entradas[0]
        if (!entrada) return
        setTituloContraido(!entrada.isIntersecting)
      },
      { root: raiz, threshold: 0 },
    )
    observador.observe(objetivo)
    return () => observador.disconnect()
  }, [tituloGrande, pathname])

  const claseCabecera = [
    'hogar-header',
    compacto ? 'hogar-header--compacto' : '',
    tituloGrande ? 'hogar-header--titulo-grande' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const espacioInferior = mostrarNavegacion
    ? barraAccion
      ? 'hogar-main-con-nav-y-cta'
      : 'hogar-main-con-nav'
    : barraAccion
      ? 'hogar-main-sin-nav-con-cta'
      : ''

  const claseMain = [
    'hogar-main-scroll',
    'hogar-main',
    // Detail routes keep one 120 ms opacity-only entrance; root tabs paint
    // instantly (S11). Reduced motion removes it through the global rule.
    volverA ? 'hogar-pantalla-detalle' : '',
    'outline-none',
    espacioInferior,
    compacto ? 'hogar-main--compacto' : '',
    tituloGrande ? 'hogar-main--titulo-grande' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="hogar-shell" data-teclado={tecladoAbierto ? 'abierto' : undefined}>
      <header className={claseCabecera}>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {volverA ? (
            <BotonIconoEnlace to={volverA} variante="fantasma" etiqueta={etiquetaVolver ?? 'Volver'}>
              <Atras className="size-5" />
            </BotonIconoEnlace>
          ) : marcaInicio ? (
            <img
              src="/icons/icon-192.png"
              alt=""
              aria-hidden="true"
              className="size-8 shrink-0 rounded-[10px] object-cover"
            />
          ) : mostrarAccesoPerfil ? (
            <BotonIconoEnlace
              to="/hogar"
              variante="fantasma"
              etiqueta="Mi perfil y hogar"
              title="Mi perfil y hogar"
            >
              <IconoHogar className="size-5 text-hogar-primario" />
            </BotonIconoEnlace>
          ) : null}

          <div className="min-w-0 flex-1">
            {tituloGrande ? (
              <p
                data-titulo-compacto
                aria-hidden="true"
                className={`hogar-header-titulo break-words ${
                  tituloContraido ? 'hogar-header-titulo--visible' : ''
                }`.trim()}
              >
                {titulo}
              </p>
            ) : (
              <h1 className="m-0 text-lg font-semibold leading-[1.25] tracking-[-0.02em] text-hogar-tinta break-words">
                {titulo}
              </h1>
            )}
            {!tituloGrande && subtitulo ? (
              <p className="m-0 mt-0.5 text-sm leading-snug text-hogar-tinta-suave break-words">
                {subtitulo}
              </p>
            ) : null}
          </div>
        </div>

        {accionDerecha ? <div className="shrink-0">{accionDerecha}</div> : null}
      </header>

      <main
        id="contenido"
        ref={desplazadorRef}
        tabIndex={-1}
        className={claseMain}
      >
        {tituloGrande ? (
          <div ref={tituloGrandeRef}>
            <TituloGrande
              titulo={titulo}
              subtitulo={subtituloGrande}
              accion={accionTitulo}
            />
          </div>
        ) : null}
        {children}
      </main>

      {pie && !mostrarNavegacion ? (
        <footer className="shrink-0 border-t border-hogar-borde bg-hogar-superficie px-4 py-3 text-center text-xs font-medium text-hogar-tinta-suave">
          {pie}
        </footer>
      ) : null}

      {barraAccion ? (
        <div
          className={`hogar-action-bar ${mostrarNavegacion ? '' : 'hogar-action-bar--fondo'} ${
            tecladoAbierto ? 'hogar-action-bar--teclado' : ''
          }`.trim()}
          role="region"
          aria-label={etiquetaBarraAccion}
          inert={tecladoAbierto ? true : undefined}
        >
          {barraAccion}
        </div>
      ) : null}

      {mostrarNavegacion ? <NavegacionInferior /> : null}
      {superposicion ?? null}
    </div>
  )
}
