import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { type ItemListaVista, type LineaCarrito, type SugerenciaLista } from '../../app/lista'
import { seccionDe } from '../../domain/lista'
import { SECCIONES_LISTA, sugerirSeccion, type SeccionLista } from '../../domain/seccionesLista'
import { useCompraRapidaOpcional } from '../compraRapida/ContextoCompraRapida'
import { Alerta, Check, IconoLista, Info, Mas, Reloj } from '../Iconos'
import { ShellApp } from '../ShellApp'
import {
  Aviso,
  Boton,
  BotonEliminar,
  BotonIcono,
  Campo,
  claseAyudaCampo,
  Desplegable,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLista,
  EstadoVacio,
  FilaLista,
  HojaInferior,
  Lista,
  MenuAcciones,
  Panel,
  Selector,
  useConfirmacion,
} from '../sistema'
import { useLista } from './ContextoLista'

/** Lo que la compra deja al volver a la lista (S4, S8, carrito). */
export type CompraGuardadaState = {
  /** Lote que originó este regreso: solo ese lote decide el carrito (S8). */
  loteId: string
  itemListaIds: string[]
  /** Vínculos que el servidor o el dispositivo descartaron antes de guardar. */
  descartados?: number | undefined
  /** Fallos por insumo del ajuste al 100 % ofrecido después de guardar. */
  ajusteFallos?: string[] | undefined
}

type AvisoCompra = { tono: 'ambar' | 'peligro' | 'indigo'; mensaje: string }

/** Reintento único para confirmar que la compra salió del outbox (5 s + margen). */
const ESPERA_REINTENTO_MS = 6000

export function PantallaLista() {
  const {
    hogar,
    controlador,
    vista,
    cargando,
    errorCarga,
    recargar,
    refrescarLocal,
  } = useLista()
  const compra = useCompraRapidaOpcional()
  const compraControlador = compra?.controlador ?? null
  const location = useLocation()
  const navigate = useNavigate()
  const { confirmar, dialogo } = useConfirmacion()

  const [nombre, setNombre] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [seccion, setSeccion] = useState<SeccionLista>(() => sugerirSeccion(''))
  // La sugerencia sigue al nombre hasta que la persona elige un pasillo.
  const [seccionManual, setSeccionManual] = useState(false)
  const [moviendo, setMoviendo] = useState<ItemListaVista | null>(null)
  const [agregando, setAgregando] = useState(false)
  const [avisoError, setAvisoError] = useState('')
  const [avisoExito, setAvisoExito] = useState('')
  const [avisoCompra, setAvisoCompra] = useState<AvisoCompra | null>(null)
  const [avisoDescartados, setAvisoDescartados] = useState<AvisoCompra | null>(null)
  const [avisoVinculos, setAvisoVinculos] = useState('')
  const [fallosAjuste, setFallosAjuste] = useState<string[]>([])
  const [compraGuardada, setCompraGuardada] = useState<CompraGuardadaState | null>(null)
  const procesadoRef = useRef(false)

  // El servidor deja el aviso de vínculos descartados en el outbox de compras:
  // se muestra también aquí, sin bloquear, aunque no se vuelva de una compra.
  useEffect(() => {
    const aviso = compra?.sync?.rechazados.find(
      (rechazo) => rechazo.codigo === 'vinculos_lista_descartados',
    )
    if (aviso) setAvisoVinculos(aviso.motivo)
  }, [compra?.sync])

  // La compra recién guardada deja su estado de navegación: se lee una vez y se
  // revisa si ya se puede vaciar el carrito (nunca antes de que deje de estar
  // pendiente ni tras un rechazo, S8).
  useEffect(() => {
    const estado = (location.state as { compraGuardada?: CompraGuardadaState } | null)
      ?.compraGuardada
    if (!estado || procesadoRef.current) return
    procesadoRef.current = true
    setCompraGuardada(estado)
    if (estado.descartados && estado.descartados > 0) {
      setAvisoDescartados({
        tono: 'ambar',
        mensaje:
          estado.descartados === 1
            ? 'La compra se guardó, pero 1 ítem de la lista ya no existía y no se vinculó.'
            : `La compra se guardó, pero ${estado.descartados} ítems de la lista ya no existían y no se vincularon.`,
      })
    }
    if (estado.ajusteFallos && estado.ajusteFallos.length > 0) {
      setFallosAjuste(estado.ajusteFallos)
    }
  }, [location.state])

  useEffect(() => {
    const pendiente = compraGuardada
    if (!pendiente) return
    const itemListaIds = pendiente.itemListaIds
    const loteId = pendiente.loteId
    let cancelado = false
    let temporizador: ReturnType<typeof setTimeout> | null = null

    async function revisar() {
      if (!compraControlador) return
      const sync = await compraControlador.sincronizacion().catch(() => null)
      if (cancelado || !sync) return
      const avisoLista = sync.rechazados.find(
        (rechazo) => rechazo.codigo === 'vinculos_lista_descartados',
      )
      if (avisoLista) setAvisoVinculos(avisoLista.motivo)

      // Solo el lote guardado decide: un rechazo histórico de otra compra no
      // impide limpiar un carrito ya confirmado (S8).
      const rechazo = sync.rechazados.find(
        (r) => r.loteId === loteId && r.codigo === 'item_lista_inexistente',
      )
      if (rechazo) {
        setAvisoCompra({
          tono: 'peligro',
          mensaje:
            rechazo.motivo ||
            'La compra no se registró porque un ítem de la lista ya no existe. Revisa y reintenta.',
        })
        return
      }
      // La compra aplicada se confirma en la derivación de la lista: si sus
      // ítems ya son comprados, el lote salió aunque otros sigan pendientes.
      const actual = await controlador.cargar().catch(() => null)
      const comprados = actual ? new Set(actual.comprados.map((item) => item.item.id)) : null
      const todosComprados =
        comprados !== null &&
        itemListaIds.length > 0 &&
        itemListaIds.every((id) => comprados.has(id))
      if (todosComprados) {
        await controlador.limpiarCarrito()
        setCompraGuardada(null)
        setAvisoCompra(null)
        recargar()
        return
      }
      if (sync.pendientes > 0) {
        setAvisoCompra({
          tono: 'indigo',
          mensaje:
            'La compra aún se está sincronizando. El carrito se conserva por si hay que reintentar.',
        })
        temporizador = setTimeout(() => {
          void revisar()
        }, ESPERA_REINTENTO_MS)
        return
      }
      setAvisoCompra({
        tono: 'indigo',
        mensaje:
          'La compra ya no está pendiente, pero la lista todavía no confirma sus ítems. El carrito se conserva para reintentar.',
      })
    }

    void revisar()
    return () => {
      cancelado = true
      if (temporizador) clearTimeout(temporizador)
    }
  }, [compraControlador, compraGuardada, controlador, recargar])

  function mensajeDe(causa: unknown, porDefecto: string) {
    return causa instanceof Error ? causa.message : porDefecto
  }

  async function alternarCarrito(item: ItemListaVista) {
    setAvisoError('')
    setAvisoExito('')
    try {
      // El carrito es local: se repinta sin ir al servidor.
      if (item.enCarrito) await controlador.desmarcarCarrito(item.item.id)
      else await controlador.marcarEnCarrito(item.item.id)
      await refrescarLocal()
    } catch (causa) {
      setAvisoError(mensajeDe(causa, 'No pudimos actualizar el carrito.'))
    }
  }

  async function agregarSugerencia(sugerencia: SugerenciaLista) {
    setAvisoError('')
    try {
      const resultado = await controlador.agregarSugerencia(sugerencia.item)
      // Local primero: aparece ya; el envío y la revalidación van detrás.
      await refrescarLocal()
      if (resultado.sinConexion) {
        setAvisoExito('Sugerencia agregada. Se sincroniza al recuperar la conexión.')
      }
      recargar()
    } catch (causa) {
      setAvisoError(mensajeDe(causa, 'No pudimos agregar la sugerencia.'))
    }
  }

  async function pedirEliminar(item: ItemListaVista) {
    const confirmado = await confirmar({
      titulo: `¿Eliminar «${item.item.nombre}»?`,
      mensaje: 'Se quita de la lista del hogar. Si ya se compró, la compra no cambia.',
      confirmar: 'Eliminar',
    })
    if (!confirmado) return
    setAvisoError('')
    setAvisoExito('')
    const resultado = await controlador.eliminarItem(item.item.id)
    if (resultado.estado === 'eliminado') {
      await refrescarLocal()
      if (resultado.sinConexion) {
        setAvisoExito('Ítem eliminado. Se sincroniza al recuperar la conexión.')
      }
      recargar()
      return
    }
    // Conflicto o error: nunca se sobrescribe en silencio; se recarga la verdad.
    setAvisoError(resultado.mensaje)
    recargar()
  }

  async function moverASeccion(item: ItemListaVista, destino: SeccionLista) {
    setAvisoError('')
    setAvisoExito('')
    try {
      const resultado = await controlador.moverSeccion(item.item.id, destino)
      setMoviendo(null)
      if (resultado.estado === 'error') {
        setAvisoError(resultado.mensaje)
        recargar()
        return
      }
      // Local primero: el grupo cambia ya; el envío va detrás.
      await refrescarLocal()
      if (resultado.sinConexion) {
        setAvisoExito('Sección cambiada. Se sincroniza al recuperar la conexión.')
      }
      recargar()
    } catch (causa) {
      setMoviendo(null)
      setAvisoError(mensajeDe(causa, 'No pudimos mover el ítem.'))
    }
  }

  async function agregar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!nombre.trim()) {
      setAvisoError('Ingresa el nombre del ítem.')
      return
    }
    setAgregando(true)
    setAvisoError('')
    setAvisoExito('')
    try {
      const resultado = await controlador.agregarItem({ nombre, cantidad, seccion })
      setNombre('')
      setCantidad('')
      // Tras agregar, la sugerencia vuelve a mandar sobre la sección.
      setSeccion(sugerirSeccion(''))
      setSeccionManual(false)
      // Local primero: el ítem aparece ya; el envío y la revalidación van detrás.
      await refrescarLocal()
      if (resultado.sinConexion) {
        setAvisoExito('Ítem guardado en el dispositivo. Se sincroniza al recuperar la conexión.')
      }
      recargar()
    } catch (causa) {
      setAvisoError(mensajeDe(causa, 'No pudimos agregar el ítem.'))
    } finally {
      setAgregando(false)
    }
  }

  function registrarCompra() {
    if (!vista || vista.carrito.length === 0) return
    const items: LineaCarrito[] = vista.carrito
    navigate('/compra', { state: { lista: { items } } })
  }

  const pendientes = vista?.pendientes ?? []
  const carrito = vista?.carrito.length ?? 0
  const estadoConexion = vista?.sinConexion
  const subtitulo =
    vista === null
      ? 'Compartida con tu hogar'
      : `${pendientes.length} ${pendientes.length === 1 ? 'ítem pendiente' : 'ítems pendientes'}`

  return (
    <ShellApp
      titulo="Lista de mercado"
      subtitulo={subtitulo}
      volverA="/compra"
      etiquetaVolver="Volver a Compra rápida"
      etiquetaBarraAccion="Registrar la compra de la lista"
      barraAccion={
        <Boton
          anchoCompleto
          disabled={carrito === 0}
          data-sin-scroll
          onClick={registrarCompra}
        >
          {carrito > 0 ? `Registrar compra (${carrito})` : 'Registrar compra'}
        </Boton>
      }
    >
      {estadoConexion ? (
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

      {avisoError ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{avisoError}</p>
        </Aviso>
      ) : null}

      {avisoExito ? (
        <p className="sr-only" role="status" aria-live="polite">
          {avisoExito}
        </p>
      ) : null}

      {avisoDescartados ? (
        <Aviso variante={avisoDescartados.tono} icono={<Info />} role="status">
          <p>{avisoDescartados.mensaje}</p>
        </Aviso>
      ) : null}

      {avisoVinculos ? (
        <Aviso variante="ambar" icono={<Info />} role="status">
          <p>{avisoVinculos}</p>
        </Aviso>
      ) : null}

      {avisoCompra ? (
        <Aviso
          variante={avisoCompra.tono}
          icono={avisoCompra.tono === 'peligro' ? <Alerta /> : <Info />}
          role={avisoCompra.tono === 'peligro' ? 'alert' : 'status'}
        >
          <p>{avisoCompra.mensaje}</p>
        </Aviso>
      ) : null}

      {fallosAjuste.length > 0 ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p className="font-semibold">No pudimos aplicar todos los ajustes de despensa:</p>
          {fallosAjuste.map((mensaje, indice) => (
            <p key={`${mensaje}-${indice}`}>{mensaje}</p>
          ))}
        </Aviso>
      ) : null}

      {vista && vista.sincronizacion.rechazados.length > 0 ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p className="font-semibold">La sincronización rechazó un cambio de la lista:</p>
          <p>{vista.sincronizacion.rechazados[0]?.motivo}</p>
        </Aviso>
      ) : vista && vista.sinConexion && vista.sincronizacion.pendientes > 0 ? (
        // En línea un cambio sale en segundos: el aviso solo informa sin conexión.
        <p className={claseAyudaCampo} role="status">
          {vista.sincronizacion.pendientes}{' '}
          {vista.sincronizacion.pendientes === 1 ? 'cambio pendiente' : 'cambios pendientes'} por
          sincronizar
        </p>
      ) : null}

      {!vista ? (
        cargando ? (
          <EsqueletoLista filas={4} />
        ) : null
      ) : (
        <>
          {vista.sugerencias.length > 0 ? (
            <section aria-labelledby="lista-sugerencias-heading" className="flex flex-col gap-3">
              <EncabezadoSeccion
                id="lista-sugerencias-heading"
                titulo="Sugerencias"
                ayuda={
                  <span className="text-sm text-hogar-tinta-suave">
                    Mascotas en alerta
                  </span>
                }
                valor={
                  <span className="text-sm text-hogar-tinta-suave">
                    {vista.sugerencias.length}
                  </span>
                }
              />
              <Lista etiqueta="Sugerencias de la despensa">
                {vista.sugerencias.map((sugerencia) => (
                  <FilaLista
                    key={sugerencia.item.id}
                    titulo={sugerencia.item.nombre}
                    meta={
                      sugerencia.nivelActual === null
                        ? 'Sin nivel registrado'
                        : `Nivel actual: ${sugerencia.nivelActual} %`
                    }
                    accion={
                      <Boton
                        variante="secundario"
                        tamano="sm"
                        aria-label={`Agregar ${sugerencia.item.nombre} a la lista`}
                        onClick={() => void agregarSugerencia(sugerencia)}
                      >
                        Agregar
                      </Boton>
                    }
                  />
                ))}
              </Lista>
            </section>
          ) : null}

          <section aria-labelledby="lista-pendientes-heading" className="flex flex-col gap-3">
            <EncabezadoSeccion
              id="lista-pendientes-heading"
              titulo="Para comprar"
              valor={
                <span className="text-sm text-hogar-tinta-suave">
                  {vista.pendientes.length}
                </span>
              }
            />
            {vista.pendientes.length > 0 ? (
              <div className="flex flex-col gap-4">
                {vista.secciones.map((grupo) => (
                  <div key={grupo.seccion} className="flex flex-col gap-2">
                    <EncabezadoSeccion nivel="grupo" titulo={grupo.etiqueta} />
                    <Lista etiqueta={`Ítems pendientes de ${grupo.etiqueta}`}>
                      {grupo.items.map((item) => (
                        <FilaLista
                          key={item.item.id}
                          titulo={item.item.nombre}
                          meta={item.item.cantidad ?? undefined}
                          seleccionado={item.enCarrito}
                          accion={
                            <span className="flex items-center gap-1.5">
                              <BotonIcono
                                etiqueta={
                                  item.enCarrito
                                    ? `Quitar ${item.item.nombre} del carrito`
                                    : `Agregar ${item.item.nombre} al carrito`
                                }
                                aria-pressed={item.enCarrito}
                                variante={item.enCarrito ? 'secundario' : 'fantasma'}
                                onClick={() => void alternarCarrito(item)}
                              >
                                {item.enCarrito ? (
                                  <Check className="size-4" />
                                ) : (
                                  <Mas className="size-4" />
                                )}
                              </BotonIcono>
                              <MenuAcciones
                                etiqueta={`Más acciones de ${item.item.nombre}`}
                                items={[
                                  {
                                    etiqueta: 'Mover a sección',
                                    onSelect: () => setMoviendo(item),
                                  },
                                ]}
                              />
                              <BotonEliminar
                                etiqueta={`Eliminar ${item.item.nombre}`}
                                onClick={() => void pedirEliminar(item)}
                              />
                            </span>
                          }
                        />
                      ))}
                    </Lista>
                  </div>
                ))}
              </div>
            ) : (
              <Panel>
                <EstadoVacio icono={<IconoLista />} titulo="La lista está vacía">
                  Agrega lo que falta en casa para registrar la próxima compra del hogar.
                </EstadoVacio>
              </Panel>
            )}
          </section>

          <section aria-labelledby="lista-agregar-heading" className="flex flex-col gap-3">
            <EncabezadoSeccion id="lista-agregar-heading" titulo="Agregar ítem" />
            <form className="flex flex-col gap-3" onSubmit={agregar} noValidate>
              <Campo id="lista-nombre" etiqueta="Ítem">
                <Entrada
                  value={nombre}
                  onChange={(evento) => {
                    setNombre(evento.target.value)
                    if (!seccionManual) setSeccion(sugerirSeccion(evento.target.value))
                  }}
                  placeholder="Ej. Leche"
                  disabled={agregando}
                />
              </Campo>
              <Campo
                id="lista-cantidad"
                etiqueta="Cantidad (opcional)"
                ayuda="Texto libre, por ejemplo 2 kg."
              >
                <Entrada
                  value={cantidad}
                  onChange={(evento) => setCantidad(evento.target.value)}
                  placeholder="Ej. 2 kg"
                  disabled={agregando}
                />
              </Campo>
              <Campo
                id="lista-seccion"
                etiqueta="Sección"
                ayuda="La sugerimos por el nombre y puedes cambiarla."
              >
                <Selector
                  value={seccion}
                  onChange={(evento) => {
                    setSeccion(evento.target.value as SeccionLista)
                    setSeccionManual(true)
                  }}
                  opciones={SECCIONES_LISTA.map(({ id, etiqueta }) => ({
                    valor: id,
                    etiqueta,
                  }))}
                  disabled={agregando}
                />
              </Campo>
              <Boton type="submit" variante="secundario" cargando={agregando} disabled={agregando}>
                Agregar a la lista
              </Boton>
            </form>
          </section>

          {vista.comprados.length > 0 ? (
            <section aria-label="Ítems comprados" className="flex flex-col gap-2">
              <Desplegable titulo={`Comprados (${vista.comprados.length})`}>
                <Lista etiqueta="Ítems comprados de la lista">
                  {vista.comprados.map((item) => (
                    <FilaLista
                      key={item.item.id}
                      titulo={item.item.nombre}
                      meta={item.item.cantidad ?? 'Compra registrada'}
                    />
                  ))}
                </Lista>
              </Desplegable>
            </section>
          ) : null}
        </>
      )}

      {vista ? (
        <p className={claseAyudaCampo}>
          Lista compartida de {hogar.nombre}. Los precios de referencia son estimados y no suman a
          ningún total.
        </p>
      ) : null}

      <HojaInferior
        abierto={moviendo !== null}
        onCerrar={() => setMoviendo(null)}
        titulo={moviendo ? `Mover «${moviendo.item.nombre}» de sección` : 'Mover de sección'}
      >
        <div className="flex flex-col gap-1" aria-label="Secciones de la lista">
          {moviendo
            ? SECCIONES_LISTA.map(({ id, etiqueta }) => {
                const actual = seccionDe(moviendo.item) === id
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={actual ? 'true' : undefined}
                    onClick={() => void moverASeccion(moviendo, id)}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2.5 text-left text-base transition-colors duration-150 ${
                      actual
                        ? 'bg-hogar-primario-suave font-medium text-hogar-primario-fuerte'
                        : 'hover:bg-hogar-superficie-suave'
                    }`}
                  >
                    <span className="min-w-0 break-words">{etiqueta}</span>
                    {actual ? (
                      <span className="shrink-0 text-xs text-hogar-tinta-suave">Actual</span>
                    ) : null}
                  </button>
                )
              })
            : null}
        </div>
      </HojaInferior>

      {dialogo}
    </ShellApp>
  )
}
