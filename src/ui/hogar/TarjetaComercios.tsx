import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  ErrorComercio,
  type CategoriaComercioOpcion,
  type ComercioFrecuenteItem,
  type ComerciosPort,
} from '../../app/comercios'
import type { Hogar } from '../../app/fundacion'
import { Aviso, claseAyudaCampo } from '../sistema'
import { ATAJOS_COMERCIOS_SUGERIDOS, identidadComercio } from '../marcas'
import { EVENTO_CATALOGO_ACTUALIZADO } from '../eventosDatos'
import { useNotificacionesOpcional } from '../Notificaciones'
import {
  AsaReordenar,
  AvatarMarca,
  Boton,
  BotonEliminar,
  Campo,
  ChipSeleccion,
  clasesSeparadorFila,
  Desplegable,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLista,
  EstadoVacio,
  Lista,
  DialogoConfirmacion,
  MenuAcciones,
  Panel,
  type ItemMenuAccion,
  Selector,
} from '../sistema'
import {
  calcularDesplazamientoHermano,
  calcularIndiceDestino,
  limitarNumero,
  moverElemento,
} from './reordenarLista'
import { Alerta, Archivar, Check, Editar, IconoCompra, Mas, Papelera } from '../Iconos'

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export function TarjetaComercios({
  hogar,
  comercios,
  onCambio,
}: {
  hogar: Hogar
  comercios: ComerciosPort
  onCambio?: () => void
}) {
  const [lista, setLista] = useState<ComercioFrecuenteItem[]>([])
  const [categorias, setCategorias] = useState<CategoriaComercioOpcion[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [cambiandoId, setCambiandoId] = useState<string | null>(null)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editNombre, setEditNombre] = useState('')
  const [editCategoriaId, setEditCategoriaId] = useState('')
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
  const [eliminando, setEliminando] = useState<ComercioFrecuenteItem | null>(null)
  const [borrandoId, setBorrandoId] = useState<string | null>(null)
  const notificaciones = useNotificacionesOpcional()
  function mostrarExito(mensaje: string) {
    setExito(mensaje)
    notificaciones?.publicar({ mensaje, variante: 'exito' })
  }

  const listaActivosRef = useRef<HTMLUListElement>(null)
  const listaRef = useRef<ComercioFrecuenteItem[]>([])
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
  listaRef.current = lista

  useEffect(() => {
    let vigente = true
    setCargando(true)
    void comercios
      .listar(hogar.id)
      .then((datos) => {
        if (!vigente) return
        setLista(datos.comercios)
        setCategorias(datos.categorias)
        setCargando(false)
      })
      .catch((causa) => {
        if (!vigente) return
        setError(
          causa instanceof ErrorComercio
            ? causa.message
            : 'No pudimos cargar los comercios frecuentes.',
        )
        setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [hogar.id, comercios])

  const categoriasPorId = new Map(categorias.map((c) => [c.id, c.nombre]))
  const activos = lista.filter((c) => c.activo)
  const archivados = lista.filter((c) => !c.activo)

  function aplicarNuevoOrdenActivos(
    origen: ComercioFrecuenteItem[],
    idsOrdenados: string[],
  ): ComercioFrecuenteItem[] {
    const porId = new Map(origen.filter((c) => c.activo).map((c) => [c.id, c]))
    const ordenados = idsOrdenados
      .map((id, indice) => {
        const item = porId.get(id)
        return item ? { ...item, orden: indice } : null
      })
      .filter((item): item is ComercioFrecuenteItem => item !== null)
    const inactivos = origen.filter((c) => !c.activo)
    return [...ordenados, ...inactivos]
  }

  async function guardarOrden(idsOrdenados: string[], snapshotPrevio: ComercioFrecuenteItem[]) {
    setReordenando(true)
    setError('')
    setExito('')
    try {
      await comercios.reordenar(idsOrdenados)
      mostrarExito('Orden de comercios actualizado.')
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
      onCambio?.()
    } catch (causa) {
      setLista(snapshotPrevio)
      setError(
        causa instanceof ErrorComercio ? causa.message : 'No pudimos guardar el nuevo orden.',
      )
    } finally {
      setReordenando(false)
    }
  }

  async function crearComercio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    setError('')
    setExito('')
    setGuardando(true)
    try {
      const creado = await comercios.crear({
        nombre,
        categoriaSugeridaId: categoriaId || null,
      })
      setLista((prev) =>
        [...prev, creado].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')),
      )
      setNombre('')
      setCategoriaId('')
      setAbierto(false)
      mostrarExito(`Agregamos "${creado.nombre}" a comercios frecuentes.`)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorComercio ? causa.message : 'No pudimos guardar el comercio.',
      )
    } finally {
      setGuardando(false)
    }
  }

  async function guardarEdicion(e: FormEvent<HTMLFormElement>, comercioId: string) {
    e.preventDefault()
    if (guardando) return
    setError('')
    setExito('')
    setGuardando(true)
    try {
      const actualizado = await comercios.editar({
        comercioId,
        nombre: editNombre,
        categoriaSugeridaId: editCategoriaId || null,
      })
      setLista((prev) => prev.map((c) => (c.id === comercioId ? actualizado : c)))
      setEditandoId(null)
      mostrarExito(`Actualizamos "${actualizado.nombre}".`)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorComercio ? causa.message : 'No pudimos actualizar el comercio.',
      )
    } finally {
      setGuardando(false)
    }
  }

  async function alternarActivo(comercio: ComercioFrecuenteItem) {
    if (cambiandoId) return
    setError('')
    setExito('')
    setCambiandoId(comercio.id)
    try {
      const res = await comercios.cambiarActivo(comercio.id, !comercio.activo)
      setLista((prev) =>
        prev.map((c) => (c.id === comercio.id ? { ...c, activo: res.activo } : c)),
      )
      if (editandoId === comercio.id) setEditandoId(null)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorComercio ? causa.message : 'No pudimos actualizar este comercio.',
      )
    } finally {
      setCambiandoId(null)
    }
  }

  async function confirmarEliminar() {
    if (!eliminando || borrandoId) return
    const comercio = eliminando
    setBorrandoId(comercio.id)
    setError('')
    setExito('')
    try {
      await comercios.eliminar(comercio.id)
      setLista((prev) => prev.filter((c) => c.id !== comercio.id))
      if (editandoId === comercio.id) setEditandoId(null)
      setEliminando(null)
      mostrarExito(`Eliminamos "${comercio.nombre}" de comercios frecuentes.`)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorComercio ? causa.message : 'No pudimos eliminar el comercio.',
      )
      setEliminando(null)
    } finally {
      setBorrandoId(null)
    }
  }

  function iniciarArrastre(e: PointerEvent<HTMLButtonElement>, comercioId: string) {
    if (reordenando || activos.length < 2) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const ul = listaActivosRef.current
    if (!ul) return
    const nodos = [...ul.querySelectorAll<HTMLLIElement>('li[data-comercio-id]')]
    const rects = nodos.map((n) => n.getBoundingClientRect())
    const indiceOrigen = activos.findIndex((c) => c.id === comercioId)
    if (indiceOrigen === -1 || rects.length !== activos.length) return

    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      // Ignorar en entornos de prueba.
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
      id: comercioId,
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
      id: comercioId,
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
    const actual = listaRef.current
    const activosActuales = actual.filter((c) => c.activo)
    const reordenados = moverElemento(activosActuales, estado.indiceOrigen, estado.indiceDestino)
    const nuevosIds = reordenados.map((c) => c.id)
    setLista(aplicarNuevoOrdenActivos(actual, nuevosIds))
    void guardarOrden(nuevosIds, actual)
  }

  function manejarTeclaOrden(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (reordenando) return
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const destino = e.key === 'ArrowUp' ? idx - 1 : idx + 1
    if (destino < 0 || destino >= activos.length) return
    e.preventDefault()
    const snapshot = lista
    const nuevosIds = activos.map((c) => c.id)
    ;[nuevosIds[idx], nuevosIds[destino]] = [nuevosIds[destino]!, nuevosIds[idx]!]
    setLista((prev) => aplicarNuevoOrdenActivos(prev, nuevosIds))
    void guardarOrden(nuevosIds, snapshot)
  }

  function sugerirCategoriaPorClave(clave: string): string {
    const match = categorias.find((c) => normalizarTexto(c.nombre).includes(clave))
    return match?.id ?? ''
  }

  return (
    <section id="comercios" aria-labelledby="comercios-titulo" className="flex flex-col gap-3">
      <EncabezadoSeccion
        id="comercios-titulo"
        titulo="Comercios frecuentes"
        accion={
          <Boton
            variante="secundario"
            tamano="sm"
            icono={<Mas />}
            aria-label="Agregar comercio"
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
          <form className="flex flex-col gap-3" onSubmit={(e) => void crearComercio(e)} noValidate>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Atajos rápidos de comercios"
            >
              {ATAJOS_COMERCIOS_SUGERIDOS.map((atajo) => {
                const idVisual = identidadComercio(atajo.nombre)
                const Logo = idVisual.Logo
                return (
                  <ChipSeleccion
                    key={atajo.nombre}
                    seleccionado={nombre === atajo.nombre}
                    etiqueta={`Usar ${atajo.nombre}`}
                    icono={
                      <AvatarMarca
                        nombre={atajo.nombre}
                        color={idVisual.fondo}
                        logo={Logo ? <Logo className="size-3.5" /> : undefined}
                        tamano={24}
                        forma="circulo"
                      />
                    }
                    onClick={() => {
                      setNombre(atajo.nombre)
                      setCategoriaId(sugerirCategoriaPorClave(atajo.categoriaSugerida))
                    }}
                  >
                    {atajo.nombre}
                  </ChipSeleccion>
                )
              })}
            </div>

            <Campo
              id="comercio-nuevo-nombre"
              etiqueta="Nombre del comercio"
              ayuda="Los comercios reconocidos (D1, Éxito, Carulla, Amazon…) muestran su logo por el nombre; los demás usan su inicial."
            >
              <Entrada
                type="text"
                maxLength={80}
                placeholder="Ej. Dollarcity, Crepes & Waffles, Jumbo"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                disabled={guardando}
                required
              />
            </Campo>

            <Campo id="comercio-nueva-categoria" etiqueta="Categoría sugerida (opcional)">
              <Selector
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                disabled={guardando}
                opciones={[
                  { valor: '', etiqueta: 'Sin categoría fija' },
                  ...categorias.map((c) => ({ valor: c.id, etiqueta: c.nombre })),
                ]}
              />
            </Campo>

            <Boton type="submit" cargando={guardando} anchoCompleto>
              Guardar comercio
            </Boton>
          </form>
        </Panel>
      ) : null}

      {cargando ? (
        <EsqueletoLista filas={3} />
      ) : activos.length === 0 ? (
        <EstadoVacio
          icono={<IconoCompra />}
          titulo="Sin comercios frecuentes"
          accion={{
            etiqueta: 'Agregar comercio',
            onClick: () => {
              setAbierto(true)
              setError('')
            },
          }}
        >
          Los comercios frecuentes son atajos en Compra rápida.
        </EstadoVacio>
      ) : (
        <>
          {activos.length > 1 ? (
            <p className={claseAyudaCampo}>
              Arrastra desde el asa para ordenar los atajos de Comercio en Compra rápida.
            </p>
          ) : null}
          <Lista etiqueta="Comercios frecuentes">
            <ul ref={listaActivosRef} role="none" className="m-0 list-none p-0">
              {activos.map((comercio, indice) => {
                const idVisual = identidadComercio(comercio.nombre)
                const Logo = idVisual.Logo
                const siendoArrastrado = arrastre?.id === comercio.id
                const desplazamientoHermano =
                  arrastre && !siendoArrastrado
                    ? calcularDesplazamientoHermano(
                        indice,
                        arrastre.indiceOrigen,
                        arrastre.indiceDestino,
                        arrastre.pasoPx,
                      )
                    : 0
                const categoriaNombre = comercio.categoriaSugeridaId
                  ? categoriasPorId.get(comercio.categoriaSugeridaId)
                  : null
                const editando = editandoId === comercio.id
                const acciones: ItemMenuAccion[] = [
                  {
                    etiqueta: 'Editar',
                    ariaLabel: `Editar ${comercio.nombre}`,
                    icono: <Editar />,
                    deshabilitado: guardando || reordenando || cambiandoId === comercio.id,
                    onSelect: () => {
                      setError('')
                      setEditandoId(comercio.id)
                      setEditNombre(comercio.nombre)
                      setEditCategoriaId(comercio.categoriaSugeridaId ?? '')
                    },
                  },
                  {
                    etiqueta: 'Archivar',
                    ariaLabel: `Archivar ${comercio.nombre}`,
                    icono: <Archivar />,
                    deshabilitado: guardando || reordenando || cambiandoId === comercio.id,
                    onSelect: () => void alternarActivo(comercio),
                  },
                  {
                    etiqueta: 'Eliminar',
                    ariaLabel: `Eliminar ${comercio.nombre}`,
                    icono: <Papelera />,
                    peligro: true,
                    deshabilitado:
                      guardando || reordenando || cambiandoId === comercio.id || borrandoId === comercio.id,
                    onSelect: () => setEliminando(comercio),
                  },
                ]

                return (
                  <li
                    key={comercio.id}
                    data-comercio-id={comercio.id}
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
                          etiqueta={`Reordenar ${comercio.nombre}`}
                          disabled={reordenando}
                          onPointerDown={(e) => iniciarArrastre(e, comercio.id)}
                          onPointerMove={moverArrastre}
                          onPointerUp={finalizarArrastre}
                          onPointerCancel={finalizarArrastre}
                          onLostPointerCapture={finalizarArrastre}
                          onKeyDown={(e) => manejarTeclaOrden(e, indice)}
                        />
                      ) : null}

                      <span
                        className={`flex min-w-0 flex-1 items-center gap-2.5 ${
                          arrastre ? 'pointer-events-none select-none' : ''
                        }`.trim()}
                      >
                        <AvatarMarca
                          nombre={comercio.nombre}
                          color={idVisual.fondo}
                          logo={Logo ? <Logo className="size-4" /> : undefined}
                          tamano={32}
                          forma="circulo"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-medium leading-snug text-hogar-tinta break-words">
                            {comercio.nombre}
                          </span>
                          <span className="mt-0.5 block text-sm leading-snug text-hogar-tinta-suave break-words">
                            {categoriaNombre ?? 'Sin categoría fija'}
                          </span>
                        </span>
                      </span>

                      <MenuAcciones
                        etiqueta={`Acciones de ${comercio.nombre}`}
                        items={acciones}
                      />
                    </div>

                    {editando ? (
                      <form
                        className="flex flex-col gap-2.5 border-t border-hogar-borde bg-hogar-superficie-suave px-3 py-3"
                        onSubmit={(e) => void guardarEdicion(e, comercio.id)}
                        noValidate
                      >
                        <Campo id="comercio-editar-nombre" etiqueta="Nombre">
                          <Entrada
                            type="text"
                            maxLength={80}
                            value={editNombre}
                            onChange={(e) => setEditNombre(e.target.value)}
                            disabled={guardando}
                            required
                          />
                        </Campo>
                        <Campo id="comercio-editar-categoria" etiqueta="Categoría sugerida">
                          <Selector
                            value={editCategoriaId}
                            onChange={(e) => setEditCategoriaId(e.target.value)}
                            disabled={guardando}
                            opciones={[
                              { valor: '', etiqueta: 'Sin categoría fija' },
                              ...categorias.map((c) => ({ valor: c.id, etiqueta: c.nombre })),
                            ]}
                          />
                        </Campo>
                        <div className="flex flex-wrap justify-end gap-2">
                          <Boton
                            variante="secundario"
                            tamano="sm"
                            disabled={guardando}
                            onClick={() => setEditandoId(null)}
                          >
                            Cancelar
                          </Boton>
                          <Boton type="submit" tamano="sm" cargando={guardando}>
                            Guardar cambios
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
        <Desplegable titulo={`Comercios archivados (${archivados.length})`}>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {archivados.map((comercio) => (
              <li key={comercio.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 text-base text-hogar-tinta break-words">
                  {comercio.nombre}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <Boton
                    variante="secundario"
                    tamano="sm"
                    disabled={cambiandoId === comercio.id || borrandoId === comercio.id}
                    onClick={() => void alternarActivo(comercio)}
                  >
                    Reactivar
                  </Boton>
                  <BotonEliminar
                    etiqueta={`Eliminar ${comercio.nombre}`}
                    disabled={borrandoId === comercio.id}
                    onClick={() => setEliminando(comercio)}
                  />
                </span>
              </li>
            ))}
          </ul>
        </Desplegable>
      ) : null}

      <DialogoConfirmacion
        abierto={eliminando !== null}
        titulo={`¿Eliminar «${eliminando?.nombre ?? 'este comercio'}»?`}
        mensaje="Dejará de aparecer en Compra rápida. Las compras anteriores no cambian."
        confirmar={borrandoId ? 'Eliminando…' : 'Eliminar'}
        onConfirmar={() => void confirmarEliminar()}
        onCancelar={() => {
          if (!borrandoId) setEliminando(null)
        }}
      />
    </section>
  )
}
