import { useEffect, useState, type FormEvent } from 'react'
import { ErrorMascotas } from '../../app/controladorMascotas'
import {
  mascotasDeItem,
  type ColorMascota,
  type EspecieMascota,
  type MascotaLeida,
} from '../../domain/mascotas'
import { formatearPesos } from '../../domain/pesos'
import {
  Aviso,
  AyudaInfo,
  claseAyudaCampo,
  MontoDisplay,
  NavegadorMes,
  MenuAcciones,
  SuperficieMarca,
  TileSeleccion,
} from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import {
  BarraAccionDividida,
  Boton,
  BotonIcono,
  EncabezadoSeccion,
  EsqueletoCirculo,
  EsqueletoLinea,
  EsqueletoTarjeta,
  EstadoVacio,
  Desplegable,
  DialogoConfirmacion,
  HojaInferior,
  Lista,
  FilaLista,
  Monto,
  Panel,
} from '../sistema'
import { useMascotas } from './ContextoMascotas'
import { CamposMascota, TarjetaInsumo } from './PiezasMascotas'
import { perfilColorMascota } from './coloresMascota'
import { PelajeGato } from './PelajeGato'
import {
  Alerta,
  Editar,
  IconoGato,
  IconoGatoMas,
  IconoHogar,
  IconoMascotas,
  IconoPerro,
  Papelera,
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
  const [coloresNueva, setColoresNueva] = useState<ColorMascota[]>([])
  const [hojaMascotaAbierta, setHojaMascotaAbierta] = useState(false)
  const [guardandoMascota, setGuardandoMascota] = useState(false)
  const [errorMascota, setErrorMascota] = useState('')
  const [mascotaEditando, setMascotaEditando] = useState<MascotaLeida | null>(null)
  const [baseSeqEdicion, setBaseSeqEdicion] = useState(0)
  const [nombreEdicion, setNombreEdicion] = useState('')
  const [especieEdicion, setEspecieEdicion] = useState<EspecieMascota>('perro')
  const [coloresEdicion, setColoresEdicion] = useState<ColorMascota[]>([])
  const [guardandoEdicion, setGuardandoEdicion] = useState(false)
  const [errorEdicion, setErrorEdicion] = useState('')
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [eliminandoMascota, setEliminandoMascota] = useState(false)
  const [errorEliminar, setErrorEliminar] = useState('')
  const items = vista?.items ?? []
  const mascotasActivas = vista?.mascotasActivas ?? []
  const alertasCount = items.filter((e) => e.alerta).length

  /** The pet addressed by the hero filter, when a single pet is selected (S13). */
  const mascotaFiltrada =
    filtroMascota === 'todas' || filtroMascota === 'compartido'
      ? null
      : (mascotasActivas.find((m) => m.id === filtroMascota) ?? null)

  useEffect(() => {
    if (
      filtroMascota !== 'todas' &&
      filtroMascota !== 'compartido' &&
      !mascotasActivas.some((mascota) => mascota.id === filtroMascota)
    ) {
      setFiltroMascota('todas')
    }
  }, [filtroMascota, mascotasActivas])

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
    setColoresNueva([])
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
        colores: coloresNueva,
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

  /**
   * Every opening starts from the pet's current values and captures the row
   * version it saw: the draft submits that version, never a newer one a
   * background refresh brought in (S13). Closing discards the draft.
   */
  function abrirEdicionMascota(mascota: MascotaLeida) {
    setMascotaEditando(mascota)
    setBaseSeqEdicion(mascota.seq)
    setNombreEdicion(mascota.nombre)
    setEspecieEdicion(mascota.especie)
    setColoresEdicion(mascota.colores)
    setErrorEdicion('')
    setErrorEliminar('')
    setConfirmandoEliminar(false)
  }

  function cerrarEdicionMascota() {
    setMascotaEditando(null)
    setErrorEdicion('')
    setErrorEliminar('')
    setConfirmandoEliminar(false)
  }

  async function manejarEditarMascota(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!mascotaEditando) return
    setGuardandoEdicion(true)
    setErrorEdicion('')
    try {
      const resultado = await controlador.editarMascota({
        mascotaId: mascotaEditando.id,
        nombre: nombreEdicion,
        especie: especieEdicion,
        colores: coloresEdicion,
        baseSeq: baseSeqEdicion,
      })
      if (resultado.estado === 'guardado') {
        cerrarEdicionMascota()
        mostrarToast('Mascota actualizada')
        recargar()
        return
      }
      // La hoja sigue abierta: si la fila se recargó, el borrador pasa a los
      // valores actuales (y a su versión) para que el segundo intento sea una
      // decisión sobre datos frescos.
      if (resultado.estado === 'conflicto' && resultado.mascota) {
        setBaseSeqEdicion(resultado.mascota.seq)
        setNombreEdicion(resultado.mascota.nombre)
        setEspecieEdicion(resultado.mascota.especie)
        setColoresEdicion(resultado.mascota.colores)
      }
      setErrorEdicion(resultado.mensaje)
      recargar()
    } catch (err) {
      setErrorEdicion(
        err instanceof ErrorMascotas ? err.message : 'No pudimos guardar los cambios.',
      )
    } finally {
      setGuardandoEdicion(false)
    }
  }

  async function manejarEliminarMascota() {
    if (!mascotaEditando || eliminandoMascota) return
    setEliminandoMascota(true)
    setErrorEliminar('')
    try {
      const resultado = await controlador.eliminarMascota({
        mascotaId: mascotaEditando.id,
        baseSeq: baseSeqEdicion,
      })
      if (resultado.estado === 'guardado') {
        setFiltroMascota((actual) =>
          actual === mascotaEditando.id ? 'todas' : actual,
        )
        cerrarEdicionMascota()
        mostrarToast('Mascota eliminada')
        recargar()
        return
      }
      if (resultado.estado === 'conflicto' && resultado.mascota) {
        setBaseSeqEdicion(resultado.mascota.seq)
        setNombreEdicion(resultado.mascota.nombre)
        setEspecieEdicion(resultado.mascota.especie)
        setColoresEdicion(resultado.mascota.colores)
      }
      setErrorEliminar(resultado.mensaje)
      setConfirmandoEliminar(false)
      recargar()
    } catch (err) {
      setErrorEliminar(
        err instanceof ErrorMascotas ? err.message : 'No pudimos eliminar la mascota.',
      )
      setConfirmandoEliminar(false)
    } finally {
      setEliminandoMascota(false)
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
        <BarraAccionDividida
          principal={{ etiqueta: 'Agregar insumo', to: '/mascotas/nuevo-insumo' }}
          secundaria={{
            etiqueta: 'Agregar mascota',
            icono: <IconoGatoMas />,
            onClick: () => {
              reiniciarFormularioMascota()
              setHojaMascotaAbierta(true)
            },
          }}
        />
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
              <span className="flex shrink-0 items-center gap-1.5 text-sm text-white/72">
                {mascotaFiltrada ? (
                  <BotonIcono
                    etiqueta={`Editar ${mascotaFiltrada.nombre}`}
                    variante="fantasma"
                    tamano="sm"
                    onClick={() => abrirEdicionMascota(mascotaFiltrada)}
                  >
                    <Editar />
                  </BotonIcono>
                ) : null}
                <span>{textoAlertas}</span>
              </span>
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
                const perfil = perfilColorMascota(m.colores)
                return (
                  <TileSeleccion
                    key={m.id}
                    tono="marca"
                    data-tile-mascota=""
                    seleccionado={filtroMascota === m.id}
                    insignia={petEnAlerta(m.id) ? ALERTA : null}
                    onClick={() => setFiltroMascota(m.id)}
                    icono={
                      m.especie === 'gato' && m.colores.length > 1 ? (
                        <span data-color-mascota={m.colores.join(',')} className="grid size-11 place-items-center rounded-full bg-hogar-superficie">
                          <PelajeGato colores={m.colores} />
                        </span>
                      ) : perfil ? (
                        <span
                          data-color-mascota={m.colores.join(',')}
                          className="grid size-11 place-items-center rounded-full border border-white/60"
                          style={perfil}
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
          <CamposMascota
            idPrefijo="nueva-mascota"
            nombre={nombreNuevaMascota}
            onCambiarNombre={setNombreNuevaMascota}
            especie={especieNueva}
            onCambiarEspecie={setEspecieNueva}
            colores={coloresNueva}
            onCambiarColores={setColoresNueva}
            disabled={guardandoMascota}
          />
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

      <HojaInferior
        abierto={mascotaEditando !== null}
        onCerrar={() => {
          if (!guardandoEdicion && !eliminandoMascota) cerrarEdicionMascota()
        }}
        titulo="Editar mascota"
      >
        <form className="flex flex-col gap-3" onSubmit={manejarEditarMascota} noValidate>
          <CamposMascota
            idPrefijo="editar-mascota"
            nombre={nombreEdicion}
            onCambiarNombre={setNombreEdicion}
            especie={especieEdicion}
            onCambiarEspecie={setEspecieEdicion}
            colores={coloresEdicion}
            onCambiarColores={setColoresEdicion}
            disabled={guardandoEdicion}
          />
          {errorEdicion ? (
            <Aviso variante="peligro" icono={<Alerta />} role="alert">
              <p>{errorEdicion}</p>
            </Aviso>
          ) : null}
          {errorEliminar ? (
            <Aviso variante="peligro" icono={<Alerta />} role="alert">
              <p>{errorEliminar}</p>
            </Aviso>
          ) : null}
          <div className="flex items-center gap-2 border-t border-hogar-borde pt-4">
            <Boton type="submit" anchoCompleto cargando={guardandoEdicion} disabled={eliminandoMascota}>
              Guardar cambios
            </Boton>
            <MenuAcciones etiqueta="Acciones de la mascota" items={[{
              etiqueta: 'Eliminar mascota',
              icono: <Papelera />,
              peligro: true,
              deshabilitado: guardandoEdicion || eliminandoMascota,
              onSelect: () => setConfirmandoEliminar(true),
            }]} />
          </div>
        </form>
      </HojaInferior>

      <DialogoConfirmacion
        abierto={confirmandoEliminar}
        titulo={`¿Eliminar «${mascotaEditando?.nombre ?? 'esta mascota'}»?`}
        mensaje="Sus compras anteriores se conservan, pero dejará de aparecer en la despensa y en los filtros."
        confirmar={eliminandoMascota ? 'Eliminando…' : 'Eliminar'}
        onConfirmar={() => void manejarEliminarMascota()}
        onCancelar={() => setConfirmandoEliminar(false)}
      />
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
