import { useState, type ChangeEvent, type MouseEvent, type Ref } from 'react'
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
  Carrusel,
  ChipComercio,
  ChipSeleccion,
  ControlSegmentado,
  EsqueletoBloque,
  EsqueletoCirculo,
  EsqueletoLinea,
  TarjetaMedio,
  TileSeleccion,
  clasesBoton,
} from '../sistema'
import { parsearDigitosCop } from './formatoCop'

function vibrarSuave(ms = 6) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms)
  }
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
      className="flex w-[168px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-dashed border-hogar-borde-fuerte bg-hogar-superficie px-3 text-center text-sm font-medium text-hogar-tinta-suave no-underline transition-colors duration-150 hover:border-hogar-primario hover:text-hogar-primario"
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

/** Hero-scale COP amount field: 48px ink numerals, right-aligned, with a primary underline while focused. */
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
  /**
   * With `onCambiar` the field is typed with the numeric keyboard (Compra a
   * cuotas). Without it the amount is driven only by the app keypad (Compra
   * rápida, PR #30): read-only, unfocusable and never opens the native keyboard.
   */
  onCambiar?: ((valor: number) => void) | undefined
  ref?: Ref<HTMLInputElement> | undefined
  invalido?: boolean | undefined
  className?: string | undefined
}) {
  const [enfocado, setEnfocado] = useState(false)
  const editable = onCambiar !== undefined
  // The underline marks the amount being edited: focus when typed, a non-zero
  // amount when the keypad drives it.
  const activo = editable ? enfocado : valor > 0
  const modoCampo = editable
    ? {
        inputMode: 'numeric' as const,
        onChange: (evento: ChangeEvent<HTMLInputElement>) =>
          onCambiar(parsearDigitosCop(evento.target.value)),
        onFocus: () => setEnfocado(true),
        onBlur: () => setEnfocado(false),
      }
    : {
        readOnly: true,
        tabIndex: -1,
        inputMode: 'none' as const,
        onMouseDown: (evento: MouseEvent<HTMLInputElement>) => evento.preventDefault(),
      }

  return (
    <span className={`flex min-w-0 flex-col items-end ${className}`.trim()}>
      <span className="relative flex min-w-0 items-baseline justify-end gap-1 pb-1">
        <span aria-hidden="true" className="hogar-cop-signo text-hogar-tinta-suave">
          $
        </span>
        <input
          ref={ref}
          id={id}
          type="text"
          autoComplete="off"
          aria-invalid={invalido ? 'true' : undefined}
          value={formatearPesos(valor).replace(/^\$/, '')}
          {...modoCampo}
          className={`hogar-cop min-h-11 w-auto min-w-[1ch] hogar-cop-display border-0 bg-transparent p-0 text-right text-hogar-tinta [field-sizing:content] focus:outline-none ${
            editable ? '' : 'pointer-events-none select-none'
          }`.trim()}
        />
        <span
          aria-hidden="true"
          data-linea-monto
          style={{ transform: activo ? 'scaleX(1)' : 'scaleX(0)' }}
          className="absolute inset-x-0 bottom-0 h-0.5 origin-right rounded-full bg-hogar-primario transition-transform duration-150 ease-[var(--ease-out)]"
        />
      </span>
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
          <TileSeleccion
            key={cat.id}
            ref={idx === 0 ? primerChipRef : undefined}
            seleccionado={activa}
            onClick={() => {
              vibrarSuave()
              onElegir(cat.id)
            }}
            icono={
              <IconoCategoria
                nombre={cat.nombre}
                icono={cat.icono}
                className="size-5"
              />
            }
          >
            {cat.nombre}
          </TileSeleccion>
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
          marca={medio.tipo === 'medio' ? medio.marca : null}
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
    marca?: string | null | undefined
    categoriaSugeridaId?: string | null | undefined
    categoriaSugerida?: string | undefined
  }> =
    comercios !== undefined
      ? comercios.map((comercio) => ({
          id: comercio.id,
          nombre: comercio.nombre,
          marca: comercio.marca,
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
          marca={comercio.marca}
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
        className="flex size-[88px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border-[1.5px] border-dashed border-hogar-borde-fuerte bg-hogar-superficie text-xs font-medium text-hogar-tinta-suave no-underline transition-colors duration-150 hover:border-hogar-primario hover:text-hogar-primario"
      >
        <span className="grid size-10 place-items-center rounded-full bg-hogar-superficie-suave">
          <Mas className="size-5 shrink-0" />
        </span>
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
          compacto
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
        compacto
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
