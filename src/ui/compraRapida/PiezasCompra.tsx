import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router-dom'
import {
  CHIPS_CUOTAS,
  type Ambito,
  type CategoriaOpcion,
  type ComercioOpcion,
  type MedioOpcion,
} from '../../app/compraRapida'
import { formatearPesos } from '../../domain/pesos'
import { Externo, Mas } from '../Iconos'
import { COMERCIOS_RAPIDOS, IconoCategoria, type TipoMedioVisual } from '../marcas'
import {
  ChipComercio,
  ChipSeleccion,
  ControlSegmentado,
  EsqueletoBloque,
  EsqueletoCirculo,
  EsqueletoLinea,
  TarjetaMedio,
  clasesBoton,
} from '../sistema'
import { parsearDigitosCop } from './formatoCop'
import './carrusel.css'

function vibrarSuave(ms = 6) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms)
  }
}

/**
 * Horizontal scroller with scroll-snap and an edge fade that only appears on
 * the side that actually overflows. The 8px bleed keeps the selected ring and
 * the lift inside the scrollport while the first card stays on the page
 * keyline.
 */
function Carrusel({
  etiqueta,
  children,
  invalido = false,
  className = '',
}: {
  etiqueta: string
  children: ReactNode
  invalido?: boolean | undefined
  className?: string | undefined
}) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const [bordes, setBordes] = useState({ inicio: false, fin: false })

  useEffect(() => {
    const elemento = contenedorRef.current
    if (!elemento) return
    const medir = () => {
      const inicio = elemento.scrollLeft > 2
      const fin = elemento.scrollLeft + elemento.clientWidth < elemento.scrollWidth - 2
      setBordes((previo) => (previo.inicio === inicio && previo.fin === fin ? previo : { inicio, fin }))
    }
    medir()
    elemento.addEventListener('scroll', medir, { passive: true })
    const observador =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    observador?.observe(elemento)
    return () => {
      elemento.removeEventListener('scroll', medir)
      observador?.disconnect()
    }
  })

  return (
    <div
      ref={contenedorRef}
      role="group"
      aria-label={etiqueta}
      data-borde-inicio={bordes.inicio ? 'true' : 'false'}
      data-borde-fin={bordes.fin ? 'true' : 'false'}
      className={`hogar-carrusel carrusel-horizontal ${
        invalido ? 'rounded-[18px] ring-2 ring-hogar-peligro' : ''
      } ${className}`.trim()}
    >
      {children}
    </div>
  )
}

/** 168px tile with the same geometry as a TarjetaMedio. */
function FichaNuevo({
  to,
  etiqueta,
  texto,
}: {
  to: string
  etiqueta: string
  texto: string
}) {
  return (
    <Link
      to={to}
      aria-label={etiqueta}
      className="flex w-[168px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-dashed border-hogar-borde-fuerte bg-hogar-superficie px-3 text-center text-[13px] font-medium text-hogar-tinta-suave no-underline transition-colors duration-150 hover:border-hogar-primario hover:text-hogar-primario"
      style={{ aspectRatio: '1.586' }}
    >
      <Mas className="size-5 shrink-0" />
      <span>{texto}</span>
    </Link>
  )
}

export function SelectorAmbito({
  ambito,
  onCambiar,
  ariaLabel = 'Ámbito de la compra: Hogar o Personal',
}: {
  ambito: Ambito
  onCambiar: (siguiente: Ambito) => void
  ariaLabel?: string | undefined
}) {
  return (
    <ControlSegmentado<Ambito>
      etiqueta={ariaLabel}
      valor={ambito}
      opciones={[
        { valor: 'hogar', etiqueta: 'Hogar' },
        { valor: 'personal', etiqueta: 'Personal' },
      ]}
      onCambiar={(siguiente) => {
        vibrarSuave()
        onCambiar(siguiente)
      }}
    />
  )
}

/** Hero-scale COP amount field: de-emphasized sign, tabular digits. */
export function CampoMonto({
  id,
  valor,
  onCambiar,
  ref,
  invalido = false,
  className = '',
}: {
  id: string
  valor: number
  onCambiar: (valor: number) => void
  ref?: Ref<HTMLInputElement> | undefined
  invalido?: boolean | undefined
  className?: string | undefined
}) {
  return (
    <span className={`flex min-w-0 items-baseline justify-end gap-1 ${className}`.trim()}>
      <span aria-hidden="true" className="text-[15px] font-medium leading-none text-hogar-tinta-suave">
        $
      </span>
      <input
        ref={ref}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-invalid={invalido ? 'true' : undefined}
        value={formatearPesos(valor).replace(/^\$/, '')}
        onChange={(evento) => onCambiar(parsearDigitosCop(evento.target.value))}
        className="hogar-cop min-h-11 w-auto min-w-[1ch] border-0 bg-transparent p-0 text-right text-[34px] leading-none font-semibold tracking-[-0.02em] text-hogar-tinta [field-sizing:content] focus:outline-none"
      />
    </span>
  )
}

export function GrillaCategorias({
  categorias,
  seleccionadaId,
  onElegir,
  primerChipRef,
  invalida = false,
  ariaLabel = 'Categorías frecuentes',
}: {
  categorias: CategoriaOpcion[]
  seleccionadaId: string | null
  onElegir: (id: string) => void
  primerChipRef?: Ref<HTMLButtonElement> | undefined
  invalida?: boolean | undefined
  ariaLabel?: string | undefined
}) {
  return (
    <div
      className={`grid grid-cols-3 gap-2 ${invalida ? 'rounded-[18px] p-1 ring-2 ring-hogar-peligro' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {categorias.map((cat, idx) => {
        const activa = seleccionadaId === cat.id
        return (
          <button
            key={cat.id}
            ref={idx === 0 ? primerChipRef : undefined}
            type="button"
            className={`flex min-h-[72px] w-full min-w-0 max-w-full cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[var(--radius-control)] border px-1.5 py-2 text-center transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
              activa
                ? 'border-hogar-primario bg-hogar-primario-suave text-hogar-primario shadow-[0_0_0_1.5px_var(--color-hogar-primario)]'
                : 'border-hogar-borde bg-hogar-superficie text-hogar-tinta hover:border-hogar-borde-fuerte'
            }`}
            aria-pressed={activa}
            onClick={() => {
              vibrarSuave()
              onElegir(cat.id)
            }}
          >
            <IconoCategoria
              nombre={cat.nombre}
              icono={cat.icono}
              className={`size-5 shrink-0 ${activa ? 'text-hogar-primario' : 'text-hogar-tinta-suave'}`}
            />
            <span className="block w-full min-w-0 text-[12px] font-medium leading-[1.2] break-words [overflow-wrap:anywhere] line-clamp-2">
              {cat.nombre}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Loading state that keeps the category grid geometry (S9.6). */
export function EsqueletoCategorias({ celdas = 6 }: { celdas?: number | undefined }) {
  return (
    <div role="status">
      <span className="sr-only">Cargando categorías</span>
      <div aria-hidden="true" className="grid grid-cols-3 gap-2">
        {Array.from({ length: celdas }, (_, indice) => (
          <div
            key={indice}
            className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-superficie px-1.5 py-2"
          >
            <EsqueletoCirculo className="size-5" />
            <EsqueletoLinea className="h-2 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Loading state that keeps the medio carousel geometry (S9.6). */
export function EsqueletoMedios({ tarjetas = 3 }: { tarjetas?: number | undefined }) {
  return (
    <div role="status">
      <span className="sr-only">Cargando medios de pago</span>
      <div aria-hidden="true" className="carrusel-horizontal flex">
        {Array.from({ length: tarjetas }, (_, indice) => (
          <EsqueletoBloque
            key={indice}
            className="aspect-[1.586] w-[168px] shrink-0 rounded-[14px]"
          />
        ))}
      </div>
    </div>
  )
}

function tipoVisualDe(medio: MedioOpcion): TipoMedioVisual {
  if (medio.tipo === 'tarjeta') return 'tarjeta'
  if (medio.tipo === 'prestamo') return 'prestamo'
  return 'medio'
}

export function CarruselMedios({
  medios,
  seleccionadoId,
  primerMedioRef,
  invalido = false,
  nombresMiembro,
  onElegir,
}: {
  medios: MedioOpcion[]
  seleccionadoId: string | null
  primerMedioRef?: Ref<HTMLButtonElement> | undefined
  invalido?: boolean | undefined
  nombresMiembro?: Map<string, string> | undefined
  onElegir: (id: string) => void
}) {
  return (
    <Carrusel etiqueta="Elegir medio de pago" invalido={invalido}>
      {medios.map((medio, idx) => (
        <TarjetaMedio
          key={medio.id}
          ref={idx === 0 ? primerMedioRef : undefined}
          medioId={medio.id}
          nombre={medio.nombre}
          tipo={tipoVisualDe(medio)}
          ultimos4={medio.tipo === 'tarjeta' ? medio.ultimos4 : null}
          propietario={
            medio.ownerMiembroId ? (nombresMiembro?.get(medio.ownerMiembroId) ?? null) : null
          }
          seleccionado={medio.id === seleccionadoId}
          onClick={() => {
            vibrarSuave()
            onElegir(medio.id)
          }}
        />
      ))}
      <FichaNuevo
        to="/hogar#medios-de-pago"
        etiqueta="Agregar o gestionar medios de pago"
        texto="Nuevo"
      />
    </Carrusel>
  )
}

export type ComercioSeleccionado = {
  nombre: string
  categoriaSugeridaId?: string | null | undefined
  categoriaSugerida?: string | undefined
}

export function CarruselComercios({
  comercios,
  seleccionadoNombre,
  onElegir,
}: {
  comercios?: ComercioOpcion[] | undefined
  seleccionadoNombre: string | null
  onElegir: (comercio: ComercioSeleccionado) => void
}) {
  const actual = (seleccionadoNombre ?? '').trim().toLowerCase()
  const items: Array<{
    id: string
    nombre: string
    categoriaSugeridaId?: string | null | undefined
    categoriaSugerida?: string | undefined
  }> =
    comercios !== undefined
      ? comercios.map((comercio) => ({
          id: comercio.id,
          nombre: comercio.nombre,
          categoriaSugeridaId: comercio.categoriaSugeridaId,
        }))
      : COMERCIOS_RAPIDOS.map((comercio) => ({
          id: comercio.id,
          nombre: comercio.nombre,
          categoriaSugerida: comercio.categoriaSugerida,
        }))

  return (
    <Carrusel etiqueta="Comercios frecuentes">
      {items.map((comercio) => (
        <ChipComercio
          key={comercio.id}
          nombre={comercio.nombre}
          seleccionado={actual === comercio.nombre.toLowerCase()}
          onElegir={() => {
            vibrarSuave()
            onElegir({
              nombre: comercio.nombre,
              categoriaSugeridaId: comercio.categoriaSugeridaId,
              categoriaSugerida: comercio.categoriaSugerida,
            })
          }}
        />
      ))}
      <Link
        to="/hogar#comercios"
        aria-label="Administrar comercios frecuentes"
        className="inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border border-dashed border-hogar-borde-fuerte bg-hogar-superficie px-3.5 text-[13px] font-medium text-hogar-tinta-suave no-underline transition-colors duration-150 hover:border-hogar-primario hover:text-hogar-primario"
      >
        <Mas className="size-4 shrink-0" />
        <span>Nuevo</span>
      </Link>
    </Carrusel>
  )
}

export function ChipsCuotas({
  cuotas,
  onElegir,
  ariaLabel,
  otroActivo,
}: {
  cuotas: number
  onElegir: (n: number, esOtro: boolean) => void
  ariaLabel: string
  /** "Otro" is the active mode even when the draft still holds a listed value. */
  otroActivo?: boolean | undefined
}) {
  const esOtro = otroActivo ?? (cuotas > 1 && !(CHIPS_CUOTAS as readonly number[]).includes(cuotas))

  return (
    <div className="grid grid-cols-5 gap-1" role="group" aria-label={ariaLabel}>
      {CHIPS_CUOTAS.map((numero) => (
        <ChipSeleccion
          key={numero}
          seleccionado={!esOtro && cuotas === numero}
          className="min-w-0 w-full justify-center gap-1! px-0.5! text-[12px]!"
          onClick={() => {
            vibrarSuave()
            onElegir(numero, false)
          }}
        >
          {numero}
        </ChipSeleccion>
      ))}
      <ChipSeleccion
        seleccionado={esOtro}
        className="min-w-0 w-full justify-center gap-1! px-0.5! text-[12px]!"
        onClick={() => {
          vibrarSuave()
          onElegir(Math.max(2, cuotas), true)
        }}
      >
        Otro
      </ChipSeleccion>
    </div>
  )
}

export function EnlaceDian({ url }: { url: string | null }) {
  if (!url) return null
  return (
    <a
      className={`${clasesBoton({ variante: 'secundario', anchoCompleto: true })} no-underline`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      Verificar en la DIAN (opcional)
      <Externo className="size-4" />
    </a>
  )
}
