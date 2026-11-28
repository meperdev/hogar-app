import { useState } from 'react'
import type { ItemAgenda, ItemCuota, ItemPasivoSaldo } from '../../app/obligaciones'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import {
  Aviso,
  AyudaInfo,
  FilaInterruptor,
  SelectorMes,
} from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { useObligaciones } from './ContextoObligaciones'
import { EditorAbonoInline } from './EditorAbonoInline'
import {
  TarjetaItemAgenda,
  etiquetaAmbitoTitular,
  etiquetaTipoPasivo,
  montoPagadoItem,
  montoPendienteItem,
} from './PiezasObligaciones'
import { nombreMesPeriodoEs } from '../periodos'
import { Alerta, Check, Cerrar, Editar, Mas, Papelera } from '../Iconos'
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
  Panel,
  useConfirmacion,
} from '../sistema'

const claveItem = (item: ItemAgenda) => (item.tipo === 'cuota' ? `c-${item.cuotaId}` : `o-${item.obligacionId}`)
const DURACION_COLAPSO_MS = 220

export function PantallaObligaciones() {
  const {
    hogar, controlador, periodo, agenda, medios, incluirPersonales, cargando, errorCarga,
    cambiarPeriodo, alternarIncluirPersonales, recargar, mostrarToast, editarPago, eliminarPago,
  } = useObligaciones()

  const [eliminandoId, setEliminandoId] = useState<string | null>(null)
  const [colapsandoId, setColapsandoId] = useState<string | null>(null)
  const [abonoEditandoId, setAbonoEditandoId] = useState<string | null>(null)
  const { confirmar, dialogo } = useConfirmacion()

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
  const totalPagadas = pagadas.reduce((acc, it) => acc + montoPagadoItem(it), 0)
  const totalSaldoPasivos = pasivos.reduce((acc, p) => acc + p.saldoPendiente, 0)
  const abiertasCount = vencidas.length + pendientes.length

  const interesPag = pagadas
    .filter((i): i is ItemCuota => i.tipo === 'cuota')
    .reduce((acc, c) => acc + (c.interes ?? 0), 0)
  const interesPend = [...vencidas, ...pendientes]
    .filter((i): i is ItemCuota => i.tipo === 'cuota')
    .reduce((acc, c) => acc + (c.interes ?? 0), 0)
  const notaCosto =
    interesPag > 0 || interesPend > 0
      ? `Pagados ${formatearPesos(interesPag)} · pendientes ${formatearPesos(interesPend)}`
      : 'Intereses y comisiones'

  const mesTexto = nombreMesPeriodoEs(periodo)
  const subtituloMes =
    abiertasCount === 0 ? 'Al día' : abiertasCount === 1 ? '1 pendiente' : `${abiertasCount} pendientes`
  const esqueleto = cargando && !agenda

  async function eliminarPasivo(pasivo: ItemPasivoSaldo) {
    if (eliminandoId) return
    setEliminandoId(pasivo.pasivoId)
    try {
      const res = await controlador.eliminarPasivo(pasivo.pasivoId)
      mostrarToast(res.resumen)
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

  async function pedirEliminarPasivo(pasivo: ItemPasivoSaldo) {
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

  return (
    <ShellApp
      titulo="Obligaciones del mes"
      subtitulo={agenda ? subtituloMes : undefined}
      mostrarNavegacion
      etiquetaBarraAccion="Crear nueva obligación"
      barraAccion={
        <BotonEnlace to="/obligaciones/nuevo-pasivo" anchoCompleto data-sin-scroll>
          <Mas className="size-4" />
          Nueva obligación
        </BotonEnlace>
      }
    >
      {errorCarga ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorCarga}</p>
          <Boton variante="secundario" tamano="sm" onClick={recargar} className="mt-1">
            Reintentar
          </Boton>
        </Aviso>
      ) : null}

      <SelectorMes
        periodo={periodo}
        onCambiar={cambiarPeriodo}
        ariaLabel="Cambiar mes calendario"
        pie={
          <div className="border-t border-hogar-borde bg-hogar-fondo/45 px-3 py-2">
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
          </div>
        }
      />

      {!agenda ? (
        esqueleto ? (
          <EsqueletoObligaciones />
        ) : null
      ) : (
        <>
          <section aria-labelledby="resumen-contable-heading">
            <h2 id="resumen-contable-heading" className="sr-only">
              Resumen de consumo real, capital pagado y costo financiero
            </h2>
            <Panel className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-hogar-tinta-suave">
                  Consumo real
                </span>
                <Monto valor={resumen.consumoReal} tamano="lg" />
                <span className="text-xs leading-snug text-hogar-tinta-suave">
                  {incluirPersonales ? 'Hogar y personales' : 'Solo compras del hogar'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-hogar-borde pt-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-hogar-tinta-suave">
                    Capital pagado
                  </span>
                  <Monto valor={resumen.capitalPagado} tamano="md" />
                  <span className="text-xs leading-snug text-hogar-tinta-suave break-words">
                    {resumen.capitalPendiente > 0
                      ? `Faltan ${formatearPesos(resumen.capitalPendiente)}`
                      : 'Todo pagado'}
                  </span>
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-hogar-tinta-suave">
                    Costo financiero
                  </span>
                  <Monto valor={resumen.costoFinanciero} tamano="md" />
                  <span className="text-xs leading-snug text-hogar-tinta-suave break-words">
                    {notaCosto}
                  </span>
                </div>
              </div>
            </Panel>
          </section>

          {vencidas.length > 0 ? (
            <section aria-labelledby="vencidas-heading" className="flex flex-col gap-2">
              <EncabezadoSeccion
                id="vencidas-heading"
                titulo="Vencidas"
                valor={<Monto valor={totalVencidas} tamano="sm" tono="negativo" />}
              />
              <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                {vencidas.map((item) => (
                  <TarjetaItemAgenda key={claveItem(item)} item={item} hoy={hoy} />
                ))}
              </ul>
            </section>
          ) : null}

          {pendientes.length > 0 || (vencidas.length === 0 && pasivos.every((p) => p.saldoPendiente === 0) && !cargando) ? (
            <section aria-labelledby="pendientes-heading" className="flex flex-col gap-2">
              <EncabezadoSeccion
                id="pendientes-heading"
                titulo="Pendientes este mes"
                valor={<Monto valor={totalPendientes} tamano="sm" />}
              />
              {pendientes.length > 0 ? (
                <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                  {pendientes.map((item) => (
                    <TarjetaItemAgenda key={claveItem(item)} item={item} hoy={hoy} />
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

          {pasivos.length > 0 ? (
            <section aria-labelledby="pasivos-activos-heading" className="flex flex-col gap-2">
              <EncabezadoSeccion
                id="pasivos-activos-heading"
                titulo="Deudas, tarjetas y créditos"
                valor={
                  totalSaldoPasivos > 0 ? (
                    <Monto valor={totalSaldoPasivos} tamano="sm" />
                  ) : (
                    <span className="text-sm text-hogar-tinta-suave">Al día</span>
                  )
                }
              />
              <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                {pasivos.map((p) => {
                  const colapsando = colapsandoId === p.pasivoId
                  const mostrarBotonAbono = p.saldoPendiente > 0 && (p.cuotasAbiertasMes ?? 0) === 0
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
                            className="-mt-2 -mr-2"
                            items={[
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
                          <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                            {etiquetaTipoPasivo(p.tipo)} · {etiquetaAmbitoTitular(p.ambito, p.titular)}
                            {p.tieneSinCalendario && p.saldoPendiente > 0 ? ' · Abonos libres' : ''}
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

                        {mostrarBotonAbono ? (
                          <BotonEnlace
                            to={`/obligaciones/pagar/pasivo/${encodeURIComponent(p.pasivoId)}`}
                            variante="secundario"
                            anchoCompleto
                            className="mt-auto"
                          >
                            Registrar abono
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

          <section aria-labelledby="pagadas-heading" className="flex flex-col gap-2">
            <EncabezadoSeccion
              id="pagadas-heading"
              titulo={`Pagadas en ${mesTexto}`}
              valor={pagadas.length > 0 ? <Monto valor={totalPagadas} tamano="sm" /> : undefined}
            />
            {pagadas.length > 0 ? (
              <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
                {pagadas.map((item) => (
                  <TarjetaItemAgenda key={claveItem(item)} item={item} hoy={hoy} />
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
        </>
      )}

      {dialogo}
    </ShellApp>
  )
}

function EsqueletoObligaciones() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando obligaciones</span>
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-4"
      >
        <EsqueletoLinea className="w-24" />
        <EsqueletoLinea className="h-8 w-40" />
        <EsqueletoLinea className="w-36" />
        <div className="grid grid-cols-2 gap-3 border-t border-hogar-borde pt-3">
          <div className="flex flex-col gap-1.5">
            <EsqueletoLinea className="w-20" />
            <EsqueletoLinea className="h-5 w-24" />
          </div>
          <div className="flex flex-col gap-1.5">
            <EsqueletoLinea className="w-20" />
            <EsqueletoLinea className="h-5 w-24" />
          </div>
        </div>
      </div>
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
