import { useState, type FormEvent } from 'react'
import { ErrorMascotas } from '../../app/controladorMascotas'
import { mascotasDeItem, type ColorMascota, type EspecieMascota } from '../../domain/mascotas'
import { formatearPesos } from '../../domain/pesos'
import {
  Aviso,
  AyudaInfo,
  claseAyudaCampo,
  MontoDisplay,
  NavegadorMes,
  SuperficieMarca,
  TileSeleccion,
} from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import {
  Boton,
  BotonEnlace,
  BotonIcono,
  Campo,
  EncabezadoSeccion,
  Entrada,
  EsqueletoCirculo,
  EsqueletoLinea,
  EsqueletoTarjeta,
  EstadoVacio,
  Desplegable,
  HojaInferior,
  Lista,
  FilaLista,
  Monto,
  Panel,
  Selector,
} from '../sistema'
import { useMascotas } from './ContextoMascotas'
import { SelectorColorMascota, TarjetaInsumo } from './PiezasMascotas'
import { colorMascotaUi } from './coloresMascota'
import {
  Alerta,
  IconoGato,
  IconoGatoMas,
  IconoHogar,
  IconoMascotas,
  IconoPerro,
  Reloj,
} from '../Iconos'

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
  const [colorNueva, setColorNueva] = useState<ColorMascota | null>(null)
  const [hojaMascotaAbierta, setHojaMascotaAbierta] = useState(false)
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

  /** A closed sheet is a cancel: every opening starts from a clean form. */
  function reiniciarFormularioMascota() {
    setNombreNuevaMascota('')
    setEspecieNueva('perro')
    setColorNueva(null)
    setErrorMascota('')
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
        color: colorNueva,
      })
      reiniciarFormularioMascota()
      setHojaMascotaAbierta(false)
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
        <div className="flex items-center gap-2">
          <BotonEnlace to="/mascotas/nuevo-insumo" data-sin-scroll className="min-w-0 flex-1">
            Agregar insumo
          </BotonEnlace>
          <BotonIcono
            etiqueta="Agregar mascota"
            tamano="md"
            variante="secundario"
            onClick={() => {
              reiniciarFormularioMascota()
              setHojaMascotaAbierta(true)
            }}
          >
            <IconoGatoMas className="size-5" />
          </BotonIcono>
        </div>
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
              claveVista={periodo}
              className="mt-2.5"
            />

            <div
              role="group"
              aria-label="Filtrar despensa por mascota"
              className="mt-4 grid grid-cols-4 items-stretch gap-1.5 max-[359px]:grid-cols-2"
            >
              <TileSeleccion
                tono="marca"
                data-tile-mascota=""
                seleccionado={filtroMascota === 'todas'}
                onClick={() => setFiltroMascota('todas')}
                icono={<IconoMascotas className="size-[22px]" />}
              >
                Todas
              </TileSeleccion>
              {mascotasActivas.map((m) => {
                const color = m.color ? colorMascotaUi(m.color) : null
                return (
                  <TileSeleccion
                    key={m.id}
                    tono="marca"
                    data-tile-mascota=""
                    seleccionado={filtroMascota === m.id}
                    insignia={petEnAlerta(m.id) ? ALERTA : null}
                    onClick={() => setFiltroMascota(m.id)}
                    icono={
                      color ? (
                        <span
                          data-color-mascota={m.color}
                          className="grid size-11 place-items-center rounded-full border border-white/60"
                          style={{ backgroundColor: color.hex, color: color.tinta }}
                        >
                          <IconoEspecie especie={m.especie} />
                        </span>
                      ) : (
                        <IconoEspecie especie={m.especie} />
                      )
                    }
                  >
                    {m.nombre}
                  </TileSeleccion>
                )
              })}
              <TileSeleccion
                tono="marca"
                data-tile-mascota=""
                seleccionado={filtroMascota === 'compartido'}
                insignia={petEnAlerta(null) ? ALERTA : null}
                onClick={() => setFiltroMascota('compartido')}
                icono={<IconoHogar className="size-[22px]" />}
              >
                Compartido
              </TileSeleccion>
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

      <HojaInferior
        abierto={hojaMascotaAbierta}
        onCerrar={() => setHojaMascotaAbierta(false)}
        titulo="Agregar mascota"
      >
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
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold text-hogar-tinta">Color</legend>
            <p className={`${claseAyudaCampo} leading-snug`}>
              Opcional. Toca de nuevo el color elegido para quitarlo.
            </p>
            <SelectorColorMascota
              valor={colorNueva}
              onCambiar={setColorNueva}
              disabled={guardandoMascota}
            />
          </fieldset>
          {errorMascota ? (
            <Aviso variante="peligro" icono={<Alerta />} role="alert">
              <p>{errorMascota}</p>
            </Aviso>
          ) : null}
          <Boton type="submit" cargando={guardandoMascota} anchoCompleto>
            Guardar mascota
          </Boton>
        </form>
      </HojaInferior>
    </ShellApp>
  )
}

/** Loading state with the hero's geometry on the brand surface (S9.6). */
/** Species glyph for a pet tile; "otro" keeps the paw. */
function IconoEspecie({ especie }: { especie: EspecieMascota }) {
  const Icono = especie === 'perro' ? IconoPerro : especie === 'gato' ? IconoGato : IconoMascotas
  return (
    <span data-especie={especie} className="contents">
      <Icono className="size-[22px]" />
    </span>
  )
}

/** Alert dot for a pet tile whose insumo is low (decorative; the hero states "N alertas"). */
const ALERTA = (
  <span data-alerta-mascota aria-hidden="true" className="block size-2 rounded-full bg-hogar-peligro-claro ring-2 ring-hogar-primario" />
)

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
