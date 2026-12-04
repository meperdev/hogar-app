import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ItemAgenda, ItemPasivoSaldo, MovimientoDivisaItem } from '../../app/obligaciones'
import { CERO_USD, esCero, formatearDolares, type CentavosUsd } from '../../domain/dolares'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import {
  Aviso,
  AyudaInfo,
  BarraSegmentada,
  ControlSegmentado,
  FilaInterruptor,
  FilasDato,
  MontoDisplay,
  NavegadorMes,
  SuperficieMarca,
} from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { notificarCatalogoActualizado, notificarComprasActualizadas } from '../eventosDatos'
import { useObligaciones } from './ContextoObligaciones'
import { EditorAbonoInline } from './EditorAbonoInline'
import { HojaActualizarSaldo } from './HojaActualizarSaldo'
import {
  TarjetaItemAgenda,
  etiquetaAmbitoTitular,
  etiquetaTipoPasivo,
  montoPagadoItem,
  montoPendienteItem,
} from './PiezasObligaciones'
import { nombreMesPeriodoEs } from '../periodos'
import { Alerta, Check, Cerrar, Editar, Mas, Papelera, Tarjeta } from '../Iconos'
import {
  Boton,
  BotonEnlace,
  BotonIcono,
  Desplegable,
  EncabezadoSeccion,
  EsqueletoCirculo,
  EsqueletoLinea,
  EstadoVacio,
  MenuAcciones,
  Monto,
  MontoUsd,
  Panel,
  useConfirmacion,
} from '../sistema'
const claveItem = (item: ItemAgenda) => {
  if (item.tipo === 'cuota') return `c-${item.cuotaId}`
  if (item.tipo === 'obligacion') return `o-${item.obligacionId}`
  if (item.tipo === 'tarjeta') return `t-${item.pasivoId}-${item.periodo}`
  return `a-${item.pagoId}`
}
const DURACION_COLAPSO_MS = 220

/** El hero alterna entre el flujo del mes y el saldo abierto a hoy. */
type VistaHero = 'mes' | 'deuda'

/** Las dos vistas comparten celda: la superficie toma el alto de la mayor y no salta al cambiar. */
/**
 * Both views share one grid cell so the brand surface is painted once. The
 * hidden view collapses to zero height, so the card fits the active view
 * instead of keeping the height of the taller one (empty space under "Deuda abierta").
 */
function claseVistaHero(activa: boolean): string {
  return `col-start-1 row-start-1 min-w-0 transition-[opacity,visibility] duration-[var(--dur-fast)] ease-[var(--ease-out)] ${
    activa ? 'visible opacity-100' : 'invisible h-0 overflow-hidden opacity-0'
  }`
}

export function PantallaObligaciones() {
  const navigate = useNavigate()
  const {
    hogar, controlador, periodo, agenda, medios, incluirPersonales, cargando, errorCarga,
    cambiarPeriodo, alternarIncluirPersonales, recargar, mostrarToast, editarPago, eliminarPago,
  } = useObligaciones()

  const [eliminandoId, setEliminandoId] = useState<string | null>(null)
  const [colapsandoId, setColapsandoId] = useState<string | null>(null)
  const [abonoEditandoId, setAbonoEditandoId] = useState<string | null>(null)
  const [vista, setVista] = useState<VistaHero>('mes')
  const [hojaSaldo, setHojaSaldo] = useState<{ pasivo: ItemPasivoSaldo; abierto: boolean } | null>(null)
  const [abonoDolaresEditandoId, setAbonoDolaresEditandoId] = useState<string | null>(null)
  const { confirmar, dialogo } = useConfirmacion()

  const teniaAgendaAlMontarRef = useRef(agenda !== null)

  useEffect(() => {
    if (teniaAgendaAlMontarRef.current) {
      recargar()
    }
  }, [recargar])
  const nombresMiembro = new Map(hogar.miembros.map((m) => [m.id, m.nombre]))
  const mediosEditor = medios.map((m) => ({
    id: m.id,
    nombre: m.nombre,
    ownerNombre: m.duenoMiembroId ? (nombresMiembro.get(m.duenoMiembroId) ?? null) : null,
  }))
  const categoriasEditor = agenda?.categorias ?? []

  const hoy = hoyCivil(new Date())
  const vencidas = agenda?.vencidas ?? []
  const pendientes = agenda?.pendientes ?? []
  const pagadas = agenda?.pagadas ?? []
  const pasivos = agenda?.pasivos ?? []
  const resumen = agenda?.resumen ?? { periodo, consumoReal: 0, capitalPagado: 0, capitalPendiente: 0, costoFinanciero: 0 }

  const totalPendientes = pendientes.reduce((acc, it) => acc + montoPendienteItem(it), 0)
  const totalVencidas = vencidas.reduce((acc, it) => acc + montoPendienteItem(it), 0)
  // D1/C11: "Pagado" es el dinero pagado en el mes, no la suma de los ítems pagados.
  const totalPagadas =
    agenda?.totalPagadoMes ?? pagadas.reduce((acc, it) => acc + montoPagadoItem(it), 0)
  const totalSaldoPasivos = pasivos.reduce((acc, p) => acc + p.saldoPendiente, 0)
  const totalPorPagar = totalPendientes + totalVencidas

  // D1: con ítems abiertos sin monto no se pinta una pista llena como si todo estuviera pagado.
  const abiertos = [...vencidas, ...pendientes]
  const abiertosSinValor = abiertos.filter((it) => montoPendienteItem(it) === 0).length
  const todoAbiertoSinValor = abiertos.length > 0 && abiertosSinValor === abiertos.length
  const vencidasTodoSinValor =
    vencidas.length > 0 && vencidas.every((it) => montoPendienteItem(it) === 0)
  const pendientesTodoSinValor =
    pendientes.length > 0 && pendientes.every((it) => montoPendienteItem(it) === 0)
  const vencidasSinValor = vencidas.filter((it) => montoPendienteItem(it) === 0).length
  const pendientesSinValor = pendientes.filter((it) => montoPendienteItem(it) === 0).length
  const leyendaPendienteSinValor =
    pendientes.length > 0 && pendientesSinValor === pendientes.length
  const leyendaVencidoSinValor = vencidas.length > 0 && vencidasSinValor === vencidas.length
  // D5: el mes ya muestra las tarjetas con ítem propio; la lista de deudas no las repite.
  const pasivosConItemMes = new Set(
    [...vencidas, ...pendientes, ...pagadas]
      .filter((it): it is Extract<ItemAgenda, { tipo: 'tarjeta' }> => it.tipo === 'tarjeta')
      .map((it) => it.pasivoId),
  )
  const pasivosVisibles = vista === 'deuda' ? pasivos : pasivos.filter((p) => !pasivosConItemMes.has(p.pasivoId))
  const totalSaldoVisibles = pasivosVisibles.reduce((acc, p) => acc + p.saldoPendiente, 0)

  // Saldo (stock) aparte del flujo del mes: nunca entra en "Por pagar" ni en su pista.
  const enDeuda = vista === 'deuda'
  const fueraCalendarioDe = (p: ItemPasivoSaldo) =>
    Math.min(p.saldoPendiente, p.saldoFueraCalendario ?? (p.tieneSinCalendario ? p.saldoPendiente : 0))
  const totalFueraCalendario = pasivos.reduce((acc, p) => acc + fueraCalendarioDe(p), 0)
  const totalEnCuotas = totalSaldoPasivos - totalFueraCalendario
  const deudasAbiertas = pasivos.filter((p) => p.saldoPendiente > 0).length
  const deudasFueraCalendario = pasivos.filter((p) => fueraCalendarioDe(p) > 0).length
  const resumenDeuda =
    deudasAbiertas === 0
      ? 'Sin deudas abiertas'
      : [
          `${deudasAbiertas} ${deudasAbiertas === 1 ? 'deuda abierta' : 'deudas abiertas'}`,
          deudasFueraCalendario > 0 ? `${deudasFueraCalendario} sin cuotas` : '',
        ].filter(Boolean).join(' · ')

  const mesTexto = nombreMesPeriodoEs(periodo)
  const mesTitulo = mesTexto.charAt(0).toUpperCase() + mesTexto.slice(1)
  const lineasAbiertas = [
    pendientes.length > 0
      ? `${pendientes.length} ${pendientes.length === 1 ? 'pendiente' : 'pendientes'}`
      : '',
    vencidas.length > 0
      ? `${vencidas.length} ${vencidas.length === 1 ? 'vencida' : 'vencidas'}`
      : '',
  ].filter(Boolean)
  const resumenAbierto =
    abiertos.length === 0
      ? 'Sin pagos abiertos'
      : abiertosSinValor > 0
        ? `${abiertos.length} por pagar · ${abiertosSinValor} sin valor`
        : lineasAbiertas.join(' · ')
  const subtituloMes = hogar.nombre
  const esqueleto = cargando && !agenda
  const hayVencidas = vencidas.length > 0

  async function eliminarPasivo(pasivo: { pasivoId: string; nombre: string }) {
    if (eliminandoId) return
    setEliminandoId(pasivo.pasivoId)
    try {
      const res = await controlador.eliminarPasivo(pasivo.pasivoId)
      mostrarToast(res.resumen)
      notificarCatalogoActualizado()
      recargar()
    } catch (causa) {
      setColapsandoId(null)
      mostrarToast(
        causa instanceof Error && causa.message
          ? causa.message
          : 'No pudimos eliminar la obligación.',
      )
    } finally {
      setEliminandoId(null)
    }
  }

  async function pedirEliminarPasivo(pasivo: { pasivoId: string; nombre: string }) {
    if (eliminandoId) return
    const confirmado = await confirmar({
      titulo: `¿Eliminar «${pasivo.nombre}»?`,
      mensaje: 'Sus cuotas y abonos registrados se eliminan. No se puede deshacer.',
      confirmar: 'Eliminar',
    })
    if (!confirmado) return
    setColapsandoId(pasivo.pasivoId)
    window.setTimeout(() => {
      void eliminarPasivo(pasivo)
    }, DURACION_COLAPSO_MS)
  }

  function accionesDePasivo(p: ItemPasivoSaldo) {
    return {
      onEditar: () => navigate(`/obligaciones/editar/${encodeURIComponent(p.pasivoId)}`),
      onActualizarSaldo: () => setHojaSaldo({ pasivo: p, abierto: true }),
      onEliminar: () => void pedirEliminarPasivo(p),
      eliminando: eliminandoId === p.pasivoId,
    }
  }

  function accionesDeTarjetaMes(pasivoId: string) {
    const p = pasivos.find((pasivo) => pasivo.pasivoId === pasivoId)
    return p ? accionesDePasivo(p) : undefined
  }

  async function guardarSaldo(nuevo: number) {
    if (!hojaSaldo || !controlador.actualizarSaldo) return
    await controlador.actualizarSaldo({ pasivoId: hojaSaldo.pasivo.pasivoId, saldoNuevo: nuevo })
    notificarCatalogoActualizado()
    recargar()
    mostrarToast('Saldo actualizado')
    setHojaSaldo((actual) => (actual ? { ...actual, abierto: false } : actual))
  }

  async function guardarSaldoDolares(nuevo: CentavosUsd) {
    if (!hojaSaldo || !controlador.actualizarSaldoDolares) return
    await controlador.actualizarSaldoDolares({ pasivoId: hojaSaldo.pasivo.pasivoId, saldoNuevo: nuevo })
    notificarCatalogoActualizado()
    recargar()
    mostrarToast('Saldo actualizado')
    setHojaSaldo((actual) => (actual ? { ...actual, abierto: false } : actual))
  }

  async function guardarPagoDolares(entrada: Parameters<NonNullable<typeof controlador.editarPagoDolares>>[0]) {
    if (!controlador.editarPagoDolares) throw new Error('La edición de abonos no está disponible.')
    await controlador.editarPagoDolares(entrada)
    mostrarToast('Abono actualizado')
    notificarComprasActualizadas()
    recargar()
  }

  async function eliminarPagoDolares(pagoDivisaId: string) {
    if (!controlador.eliminarPagoDolares) throw new Error('La eliminación de abonos no está disponible.')
    await controlador.eliminarPagoDolares(pagoDivisaId)
    mostrarToast('Abono eliminado')
    notificarComprasActualizadas()
    recargar()
  }

  function filaAbonoDolares(
    movimiento: MovimientoDivisaItem,
  ) {
    const editando = abonoDolaresEditandoId === movimiento.id
    const puedeEditar = Boolean(controlador.editarPagoDolares)
    const valorCop = movimiento.montoCop ?? 0
    return (
      <li
        key={movimiento.id}
        className="flex flex-col gap-2 border-b border-hogar-borde py-2 first:pt-0 last:border-b-0 last:pb-0"
      >
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="m-0 min-w-0 text-sm leading-snug break-words text-hogar-tinta">
              <span className="font-medium">{formatearDolares(movimiento.centavos)}</span>
            </p>
            <p className="m-0 min-w-0 text-xs leading-snug break-words text-hogar-tinta-suave">
              {`Abono en dólares · ${formatearDolares(movimiento.centavos)} · ${formatearFechaCortaEs(movimiento.fecha)} · ${movimiento.registradoPor}`}
            </p>
            {movimiento.nota ? (
              <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                {movimiento.nota}
              </p>
            ) : null}
          </div>
          <Monto valor={valorCop} tamano="sm" className="shrink-0" />
          {puedeEditar ? (
            <BotonIcono
              etiqueta={
                editando
                  ? `Cerrar edición de abono en dólares de ${formatearDolares(movimiento.centavos)}`
                  : `Editar abono en dólares de ${formatearDolares(movimiento.centavos)}`
              }
              variante="fantasma"
              onClick={() => setAbonoDolaresEditandoId(editando ? null : movimiento.id)}
            >
              {editando ? <Cerrar /> : <Editar />}
            </BotonIcono>
          ) : null}
        </div>
        {editando ? (
          <EditorAbonoInline
            abono={{
              id: movimiento.id,
              monto: valorCop,
              fecha: movimiento.fecha,
              medioDePagoId: movimiento.medioDePagoId,
              nota: movimiento.nota,
              incluirEnGastos: movimiento.incluirEnGastos,
              categoriaGastoId: movimiento.categoriaGastoId,
            }}
            dolares={{
              centavos: movimiento.centavos,
              montoCop: valorCop,
              seq: movimiento.seq,
              periodoCubierto: movimiento.periodoCubierto ?? null,
            }}
            medios={mediosEditor}
            categorias={categoriasEditor}
            onGuardar={async () => {}}
            onGuardarDolares={guardarPagoDolares}
            onEliminarDolares={controlador.eliminarPagoDolares ? eliminarPagoDolares : undefined}
            onCerrar={() => setAbonoDolaresEditandoId(null)}
          />
        ) : null}
      </li>
    )
  }

  return (
    <ShellApp
      titulo="Obligaciones"
      tituloGrande
      subtituloGrande={subtituloMes}
      accionTitulo={enDeuda ? undefined : <NavegadorMes periodo={periodo} onCambiar={cambiarPeriodo} />}
      mostrarNavegacion
      etiquetaBarraAccion="Crear nueva obligación"
      barraAccion={
        <BotonEnlace to="/obligaciones/nuevo-pasivo" anchoCompleto data-sin-scroll>
          <Mas className="size-4" />
          Nueva obligación
        </BotonEnlace>
      }
    >
      <FilaInterruptor
        id="toggle-incluir-personales"
        etiqueta="Incluir mis gastos personales"
        informacion={
          <AyudaInfo
            etiqueta="Información sobre gastos personales en obligaciones"
            texto="Incluye tus pasivos y compras personales sin mezclarlos con el hogar."
          />
        }
        checked={incluirPersonales}
        onChange={(v) => void alternarIncluirPersonales(v)}
        tamano="sm"
      />

      {errorCarga ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorCarga}</p>
          <Boton variante="secundario" tamano="sm" onClick={recargar} className="mt-1">
            Reintentar
          </Boton>
        </Aviso>
      ) : null}

      {!agenda ? (
        esqueleto ? (
          <EsqueletoObligaciones />
        ) : null
      ) : (
        <>
          {/* El control y la superficie son una pieza: 12 px entre ellos, no el ritmo de 24 px de la pantalla. */}
          <div className="flex min-w-0 flex-col gap-3">
            <ControlSegmentado<VistaHero>
              etiqueta="Vista del resumen"
              valor={vista}
              onCambiar={setVista}
              opciones={[
                { valor: 'mes', etiqueta: mesTitulo },
                { valor: 'deuda', etiqueta: 'Deuda abierta' },
              ]}
            />
            <SuperficieMarca
              as="section"
              aria-label={
                enDeuda ? 'Deuda abierta' : todoAbiertoSinValor ? 'Pagado del mes' : 'Por pagar del mes'
              }
              className="grid"
            >
              <div
                data-vista-mes
                className={claseVistaHero(!enDeuda)}
                inert={enDeuda}
                aria-hidden={enDeuda || undefined}
              >
                <p className="m-0 text-sm text-white/72">
                  {todoAbiertoSinValor ? `Pagado en ${mesTexto}` : `Por pagar en ${mesTexto}`}
                </p>
                <MontoDisplay
                  valor={todoAbiertoSinValor ? totalPagadas : totalPorPagar}
                  tamano={36}
                  tono="claro"
                  claveVista={`${periodo}|${incluirPersonales}`}
                  className="mt-2.5"
                />
                <p className="m-0 mt-2.5 text-sm text-white/72">
                  {todoAbiertoSinValor ? `${abiertos.length} por pagar` : resumenAbierto}
                </p>

                {todoAbiertoSinValor ? null : (
                  <>
                    <BarraSegmentada
                      className="mt-4"
                      alto={8}
                      separacion={3}
                      etiqueta={`Pagado ${formatearPesos(totalPagadas)}, pendiente ${formatearPesos(totalPendientes)}, vencido ${formatearPesos(totalVencidas)}`}
                      segmentos={[
                        { id: 'pagado', valor: totalPagadas, color: 'rgb(255 255 255 / 0.92)' },
                        { id: 'pendiente', valor: totalPendientes, color: 'rgb(255 255 255 / 0.4)' },
                        { id: 'vencido', valor: totalVencidas, color: 'var(--color-hogar-peligro-claro)' },
                      ]}
                    />

                    <div data-leyenda-obligaciones className="mt-2.5 grid grid-cols-3 gap-2">
                      {[
                        {
                          id: 'pagado',
                          etiqueta: 'Pagado',
                          monto: totalPagadas,
                          color: 'rgb(255 255 255 / 0.92)',
                          sinValor: 0,
                        },
                        {
                          id: 'pendiente',
                          etiqueta: 'Pendiente',
                          monto: totalPendientes,
                          color: 'rgb(255 255 255 / 0.4)',
                          sinValor: leyendaPendienteSinValor ? pendientesSinValor : 0,
                        },
                        {
                          id: 'vencido',
                          etiqueta: 'Vencido',
                          monto: totalVencidas,
                          color: 'var(--color-hogar-peligro-claro)',
                          sinValor: leyendaVencidoSinValor ? vencidasSinValor : 0,
                        },
                      ].map((grupo) => (
                        <div key={grupo.id} className="min-w-0">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs leading-snug text-white/66">
                            <span
                              data-punto-estado
                              aria-hidden="true"
                              style={{ backgroundColor: grupo.color }}
                              className="size-2 shrink-0 rounded-full"
                            />
                            <span className="truncate">{grupo.etiqueta}</span>
                          </span>
                          <span
                            data-leyenda-valor
                            className="mt-1 block text-base leading-none max-[359px]:text-sm"
                          >
                            {grupo.sinValor > 0 ? (
                              <span className="font-semibold text-white tabular-nums">
                                {`${grupo.sinValor} sin valor`}
                              </span>
                            ) : (
                              <>
                                <span data-leyenda-monto-lista className="max-[359px]:hidden">
                                  <Monto valor={grupo.monto} tamano="lista" tono="claro" />
                                </span>
                                <span data-leyenda-monto-sm className="hidden max-[359px]:inline">
                                  <Monto valor={grupo.monto} tamano="sm" tono="claro" />
                                </span>
                              </>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <div data-pie-obligaciones>
                  <FilasDato
                    variante="columnas"
                    className="mt-5 border-t border-white/12 pt-3.5"
                    filas={[
                      {
                        etiqueta: 'Consumo real',
                        valor: <Monto valor={resumen.consumoReal} tamano="md" tono="claro" />,
                      },
                      {
                        etiqueta: 'Capital',
                        valor: <Monto valor={resumen.capitalPagado} tamano="md" tono="claro" />,
                      },
                      {
                        etiqueta: 'Costo financiero',
                        valor: <Monto valor={resumen.costoFinanciero} tamano="md" tono="claro" />,
                      },
                    ]}
                  />
                </div>
              </div>

              <div
                data-vista-deuda
                className={`${claseVistaHero(enDeuda)} flex flex-col`}
                inert={!enDeuda}
                aria-hidden={!enDeuda || undefined}
              >
                <p className="m-0 text-sm text-white/72">Deuda abierta</p>
                <MontoDisplay
                  valor={totalSaldoPasivos}
                  tamano={36}
                  tono="claro"
                  claveVista={`deuda|${incluirPersonales}`}
                  className="mt-2.5"
                />
                {agenda?.totalDeudaDolares && !esCero(agenda.totalDeudaDolares) ? (
                  <p className="m-0 mt-1.5 text-sm text-white/72">
                    {`y ${formatearDolares(agenda.totalDeudaDolares)} en dólares`}
                  </p>
                ) : null}
                <p className="m-0 mt-2.5 text-sm text-white/72">{resumenDeuda}</p>

                <BarraSegmentada
                  className="mt-4"
                  alto={8}
                  separacion={3}
                  etiqueta={`Con cuotas ${formatearPesos(totalEnCuotas)}, sin cuotas ${formatearPesos(totalFueraCalendario)}`}
                  segmentos={[
                    { id: 'en-cuotas', valor: totalEnCuotas, color: 'rgb(255 255 255 / 0.92)' },
                    { id: 'fuera-calendario', valor: totalFueraCalendario, color: 'rgb(255 255 255 / 0.4)' },
                  ]}
                />

                <div data-leyenda-deuda className="mt-2.5 grid grid-cols-2 gap-2">
                  {[
                    { id: 'en-cuotas', etiqueta: 'Con cuotas', monto: totalEnCuotas, color: 'rgb(255 255 255 / 0.92)' },
                    { id: 'fuera-calendario', etiqueta: 'Sin cuotas', monto: totalFueraCalendario, color: 'rgb(255 255 255 / 0.4)' },
                  ].map((grupo) => (
                    <div key={grupo.id} className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5 text-xs leading-snug text-white/66">
                        <span
                          data-punto-estado
                          aria-hidden="true"
                          style={{ backgroundColor: grupo.color }}
                          className="size-2 shrink-0 rounded-full"
                        />
                        <span className="truncate">{grupo.etiqueta}</span>
                      </span>
                      <Monto valor={grupo.monto} tamano="lista" tono="claro" className="mt-1 block" />
                    </div>
                  ))}
                </div>
              </div>
            </SuperficieMarca>
          </div>

          {!enDeuda && hayVencidas ? (
            <section
              aria-labelledby="vencidas-heading"
              className="mt-4 flex flex-col gap-2"
            >
              <EncabezadoSeccion
                id="vencidas-heading"
                titulo="Vencidas"
                valor={
                  vencidasTodoSinValor ? undefined : (
                    <Monto valor={totalVencidas} tamano="sm" tono="negativo" />
                  )
                }
              />
              <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                {vencidas.map((item) => (
                  <TarjetaItemAgenda
                    key={claveItem(item)}
                    item={item}
                    hoy={hoy}
                    acciones={item.tipo === 'tarjeta' ? accionesDeTarjetaMes(item.pasivoId) : undefined}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          {!enDeuda && (pendientes.length > 0 || (vencidas.length === 0 && pasivos.every((p) => p.saldoPendiente === 0) && !cargando)) ? (
            <section
              aria-labelledby="pendientes-heading"
              className={`${hayVencidas ? 'mt-2' : 'mt-4'} flex flex-col gap-2`}
            >
              <EncabezadoSeccion
                id="pendientes-heading"
                titulo="Pendientes este mes"
                valor={
                  pendientesTodoSinValor ? undefined : <Monto valor={totalPendientes} tamano="sm" />
                }
              />
              {pendientes.length > 0 ? (
                <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                  {pendientes.map((item) => (
                    <TarjetaItemAgenda
                      key={claveItem(item)}
                      item={item}
                      hoy={hoy}
                      acciones={item.tipo === 'tarjeta' ? accionesDeTarjetaMes(item.pasivoId) : undefined}
                    />
                  ))}
                </ul>
              ) : (
                <Panel className="py-2">
                  <EstadoVacio
                    icono={<Check />}
                    titulo={`Sin pagos pendientes en ${mesTexto}`}
                  />
                </Panel>
              )}
            </section>
          ) : null}

          {enDeuda && pasivos.length === 0 ? (
            <Panel className="mt-4 py-2">
              <EstadoVacio icono={<Check />} titulo="Sin deudas, tarjetas ni créditos" />
            </Panel>
          ) : null}

          {pasivosVisibles.length > 0 ? (
            <section
              aria-labelledby="pasivos-activos-heading"
              className={`${enDeuda ? 'mt-4' : 'mt-2'} flex flex-col gap-2`}
            >
              <EncabezadoSeccion
                id="pasivos-activos-heading"
                titulo="Deudas, tarjetas y créditos"
                valor={
                  totalSaldoVisibles > 0 ? (
                    <Monto valor={totalSaldoVisibles} tamano="sm" />
                  ) : (
                    <span className="text-sm text-hogar-tinta-suave">Al día</span>
                  )
                }
              />
              <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                {pasivosVisibles.map((p) => {
                  const colapsando = colapsandoId === p.pasivoId
                  const esPagoLibre = p.tipo === 'tarjeta' && (p.pagoLibreDesde ?? null) !== null
                  const mostrarBotonAbono = esPagoLibre
                    ? true
                    : p.saldoPendiente > 0 && (p.cuotasAbiertasMes ?? 0) === 0
                  return (
                    <li
                      key={p.pasivoId}
                      className={`grid min-w-0 overflow-hidden transition-[grid-template-rows,opacity] duration-[var(--dur-base)] ease-[var(--ease-out)] ${
                        colapsando ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
                      }`}
                    >
                      <div className="min-h-0">
                        <Panel className="flex h-full flex-col gap-2.5">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <h3 className="m-0 min-w-0 text-base font-medium leading-snug break-words text-hogar-tinta">
                            {p.nombre}
                          </h3>
                          <MenuAcciones
                            etiqueta={`Acciones de ${p.nombre}`}
                            className="-my-2.5 -mr-2"
                            items={[
                              {
                                etiqueta: 'Editar',
                                ariaLabel: `Editar ${p.nombre}`,
                                icono: <Editar />,
                                onSelect: () =>
                                  navigate(`/obligaciones/editar/${encodeURIComponent(p.pasivoId)}`),
                              },
                              {
                                etiqueta: 'Actualizar saldo',
                                ariaLabel: `Actualizar saldo de ${p.nombre}`,
                                icono: <Tarjeta />,
                                onSelect: () => setHojaSaldo({ pasivo: p, abierto: true }),
                              },
                              {
                                etiqueta: 'Eliminar',
                                ariaLabel: `Eliminar ${p.nombre}`,
                                icono: <Papelera />,
                                peligro: true,
                                deshabilitado: eliminandoId === p.pasivoId,
                                onSelect: () => void pedirEliminarPasivo(p),
                              },
                            ]}
                          />
                        </div>

                        <div className="flex flex-col gap-0.5">
                          <Monto valor={p.saldoPendiente} tamano="lg" />
                          {p.dolares ? (
                            <p className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-xs leading-snug text-hogar-tinta-suave">
                              <MontoUsd valor={p.dolares.saldoCentavos} tamano="md" />
                              <span>Deuda en dólares</span>
                            </p>
                          ) : null}
                          <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                            {etiquetaTipoPasivo(p.tipo)} · {etiquetaAmbitoTitular(p.ambito, p.titular)}
                            {esPagoLibre
                              ? ' · Pago libre'
                              : p.tieneSinCalendario && p.saldoPendiente > 0
                                ? ' · Abonos libres'
                                : ''}
                          </p>
                        </div>

                        {(p.abonos?.length ?? 0) > 0 ? (
                          <Desplegable
                            plano
                            titulo={`Abonos registrados (${p.abonos!.length})`}
                          >
                            <ul className="m-0 flex list-none flex-col p-0">
                              {p.abonos!.map((abono) => {
                                const editando = abonoEditandoId === abono.id
                                const puedeEditarAbono =
                                  abono.tipo === 'abono' && Boolean(controlador.editarPago)
                                return (
                                  <li
                                    key={abono.id}
                                    className="flex flex-col gap-2 border-b border-hogar-borde py-2 first:pt-0 last:border-b-0 last:pb-0"
                                  >
                                    <div className="flex min-w-0 items-start justify-between gap-3">
                                      <div className="min-w-0 flex-1">
                                        <p className="m-0 min-w-0 text-sm leading-snug break-words text-hogar-tinta">
                                          <span className="font-medium">
                                            {formatearFechaCortaEs(abono.fecha)}
                                          </span>
                                          <span className="text-hogar-tinta-suave">
                                            {' · '}
                                            {abono.registradoPor} · {abono.medioNombre}
                                          </span>
                                        </p>
                                        {abono.nota ? (
                                          <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                                            {abono.nota}
                                          </p>
                                        ) : null}
                                      </div>
                                      <Monto valor={abono.monto} tamano="sm" className="shrink-0" />
                                      {puedeEditarAbono ? (
                                        <BotonIcono
                                          etiqueta={
                                            editando
                                              ? `Cerrar edición de abono de ${formatearPesos(abono.monto)}`
                                              : `Editar abono de ${formatearPesos(abono.monto)}`
                                          }
                                          variante="fantasma"
                                          onClick={() =>
                                            setAbonoEditandoId(editando ? null : abono.id)
                                          }
                                        >
                                          {editando ? <Cerrar /> : <Editar />}
                                        </BotonIcono>
                                      ) : null}
                                    </div>
                                    {abono.tipo === 'saldo_a_favor' ? (
                                      <span className="text-xs font-medium text-hogar-tinta-suave">
                                        Saldo a favor
                                      </span>
                                    ) : null}
                                    {abono.incluirEnGastos ? (
                                      <span className="text-xs font-medium text-hogar-primario">
                                        En gastos
                                        {abono.categoriaGastoNombre
                                          ? ` · ${abono.categoriaGastoNombre}`
                                          : ''}
                                      </span>
                                    ) : null}
                                    {editando ? (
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
                                        onGuardar={editarPago}
                                        onEliminar={controlador.eliminarPago ? eliminarPago : undefined}
                                        onCerrar={() => setAbonoEditandoId(null)}
                                      />
                                    ) : null}
                                  </li>
                                )
                              })}
                            </ul>
                          </Desplegable>
                        ) : null}

                        {p.dolares && p.dolares.movimientos.some((m) => m.tipo === 'pago') ? (
                          <Desplegable
                            plano
                            titulo={`Abonos en dólares (${p.dolares.movimientos.filter((m) => m.tipo === 'pago').length})`}
                          >
                            <ul className="m-0 flex list-none flex-col p-0">
                              {p.dolares.movimientos
                                .filter((m) => m.tipo === 'pago')
                                .map((movimiento) => filaAbonoDolares(movimiento))}
                            </ul>
                          </Desplegable>
                        ) : null}

                        {mostrarBotonAbono ? (
                          <BotonEnlace
                            to={`/obligaciones/pagar/pasivo/${encodeURIComponent(p.pasivoId)}`}
                            variante="secundario"
                            anchoCompleto
                            className="mt-auto"
                          >
                            {esPagoLibre ? 'Registrar pago' : 'Registrar abono'}
                          </BotonEnlace>
                        ) : null}
                        </Panel>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}

          {!enDeuda ? (
            <section aria-labelledby="pagadas-heading" className="mt-2 flex flex-col gap-2">
              <EncabezadoSeccion
                id="pagadas-heading"
                titulo={`Pagadas en ${mesTexto}`}
                valor={pagadas.length > 0 ? <Monto valor={totalPagadas} tamano="sm" /> : undefined}
              />
              {pagadas.length > 0 ? (
                <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                  {pagadas.map((item) => (
                    <TarjetaItemAgenda
                      key={claveItem(item)}
                      item={item}
                      hoy={hoy}
                      acciones={item.tipo === 'tarjeta' ? accionesDeTarjetaMes(item.pasivoId) : undefined}
                    />
                  ))}
                </ul>
              ) : !cargando ? (
                <Panel className="py-2">
                  <EstadoVacio
                    icono={<Check />}
                    titulo={`Sin obligaciones pagadas en ${mesTexto}`}
                  />
                </Panel>
              ) : null}
            </section>
          ) : null}
        </>
      )}

      {hojaSaldo ? (
        <HojaActualizarSaldo
          abierto={hojaSaldo.abierto}
          pasivoNombre={hojaSaldo.pasivo.nombre}
          saldoActual={hojaSaldo.pasivo.saldoPendiente}
          tieneDolares={Boolean(hojaSaldo.pasivo.dolares)}
          saldoUsdActual={hojaSaldo.pasivo.dolares?.saldoCentavos ?? CERO_USD}
          onGuardar={guardarSaldo}
          onGuardarUsd={controlador.actualizarSaldoDolares ? guardarSaldoDolares : undefined}
          onCerrar={() => setHojaSaldo((actual) => (actual ? { ...actual, abierto: false } : actual))}
        />
      ) : null}

      {dialogo}
    </ShellApp>
  )
}

function EsqueletoObligaciones() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando obligaciones</span>
      <SuperficieMarca aria-hidden="true" className="flex flex-col gap-3">
        <EsqueletoLinea className="w-32" />
        <EsqueletoLinea className="h-8 w-44" />
        <EsqueletoLinea className="w-40" />
        <EsqueletoLinea className="mt-1 h-2 w-full" />
        <div className="mt-1 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((indice) => (
            <div key={indice} className="flex min-w-0 flex-col gap-1.5">
              <EsqueletoLinea className="h-2.5 w-4/5" />
              <EsqueletoLinea className="h-4 w-full" />
            </div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-3 gap-2 border-t border-white/12 pt-3.5">
          {[0, 1, 2].map((indice) => (
            <div key={indice} className="flex min-w-0 flex-col gap-1.5">
              <EsqueletoLinea className="h-2.5 w-4/5" />
              <EsqueletoLinea className="h-4 w-3/5" />
            </div>
          ))}
        </div>
      </SuperficieMarca>
      <div
        aria-hidden="true"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
      >
        {[0, 1, 2].map((indice) => (
          <div
            key={indice}
            className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <EsqueletoLinea className="w-2/5" />
              <EsqueletoLinea className="w-20" />
            </div>
            <EsqueletoLinea className="w-3/5" />
            <div className="flex items-center gap-2">
              <EsqueletoCirculo className="size-6" />
              <EsqueletoLinea className="w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
