import { Fragment, memo, useMemo } from 'react'
import { Link } from 'react-router-dom'
import type {
  CategoriaResumenGasto,
  MovimientoGasto,
} from '../../app/gastos'
import { hoyCivil } from '../../domain/fechas'
import { formatearDolares } from '../../domain/dolares'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { identidadComercio, IconoCategoria } from '../marcas'
import {
  AvatarMarca,
  BarraProgreso,
  Dona,
  EncabezadoSeccion,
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

/**
 * The same category color raised to a light oklch tone for the dark hero
 * surface: the hue and chroma stay the category's, so the list keeps its
 * colors and the donut keeps contrast against the green.
 */
export function colorCategoriaClara(indice: number): string {
  return `oklch(from ${colorCategoria(indice)} 0.82 c h)`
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
  const elegida = movimiento.marcaComercio
  const comercio = movimiento.esAbonoDeuda
    ? null
    : elegida
      ? {
          nombre: movimiento.descripcion,
          identidad: identidadComercio(movimiento.descripcion, elegida),
        }
      : comercioConocido(movimiento.descripcion)
  // "Sin logo" vuelve al icono de la categoría, como un comercio sin marca.
  if (comercio && (!elegida || comercio.identidad.Logo)) {
    return (
      <AvatarMarca
        nombre={comercio.nombre}
        color={comercio.identidad.fondo}
        logo={
          comercio.identidad.Logo ? (
            <comercio.identidad.Logo className="size-5" />
          ) : undefined
        }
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

/**
 * Hero donut. Memoized with the rest of the pieces: the shell re-renders for
 * unrelated state (toasts, loading flags) and the heavy list work must not
 * follow it (S11).
 */
export const DonaCategorias = memo(function DonaCategorias({
  categorias,
  categoriaActivaId,
  onAlternarCategoria,
  compacta = false,
}: {
  categorias: CategoriaResumenGasto[]
  categoriaActivaId: string | null
  onAlternarCategoria: (categoriaId: string) => void
  /** Under 360 the donut shrinks so the hero stays side by side. */
  compacta?: boolean | undefined
}) {
  const activa = categoriaActivaId
    ? categorias.find((c) => c.categoriaId === categoriaActivaId) ?? null
    : null
  const mayor = categorias.reduce<CategoriaResumenGasto | null>(
    (maximo, categoria) =>
      maximo === null || categoria.total > maximo.total ? categoria : maximo,
    null,
  )
  // Nothing selected: the center names the largest category, as in the mock.
  const centro = activa ?? mayor

  return (
    <Dona
      segmentos={categorias.map((cat, idx) => ({
        id: cat.categoriaId,
        valor: cat.total,
        color: colorCategoriaClara(idx),
        etiqueta: cat.nombre,
      }))}
      tamano={compacta ? 76 : 104}
      anillo={compacta ? 8 : 10}
      activo={categoriaActivaId}
      onSeleccionar={onAlternarCategoria}
      etiqueta="Distribución de gastos por categoría"
    >
      {centro ? (
        <span
          className={`flex max-w-full flex-col items-center gap-0.5 ${
            activa ? '' : 'max-[359px]:hidden'
          }`.trim()}
        >
          <span className="max-w-full truncate text-[11px] leading-tight text-white/70 max-[359px]:hidden">
            {centro.nombre}
          </span>
          <span className="text-[14px] font-semibold leading-tight text-white tabular-nums max-[359px]:text-xs">
            {centro.pctTexto}
          </span>
        </span>
      ) : null}
    </Dona>
  )
})

export const ListaCategoriasGasto = memo(function ListaCategoriasGasto({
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
          <FilaLista
            key={cat.categoriaId}
            // Dot column plus 12px gap: title, meta and bar share one text line.
            titulo={
              <span className="grid grid-cols-[10px_minmax(0,1fr)] items-start gap-3">
                <span
                  className="mt-1.5 size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block break-words">{cat.nombre}</span>
                  <span className="mt-0.5 block text-sm font-normal leading-snug text-hogar-tinta-suave">
                    {cat.cantidad === 1 ? '1 compra' : `${cat.cantidad} compras`}
                  </span>
                </span>
              </span>
            }
            valor={
              <span className="flex shrink-0 flex-col items-end gap-0.5">
                <Monto valor={cat.total} tamano="lista" />
                <span className="text-xs font-medium tabular-nums leading-snug text-hogar-tinta-suave">
                  {cat.pctTexto}
                </span>
              </span>
            }
            seleccionado={activa}
            onClick={() => onAlternarCategoria(cat.categoriaId)}
            pie={
              <div className="pl-[22px]">
                <BarraProgreso
                  className="h-1"
                  valor={cat.total}
                  max={total > 0 ? total : 1}
                  etiqueta={`${cat.nombre}: ${cat.pctTexto} del total`}
                  color={color}
                />
              </div>
            }
            pieCompleto
            sangriaSeparador={38}
          />
        )
      })}
    </Lista>
  )
})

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

export const ListaMovimientosGasto = memo(function ListaMovimientosGasto({
  movimientos,
  onSeleccionar,
}: {
  movimientos: MovimientoGasto[]
  onSeleccionar: (mov: MovimientoGasto) => void
}) {
  // Grouping parses every date: derive it once per movement list, not per render.
  const grupos = useMemo(() => agruparMovimientosPorDia(movimientos), [movimientos])

  return (
    <Lista etiqueta="Movimientos del mes">
      {grupos.map((grupo) => (
        <Fragment key={grupo.clave}>
          <div role="listitem" className="px-4 pt-3 pb-1">
            <EncabezadoSeccion nivel="grupo" titulo={grupo.etiqueta} />
          </div>
          {grupo.movimientos.map((mov) => {
            const titulo = mov.descripcion.trim() || mov.categoriaNombre
            const abonoDolares =
              mov.esAbonoDeuda === true && mov.centavosUsd !== null && mov.centavosUsd !== undefined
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
                      {mov.centavosUsd !== null && mov.centavosUsd !== undefined
                        ? ` · ${formatearDolares(mov.centavosUsd)}`
                        : ''}
                      {mov.ambito === 'personal' ? ' · Personal' : ''}
                    </span>
                    {mov.esAbonoDeuda ? <Insignia variante="indigo">Abono</Insignia> : null}
                    {abonoDolares ? (
                      <Link
                        to="/obligaciones"
                        className="font-semibold text-hogar-primario no-underline hover:underline"
                      >
                        Editar en Obligaciones
                      </Link>
                    ) : null}
                  </span>
                }
                valor={<Monto valor={mov.montoTotal} tamano="lista" />}
                chevron={!abonoDolares}
                onClick={abonoDolares ? undefined : () => onSeleccionar(mov)}
              />
            )
          })}
        </Fragment>
      ))}
    </Lista>
  )
})
