import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { compararOrdenDeCompra, type ObligacionDeCompra } from '../../app/compraRapida'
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
import { SelectorMarca } from './SelectorMarca'
import { useArrastreReordenable } from './useArrastreReordenable'
import { Alerta, Archivar, Check, Editar, Mas, Banco, Papelera } from '../Iconos'
import type { ItemMenuAccion } from '../sistema'

type FilaDeCompra =
  | { clase: 'medio'; id: string; nombre: string; medio: MedioDePagoItem }
  | { clase: 'obligacion'; id: string; nombre: string; obligacion: ObligacionDeCompra }

type Listas = { medios: MedioDePagoItem[]; obligaciones: ObligacionDeCompra[] }

function etiquetaObligacion(obligacion: ObligacionDeCompra): string {
  if (obligacion.tipo === 'prestamo') return 'Préstamo'
  return obligacion.pagoLibre ? 'Tarjeta de crédito con pago mensual' : 'Tarjeta de crédito con cuotas'
}

/** Active methods and obligations in the same order Compra shows them. */
function armarFilas({ medios, obligaciones }: Listas): FilaDeCompra[] {
  return [
    ...medios.filter((medio) => medio.activo).map((medio) => ({
      tipo: 'medio' as const,
      nombre: medio.nombre,
      orden: medio.orden,
      fila: { clase: 'medio' as const, id: medio.id, nombre: medio.nombre, medio },
    })),
    ...obligaciones.map((obligacion) => ({
      tipo: obligacion.tipo,
      nombre: obligacion.nombre,
      orden: obligacion.orden,
      fila: { clase: 'obligacion' as const, id: obligacion.id, nombre: obligacion.nombre, obligacion },
    })),
  ]
    .sort(compararOrdenDeCompra)
    .map(({ fila }) => fila)
}

export function TarjetaMediosDePago({
  hogar,
  mediosDePago,
  onCambio,
  onEditarObligacion,
}: {
  hogar: Hogar
  mediosDePago: MediosDePagoPort
  onCambio?: () => void
  /** Opens the obligation where it lives; the catalog never edits a copy. */
  onEditarObligacion?: ((obligacion: ObligacionDeCompra) => void) | undefined
}) {
  const [medios, setMedios] = useState<MedioDePagoItem[]>([])
  const [obligaciones, setObligaciones] = useState<ObligacionDeCompra[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState<TipoMedioPago | 'debito'>('cuenta')
  const [duenoSeleccionado, setDuenoSeleccionado] = useState<string>(hogar.miembroActual.id)
  const [marca, setMarca] = useState<string | null>(null)
  const [editMarca, setEditMarca] = useState<string | null>(null)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editNombre, setEditNombre] = useState('')
  const [editDebito, setEditDebito] = useState(false)
  const [editDueno, setEditDueno] = useState<string>(hogar.miembroActual.id)
  const [guardandoEdicion, setGuardandoEdicion] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [cambiandoId, setCambiandoId] = useState<string | null>(null)
  const [porEliminar, setPorEliminar] = useState<MedioDePagoItem | null>(null)
  const [reordenando, setReordenando] = useState(false)
  /** Positions are shared: saving only the list that loaded would move the other one. */
  const [listaIncompleta, setListaIncompleta] = useState(false)
  const ordenBloqueado = reordenando || listaIncompleta
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const notificaciones = useNotificacionesOpcional()
  function mostrarExito(mensaje: string) {
    setExito(mensaje)
    notificaciones?.publicar({ mensaje, variante: 'exito' })
  }
  const listasRef = useRef<Listas>({ medios, obligaciones })
  listasRef.current = { medios, obligaciones }

  useEffect(() => {
    let vigente = true
    setCargando(true)
    setListaIncompleta(false)
    // Each list fails on its own: an unavailable one must not hide the other.
    void Promise.allSettled([
      mediosDePago.listar(hogar.id),
      mediosDePago.listarObligaciones?.(hogar.id) ?? Promise.resolve([]),
    ]).then(([resMedios, resObligaciones]) => {
      if (!vigente) return
      setMedios(resMedios.status === 'fulfilled' ? resMedios.value : [])
      setObligaciones(resObligaciones.status === 'fulfilled' ? resObligaciones.value : [])
      const fallo = [resMedios, resObligaciones].find((res) => res.status === 'rejected')
      if (fallo?.status === 'rejected') {
        setListaIncompleta(true)
        setError(
          fallo.reason instanceof ErrorMedioDePago
            ? fallo.reason.message
            : 'No pudimos cargar los medios de pago.',
        )
      }
      setCargando(false)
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

  /** Same rule as the server: only the future owner or an admin saves the logo. */
  function puedeElegirLogo(duenoId: string): boolean {
    return (
      mediosDePago.elegirMarca !== undefined &&
      (duenoId === hogar.miembroActual.id || hogar.miembroActual.rol === 'admin')
    )
  }

  function etiquetaFilaObligacion(obligacion: ObligacionDeCompra): string {
    const dueno = obligacion.ownerMiembroId
      ? (nombresMiembro.get(obligacion.ownerMiembroId) ?? 'Un miembro')
      : 'Hogar'
    const personal = obligacion.ambito === 'personal' ? ' · Personal' : ''
    return `${dueno} · ${etiquetaObligacion(obligacion)}${personal}`
  }

  function accionesObligacion(obligacion: ObligacionDeCompra): ItemMenuAccion[] {
    if (!onEditarObligacion) return []
    return [
      {
        etiqueta: obligacion.ambito === 'personal' ? 'Ver en Obligaciones' : 'Editar obligación',
        icono: <Editar />,
        onSelect: () => onEditarObligacion(obligacion),
      },
    ]
  }

  function accionesMedio(medio: MedioDePagoItem): ItemMenuAccion[] {
    if (!puedeModificar(medio)) return []
    return [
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
  }

  /** Saves the logo after the method; a failed logo never loses the method. */
  async function guardarMarca(
    medio: MedioDePagoItem,
    elegida: string | null,
  ): Promise<MedioDePagoItem> {
    if (!mediosDePago.elegirMarca || elegida === (medio.marca ?? null)) return medio
    try {
      const guardada = await mediosDePago.elegirMarca(medio.id, elegida)
      return { ...medio, marca: guardada.marca }
    } catch {
      setError(`Guardamos "${medio.nombre}", pero no su logo. Elígelo de nuevo desde Editar.`)
      return medio
    }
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
      const nuevo = await mediosDePago.crear({
        nombre,
        tipo: tipo === 'debito' ? 'cuenta' : tipo,
        ownerTipo: esHogar ? 'hogar' : 'miembro',
        ...(esOtroMiembro ? { ownerMiembroId: duenoSeleccionado } : {}),
        ...(tipo === 'debito' ? { esDebito: true } : {}),
      })
      const creado = await guardarMarca(
        nuevo,
        puedeElegirLogo(duenoSeleccionado) ? marca : null,
      )
      setMedios((prev) =>
        [...prev, creado].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')),
      )
      setNombre('')
      setMarca(null)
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
    setEditMarca(medio.marca ?? null)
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
      const editado = await mediosDePago.editar({
        medioId: medio.id,
        nombre: editNombre,
        ownerTipo: esHogar ? 'hogar' : 'miembro',
        ownerMiembroId: esHogar ? null : editDueno,
        ...(medio.tipo === 'cuenta' && editDebito !== Boolean(medio.esDebito) ? { esDebito: editDebito } : {}),
      })
      // `editar` no devuelve la marca: se conserva la que ya tenía la fila.
      const actualizado = await guardarMarca(
        { ...editado, marca: medio.marca ?? null },
        puedeElegirLogo(editDueno) ? editMarca : (medio.marca ?? null),
      )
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

  const filas = armarFilas({ medios, obligaciones })
  const archivados = medios.filter((m) => !m.activo)

  function aplicarNuevoOrden(idsOrdenados: readonly string[]) {
    const conPosicion = <T extends { id: string }>(item: T): T => {
      const orden = idsOrdenados.indexOf(item.id)
      return orden === -1 ? item : { ...item, orden }
    }
    setMedios((prev) => prev.map(conPosicion))
    setObligaciones((prev) => prev.map(conPosicion))
  }

  async function guardarOrden(idsOrdenados: string[], snapshotPrevio: Listas) {
    setReordenando(true)
    setError('')
    setExito('')
    try {
      if (snapshotPrevio.obligaciones.length > 0 && mediosDePago.reordenarConObligaciones) {
        await mediosDePago.reordenarConObligaciones(idsOrdenados)
      } else {
        await mediosDePago.reordenar(idsOrdenados)
      }
      mostrarExito('Orden de medios actualizado.')
      notificarCatalogoActualizado()
      onCambio?.()
    } catch (causa) {
      setMedios(snapshotPrevio.medios)
      setObligaciones(snapshotPrevio.obligaciones)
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
      ids: filas.map((fila) => fila.id),
      fila: 'li[data-medio-id]',
      deshabilitado: ordenBloqueado,
      onReordenar: (nuevosIds) => {
        const actual = listasRef.current
        aplicarNuevoOrden(nuevosIds)
        void guardarOrden([...nuevosIds], actual)
      },
    })

  function manejarTeclaOrden(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (ordenBloqueado) return
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const destino = e.key === 'ArrowUp' ? idx - 1 : idx + 1
    if (destino < 0 || destino >= filas.length) return
    e.preventDefault()
    const snapshot = listasRef.current
    const nuevosIds = filas.map((fila) => fila.id)
    ;[nuevosIds[idx], nuevosIds[destino]] = [nuevosIds[destino]!, nuevosIds[idx]!]
    aplicarNuevoOrden(nuevosIds)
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
        titulo="Medios de pago"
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

            {puedeElegirLogo(duenoSeleccionado) ? (
              <SelectorMarca
                clase="medio"
                nombre={nombre}
                tipo={tipo === 'debito' ? 'cuenta' : tipo}
                valor={marca}
                onCambio={setMarca}
                disabled={guardando}
              />
            ) : null}

            <Boton type="submit" cargando={guardando} anchoCompleto>
              Guardar medio de pago
            </Boton>
          </form>
        </Panel>
      ) : null}

      {cargando ? (
        <EsqueletoLista filas={2} />
      ) : filas.length === 0 ? (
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
          {filas.length > 1 && !listaIncompleta ? (
            <p className={claseAyudaCampo}>
              Arrastra desde el asa para elegir el orden en que aparecen al registrar compras.
            </p>
          ) : null}
          <Lista etiqueta="Medios de pago">
            <ul ref={listaActivosRef} role="none" className="m-0 list-none p-0">
              {filas.map((fila, indice) => {
                const medio = fila.clase === 'medio' ? fila.medio : null
                const siendoArrastrado = arrastre?.id === fila.id
                const desplazamientoHermano =
                  arrastre && !siendoArrastrado
                    ? calcularDesplazamientoHermano(
                        indice,
                        arrastre.indiceOrigen,
                        arrastre.indiceDestino,
                        arrastre.pasoPx,
                      )
                    : 0
                const editando = medio !== null && editandoId === medio.id
                const detalle =
                  fila.clase === 'medio'
                    ? `${etiquetaDueno(fila.medio)} · ${fila.medio.esDebito ? 'Débito' : fila.medio.tipo === 'efectivo' ? 'Efectivo' : 'Cuenta'}`
                    : etiquetaFilaObligacion(fila.obligacion)
                const acciones =
                  fila.clase === 'medio'
                    ? accionesMedio(fila.medio)
                    : accionesObligacion(fila.obligacion)

                return (
                  <li
                    key={fila.id}
                    data-medio-id={fila.id}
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
                      {filas.length > 1 ? (
                        <AsaReordenar
                          etiqueta={`Reordenar ${fila.nombre}`}
                          disabled={ordenBloqueado}
                          onPointerDown={(e) => iniciar(e, fila.id)}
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
                          nombre={fila.nombre}
                          tipo={fila.clase === 'medio' ? fila.medio.tipo : fila.obligacion.tipo}
                          marca={fila.clase === 'medio' ? fila.medio.marca : null}
                          medioId={fila.id}
                          variante="mini"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-medium leading-snug text-hogar-tinta break-words">
                            {fila.nombre}
                          </span>
                          <span className="mt-0.5 block text-sm leading-snug text-hogar-tinta-suave break-words">
                            {detalle}
                          </span>
                        </span>
                      </span>

                      {acciones.length > 0 ? (
                        <MenuAcciones etiqueta={`Acciones de ${fila.nombre}`} items={acciones} />
                      ) : null}
                    </div>

                    {medio && editando ? (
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
                        {puedeElegirLogo(editDueno) ? (
                          <SelectorMarca
                            clase="medio"
                            nombre={editNombre}
                            tipo={medio.tipo}
                            valor={editMarca}
                            onCambio={setEditMarca}
                            disabled={guardandoEdicion}
                          />
                        ) : null}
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
