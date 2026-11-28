import { ChevronDerecha, ChevronIzquierda } from '../Iconos'
import { desplazarPeriodo, nombreMesPeriodoEs } from '../periodos'
import { clasesBotonIcono } from './BotonIcono'

/**
 * Compact month stepper for a large title row: previous/next, never wrapping,
 * with 44px hit areas. The year appears only when the period is not in the
 * current year, so the common case stays short.
 */
export function NavegadorMes({
  periodo,
  onCambiar,
  className = '',
}: {
  periodo: string
  onCambiar: (siguiente: string) => void
  className?: string | undefined
}) {
  const nombre = nombreMesPeriodoEs(periodo)
  const etiqueta = `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)}`
  const anio = periodo.slice(0, 4)
  const mostrarAnio = anio.length === 4 && Number(anio) !== new Date().getFullYear()

  return (
    <div
      role="group"
      aria-label="Cambiar mes calendario"
      className={`hogar-navegador-mes flex shrink-0 items-center whitespace-nowrap ${className}`.trim()}
    >
      <button
        type="button"
        className={clasesBotonIcono({
          variante: 'fantasma',
          tamano: 'sm',
          className: 'hogar-navegador-mes__boton text-hogar-tinta-suave',
        })}
        aria-label="Mes anterior"
        onClick={() => onCambiar(desplazarPeriodo(periodo, -1))}
      >
        <ChevronIzquierda className="size-[18px]" />
      </button>
      <span className="hogar-navegador-mes__texto px-0.5 text-base font-semibold tabular-nums text-hogar-tinta">
        {etiqueta}
        {mostrarAnio ? ` ${anio}` : ''}
      </span>
      <button
        type="button"
        className={clasesBotonIcono({
          variante: 'fantasma',
          tamano: 'sm',
          className: 'hogar-navegador-mes__boton text-hogar-tinta-suave',
        })}
        aria-label="Mes siguiente"
        onClick={() => onCambiar(desplazarPeriodo(periodo, 1))}
      >
        <ChevronDerecha className="size-[18px]" />
      </button>
    </div>
  )
}
