import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import type { Hogar } from '../../app/fundacion'
import {
  ErrorMedioDePago,
  type MedioDePagoItem,
  type MediosDePagoPort,
  type TipoMedioPago,
} from '../../app/mediosDePago'
import { Aviso, claseAyudaCampo } from '../sistema'
import { ATAJOS_MEDIOS_SUGERIDOS, identidadMedio } from '../marcas'
import { notificarCatalogoActualizado } from '../eventosDatos'
import { useNotificacionesOpcional } from '../Notificaciones'
import {
  AsaReordenar,
  AvatarMarca,
  Boton,
  Campo,
  ChipSeleccion,
  clasesSeparadorFila,
  Desplegable,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLista,
  DialogoConfirmacion,
  EstadoVacio,
  Lista,
  MenuAcciones,
  Panel,
  TarjetaMedio,
  Selector,
} from '../sistema'
import { calcularDesplazamientoHermano } from './reordenarLista'
import { useArrastreReordenable } from './useArrastreReordenable'
import { Alerta, Archivar, Check, Editar, Mas, Banco, Papelera } from '../Iconos'
import type { ItemMenuAccion } from '../sistema'

export function TarjetaMediosDePago({
  hogar,
  mediosDePago,
  onCambio,
}: {
  hogar: Hogar
  mediosDePago: MediosDePagoPort
  onCambio?: () => void
}) {
  const [medios, setMedios] = useState<MedioDePagoItem[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState<TipoMedioPago | 'debito'>('cuenta')
  const [duenoSeleccionado, setDuenoSeleccionado] = useState<string>(hogar.miembroActual.id)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editNombre, setEditNombre] = useState('')
  const [editDebito, setEditDebito] = useState(false)
  const [editDueno, setEditDueno] = useState<string>(hogar.miembroActual.id)
  const [guardandoEdicion, setGuardandoEdicion] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [cambiandoId, setCambiandoId] = useState<string | null>(null)
  const [porEliminar, setPorEliminar] = useState<MedioDePagoItem | null>(null)
  const [reordenando, setReordenando] = useState(false)
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const notificaciones = useNotificacionesOpcional()
  function mostrarExito(mensaje: string) {
    setExito(mensaje)
    notificaciones?.publicar({ mensaje, variante: 'exito' })
  }
  const mediosRef = useRef<MedioDePagoItem[]>([])
  mediosRef.current = medios

  useEffect(() => {
    let vigente = true
    setCargando(true)
    void mediosDePago
      .listar(hogar.id)
      .then((lista) => {
        if (vigente) {
          setMedios(lista)
          setCargando(false)
        }
      })
      .catch((causa) => {
        if (vigente) {
          setError(
            causa instanceof ErrorMedioDePago
              ? causa.message
              : 'No pudimos cargar los medios de pago.',
          )
          setCargando(false)
        }
      })
    return () => {
      vigente = false
    }
  }, [hogar.id, mediosDePago])

  const miembrosActivos = hogar.miembros.filter((m) => m.activo)
  const nombresMiembro = new Map(hogar.miembros.map((m) => [m.id, m.nombre]))

  function etiquetaDueno(medio: MedioDePagoItem): string {
    if (medio.ownerTipo === 'hogar') return 'Hogar'
    const dueno = medio.ownerMiembroId ? nombresMiembro.get(medio.ownerMiembroId) : null
    return dueno ?? 'Un miembro'
  }

  function puedeModificar(medio: MedioDePagoItem): boolean {
    return (
      medio.ownerMiembroId === hogar.miembroActual.id || hogar.miembroActual.rol === 'admin'
    )
  }

  async function crearMedio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    setError('')
    setExito('')
    setGuardando(true)
    try {
      const esHogar = duenoSeleccionado === 'hogar'
      const esOtroMiembro = !esHogar && duenoSeleccionado !== hogar.miembroActual.id
      const creado = await mediosDePago.crear({
        nombre,
        tipo: tipo === 'debito' ? 'cuenta' : tipo,
        ownerTipo: esHogar ? 'hogar' : 'miembro',
        ...(esOtroMiembro ? { ownerMiembroId: duenoSeleccionado } : {}),
        ...(tipo === 'debito' ? { esDebito: true } : {}),
      })
      setMedios((prev) =>
        [...prev, creado].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')),
      )
      setNombre('')
      setDuenoSeleccionado(hogar.miembroActual.id)
      setAbierto(false)
      mostrarExito(`Agregamos "${creado.nombre}" a tus medios de pago.`)
      notificarCatalogoActualizado()
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorMedioDePago
          ? causa.message
          : 'No pudimos guardar el medio de pago.',
      )
    } finally {
      setGuardando(false)
    }
  }

  function abrirEdicion(medio: MedioDePagoItem) {
    setError('')
    setExito('')
    setEditandoId(medio.id)
    setEditNombre(medio.nombre)
    setEditDebito(Boolean(medio.esDebito))
    setEditDueno(
      medio.ownerTipo === 'hogar' ? 'hogar' : (medio.ownerMiembroId ?? hogar.miembroActual.id),
    )
  }

  async function guardarEdicion(e: FormEvent<HTMLFormElement>, medio: MedioDePagoItem) {
    e.preventDefault()
    if (!mediosDePago.editar || guardandoEdicion) return
    setError('')
    setExito('')
    setGuardandoEdicion(true)
    try {
      const esHogar = editDueno === 'hogar'
      const actualizado = await mediosDePago.editar({
        medioId: medio.id,
        nombre: editNombre,
        ownerTipo: esHogar ? 'hogar' : 'miembro',
        ownerMiembroId: esHogar ? null : editDueno,
        ...(medio.tipo === 'cuenta' && editDebito !== Boolean(medio.esDebito) ? { esDebito: editDebito } : {}),
      })
      setMedios((prev) =>
        prev
          .map((item) => (item.id === medio.id
            ? { ...actualizado, esDebito: editDebito && medio.tipo === 'cuenta' }
            : item))
          .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')),
      )
      setEditandoId(null)
      mostrarExito(`Actualizamos "${actualizado.nombre}".`)
      notificarCatalogoActualizado()
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorMedioDePago
          ? causa.message
          : 'No pudimos actualizar el medio de pago.',
      )
    } finally {
      setGuardandoEdicion(false)
    }
  }

  async function confirmarEliminar() {
    if (!porEliminar || !mediosDePago.eliminar || cambiandoId) return
    setCambiandoId(porEliminar.id)
    setError('')
    try {
      await mediosDePago.eliminar(porEliminar.id)
      setMedios((actuales) => actuales.filter((medio) => medio.id !== porEliminar.id))
      if (editandoId === porEliminar.id) setEditandoId(null)
      mostrarExito(`Eliminamos "${porEliminar.nombre}".`)
      notificarCatalogoActualizado()
      onCambio?.()
    } catch (causa) {
      setError(causa instanceof ErrorMedioDePago ? causa.message : 'No pudimos eliminar el medio de pago.')
    } finally {
      setCambiandoId(null)
      setPorEliminar(null)
    }
  }

  async function alternarActivo(medio: MedioDePagoItem) {
    if (cambiandoId) return
    setError('')
    setExito('')
    setCambiandoId(medio.id)
    try {
      const res = await mediosDePago.cambiarActivo(medio.id, !medio.activo)
      setMedios((prev) =>
        prev.map((m) => (m.id === medio.id ? { ...m, activo: res.activo } : m)),
      )
      notificarCatalogoActualizado()
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorMedioDePago
          ? causa.message
          : 'No pudimos actualizar este medio de pago.',
      )
    } finally {
      setCambiandoId(null)
    }
  }

  const activos = medios.filter((m) => m.activo)
  const archivados = medios.filter((m) => !m.activo)

  function aplicarNuevoOrdenActivos(
    lista: MedioDePagoItem[],
    idsOrdenados: string[],
  ): MedioDePagoItem[] {
    const porId = new Map(lista.filter((m) => m.activo).map((m) => [m.id, m]))
    const ordenados = idsOrdenados
      .map((id, indice) => {
        const item = porId.get(id)
        return item ? { ...item, orden: indice } : null
      })
      .filter((item): item is MedioDePagoItem => item !== null)
    const inactivos = lista.filter((m) => !m.activo)
    return [...ordenados, ...inactivos]
  }

  async function guardarOrden(idsOrdenados: string[], snapshotPrevio: MedioDePagoItem[]) {
    setReordenando(true)
    setError('')
    setExito('')
    try {
      await mediosDePago.reordenar(idsOrdenados)
      mostrarExito('Orden de medios actualizado.')
      notificarCatalogoActualizado()
      onCambio?.()
    } catch (causa) {
      setMedios(snapshotPrevio)
      setError(
        causa instanceof ErrorMedioDePago
          ? causa.message
          : 'No pudimos guardar el nuevo orden.',
      )
    } finally {
      setReordenando(false)
    }
  }

  const { listaRef: listaActivosRef, arrastre, iniciar, mover, finalizar } =
    useArrastreReordenable({
      ids: activos.map((medio) => medio.id),
      fila: 'li[data-medio-id]',
      deshabilitado: reordenando,
      onReordenar: (nuevosIds) => {
        const actual = mediosRef.current
        setMedios(aplicarNuevoOrdenActivos(actual, [...nuevosIds]))
        void guardarOrden([...nuevosIds], actual)
      },
    })

  function manejarTeclaOrden(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (reordenando) return
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const destino = e.key === 'ArrowUp' ? idx - 1 : idx + 1
    if (destino < 0 || destino >= activos.length) return
    e.preventDefault()
    const snapshot = medios
    const nuevosIds = activos.map((m) => m.id)
    ;[nuevosIds[idx], nuevosIds[destino]] = [nuevosIds[destino]!, nuevosIds[idx]!]
    setMedios((prev) => aplicarNuevoOrdenActivos(prev, nuevosIds))
    void guardarOrden(nuevosIds, snapshot)
  }

  return (
    <section
      id="medios-de-pago"
      aria-labelledby="medios-titulo"
      className="flex flex-col gap-3"
    >
      <EncabezadoSeccion
        id="medios-titulo"
        titulo="Medios de pago (contado)"
        accion={
          <Boton
            variante="secundario"
            tamano="sm"
            icono={<Mas />}
            aria-label="Agregar medio"
            aria-expanded={abierto}
            onClick={() => {
              setAbierto((v) => !v)
              setError('')
            }}
          >
            {abierto ? 'Cerrar' : 'Agregar'}
          </Boton>
        }
      />

      {error ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{error}</p>
        </Aviso>
      ) : null}

      {exito && !notificaciones ? (
        <Aviso variante="primario" icono={<Check />} role="status">
          <p>{exito}</p>
        </Aviso>
      ) : null}

      {abierto ? (
        <Panel className="flex flex-col gap-3">
          <form className="flex flex-col gap-3" onSubmit={(e) => void crearMedio(e)} noValidate>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Atajos rápidos de medios">
              {ATAJOS_MEDIOS_SUGERIDOS.map((atajo) => {
                const idVisual = identidadMedio(atajo.nombre, atajo.tipo)
                const { Logo } = idVisual
                return (
                  <ChipSeleccion
                    key={atajo.nombre}
                    seleccionado={nombre === atajo.nombre && tipo === atajo.tipo}
                    etiqueta={`Usar ${atajo.nombre}`}
                    icono={
                      <AvatarMarca
                        nombre={atajo.nombre}
                        color={idVisual.fondo}
                        logo={<Logo className="size-4" />}
                        tamano={24}
                        forma="circulo"
                      />
                    }
                    onClick={() => {
                      setNombre(atajo.nombre)
                      setTipo(atajo.tipo)
                    }}
                  >
                    {atajo.nombre}
                  </ChipSeleccion>
                )
              })}
            </div>

            <Campo id="medio-nuevo-nombre" etiqueta="Nombre del medio">
              <Entrada
                type="text"
                maxLength={80}
                placeholder="Ej. Nequi, Bancolombia, Bre-B"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                disabled={guardando}
                required
              />
            </Campo>

            <div className="grid grid-cols-1 items-start gap-2 min-[380px]:grid-cols-2">
              <Campo id="medio-nuevo-tipo" etiqueta="Tipo">
                <Selector
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoMedioPago | 'debito')}
                  disabled={guardando}
                  opciones={[
                    { valor: 'cuenta', etiqueta: 'Cuenta' },
                    { valor: 'debito', etiqueta: 'Tarjeta débito' },
                    { valor: 'efectivo', etiqueta: 'Efectivo' },
                  ]}
                />
              </Campo>

              <Campo id="medio-nuevo-dueno" etiqueta="¿De quién es?">
                <Selector
                  value={duenoSeleccionado}
                  onChange={(e) => setDuenoSeleccionado(e.target.value)}
                  disabled={guardando}
                  opciones={[
                    ...miembrosActivos.map((m) => ({
                      valor: m.id,
                      etiqueta:
                        m.id === hogar.miembroActual.id ? `Mío (${m.nombre})` : m.nombre,
                    })),
                    { valor: 'hogar', etiqueta: 'Del hogar (fondo común)' },
                  ]}
                />
              </Campo>
            </div>

            <Boton type="submit" cargando={guardando} anchoCompleto>
              Guardar medio de pago
            </Boton>
          </form>
        </Panel>
      ) : null}

      {cargando ? (
        <EsqueletoLista filas={2} />
      ) : activos.length === 0 ? (
        <EstadoVacio
          icono={<Banco />}
          titulo="Sin medios de pago"
          accion={{
            etiqueta: 'Agregar medio',
            onClick: () => {
              setAbierto(true)
              setError('')
            },
          }}
        >
          Agrega la cuenta o el efectivo con el que pagan las compras.
        </EstadoVacio>
      ) : (
        <>
          {activos.length > 1 ? (
            <p className={claseAyudaCampo}>
              Arrastra desde el asa para elegir el orden en que aparecen al registrar compras.
            </p>
          ) : null}
          <Lista etiqueta="Medios de pago">
            <ul ref={listaActivosRef} role="none" className="m-0 list-none p-0">
              {activos.map((medio, indice) => {
                const siendoArrastrado = arrastre?.id === medio.id
                const desplazamientoHermano =
                  arrastre && !siendoArrastrado
                    ? calcularDesplazamientoHermano(
                        indice,
                        arrastre.indiceOrigen,
                        arrastre.indiceDestino,
                        arrastre.pasoPx,
                      )
                    : 0
                const editando = editandoId === medio.id
                const tipoLabel = medio.esDebito ? 'Débito' : medio.tipo === 'efectivo' ? 'Efectivo' : 'Cuenta'
                const acciones: ItemMenuAccion[] = [
                  ...(mediosDePago.editar
                    ? [
                        {
                          etiqueta: 'Editar',
                          ariaLabel: `Editar ${medio.nombre}`,
                          icono: <Editar />,
                          onSelect: () => abrirEdicion(medio),
                        },
                      ]
                    : []),
                  {
                    etiqueta: 'Archivar',
                    ariaLabel: `Archivar ${medio.nombre}`,
                    icono: <Archivar />,
                    deshabilitado: cambiandoId === medio.id || reordenando || guardandoEdicion,
                    onSelect: () => void alternarActivo(medio),
                  },
                  ...(mediosDePago.eliminar ? [{
                    etiqueta: 'Eliminar',
                    icono: <Papelera />,
                    peligro: true,
                    deshabilitado: !!cambiandoId || reordenando || guardandoEdicion,
                    onSelect: () => setPorEliminar(medio),
                  }] : []),
                ]

                return (
                  <li
                    key={medio.id}
                    data-medio-id={medio.id}
                    role="listitem"
                    className={`${clasesSeparadorFila({ conIcono: true })} ${
                      siendoArrastrado ? 'z-20' : ''
                    }`}
                    style={
                      arrastre
                        ? {
                            transform: siendoArrastrado
                              ? `translateY(${arrastre.offsetY}px)`
                              : `translateY(${desplazamientoHermano}px)`,
                            transition: 'transform var(--dur-fast) var(--ease-out)',
                          }
                        : undefined
                    }
                  >
                    <div
                      className={`flex min-h-16 items-center gap-2.5 bg-hogar-superficie px-3 py-3 ${
                        siendoArrastrado
                          ? 'relative z-20 rounded-[var(--radius-control)] shadow-[var(--elev-2)]'
                          : ''
                      }`}
                    >
                      {activos.length > 1 ? (
                        <AsaReordenar
                          etiqueta={`Reordenar ${medio.nombre}`}
                          disabled={reordenando}
                          onPointerDown={(e) => iniciar(e, medio.id)}
                          onPointerMove={mover}
                          onPointerUp={finalizar}
                          onPointerCancel={finalizar}
                          onLostPointerCapture={finalizar}
                          onKeyDown={(e) => manejarTeclaOrden(e, indice)}
                        />
                      ) : null}

                      <span
                        className={`flex min-w-0 flex-1 items-center gap-2.5 ${
                          arrastre ? 'pointer-events-none select-none' : ''
                        }`.trim()}
                      >
                        <TarjetaMedio
                          nombre={medio.nombre}
                          tipo={medio.tipo}
                          medioId={medio.id}
                          variante="mini"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-medium leading-snug text-hogar-tinta break-words">
                            {medio.nombre}
                          </span>
                          <span className="mt-0.5 block text-sm leading-snug text-hogar-tinta-suave break-words">
                            {etiquetaDueno(medio)} · {tipoLabel}
                          </span>
                        </span>
                      </span>

                      {puedeModificar(medio) ? (
                        <MenuAcciones etiqueta={`Acciones de ${medio.nombre}`} items={acciones} />
                      ) : null}
                    </div>

                    {editando ? (
                      <form
                        onSubmit={(e) => void guardarEdicion(e, medio)}
                        className="flex flex-col gap-2 border-t border-hogar-borde bg-hogar-superficie-suave px-3 py-3"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <Campo id={`editar-medio-nombre-${medio.id}`} etiqueta="Nombre">
                            <Entrada
                              type="text"
                              value={editNombre}
                              onChange={(e) => setEditNombre(e.target.value)}
                              disabled={guardandoEdicion}
                              required
                            />
                          </Campo>
                          {medio.tipo === 'cuenta' ? (
                            <Campo id={`editar-medio-tipo-${medio.id}`} etiqueta="Tipo">
                              <Selector
                                value={editDebito ? 'debito' : 'cuenta'}
                                onChange={(e) => setEditDebito(e.target.value === 'debito')}
                                disabled={guardandoEdicion}
                                opciones={[
                                  { valor: 'cuenta', etiqueta: 'Cuenta' },
                                  { valor: 'debito', etiqueta: 'Tarjeta débito' },
                                ]}
                              />
                            </Campo>
                          ) : null}
                          <Campo id={`editar-medio-dueno-${medio.id}`} etiqueta="¿De quién es?">
                            <Selector
                              value={editDueno}
                              onChange={(e) => setEditDueno(e.target.value)}
                              disabled={guardandoEdicion}
                              opciones={[
                                ...miembrosActivos.map((m) => ({
                                  valor: m.id,
                                  etiqueta:
                                    m.id === hogar.miembroActual.id
                                      ? `Mío (${m.nombre})`
                                      : m.nombre,
                                })),
                                { valor: 'hogar', etiqueta: 'Del hogar (fondo común)' },
                              ]}
                            />
                          </Campo>
                        </div>
                        <div className="flex flex-wrap justify-end gap-2">
                          <Boton
                            variante="secundario"
                            tamano="sm"
                            disabled={guardandoEdicion}
                            onClick={() => setEditandoId(null)}
                          >
                            Cancelar
                          </Boton>
                          <Boton type="submit" tamano="sm" cargando={guardandoEdicion}>
                            Guardar
                          </Boton>
                        </div>
                      </form>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </Lista>
        </>
      )}

      {archivados.length > 0 ? (
        <Desplegable titulo={`Medios archivados (${archivados.length})`}>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {archivados.map((medio) => (
              <li key={medio.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium text-hogar-tinta break-words">
                    {medio.nombre}
                  </span>
                  <span className="block text-xs text-hogar-tinta-suave break-words">
                    {etiquetaDueno(medio)} · {medio.esDebito ? 'Débito' : medio.tipo === 'efectivo' ? 'Efectivo' : 'Cuenta'}
                  </span>
                </span>
                {puedeModificar(medio) ? (
                  <MenuAcciones etiqueta={`Acciones de ${medio.nombre}`} items={[
                    { etiqueta: 'Reactivar', deshabilitado: !!cambiandoId, onSelect: () => void alternarActivo(medio) },
                    ...(mediosDePago.eliminar ? [{
                      etiqueta: 'Eliminar', icono: <Papelera />, peligro: true,
                      deshabilitado: !!cambiandoId, onSelect: () => setPorEliminar(medio),
                    }] : []),
                  ]} />
                ) : null}
              </li>
            ))}
          </ul>
        </Desplegable>
      ) : null}
      <DialogoConfirmacion
        abierto={porEliminar !== null}
        titulo={`¿Eliminar «${porEliminar?.nombre ?? 'este medio'}»?`}
        mensaje="Se quitará de los catálogos y no podrás reactivarlo. No se modifican las compras ni los pagos anteriores."
        confirmar={cambiandoId ? 'Eliminando…' : 'Eliminar'}
        onConfirmar={() => void confirmarEliminar()}
        onCancelar={() => { if (!cambiandoId) setPorEliminar(null) }}
      />
    </section>
  )
}
