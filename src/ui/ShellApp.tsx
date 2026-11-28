import type { CSSProperties, ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { clasesBotonIcono } from './sistema'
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

  const claseCabecera = compacto ? 'hogar-header hogar-header--compacto' : 'hogar-header'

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
    'hogar-pantalla-enter',
    'outline-none',
    espacioInferior,
    compacto ? 'hogar-main--compacto' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="hogar-shell" data-teclado={tecladoAbierto ? 'abierto' : undefined}>
      <header className={claseCabecera}>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {volverA ? (
            <Link
              to={volverA}
              className={`${clasesBotonIcono({ variante: 'fantasma' })} no-underline`}
              aria-label={etiquetaVolver ?? 'Volver'}
            >
              <Atras className="size-5" />
            </Link>
          ) : marcaInicio ? (
            <img
              src="/icons/icon-192.png"
              alt=""
              aria-hidden="true"
              className="size-8 shrink-0 rounded-[10px] object-cover"
            />
          ) : mostrarAccesoPerfil ? (
            <Link
              to="/hogar"
              className={`${clasesBotonIcono({ variante: 'fantasma' })} no-underline`}
              aria-label="Mi perfil, hogar y cerrar sesión"
              title="Mi perfil y hogar"
            >
              <IconoHogar className="size-5 text-hogar-primario" />
            </Link>
          ) : null}

          <div className="min-w-0 flex-1">
            <h1 className="m-0 text-[17px] font-semibold leading-[1.25] tracking-[-0.02em] text-hogar-tinta break-words">
              {titulo}
            </h1>
            {subtitulo ? (
              <p className="m-0 mt-0.5 text-[13px] leading-snug text-hogar-tinta-suave break-words">
                {subtitulo}
              </p>
            ) : null}
          </div>
        </div>

        {accionDerecha ? <div className="shrink-0">{accionDerecha}</div> : null}
      </header>

      <main
        id="contenido"
        key={pathname}
        tabIndex={-1}
        className={claseMain}
      >
        {children}
      </main>

      {pie && !mostrarNavegacion ? (
        <footer className="shrink-0 border-t border-hogar-borde bg-hogar-superficie px-4 py-3 text-center text-[12px] font-medium text-hogar-tinta-suave">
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
