import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Aviso, AyudaInfo, NavegadorMes } from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearDolares } from '../../domain/dolares'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import {
  Alerta,
  Buscar,
  Cerrar,
  ChevronAbajo,
  ChevronArriba,
  Editar,
  Mas,
  Reloj,
} from '../Iconos'
import { identidadMedio } from '../marcas'
import {
  AvatarMarca,
  Boton,
  BotonEnlace,
  BotonIcono,
  clasesSeparadorFila,
  EncabezadoSeccion,
  Entrada,
  EsqueletoCirculo,
  EsqueletoLinea,
  EstadoVacio,
  FilaInterruptor,
  FilasDato,
  HojaInferior,
  Lista,
  Monto,
  MontoDisplay,
  Panel,
  SuperficieMarca,
} from '../sistema'
import { desplazarPeriodo, nombreMesPeriodoEs } from '../periodos'
import { EditorAbonoInline } from '../obligaciones/EditorAbonoInline'
import { useGastos } from './ContextoGastos'
import { ModalEditarGasto } from './ModalEditarGasto'
import {
  DonaCategorias,
  ListaCategoriasGasto,
  ListaMovimientosGasto,
} from './PiezasGastos'

export function PantallaGastos() {
  const {
    hogar,
    controlador,
    periodo,
    ambito,
    incluirPersonales,
    vista,
    cargando,
    errorCarga,
    cambiarPeriodo,
    alternarIncluirPersonales,
    recargar,
    editarCompra,
    anularCompra,
    editarAbono,
    eliminarAbono,
  } = useGastos()

  const [categoriaActivaId, setCategoriaActivaId] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [movSeleccionadoId, setMovSeleccionadoId] = useState<string | null>(null)
  const [abonoEditandoId, setAbonoEditandoId] = useState<string | null>(null)
  const ventanaAngosta = useVentanaAngosta()

  // Revisits are revalidated by the provider (stale-while-revalidate, S11):
  // the screen never fetches on mount and the view never flashes a skeleton.
  useEffect(() => {
    setCategoriaActivaId(null)
  }, [periodo, ambito])

  const total = vista?.total ?? 0
  const cantidadCompras = vista?.cantidadCompras ?? 0
  const promedioPorCompra = vista?.promedioPorCompra ?? 0
  const categorias = vista?.categorias ?? []
  const movimientos = vista?.movimientos ?? []
  const totalAbonos = vista?.totalAbonosDeuda ?? 0

  const categoriaActiva = useMemo(
    () => categorias.find((c) => c.categoriaId === categoriaActivaId) ?? null,
    [categorias, categoriaActivaId],
  )

  const nombresMiembro = useMemo(
    () => new Map(hogar.miembros.map((m) => [m.id, m.nombre])),
    [hogar.miembros],
  )
  const mediosEditor = useMemo(
    () =>
      (vista?.mediosDisponibles ?? []).map((m) => ({
        id: m.id,
        nombre: m.nombre,
        ownerNombre: m.ownerMiembroId ? (nombresMiembro.get(m.ownerMiembroId) ?? null) : null,
      })),
    [nombresMiembro, vista?.mediosDisponibles],
  )
  const categoriasEditor = useMemo(
    () => (vista?.categoriasDisponibles ?? []).map((c) => ({ id: c.id, nombre: c.nombre })),
    [vista?.categoriasDisponibles],
  )

  const movimientosFiltrados = useMemo(() => {
    const query = busqueda.trim().toLowerCase()
    return movimientos.filter((m) => {
      if (categoriaActivaId && m.categoriaId !== categoriaActivaId) return false
      if (!query) return true
      return (
        m.descripcion.toLowerCase().includes(query) ||
        m.categoriaNombre.toLowerCase().includes(query) ||
        m.medioNombre.toLowerCase().includes(query) ||
        (m.pagadoPorNombre ?? '').toLowerCase().includes(query) ||
        m.registradoPorNombre.toLowerCase().includes(query)
      )
    })
  }, [movimientos, categoriaActivaId, busqueda])

  const comparativa = vista?.comparativaAnterior ?? null
  const movSeleccionado = useMemo(
    () => movimientos.find((m) => m.id === movSeleccionadoId) ?? null,
    [movimientos, movSeleccionadoId],
  )
  const abonoSeleccionado =
    movSeleccionado?.esAbonoDeuda &&
    (movSeleccionado.centavosUsd === null || movSeleccionado.centavosUsd === undefined) &&
    controlador.editarAbono
      ? movSeleccionado
      : null
  const compraSeleccionada =
    movSeleccionado && !abonoSeleccionado ? movSeleccionado : null

  const esqueleto = cargando && !vista
  const sinCompras = !cargando && Boolean(vista) && movimientos.length === 0 && categorias.length === 0
  const filtrando = Boolean(busqueda.trim()) || Boolean(categoriaActivaId)
  const etiquetaAmbito = incluirPersonales ? 'Hogar y mis personales' : 'Gasto del hogar'

  const mesAnterior = nombreMesPeriodoEs(desplazarPeriodo(periodo, -1))
  const textoComparativa = comparativa
    ? comparativa.diferencia === 0
      ? `Igual que ${mesAnterior}`
      : `${comparativa.diferencia > 0 ? 'más' : 'menos'} que ${mesAnterior}`
    : ''
  const resumenCompras = `${cantidadCompras} ${cantidadCompras === 1 ? 'compra' : 'compras'} este mes`

  const alternarCategoria = useCallback((id: string) => {
    setCategoriaActivaId((actual) => (actual === id ? null : id))
  }, [])

  const limpiarFiltros = useCallback(() => {
    setBusqueda('')
    setCategoriaActivaId(null)
  }, [])

  const abrirMovimiento = useCallback((mov: { id: string }) => {
    setMovSeleccionadoId(mov.id)
  }, [])

  return (
    <ShellApp
      titulo="Gastos"
      tituloGrande
      subtituloGrande={vista ? resumenCompras : undefined}
      accionTitulo={
        <NavegadorMes periodo={periodo} onCambiar={cambiarPeriodo} />
      }
      accionDerecha={
        <BotonEnlace to="/compra" variante="secundario" tamano="sm">
          <Mas className="size-4" />
          Compra
        </BotonEnlace>
      }
      mostrarNavegacion
    >
      <FilaInterruptor
        id="toggle-personales-gastos"
        etiqueta="Incluir mis gastos personales"
        informacion={
          <AyudaInfo
            etiqueta="Información sobre tus gastos personales"
            texto="Suma tus gastos personales a los del hogar. Nadie más los ve."
          />
        }
        checked={incluirPersonales}
        disabled={cargando}
        onChange={(valor) => void alternarIncluirPersonales(valor)}
        tamano="sm"
      />

      {vista?.sinConexion ? (
        <Aviso variante="ambar" icono={<Reloj />} role="status">
          <p>Sin conexión. Mostrando la última copia guardada.</p>
        </Aviso>
      ) : null}

      {errorCarga ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorCarga}</p>
          <Boton variante="secundario" tamano="sm" onClick={recargar} className="mt-1">
            Reintentar
          </Boton>
        </Aviso>
      ) : null}

      {!vista ? (
        esqueleto ? (
          <EsqueletoGastos />
        ) : null
      ) : sinCompras ? (
        <Panel className="py-2">
          <EstadoVacio
            icono={<Buscar />}
            titulo={`Sin compras registradas en ${nombreMesPeriodoEs(periodo)} de ${periodo.slice(0, 4)}`}
            accion={{ etiqueta: 'Registrar compra', to: '/compra' }}
          >
            Registra la primera compra del mes para ver el resumen por categoría.
          </EstadoVacio>
        </Panel>
      ) : (
        <>
          <SuperficieMarca as="section" aria-label="Resumen del gasto del mes">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-sm text-white/72">{etiquetaAmbito}</span>
                  <AyudaInfo
                    etiqueta="Información del cálculo de gastos"
                    texto="Se agrupa por fecha de compra y cada compra cuenta una sola vez, incluso si se paga a cuotas."
                  />
                </div>
                <MontoDisplay
                  valor={total}
                  tamano={36}
                  tono="claro"
                  claveVista={`${periodo}|${ambito}`}
                  className="mt-2.5"
                />
                {comparativa ? (
                  <p className="m-0 mt-2.5 flex items-center gap-1.5 text-sm leading-snug text-white/72">
                    {comparativa.diferencia > 0 ? (
                      <ChevronArriba className="size-3.5 shrink-0 text-hogar-acento-claro" />
                    ) : comparativa.diferencia < 0 ? (
                      <ChevronAbajo className="size-3.5 shrink-0 text-hogar-acento-claro" />
                    ) : null}
                    <span className="min-w-0">
                      {comparativa.diferencia !== 0 ? (
                        <>
                          <strong className="font-semibold text-hogar-acento-claro">
                            {comparativa.pctTexto}
                          </strong>{' '}
                        </>
                      ) : null}
                      {textoComparativa}
                    </span>
                  </p>
                ) : null}
              </div>
              <div className="mt-1 shrink-0">
                <DonaCategorias
                  categorias={categorias}
                  categoriaActivaId={categoriaActivaId}
                  onAlternarCategoria={alternarCategoria}
                  compacta={ventanaAngosta}
                />
              </div>
            </div>

            <FilasDato
              variante="columnas"
              className="mt-5 border-t border-white/12 pt-3.5"
              filas={[
                {
                  etiqueta: 'Promedio por compra',
                  valor: <Monto valor={promedioPorCompra} tamano="md" tono="claro" />,
                },
                ...(totalAbonos > 0
                  ? [
                      {
                        etiqueta: 'Abonos a obligaciones',
                        valor: <Monto valor={totalAbonos} tamano="md" tono="claro" />,
                      },
                    ]
                  : []),
              ]}
            />
          </SuperficieMarca>

          {categorias.length > 0 ? (
            <section
              aria-labelledby="gastos-categorias-heading"
              className="mt-4 flex flex-col gap-2.5"
            >
              <EncabezadoSeccion
                id="gastos-categorias-heading"
                titulo="Por categoría"
                valor={
                  categoriaActiva ? undefined : (
                    <span className="text-sm font-medium tabular-nums text-hogar-tinta-suave">
                      {categorias.length}
                    </span>
                  )
                }
                accion={
                  categoriaActiva ? (
                    <Boton
                      variante="fantasma"
                      tamano="sm"
                      onClick={() => setCategoriaActivaId(null)}
                    >
                      Ver todas
                    </Boton>
                  ) : undefined
                }
              />
              <ListaCategoriasGasto
                categorias={categorias}
                categoriaActivaId={categoriaActivaId}
                onAlternarCategoria={alternarCategoria}
              />
            </section>
          ) : null}

          {movimientos.length > 0 ? (
            <section
              aria-labelledby="gastos-movimientos-heading"
              className="mt-2 flex flex-col gap-3"
            >
              <EncabezadoSeccion
                id="gastos-movimientos-heading"
                titulo="Movimientos"
                valor={
                  filtrando ? (
                    <span className="text-sm text-hogar-tinta-suave">
                      {movimientosFiltrados.length} de {movimientos.length}
                    </span>
                  ) : undefined
                }
              />

              <div className="relative">
                <Buscar className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-hogar-tinta-suave" />
                <Entrada
                  id="buscar-gasto"
                  type="search"
                  aria-label="Buscar movimientos"
                  placeholder="Buscar comercio, categoría o medio"
                  value={busqueda}
                  onChange={(evento) => setBusqueda(evento.target.value)}
                  className="pl-10"
                />
              </div>

              {movimientosFiltrados.length > 0 ? (
                <ListaMovimientosGasto
                  movimientos={movimientosFiltrados}
                  onSeleccionar={abrirMovimiento}
                />
              ) : (
                <Panel className="py-2">
                  <EstadoVacio
                    icono={<Buscar />}
                    titulo="Sin resultados"
                    accion={{ etiqueta: 'Limpiar búsqueda', onClick: limpiarFiltros }}
                  >
                    Ninguna compra coincide con la búsqueda o el filtro.
                  </EstadoVacio>
                </Panel>
              )}
            </section>
          ) : null}

          {(vista?.abonosDeuda?.length ?? 0) > 0 ? (
            <section
              aria-labelledby="gastos-abonos-heading"
              className="mt-2 flex flex-col gap-2"
            >
              <EncabezadoSeccion
                id="gastos-abonos-heading"
                titulo="Abonos a obligaciones"
                accion={
                  <BotonEnlace to="/obligaciones" variante="fantasma" tamano="sm">
                    Ver obligaciones
                  </BotonEnlace>
                }
              />
              <p className="m-0 text-sm leading-snug text-hogar-tinta-suave">
                Pagos a tarjetas, créditos y deudas. No se suman al consumo de arriba.
              </p>
              <Lista etiqueta="Abonos a obligaciones">
                {(vista?.abonosDeuda ?? []).map((abono) => {
                  const identidad = identidadMedio(
                    abono.medioNombre,
                    abono.medioTipo === 'efectivo' ? 'efectivo' : 'cuenta',
                    abono.medioMarca,
                  )
                  const esDolares =
                    abono.centavosUsd !== null && abono.centavosUsd !== undefined
                  const editando = abonoEditandoId === abono.id
                  const puedeEditar = !esDolares && Boolean(controlador.editarAbono)
                  return (
                    <div
                      key={abono.id}
                      role="listitem"
                      className={clasesSeparadorFila({ conIcono: true })}
                    >
                      <div className="flex min-h-14 w-full items-center gap-3 px-4 py-3">
                        <AvatarMarca
                          nombre={abono.medioNombre}
                          color={identidad.fondo}
                          logo={<identidad.Logo className="size-5" />}
                          tamano={32}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-base font-medium leading-snug break-words text-hogar-tinta">
                            Abono · {abono.pasivoNombre}
                          </p>
                          <p className="m-0 text-sm leading-snug break-words text-hogar-tinta-suave">
                            {formatearFechaCortaEs(abono.fecha)} · {abono.medioNombre} ·{' '}
                            {abono.pagadoPorNombre ?? abono.registradoPorNombre}
                            {abono.centavosUsd !== null && abono.centavosUsd !== undefined
                              ? ` · ${formatearDolares(abono.centavosUsd)}`
                              : ''}
                            {abono.nota ? ` · ${abono.nota}` : ''}
                          </p>
                        </div>
                        <Monto valor={abono.monto} tamano="lista" tono="acento" />
                        {esDolares ? (
                          <Link
                            to="/obligaciones"
                            className="shrink-0 text-sm font-semibold text-hogar-primario no-underline hover:underline"
                          >
                            Editar en Obligaciones
                          </Link>
                        ) : null}
                        {puedeEditar ? (
                          <BotonIcono
                            etiqueta={
                              editando
                                ? `Cerrar edición de abono de ${abono.pasivoNombre}`
                                : `Editar abono de ${abono.pasivoNombre}`
                            }
                            variante="fantasma"
                            onClick={() => setAbonoEditandoId(editando ? null : abono.id)}
                          >
                            {editando ? <Cerrar /> : <Editar />}
                          </BotonIcono>
                        ) : null}
                      </div>
                      {editando && !esDolares ? (
                        <div className="border-t border-hogar-borde px-4 py-3">
                          <EditorAbonoInline
                            abono={{
                              id: abono.id,
                              monto: abono.monto,
                              fecha: abono.fecha,
                              medioDePagoId: abono.medioDePagoId ?? null,
                              nota: abono.nota,
                              incluirEnGastos: Boolean(abono.incluirEnGastos),
                              categoriaGastoId: abono.categoriaGastoId ?? null,
                            }}
                            medios={mediosEditor}
                            categorias={categoriasEditor}
                            onGuardar={editarAbono}
                            onEliminar={controlador.eliminarAbono ? eliminarAbono : undefined}
                            onCerrar={() => setAbonoEditandoId(null)}
                          />
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </Lista>
            </section>
          ) : null}
        </>
      )}

      <ModalEditarGasto
        movimiento={compraSeleccionada}
        categorias={vista?.categoriasDisponibles ?? []}
        medios={vista?.mediosDisponibles ?? []}
        nombresMiembro={nombresMiembro}
        onCerrar={() => setMovSeleccionadoId(null)}
        onGuardar={editarCompra}
        onAnular={anularCompra}
      />

      <HojaInferior
        abierto={Boolean(abonoSeleccionado)}
        onCerrar={() => setMovSeleccionadoId(null)}
        titulo="Editar abono"
        descripcion={abonoSeleccionado?.descripcion}
      >
        {abonoSeleccionado ? (
          <EditorAbonoInline
            sinMarco
            abono={{
              id: abonoSeleccionado.id,
              monto: abonoSeleccionado.montoTotal,
              fecha: abonoSeleccionado.fecha,
              medioDePagoId: abonoSeleccionado.medioDePagoId,
              nota: abonoSeleccionado.nota ?? null,
              incluirEnGastos: true,
              categoriaGastoId: abonoSeleccionado.categoriaId,
            }}
            medios={mediosEditor}
            categorias={categoriasEditor}
            onGuardar={editarAbono}
            onEliminar={controlador.eliminarAbono ? eliminarAbono : undefined}
            onCerrar={() => setMovSeleccionadoId(null)}
          />
        ) : null}
      </HojaInferior>
    </ShellApp>
  )
}

/** Under 360 the hero stays side by side with a smaller numeral and donut. */
function useVentanaAngosta(): boolean {
  const consulta = '(max-width: 359px)'
  const [angosta, setAngosta] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(consulta).matches,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const sonda = window.matchMedia(consulta)
    const alCambiar = () => setAngosta(sonda.matches)
    alCambiar()
    sonda.addEventListener?.('change', alCambiar)
    return () => sonda.removeEventListener?.('change', alCambiar)
  }, [])

  return angosta
}

function EsqueletoGastos() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando gastos</span>
      <div
        aria-hidden="true"
        className="flex items-start gap-3 rounded-[var(--radius-sheet)] border border-hogar-borde bg-hogar-superficie p-5"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <EsqueletoLinea className="w-24" />
          <EsqueletoLinea className="h-8 w-40" />
          <EsqueletoLinea className="w-48" />
        </div>
        <EsqueletoCirculo className="size-[104px] shrink-0" />
      </div>
      <div
        aria-hidden="true"
        className="overflow-hidden rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie"
      >
        {[0, 1, 2].map((indice) => (
          <div
            key={indice}
            className="flex min-h-14 items-center gap-3 border-b border-hogar-borde px-4 py-3 last:border-b-0"
          >
            <EsqueletoCirculo className="size-8" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <EsqueletoLinea className="w-2/5" />
              <EsqueletoLinea className="h-2.5 w-3/5" />
            </div>
            <EsqueletoLinea className="w-20" />
          </div>
        ))}
      </div>
    </div>
  )
}
