import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import type { Hogar } from '../../app/fundacion'
import {
  ErrorMedioDePago,
  type MedioDePagoItem,
  type MediosDePagoPort,
  type TipoMedioPago,
} from '../../app/mediosDePago'
import { Aviso, claseAyudaCampo, claseCampoTexto } from '../ComponentesBase'
import { ATAJOS_MEDIOS_SUGERIDOS, identidadMedio } from '../marcas'
import { useNotificacionesOpcional } from '../Notificaciones'
import {
  AvatarMarca,
  Boton,
  Campo,
  ChipSeleccion,
  Desplegable,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLista,
  EstadoVacio,
  Lista,
  MenuAcciones,
  Panel,
  TarjetaMedio,
} from '../sistema'
import {
  calcularDesplazamientoHermano,
  calcularIndiceDestino,
  limitarNumero,
  moverElemento,
} from './reordenarLista'
import { Alerta, Archivar, Arrastrar, Check, Editar, Mas, Banco } from '../Iconos'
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
  const [tipo, setTipo] = useState<TipoMedioPago>('cuenta')
  const [duenoSeleccionado, setDuenoSeleccionado] = useState<string>(hogar.miembroActual.id)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editNombre, setEditNombre] = useState('')
  const [editDueno, setEditDueno] = useState<string>(hogar.miembroActual.id)
  const [guardandoEdicion, setGuardandoEdicion] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [cambiandoId, setCambiandoId] = useState<string | null>(null)
  const [reordenando, setReordenando] = useState(false)
  const [arrastre, setArrastre] = useState<{
    id: string
    offsetY: number
    indiceOrigen: number
    indiceDestino: number
    pasoPx: number
  } | null>(null)
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const notificaciones = useNotificacionesOpcional()
  function mostrarExito(mensaje: string) {
    setExito(mensaje)
    notificaciones?.publicar({ mensaje, variante: 'exito' })
  }
  const listaActivosRef = useRef<HTMLUListElement>(null)
  const mediosRef = useRef<MedioDePagoItem[]>([])
  const arrastreRef = useRef<{
    id: string
    pointerId: number
    inicioY: number
    indiceOrigen: number
    indiceDestino: number
    centrosSlots: number[]
    pasoPx: number
    minOffset: number
    maxOffset: number
  } | null>(null)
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
              : 'No se pudieron cargar los medios de pago.',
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
      const creado = await mediosDePago.crear(
        esOtroMiembro
          ? { nombre, tipo, ownerTipo: 'miembro', ownerMiembroId: duenoSeleccionado }
          : { nombre, tipo, ownerTipo: esHogar ? 'hogar' : 'miembro' },
      )
      setMedios((prev) =>
        [...prev, creado].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')),
      )
      setNombre('')
      setDuenoSeleccionado(hogar.miembroActual.id)
      setAbierto(false)
      mostrarExito(`Agregamos "${creado.nombre}" a tus medios de pago.`)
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
      const actualizado = await mediosDePago.editar(
        esHogar
          ? { medioId: medio.id, nombre: editNombre, ownerTipo: 'hogar', ownerMiembroId: null }
          : { medioId: medio.id, nombre: editNombre, ownerTipo: 'miembro', ownerMiembroId: editDueno },
      )
      setMedios((prev) =>
        prev
          .map((item) => (item.id === medio.id ? actualizado : item))
          .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')),
      )
      setEditandoId(null)
      mostrarExito(`Actualizamos "${actualizado.nombre}".`)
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

  function iniciarArrastre(e: PointerEvent<HTMLButtonElement>, medioId: string) {
    if (reordenando || activos.length < 2) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const ul = listaActivosRef.current
    if (!ul) return
    const nodos = [...ul.querySelectorAll<HTMLLIElement>('li[data-medio-id]')]
    const rects = nodos.map((n) => n.getBoundingClientRect())
    const indiceOrigen = activos.findIndex((m) => m.id === medioId)
    if (indiceOrigen === -1 || rects.length !== activos.length) return

    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      // Algunos navegadores ignoran captura sintética en tests.
    }

    const centrosSlots = rects.map((r) => r.top + r.height / 2)
    const pasoPx =
      rects.length > 1
        ? (rects[rects.length - 1]!.top - rects[0]!.top) / (rects.length - 1)
        : (rects[0]?.height ?? 64) + 8
    const minOffset = (centrosSlots[0] ?? 0) - (centrosSlots[indiceOrigen] ?? 0)
    const maxOffset =
      (centrosSlots[centrosSlots.length - 1] ?? 0) - (centrosSlots[indiceOrigen] ?? 0)

    arrastreRef.current = {
      id: medioId,
      pointerId: e.pointerId,
      inicioY: e.clientY,
      indiceOrigen,
      indiceDestino: indiceOrigen,
      centrosSlots,
      pasoPx,
      minOffset,
      maxOffset,
    }
    setArrastre({
      id: medioId,
      offsetY: 0,
      indiceOrigen,
      indiceDestino: indiceOrigen,
      pasoPx,
    })
  }

  function moverArrastre(e: PointerEvent<HTMLButtonElement>) {
    const estado = arrastreRef.current
    if (!estado || estado.pointerId !== e.pointerId) return
    const offsetY = limitarNumero(e.clientY - estado.inicioY, estado.minOffset, estado.maxOffset)
    const centroArrastrado = (estado.centrosSlots[estado.indiceOrigen] ?? 0) + offsetY
    const indiceDestino = calcularIndiceDestino(
      estado.indiceOrigen,
      centroArrastrado,
      estado.centrosSlots,
    )
    estado.indiceDestino = indiceDestino
    setArrastre({
      id: estado.id,
      offsetY,
      indiceOrigen: estado.indiceOrigen,
      indiceDestino,
      pasoPx: estado.pasoPx,
    })
  }

  function finalizarArrastre(e: PointerEvent<HTMLButtonElement>) {
    const estado = arrastreRef.current
    if (!estado || estado.pointerId !== e.pointerId) return
    arrastreRef.current = null
    setArrastre(null)
    if (estado.indiceDestino === estado.indiceOrigen) return
    const actual = mediosRef.current
    const activosActuales = actual.filter((m) => m.activo)
    const reordenados = moverElemento(activosActuales, estado.indiceOrigen, estado.indiceDestino)
    const nuevosIds = reordenados.map((m) => m.id)
    setMedios(aplicarNuevoOrdenActivos(actual, nuevosIds))
    void guardarOrden(nuevosIds, actual)
  }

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
                <select
                  className={claseCampoTexto}
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoMedioPago)}
                  disabled={guardando}
                >
                  <option value="cuenta">Cuenta</option>
                  <option value="efectivo">Efectivo</option>
                </select>
              </Campo>

              <Campo id="medio-nuevo-dueno" etiqueta="¿De quién es?">
                <select
                  className={claseCampoTexto}
                  value={duenoSeleccionado}
                  onChange={(e) => setDuenoSeleccionado(e.target.value)}
                  disabled={guardando}
                >
                  {miembrosActivos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === hogar.miembroActual.id ? `Mío (${m.nombre})` : m.nombre}
                    </option>
                  ))}
                  <option value="hogar">Del hogar (fondo común)</option>
                </select>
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
                const tipoLabel = medio.tipo === 'efectivo' ? 'Efectivo' : 'Cuenta'
                const acciones: ItemMenuAccion[] = [
                  ...(mediosDePago.editar
                    ? [
                        {
                          etiqueta: 'Editar',
                          icono: <Editar />,
                          onSelect: () => abrirEdicion(medio),
                        },
                      ]
                    : []),
                  {
                    etiqueta: 'Archivar',
                    icono: <Archivar />,
                    deshabilitado: cambiandoId === medio.id || reordenando || guardandoEdicion,
                    onSelect: () => void alternarActivo(medio),
                  },
                ]

                return (
                  <li
                    key={medio.id}
                    data-medio-id={medio.id}
                    role="listitem"
                    className={`relative border-b border-hogar-borde last:border-b-0 ${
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
                        <button
                          type="button"
                          aria-label={`Reordenar ${medio.nombre}`}
                          disabled={reordenando}
                          onPointerDown={(e) => iniciarArrastre(e, medio.id)}
                          onPointerMove={moverArrastre}
                          onPointerUp={finalizarArrastre}
                          onPointerCancel={finalizarArrastre}
                          onLostPointerCapture={finalizarArrastre}
                          onKeyDown={(e) => manejarTeclaOrden(e, indice)}
                          className="inline-flex min-h-11 min-w-8 shrink-0 touch-none cursor-grab select-none items-center justify-center rounded-[8px] border-0 bg-transparent px-0.5 text-hogar-tinta-suave hover:bg-hogar-superficie-suave active:cursor-grabbing disabled:opacity-50"
                        >
                          <Arrastrar className="size-4" />
                        </button>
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
                          <span className="block text-[15px] font-medium leading-snug text-hogar-tinta break-words">
                            {medio.nombre}
                          </span>
                          <span className="mt-0.5 block text-[13px] leading-snug text-hogar-tinta-suave break-words">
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
                          <Campo id={`editar-medio-dueno-${medio.id}`} etiqueta="¿De quién es?">
                            <select
                              className={claseCampoTexto}
                              value={editDueno}
                              onChange={(e) => setEditDueno(e.target.value)}
                              disabled={guardandoEdicion}
                            >
                              {miembrosActivos.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.id === hogar.miembroActual.id
                                    ? `Mío (${m.nombre})`
                                    : m.nombre}
                                </option>
                              ))}
                              <option value="hogar">Del hogar (fondo común)</option>
                            </select>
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
                  <span className="block text-[14px] font-medium text-hogar-tinta break-words">
                    {medio.nombre}
                  </span>
                  <span className="block text-[12px] text-hogar-tinta-suave break-words">
                    {etiquetaDueno(medio)} · {medio.tipo === 'efectivo' ? 'Efectivo' : 'Cuenta'}
                  </span>
                </span>
                {puedeModificar(medio) ? (
                  <Boton
                    variante="secundario"
                    tamano="sm"
                    disabled={cambiandoId === medio.id}
                    onClick={() => void alternarActivo(medio)}
                  >
                    Reactivar
                  </Boton>
                ) : null}
              </li>
            ))}
          </ul>
        </Desplegable>
      ) : null}
    </section>
  )
}
