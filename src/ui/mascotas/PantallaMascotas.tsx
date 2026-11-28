import { useState, type FormEvent, type ReactNode } from 'react'
import { ErrorMascotas } from '../../app/controladorMascotas'
import { mascotasDeItem, type EspecieMascota } from '../../domain/mascotas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, AyudaInfo, claseAyudaCampo, MontoDisplay, NavegadorMes, SuperficieMarca } from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import {
  Boton,
  BotonEnlace,
  Campo,
  EncabezadoSeccion,
  Entrada,
  EsqueletoCirculo,
  EsqueletoLinea,
  EsqueletoTarjeta,
  EstadoVacio,
  Desplegable,
  Lista,
  FilaLista,
  Monto,
  Panel,
  Selector,
} from '../sistema'
import { useMascotas } from './ContextoMascotas'
import { TarjetaInsumo } from './PiezasMascotas'
import { Alerta, IconoHogar, IconoMascotas, Reloj } from '../Iconos'

type FiltroMascota = 'todas' | 'compartido' | string

export function PantallaMascotas() {
  const {
    hogar,
    controlador,
    periodo,
    vista,
    cargando,
    errorCarga,
    cambiarPeriodo,
    recargar,
    mostrarToast,
  } = useMascotas()

  const [filtroMascota, setFiltroMascota] = useState<FiltroMascota>('todas')
  const [nombreNuevaMascota, setNombreNuevaMascota] = useState('')
  const [especieNueva, setEspecieNueva] = useState<EspecieMascota>('perro')
  const [guardandoMascota, setGuardandoMascota] = useState(false)
  const [errorMascota, setErrorMascota] = useState('')

  const items = vista?.items ?? []
  const mascotasActivas = vista?.mascotasActivas ?? []
  const alertasCount = items.filter((e) => e.alerta).length

  const itemsFiltrados = items.filter((e) => {
    const ids = mascotasDeItem(e.item)
    if (filtroMascota === 'todas') return true
    if (filtroMascota === 'compartido') return ids.length === 0
    return ids.length === 0 || ids.includes(filtroMascota)
  })

  const nombresMascotas = mascotasActivas.map((m) => m.nombre).join(' y ')
  const subtitulo = vista ? nombresMascotas || hogar.nombre : hogar.nombre
  const textoAlertas =
    alertasCount === 0 ? 'Sin alertas' : alertasCount === 1 ? '1 alerta' : `${alertasCount} alertas`

  /** An insumo is low for a pet when that pet is among its owners (S10.4). */
  function petEnAlerta(mascotaId: string | null): boolean {
    return items.some((e) => {
      if (!e.alerta) return false
      const ids = mascotasDeItem(e.item)
      return mascotaId === null ? ids.length === 0 : ids.includes(mascotaId)
    })
  }

  async function manejarAjustarNivel(itemId: string, nivelPct: number) {
    await controlador.ajustarNivel({ itemDespensaId: itemId, nivelPct })
    mostrarToast('Ajuste guardado')
    recargar()
  }

  async function manejarCrearMascota(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setGuardandoMascota(true)
    setErrorMascota('')
    try {
      await controlador.crearMascota({
        nombre: nombreNuevaMascota,
        especie: especieNueva,
        fechaNacimiento: null,
      })
      setNombreNuevaMascota('')
      mostrarToast('Mascota agregada al hogar')
      recargar()
    } catch (err) {
      setErrorMascota(err instanceof ErrorMascotas ? err.message : 'No pudimos guardar la mascota.')
    } finally {
      setGuardandoMascota(false)
    }
  }

  const gastoMes = vista?.gastoMes
  const cargandoInicial = cargando && !vista

  return (
    <ShellApp
      titulo="Mascotas"
      tituloGrande
      subtituloGrande={subtitulo}
      accionTitulo={<NavegadorMes periodo={periodo} onCambiar={cambiarPeriodo} />}
      mostrarNavegacion
      etiquetaBarraAccion="Agregar insumo de mascotas"
      barraAccion={
        <BotonEnlace to="/mascotas/nuevo-insumo" anchoCompleto data-sin-scroll>
          Agregar insumo
        </BotonEnlace>
      }
    >
      {vista?.sinConexion ? (
        <Aviso variante="ambar" icono={<Reloj />} role="status">
          <p>Sin conexión. Mostrando la última copia guardada.</p>
        </Aviso>
      ) : null}

      {errorCarga ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorCarga}</p>
          <Boton variante="secundario" tamano="sm" className="mt-1" onClick={recargar}>
            Reintentar
          </Boton>
        </Aviso>
      ) : null}

      {!vista ? (
        cargandoInicial ? (
          <EsqueletoMascotas />
        ) : null
      ) : (
        <>
          <SuperficieMarca as="section" aria-label="Gasto en mascotas del mes">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <span className="flex min-w-0 items-center gap-1.5 text-sm text-white/72">
                <span className="min-w-0 truncate">Gasto en mascotas</span>
                <AyudaInfo
                  etiqueta="Información del cálculo de gasto en mascotas"
                  texto="Suma las compras del hogar en categoría Mascotas, contando cada compra una sola vez."
                />
              </span>
              <span className="shrink-0 text-sm text-white/72">{textoAlertas}</span>
            </div>

            <MontoDisplay
              valor={gastoMes?.total ?? 0}
              tamano={36}
              tono="claro"
              className="mt-2.5"
            />

            <div
              role="group"
              aria-label="Filtrar despensa por mascota"
              className="mt-4 grid grid-cols-4 items-stretch gap-1.5 max-[359px]:grid-cols-2"
            >
              <TileMascota
                seleccionado={filtroMascota === 'todas'}
                etiqueta="Todas"
                onClick={() => setFiltroMascota('todas')}
                icono={<IconoMascotas className="size-[22px]" />}
              />
              {mascotasActivas.map((m) => (
                <TileMascota
                  key={m.id}
                  seleccionado={filtroMascota === m.id}
                  etiqueta={m.nombre}
                  alerta={petEnAlerta(m.id)}
                  onClick={() => setFiltroMascota(m.id)}
                  icono={<IconoMascotas className="size-[22px]" />}
                />
              ))}
              <TileMascota
                seleccionado={filtroMascota === 'compartido'}
                etiqueta="Compartido"
                alerta={petEnAlerta(null)}
                onClick={() => setFiltroMascota('compartido')}
                icono={<IconoHogar className="size-[22px]" />}
              />
            </div>
          </SuperficieMarca>

          <section aria-labelledby="compras-mes-heading" className="mt-4 flex flex-col gap-2">
            <EncabezadoSeccion
              id="compras-mes-heading"
              titulo="Compras del mes"
            />
            <Desplegable titulo={`Ver detalle (${gastoMes?.compras.length ?? 0})`}>
              <div className="flex flex-col gap-3">
                {gastoMes && gastoMes.porMascota.length > 0 ? (
                  <ul
                    className="m-0 flex list-none flex-col gap-1.5 p-0"
                    aria-label="Totales por mascota"
                  >
                    {gastoMes.porMascota.map((d) => (
                      <li
                        key={d.mascotaId}
                        className="flex items-baseline justify-between gap-3 text-sm"
                      >
                        <span className="min-w-0 text-hogar-tinta-suave">{d.nombre}</span>
                        <span className="shrink-0 tabular-nums text-hogar-tinta">
                          {formatearPesos(d.monto)}
                        </span>
                      </li>
                    ))}
                    {gastoMes.sinEtiqueta > 0 ? (
                      <li className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 text-hogar-tinta-suave">Compartido</span>
                        <span className="shrink-0 tabular-nums text-hogar-tinta">
                          {formatearPesos(gastoMes.sinEtiqueta)}
                        </span>
                      </li>
                    ) : null}
                  </ul>
                ) : null}

                {gastoMes && gastoMes.compras.length > 0 ? (
                  <Lista etiqueta="Compras en Mascotas del mes">
                    {gastoMes.compras.map((c) => {
                      const mascotaNombre =
                        c.mascotaId === null
                          ? 'Compartido'
                          : (vista?.mascotas.find((m) => m.id === c.mascotaId)?.nombre ??
                            'Mascota')
                      return (
                        <FilaLista
                          key={c.id}
                          titulo={c.descripcion || 'Compra Mascotas'}
                          meta={`${mascotaNombre} · ${formatearFechaCortaEs(c.fecha)}`}
                          valor={<Monto valor={c.montoTotal} tamano="sm" />}
                        />
                      )
                    })}
                  </Lista>
                ) : (
                  <p className={claseAyudaCampo}>Sin compras en Mascotas este mes.</p>
                )}
              </div>
            </Desplegable>
          </section>

          <Desplegable titulo="Agregar mascota" className="mt-2">
            <form className="flex flex-col gap-3" onSubmit={manejarCrearMascota} noValidate>
              <Campo id="nueva-mascota-nombre" etiqueta="Nombre de la mascota">
                <Entrada
                  type="text"
                  placeholder="Ej. Luna"
                  value={nombreNuevaMascota}
                  onChange={(e) => setNombreNuevaMascota(e.target.value)}
                  disabled={guardandoMascota}
                />
              </Campo>
              <Campo id="nueva-mascota-especie" etiqueta="Especie">
                <Selector
                  value={especieNueva}
                  onChange={(e) => setEspecieNueva(e.target.value as EspecieMascota)}
                  disabled={guardandoMascota}
                  opciones={[
                    { valor: 'perro', etiqueta: 'Perro' },
                    { valor: 'gato', etiqueta: 'Gato' },
                    { valor: 'otro', etiqueta: 'Otro' },
                  ]}
                />
              </Campo>
              {errorMascota ? (
                <Aviso variante="peligro" icono={<Alerta />} role="alert">
                  <p>{errorMascota}</p>
                </Aviso>
              ) : null}
              <Boton type="submit" tamano="sm" cargando={guardandoMascota} anchoCompleto>
                Guardar mascota
              </Boton>
            </form>
          </Desplegable>

          <section aria-labelledby="inventario-heading" className="mt-2 flex flex-col gap-3">
            <EncabezadoSeccion
              id="inventario-heading"
              titulo="Insumos y recurrentes"
              valor={
                <span className="text-xs text-hogar-tinta-suave">
                  Hoy: {formatearFechaCortaEs(vista.hoy)}
                </span>
              }
            />

            {itemsFiltrados.length > 0 ? (
              <ul className="m-0 grid list-none grid-cols-1 items-start gap-2.5 p-0 sm:grid-cols-2">
                {itemsFiltrados.map((estadoItem) => (
                  <TarjetaInsumo
                    key={estadoItem.item.id}
                    estadoItem={estadoItem}
                    mascotas={vista.mascotas}
                    onAjustarNivel={manejarAjustarNivel}
                  />
                ))}
              </ul>
            ) : (
              <Panel>
                <EstadoVacio
                  icono={<Reloj />}
                  titulo="No hay insumos en esta vista"
                  accion={{ etiqueta: 'Agregar insumo', to: '/mascotas/nuevo-insumo' }}
                >
                  Agrega concentrado, arena o antipulgas para controlar su nivel y reposición.
                </EstadoVacio>
              </Panel>
            )}
          </section>
        </>
      )}
    </ShellApp>
  )
}

/**
 * Pet tile inside the brand hero (S10.4): it is the pantry filter, so it is a
 * real toggle button with `aria-pressed`, a species glyph in a light circle and
 * an alert dot when one of that pet's insumos is low.
 */
function TileMascota({
  seleccionado,
  etiqueta,
  icono,
  alerta = false,
  onClick,
}: {
  seleccionado: boolean
  etiqueta: string
  icono: ReactNode
  alerta?: boolean | undefined
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-tile-mascota
      aria-pressed={seleccionado}
      onClick={onClick}
      className={`relative flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-[var(--radius-card)] border px-0 py-2 font-medium transition-colors duration-150 ${
        seleccionado
          ? 'border-white/70 bg-white/20 text-white'
          : 'border-transparent bg-white/8 text-white/80 hover:bg-white/14'
      }`.trim()}
    >
      {alerta ? (
        <span
          data-alerta-mascota
          aria-hidden="true"
          className="absolute top-1.5 right-2 size-2 rounded-full bg-hogar-peligro-claro ring-2 ring-hogar-primario"
        />
      ) : null}
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-white/16 text-white"
      >
        {icono}
      </span>
      <span className="w-full truncate text-center text-xs leading-snug max-[389px]:text-[11px]">
        {etiqueta}
      </span>
    </button>
  )
}

/** Loading state with the hero's geometry on the brand surface (S9.6). */
function EsqueletoMascotas() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando mascotas</span>
      <SuperficieMarca aria-hidden="true" className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <EsqueletoLinea className="w-40" />
          <EsqueletoLinea className="h-2.5 w-16" />
        </div>
        <EsqueletoLinea className="h-8 w-40" />
        <div className="mt-1 flex items-stretch gap-2.5">
          {[0, 1, 2, 3].map((indice) => (
            <div
              key={indice}
              className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-[var(--radius-card)] bg-white/8 px-1 py-2"
            >
              <EsqueletoCirculo className="size-11" />
              <EsqueletoLinea className="h-2.5 w-3/4" />
            </div>
          ))}
        </div>
      </SuperficieMarca>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <EsqueletoTarjeta />
        <EsqueletoTarjeta />
      </div>
    </div>
  )
}
