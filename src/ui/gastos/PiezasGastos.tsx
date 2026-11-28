import type {
  CategoriaResumenGasto,
  FiltroAmbitoGastos,
  MovimientoGasto,
} from '../../app/gastos'
import { hoyCivil } from '../../domain/fechas'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { identidadComercio, IconoCategoria } from '../marcas'
import {
  AvatarMarca,
  BarraProgreso,
  ControlSegmentado,
  FilaLista,
  Insignia,
  Lista,
  Monto,
} from '../sistema'

const PALETA_CATEGORIAS = [
  '#0f5c48',
  '#3650a0',
  '#c97a16',
  '#c03953',
  '#0d8a8a',
  '#6d3fc4',
  '#d65a31',
  '#475569',
] as const

export function colorCategoria(indice: number): string {
  return PALETA_CATEGORIAS[indice % PALETA_CATEGORIAS.length] ?? '#0f5c48'
}

export function SelectorAmbitoGastos({
  ambito,
  onCambiar,
}: {
  ambito: FiltroAmbitoGastos
  onCambiar: (siguiente: FiltroAmbitoGastos) => void
}) {
  return (
    <ControlSegmentado<FiltroAmbitoGastos>
      etiqueta="Filtrar gastos por ámbito"
      valor={ambito}
      onCambiar={onCambiar}
      opciones={[
        { valor: 'hogar', etiqueta: 'Hogar' },
        { valor: 'personal', etiqueta: 'Personales' },
        { valor: 'todos', etiqueta: 'Todos' },
      ]}
    />
  )
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function palabras(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

function contienePalabras(texto: string, marca: string): boolean {
  const origen = palabras(texto)
  const buscada = palabras(marca)
  if (buscada.length === 0 || buscada.length > origen.length) return false
  for (let i = 0; i <= origen.length - buscada.length; i += 1) {
    if (buscada.every((palabra, j) => origen[i + j] === palabra)) return true
  }
  return false
}

/** Known merchant for the movement description, if any. */
const MARCAS_COMERCIO = [
  'D1',
  'Éxito',
  'Ara',
  'Carulla',
  'Rappi',
  'Uber',
  'Farmatodo',
  'Cruz Verde',
  'Laika',
  'Juan Valdez',
  'Tostao',
  'Jumbo',
  'Makro',
  'Olímpica',
  'Homecenter',
  'Dollarcity',
] as const

export function comercioConocido(descripcion: string) {
  const nombre = MARCAS_COMERCIO.find((marca) => contienePalabras(descripcion, marca))
  return nombre ? { nombre, identidad: identidadComercio(nombre) } : null
}

function AvatarMovimiento({ movimiento }: { movimiento: MovimientoGasto }) {
  const comercio = movimiento.esAbonoDeuda ? null : comercioConocido(movimiento.descripcion)
  if (comercio) {
    return (
      <AvatarMarca
        nombre={comercio.nombre}
        color={comercio.identidad.fondo}
        logo={<comercio.identidad.Logo className="size-5" />}
        tamano={32}
      />
    )
  }
  return (
    <AvatarMarca
      nombre={movimiento.categoriaNombre}
      color="#64748b"
      logo={
        <IconoCategoria
          nombre={movimiento.categoriaNombre}
          icono={movimiento.categoriaIcono}
          className="size-4"
        />
      }
      tamano={32}
    />
  )
}

export function DonaCategorias({
  categorias,
  total,
  categoriaActivaId,
  onAlternarCategoria,
}: {
  categorias: CategoriaResumenGasto[]
  total: number
  categoriaActivaId: string | null
  onAlternarCategoria: (categoriaId: string) => void
}) {
  const radio = 72
  const circunferencia = 2 * Math.PI * radio
  const activa = categoriaActivaId
    ? categorias.find((c) => c.categoriaId === categoriaActivaId) ?? null
    : null

  let acumulado = 0
  const segmentos = categorias.map((cat, idx) => {
    const largoBruto = (cat.proporcionPct / 100) * circunferencia
    const gap = categorias.length > 1 ? Math.min(2.2, largoBruto * 0.2) : 0
    const largo = Math.max(0, largoBruto - gap)
    const offset = -acumulado
    acumulado += largoBruto
    return { cat, color: colorCategoria(idx), largo, offset }
  })

  const montoCentro = activa ? activa.total : total

  return (
    <div className="relative mx-auto size-[168px]">
      <svg
        className="size-full -rotate-90"
        viewBox="0 0 180 180"
        role="group"
        aria-label="Distribución de gastos por categoría"
      >
        <circle cx="90" cy="90" r={radio} fill="none" stroke="#eaeeea" strokeWidth="10" />
        {total > 0
          ? segmentos.map(({ cat, color, largo, offset }) => {
              const esActiva = categoriaActivaId === cat.categoriaId
              const atenuada = categoriaActivaId !== null && !esActiva
              const alternar = () => onAlternarCategoria(cat.categoriaId)
              return (
                <circle
                  key={cat.categoriaId}
                  cx="90"
                  cy="90"
                  r={radio}
                  fill="none"
                  stroke={color}
                  strokeWidth={esActiva ? 13 : 10}
                  strokeDasharray={`${largo} ${circunferencia}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                  role="button"
                  tabIndex={0}
                  aria-label={`Filtrar ${cat.nombre}`}
                  aria-pressed={esActiva}
                  onClick={alternar}
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter' || evento.key === ' ') {
                      evento.preventDefault()
                      alternar()
                    }
                  }}
                  className={`cursor-pointer transition-opacity duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hogar-primario ${
                    atenuada ? 'opacity-30' : 'opacity-100'
                  }`}
                />
              )
            })
          : null}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 px-8 text-center">
        {activa ? (
          <>
            <span className="max-w-full truncate text-[12px] font-medium text-hogar-tinta-suave">
              {activa.nombre}
            </span>
            <Monto valor={montoCentro} tamano="md" />
            <span className="hogar-cop text-[12px] font-medium tabular-nums text-hogar-primario">
              {activa.pctTexto}
            </span>
          </>
        ) : null}
      </div>
    </div>
  )
}

export function ListaCategoriasGasto({
  categorias,
  categoriaActivaId,
  onAlternarCategoria,
}: {
  categorias: CategoriaResumenGasto[]
  categoriaActivaId: string | null
  onAlternarCategoria: (categoriaId: string) => void
}) {
  const total = categorias.reduce((acumulado, categoria) => acumulado + categoria.total, 0)

  return (
    <Lista etiqueta="Gastos por categoría">
      {categorias.map((cat, idx) => {
        const color = colorCategoria(idx)
        const activa = categoriaActivaId === cat.categoriaId
        return (
          <div
            key={cat.categoriaId}
            role="listitem"
            className="relative after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-hogar-borde last:after:hidden"
          >
            <button
              type="button"
              aria-pressed={activa}
              onClick={() => onAlternarCategoria(cat.categoriaId)}
              className={`flex min-h-14 w-full cursor-pointer flex-col gap-2 px-4 py-3 text-left transition-colors duration-150 ${
                activa ? 'bg-hogar-primario-suave/45' : 'hover:bg-hogar-superficie-suave/60'
              }`}
            >
              <span className="flex w-full min-w-0 items-start gap-3">
                <span
                  className="mt-1.5 size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium leading-snug break-words text-hogar-tinta">
                    {cat.nombre}
                  </span>
                  <span className="block text-[13px] leading-snug text-hogar-tinta-suave">
                    {cat.cantidad === 1 ? '1 compra' : `${cat.cantidad} compras`}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <Monto valor={cat.total} tamano="sm" />
                  <span className="text-[12px] font-medium tabular-nums leading-snug text-hogar-tinta-suave">
                    {cat.pctTexto}
                  </span>
                </span>
              </span>
              <BarraProgreso
                valor={cat.total}
                max={total > 0 ? total : 1}
                etiqueta={`${cat.nombre}: ${cat.pctTexto} del total`}
              />
            </button>
          </div>
        )
      })}
    </Lista>
  )
}

export type GrupoMovimientos = {
  clave: string
  etiqueta: string
  movimientos: MovimientoGasto[]
}

function desplazarDia(fechaIso: string, delta: number): string {
  const fecha = new Date(`${fechaIso}T12:00:00`)
  fecha.setDate(fecha.getDate() + delta)
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
}

/** Movements grouped by civil day: "Hoy", "Ayer" or the short date. */
export function agruparMovimientosPorDia(
  movimientos: MovimientoGasto[],
  hoy = hoyCivil(new Date()),
): GrupoMovimientos[] {
  const ayer = desplazarDia(hoy, -1)
  const grupos = new Map<string, MovimientoGasto[]>()
  for (const movimiento of movimientos) {
    const lista = grupos.get(movimiento.fecha) ?? []
    lista.push(movimiento)
    grupos.set(movimiento.fecha, lista)
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([fecha, lista]) => ({
      clave: fecha,
      etiqueta: fecha === hoy ? 'Hoy' : fecha === ayer ? 'Ayer' : formatearFechaCortaEs(fecha),
      movimientos: lista,
    }))
}

export { ModalEditarGasto } from './ModalEditarGasto'

export function ListaMovimientosGasto({
  movimientos,
  onSeleccionar,
}: {
  movimientos: MovimientoGasto[]
  onSeleccionar: (mov: MovimientoGasto) => void
}) {
  const grupos = agruparMovimientosPorDia(movimientos)

  return (
    <div className="flex flex-col gap-3">
      {grupos.map((grupo) => (
        <section
          key={grupo.clave}
          aria-label={`Movimientos de ${grupo.etiqueta}`}
          className="flex flex-col gap-1.5"
        >
          <h3 className="m-0 px-1 text-[13px] font-medium text-hogar-tinta-suave">
            {grupo.etiqueta}
          </h3>
          <Lista etiqueta={`Movimientos de ${grupo.etiqueta}`}>
            {grupo.movimientos.map((mov) => {
              const titulo = mov.descripcion.trim() || mov.categoriaNombre
              return (
                <FilaLista
                  key={mov.id}
                  titulo={titulo}
                  icono={<AvatarMovimiento movimiento={mov} />}
                  meta={
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                      <span>
                        {mov.categoriaNombre} · {mov.medioNombre}
                        {mov.cuotas !== null && mov.cuotas > 1 ? ` · ${mov.cuotas} cuotas` : ''}
                        {mov.ambito === 'personal' ? ' · Personal' : ''}
                      </span>
                      {mov.esAbonoDeuda ? <Insignia variante="indigo">Abono</Insignia> : null}
                    </span>
                  }
                  valor={<Monto valor={mov.montoTotal} tamano="md" />}
                  chevron
                  onClick={() => onSeleccionar(mov)}
                />
              )
            })}
          </Lista>
        </section>
      ))}
    </div>
  )
}
