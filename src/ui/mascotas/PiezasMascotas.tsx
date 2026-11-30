import { useState, type FormEvent } from 'react'
import { ErrorMascotas } from '../../app/controladorMascotas'
import {
  MAX_COLORES_MASCOTA,
  mascotasDeItem,
  type CategoriaEstadoDespensa,
  type ColorMascota,
  type EstadoItemDespensa,
  type EspecieMascota,
  type ItemDespensa,
  type Mascota,
  type TipoInsumo,
} from '../../domain/mascotas'
import { formatearPesos } from '../../domain/pesos'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { Ajustes as IconoAjustes } from '../Iconos'
import { COLORES_MASCOTA_UI, perfilColorMascota } from './coloresMascota'
import { PelajeGato } from './PelajeGato'
import {
  BarraProgreso,
  Boton,
  BotonEnlace,
  BotonIcono,
  Campo,
  ChipSeleccion,
  claseAyudaCampo,
  Entrada,
  Estado,
  Panel,
  Selector,
  type TonoEstado,
} from '../sistema'

const ETIQUETA_TIPO: Record<TipoInsumo, string> = {
  comida: 'Comida',
  higiene: 'Higiene',
  salud: 'Salud',
  otro: 'Otro',
}

const ESTADO_INSUMO: Record<
  CategoriaEstadoDespensa,
  { tono: TonoEstado; texto: string; tonoBarra: 'primario' | 'indigo' | 'ambar' | 'peligro' }
> = {
  alerta: { tono: 'vencido', texto: 'Por acabarse', tonoBarra: 'peligro' },
  revisar: { tono: 'pendiente', texto: 'Revisar nivel', tonoBarra: 'ambar' },
  medio: { tono: 'neutro', texto: 'Media', tonoBarra: 'indigo' },
  bien: { tono: 'activo', texto: 'Bien', tonoBarra: 'primario' },
  desconocido: { tono: 'neutro', texto: 'Sin registros', tonoBarra: 'primario' },
}

export function nombreMascotaOCompartido(
  itemOrId: string | null | Pick<ItemDespensa, 'mascotaId' | 'mascotaIds'>,
  mascotas: Mascota[],
): string {
  const ids =
    typeof itemOrId === 'string' || itemOrId === null
      ? itemOrId
        ? [itemOrId]
        : []
      : mascotasDeItem(itemOrId)
  if (ids.length === 0) return 'Todas (compartido)'
  const nombres = ids
    .map((id) => mascotas.find((m) => m.id === id)?.nombre)
    .filter((n): n is string => Boolean(n))
  if (nombres.length === 0) return 'Mascota'
  if (nombres.length <= 3) return nombres.join(', ')
  return `${nombres.slice(0, 2).join(', ')} +${nombres.length - 2}`
}

export function TarjetaInsumo({
  estadoItem,
  mascotas,
  onAjustarNivel,
}: {
  estadoItem: EstadoItemDespensa
  mascotas: Mascota[]
  onAjustarNivel: (itemId: string, nivelPct: number) => Promise<void>
}) {
  const { item, ultimaObservacion, nivelActual, proximaCompraEstimada, diasRestantes, estado } =
    estadoItem
  const metaEstado = ESTADO_INSUMO[estado]
  const [ajustando, setAjustando] = useState(false)
  const [valorNivel, setValorNivel] = useState(() => String(nivelActual ?? 50))
  const [guardando, setGuardando] = useState(false)
  const [errorAjuste, setErrorAjuste] = useState('')

  const mascotaLabel = nombreMascotaOCompartido(item, mascotas)
  const tipoLabel = ETIQUETA_TIPO[item.tipo]
  const diasUi = diasRestantes === null ? null : Math.max(0, diasRestantes)

  async function enviarAjuste(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const numero = Number(valorNivel)
    if (!Number.isSafeInteger(numero) || numero < 0 || numero > 100) {
      setErrorAjuste('Ingresa un porcentaje entero entre 0 y 100.')
      return
    }
    setGuardando(true)
    setErrorAjuste('')
    try {
      await onAjustarNivel(item.id, numero)
      setAjustando(false)
    } catch (err) {
      setErrorAjuste(err instanceof ErrorMascotas ? err.message : 'No pudimos guardar el ajuste.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <li className="list-none min-w-0">
      <Panel className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="m-0 min-w-0 text-base font-semibold leading-snug text-hogar-tinta break-words">
            {item.nombre}
          </h3>
          <Estado tono={metaEstado.tono} className="shrink-0">
            {metaEstado.texto}
          </Estado>
        </div>

        <p className="m-0 text-sm leading-snug text-hogar-tinta-suave break-words">
          {mascotaLabel} · {tipoLabel}
        </p>

        {nivelActual !== null && ultimaObservacion !== null ? (
          <div className="flex flex-col gap-2">
            <BarraProgreso
              valor={nivelActual}
              etiqueta={`Nivel observado de ${item.nombre}`}
              tono={metaEstado.tonoBarra}
            />
            <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
              <span className="min-w-0 text-hogar-tinta">
                {nivelActual} %{diasUi !== null ? ` · ${diasUi} días` : ''}
              </span>
              {proximaCompraEstimada !== null ? (
                <span className="shrink-0 text-hogar-tinta-suave">
                  Reposición {formatearFechaCortaEs(proximaCompraEstimada)}
                </span>
              ) : (
                <span className="shrink-0 text-hogar-tinta-suave">Sin frecuencia</span>
              )}
            </div>
            <p className="m-0 text-xs leading-snug text-hogar-tinta-suave">
              Observado {formatearFechaCortaEs(ultimaObservacion.fecha)}
              {item.frecuenciaDias !== null ? ` · Cada ${item.frecuenciaDias} días` : ''}
            </p>
          </div>
        ) : (
          <p className="m-0 text-xs leading-snug text-hogar-tinta-suave">
            Sin registros aún. Registra una compra o ajusta el nivel.
          </p>
        )}

        <div className="mt-auto flex items-center gap-2">
          <BotonEnlace
            to={`/mascotas/recomprar/${encodeURIComponent(item.id)}`}
            variante="secundario"
            tamano="sm"
            className="flex-1"
          >
            {item.montoHabitual !== null
              ? `Recomprar ${formatearPesos(item.montoHabitual)}`
              : 'Recomprar'}
          </BotonEnlace>
          <BotonIcono
            etiqueta={`Ajustar nivel de ${item.nombre}`}
            aria-expanded={ajustando}
            onClick={() => {
              setErrorAjuste('')
              setValorNivel(String(nivelActual ?? 50))
              setAjustando((v) => !v)
            }}
          >
            <IconoAjustes />
          </BotonIcono>
        </div>

        {ajustando ? (
          <form
            className="flex flex-col gap-2.5 rounded-[var(--radius-control)] bg-hogar-superficie-suave p-3"
            onSubmit={enviarAjuste}
            noValidate
          >
            <div
              className="grid grid-cols-5 gap-1"
              role="group"
              aria-label="Niveles rápidos"
            >
              {[0, 20, 50, 75, 100].map((pct) => (
                <ChipSeleccion
                  key={pct}
                  compacto
                  seleccionado={Number(valorNivel) === pct}
                  etiqueta={`${pct} por ciento`}
                  onClick={() => setValorNivel(String(pct))}
                >
                  {pct} %
                </ChipSeleccion>
              ))}
            </div>
            <Campo
              id={`nivel-${item.id}`}
              etiqueta="Nivel observado (% restante)"
              error={errorAjuste || undefined}
            >
              <Entrada
                type="number"
                min={0}
                max={100}
                className="tabular-nums"
                value={valorNivel}
                onChange={(e) => setValorNivel(e.target.value)}
                disabled={guardando}
              />
            </Campo>
            <Boton type="submit" tamano="sm" cargando={guardando} anchoCompleto>
              Guardar ajuste de nivel
            </Boton>
          </form>
        ) : null}
      </Panel>
    </li>
  )
}

/**
 * Pet form fields shared by the creation and edition sheets (S7, S13): name,
 * species and the 12-color palette. Both sheets render this one component so
 * the fields cannot drift apart; the `idPrefijo` keeps their ids distinct.
 */
export function CamposMascota({
  idPrefijo,
  nombre,
  onCambiarNombre,
  especie,
  onCambiarEspecie,
  colores,
  onCambiarColores,
  disabled = false,
}: {
  idPrefijo: string
  nombre: string
  onCambiarNombre: (nombre: string) => void
  especie: EspecieMascota
  onCambiarEspecie: (especie: EspecieMascota) => void
  colores: ColorMascota[]
  onCambiarColores: (colores: ColorMascota[]) => void
  disabled?: boolean | undefined
}) {
  return (
    <>
      <Campo id={`${idPrefijo}-nombre`} etiqueta="Nombre de la mascota">
        <Entrada
          type="text"
          placeholder="Ej. Luna"
          value={nombre}
          onChange={(e) => onCambiarNombre(e.target.value)}
          disabled={disabled}
        />
      </Campo>
      <Campo id={`${idPrefijo}-especie`} etiqueta="Especie">
        <Selector
          value={especie}
          onChange={(e) => onCambiarEspecie(e.target.value as EspecieMascota)}
          disabled={disabled}
          opciones={[
            { valor: 'perro', etiqueta: 'Perro' },
            { valor: 'gato', etiqueta: 'Gato' },
            { valor: 'otro', etiqueta: 'Otro' },
          ]}
        />
      </Campo>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold text-hogar-tinta">
          Perfil de color
        </legend>
        <p className={`${claseAyudaCampo} leading-snug`}>
          Opcional. Elige hasta 3 colores para gatos atigrados, carey o tricolor; toca uno
          elegido para quitarlo.
        </p>
        <SelectorColorMascota
          muestraPelaje={especie === 'gato' && colores.length > 1}
          valor={colores}
          onCambiar={onCambiarColores}
          disabled={disabled}
        />
      </fieldset>
    </>
  )
}

/**
 * Pet color profile picker (S4): 12 swatches, 6 per row, up to three in the
 * order they were chosen. Selection is an integer 2px primary ring with offset
 * (no check glyph, per S1); tapping a chosen swatch removes it. A fourth tap
 * replaces the last color so the profile never grows past three. White gets a
 * strong hairline so it stays visible on the white sheet.
 */
export function SelectorColorMascota({
  valor,
  onCambiar,
  disabled = false,
  muestraPelaje = false,
}: {
  valor: readonly ColorMascota[]
  onCambiar: (colores: ColorMascota[]) => void
  disabled?: boolean | undefined
  muestraPelaje?: boolean
}) {
  const perfil = perfilColorMascota(valor)
  const elegido = new Set(valor)

  function alternar(id: ColorMascota) {
    if (elegido.has(id)) {
      onCambiar(valor.filter((color) => color !== id))
      return
    }
    if (valor.length < MAX_COLORES_MASCOTA) {
      onCambiar([...valor, id])
      return
    }
    onCambiar([...valor.slice(0, MAX_COLORES_MASCOTA - 1), id])
  }

  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        data-perfil-color-mascota
        className={`grid size-11 shrink-0 place-items-center rounded-full border ${
          perfil ? 'border-white/60' : 'border-dashed border-hogar-borde-fuerte bg-hogar-superficie-suave'
        }`}
        style={muestraPelaje ? undefined : perfil ?? undefined}
      >
        {muestraPelaje ? <PelajeGato colores={valor} /> : perfil ? null : <span className="text-[10px] text-hogar-tinta-suave">Sin color</span>}
      </span>
      <div
        role="group"
        aria-label="Perfil de color de la mascota"
        className="grid flex-1 grid-cols-6 gap-1"
      >
        {COLORES_MASCOTA_UI.map(({ id, nombre, hex }) => {
          const activo = elegido.has(id)
          return (
            <button
              key={id}
              type="button"
              aria-pressed={activo}
              aria-label={`Color ${nombre}`}
              disabled={disabled}
              onClick={() => alternar(id)}
              className="grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hogar-primario disabled:opacity-60"
            >
              {/* The ring sits on the 32px dot (32 + 2 offset + 2 ring = 40px), inside the 44px hit area, so edge swatches never clip at 320px. */}
              <span
                aria-hidden="true"
                className={`block size-8 rounded-full border transition-[box-shadow] duration-150 ${
                  id === 'blanco' ? 'border-hogar-borde-fuerte' : 'border-transparent'
                } ${activo ? 'ring-2 ring-hogar-primario ring-offset-2' : ''}`}
                style={{ backgroundColor: hex }}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
