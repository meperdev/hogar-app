import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { ErrorBorrador, VinculoListaDescartado } from '../../app/compraRapida'
import type { LineaCarrito } from '../../app/lista'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, claseAyudaCampo, Entrada } from '../sistema'
import {
  Alerta,
  Check,
  IconoComentario,
  IconoHogar,
  IconoLista,
  IconoQr,
  Info,
  Retroceso,
} from '../Iconos'
import { ShellApp } from '../ShellApp'
import type { TipoMedioVisual } from '../marcas'
import { useCompraRapida, type DatosRecompra } from './ContextoCompraRapida'
import { useListaOpcional } from '../lista/ContextoLista'
import type { CompraGuardadaState } from '../lista/PantallaLista'
import {
  CampoMonto,
  CarruselComercios,
  CarruselMedios,
  ChipsCuotas,
  EsqueletoCategorias,
  EsqueletoMedios,
  GrillaCategorias,
  SelectorAmbito,
  type ComercioSeleccionado,
} from './PiezasCompra'
import { aplicarTeclaCop, formatearFechaCortaEs } from './formatoCop'
import {
  AvatarMarca,
  AvatarMiembro,
  Boton,
  BotonEnlace,
  BotonIcono,
  Campo,
  CampoMontoCop,
  ChipSeleccion,
  EncabezadoSeccion,
  EstadoVacio,
  FilaLista,
  HojaInferior,
  Insignia,
  Lista,
  TarjetaMedio,
  Selector,
} from '../sistema'

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'borrar'] as const

function combinarDescripcion(comercio: string | null, nota: string): string {
  const comercioLimpio = comercio?.trim() ?? ''
  const notaLimpia = nota.trim()
  if (!comercioLimpio) return notaLimpia
  if (!notaLimpia) return comercioLimpio
  if (notaLimpia.toLowerCase().startsWith(comercioLimpio.toLowerCase())) return notaLimpia
  return `${comercioLimpio} · ${notaLimpia}`
}

export function PantallaCompraRapida() {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    hogar,
    catalogo,
    cargando,
    errorCarga,
    guardando,
    borrador,
    lineasLista,
    mediosDisponibles,
    medioSeleccionado,
    toastGuardado,
    avisoEstado,
    confirmacionDuplicado,
    sync,
    recargarCatalogo,
    setBorrador,
    cambiarAmbito,
    seleccionarMedio,
    aplicarRecompra,
    aplicarLista,
    quitarLista,
    fijarPrecioLista,
    guardarBorrador,
    descartarConfirmacionDuplicado,
    anunciarEstado,
  } = useCompraRapida()
  const lista = useListaOpcional()

  const [verTodas, setVerTodas] = useState(false)
  const [comercioSeleccionado, setComercioSeleccionado] = useState<string | null>(null)
  const [panelNotaAbierto, setPanelNotaAbierto] = useState(false)
  const [errorValidacion, setErrorValidacion] = useState<ErrorBorrador | null>(null)
  const [avisoCuotas, setAvisoCuotas] = useState('')
  const [pagadorSinMedioNombre, setPagadorSinMedioNombre] = useState<string | null>(null)
  const [fasePostCompra, setFasePostCompra] = useState<{
    ids: string[]
    estadoNav: CompraGuardadaState
    fallos?: string[]
  } | null>(null)
  const [ajustando, setAjustando] = useState(false)
  const montoRef = useRef<HTMLInputElement>(null)
  const montoBoxRef = useRef<HTMLDivElement>(null)
  const primerChipRef = useRef<HTMLButtonElement>(null)
  const primerMedioRef = useRef<HTMLButtonElement>(null)
  const notaRef = useRef<HTMLInputElement>(null)
  const fechaRef = useRef<HTMLInputElement>(null)
  const focoPendienteRef = useRef<'nota' | 'fecha'>('nota')
  const recompraRef = useRef(false)
  const listaRef = useRef(false)

  function abrirPanelNota(foco: 'nota' | 'fecha' = 'nota') {
    focoPendienteRef.current = foco
    setPanelNotaAbierto(true)
  }

  function cerrarPanelNota() {
    setPanelNotaAbierto(false)
  }

  function alternarPanelNota() {
    if (panelNotaAbierto) cerrarPanelNota()
    else abrirPanelNota()
  }

  // The sheet owns the focus trap; this hands focus to the field the user came
  // for once the panel is mounted.
  useEffect(() => {
    if (!panelNotaAbierto) return
    const objetivo = focoPendienteRef.current
    const enfocar = () => {
      const campo = objetivo === 'fecha' ? fechaRef.current : notaRef.current
      campo?.focus()
    }
    const temporizador = window.setTimeout(enfocar, 0)
    return () => window.clearTimeout(temporizador)
  }, [panelNotaAbierto])

  function pulsarMonto() {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(6)
    }
    const elemento = montoBoxRef.current
    if (!elemento) return
    elemento.classList.remove('hogar-monto-pulse')
    void elemento.offsetWidth
    elemento.classList.add('hogar-monto-pulse')
  }

  useEffect(() => {
    const estado = location.state as { recompra?: DatosRecompra } | null
    if (estado?.recompra && !recompraRef.current) {
      recompraRef.current = true
      aplicarRecompra(estado.recompra)
    }
  }, [aplicarRecompra, location.state])

  // El prellenado de la lista espera al catálogo: la carga inicial del
  // proveedor repone el borrador y no debe pisar los ítems marcados (S2).
  useEffect(() => {
    if (!catalogo || listaRef.current) return
    const estado = location.state as { lista?: { items?: LineaCarrito[] } } | null
    const items = estado?.lista?.items
    if (!items || items.length === 0) return
    listaRef.current = true
    aplicarLista(items)
  }, [aplicarLista, catalogo, location.state])

  const categorias = useMemo(
    () => (catalogo ? [...catalogo.categorias].sort((a, b) => a.orden - b.orden) : []),
    [catalogo],
  )
  const categoriasVisibles = useMemo(() => {
    if (verTodas || categorias.length <= 6) return categorias
    const top = categorias.slice(0, 6)
    if (borrador.categoriaId && !top.some((c) => c.id === borrador.categoriaId)) {
      const elegida = categorias.find((c) => c.id === borrador.categoriaId)
      if (elegida) return [...top.slice(0, 5), elegida]
    }
    return top
  }, [borrador.categoriaId, categorias, verTodas])

  const mediosSinPrestamo = useMemo(
    () => mediosDisponibles.filter((m) => m.tipo !== 'prestamo'),
    [mediosDisponibles],
  )
  const miembrosActivos = useMemo(
    () => hogar.miembros.filter((m) => m.activo),
    [hogar.miembros],
  )
  const nombresMiembro = useMemo(
    () => new Map(hogar.miembros.map((m) => [m.id, m.nombre])),
    [hogar.miembros],
  )
  const mediosFondoComun = useMemo(
    () => mediosSinPrestamo.filter((m) => !m.ownerMiembroId && m.ambito === 'hogar'),
    [mediosSinPrestamo],
  )
  const mostrarQuienPago = borrador.ambito === 'hogar' && miembrosActivos.length > 1
  const pagadorActivoId = medioSeleccionado
    ? (medioSeleccionado.ownerMiembroId ??
      (medioSeleccionado.ambito === 'hogar' ? 'hogar' : hogar.miembroActual.id))
    : null
  const prestamos = useMemo(
    () => mediosDisponibles.filter((m) => m.tipo === 'prestamo'),
    [mediosDisponibles],
  )
  const hoy = hoyCivil(new Date())
  const subtituloFecha =
    borrador.fecha === hoy
      ? `Hoy, ${formatearFechaCortaEs(borrador.fecha)}`
      : formatearFechaCortaEs(borrador.fecha, true)

  const tipoMedioSeleccionado: TipoMedioVisual = medioSeleccionado
    ? medioSeleccionado.tipo === 'tarjeta'
      ? 'tarjeta'
      : medioSeleccionado.tipo === 'prestamo'
        ? 'prestamo'
        : 'medio'
    : 'medio'

  const etiquetaCuotas = medioSeleccionado
    ? medioSeleccionado.tipo === 'tarjeta'
      ? borrador.cuotas === 1
        ? '1 cuota'
        : `${borrador.cuotas} cuotas`
      : medioSeleccionado.tipo === 'prestamo'
        ? 'Préstamo'
        : 'Contado'
    : null

  function cambiarMedio(id: string) {
    const previo = medioSeleccionado
    const siguiente = mediosDisponibles.find((m) => m.id === id)
    setErrorValidacion(null)
    setPagadorSinMedioNombre(null)
    seleccionarMedio(id)
    if (previo?.tipo === 'tarjeta' && siguiente?.tipo !== 'tarjeta') {
      const mensaje = 'Cuotas disponibles solo con tarjeta de crédito.'
      setAvisoCuotas(mensaje)
      anunciarEstado(mensaje)
    } else {
      setAvisoCuotas('')
    }
  }

  function elegirPagador(objetivoId: string, nombreEtiqueta: string) {
    const candidato =
      objetivoId === 'hogar'
        ? (mediosFondoComun[0] ?? null)
        : (mediosSinPrestamo.find((m) => m.ownerMiembroId === objetivoId) ?? null)
    if (!candidato) {
      setPagadorSinMedioNombre(nombreEtiqueta)
      return
    }
    cambiarMedio(candidato.id)
  }

  const comentariosRapidosCategoria = useMemo(() => {
    if (!borrador.categoriaId) return []
    return (catalogo?.comentariosRapidos ?? []).filter(
      (c) => c.categoriaId === borrador.categoriaId,
    )
  }, [borrador.categoriaId, catalogo?.comentariosRapidos])

  const descripcionCombinada = useMemo(
    () => combinarDescripcion(comercioSeleccionado, borrador.descripcion),
    [borrador.descripcion, comercioSeleccionado],
  )

  function elegirComercio(comercio: ComercioSeleccionado) {
    setErrorValidacion(null)
    const yaActivo = comercioSeleccionado?.trim().toLowerCase() === comercio.nombre.toLowerCase()
    const siguienteComercio = yaActivo ? null : comercio.nombre
    setComercioSeleccionado(siguienteComercio)
    if (!yaActivo && !borrador.categoriaId) {
      let siguienteCategoriaId: string | null = null
      if (
        comercio.categoriaSugeridaId &&
        categorias.some((c) => c.id === comercio.categoriaSugeridaId)
      ) {
        siguienteCategoriaId = comercio.categoriaSugeridaId
      } else if (comercio.categoriaSugerida) {
        const clave = comercio.categoriaSugerida
        const categoria = categorias.find((c) =>
          c.nombre
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .includes(clave),
        )
        if (categoria) siguienteCategoriaId = categoria.id
      }
      if (siguienteCategoriaId) {
        setBorrador((p) => ({ ...p, categoriaId: siguienteCategoriaId }))
      }
    }
  }

  async function continuarConCompraDeLista(
    lineasEnvio: readonly LineaCarrito[],
    descartados: readonly VinculoListaDescartado[],
  ) {
    const descartadosIds = new Set(descartados.map((vinculo) => vinculo.itemListaId))
    const vinculados = lineasEnvio
      .filter((linea) => !descartadosIds.has(linea.itemListaId))
      .map((linea) => linea.itemListaId)
    const estadoNav: CompraGuardadaState = {
      itemListaIds: vinculados,
      descartados: descartados.length,
    }
    let ids: string[] = []
    if (lista && vinculados.length > 0) {
      ids = await lista.controlador.insumosParaAjusteTrasCompra(vinculados).catch(() => [])
    }
    if (ids.length === 0) {
      navigate('/lista', { state: { compraGuardada: estadoNav } })
      return
    }
    setFasePostCompra({ ids, estadoNav })
  }

  function cambiarPrecioEstimado(itemListaId: string, monto: number) {
    const precio = monto > 0 ? monto : null
    fijarPrecioLista(itemListaId, precio)
    if (!lista) return
    void lista.controlador.fijarPrecioReferencia(itemListaId, precio).catch((causa) => {
      anunciarEstado(
        causa instanceof Error ? causa.message : 'No pudimos guardar el precio estimado.',
      )
    })
  }

  function irALaLista() {
    if (!fasePostCompra) return
    navigate('/lista', { state: { compraGuardada: fasePostCompra.estadoNav } })
  }

  async function ponerInsumosAl100() {
    if (!fasePostCompra || !lista) {
      irALaLista()
      return
    }
    setAjustando(true)
    try {
      const resultados = await lista.controlador.ajustarInsumos(fasePostCompra.ids)
      const fallos = resultados
        .filter((resultado) => resultado.estado === 'rechazado')
        .map((resultado) => resultado.mensaje ?? 'No pudimos ajustar un insumo.')
      if (fallos.length > 0) {
        setFasePostCompra((actual) => (actual ? { ...actual, fallos } : actual))
        return
      }
      irALaLista()
    } finally {
      setAjustando(false)
    }
  }

  async function intentarGuardar(ignorarDuplicado = false) {
    if (guardando) return
    const lineasEnvio = lineasLista
    const borradorEnvio = {
      ...borrador,
      descripcion: descripcionCombinada,
    }
    const resultado = await guardarBorrador(borradorEnvio, {
      ignorarDuplicadoInmediato: ignorarDuplicado,
    })
    if (resultado.estado === 'error') {
      setErrorValidacion(resultado.error)
      if (resultado.error.campo === 'monto') montoRef.current?.focus()
      else if (resultado.error.campo === 'categoria') primerChipRef.current?.focus()
      else if (resultado.error.campo === 'medio') primerMedioRef.current?.focus()
      else if (resultado.error.campo === 'descripcion') abrirPanelNota('nota')
      else if (resultado.error.campo === 'fecha') abrirPanelNota('fecha')
      return
    }
    if (resultado.estado === 'fallo') {
      setErrorValidacion({ campo: 'monto', mensaje: resultado.mensaje })
      return
    }
    if (resultado.estado === 'confirmar_duplicado') return
    setErrorValidacion(null)
    setAvisoCuotas('')
    setComercioSeleccionado(null)
    cerrarPanelNota()
    if (lineasEnvio.length > 0) {
      await continuarConCompraDeLista(lineasEnvio, resultado.vinculosDescartados)
    }
  }

  return (
    <>
      <ShellApp
        titulo="Compra rápida"
        subtitulo={subtituloFecha}
        accionDerecha={
          <Link
            to="/compra/escanear"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-superficie px-3 text-sm font-semibold text-hogar-tinta no-underline transition-colors duration-150 hover:bg-hogar-superficie-suave"
            aria-label="Escanear factura electrónica con QR DIAN"
          >
            <IconoQr className="size-[18px]" />
            <span>QR</span>
          </Link>
        }
        mostrarNavegacion
        compacto
        etiquetaBarraAccion="Guardar compra rápida"
        barraAccion={
          <div className="flex w-full items-center gap-2">
            <Boton
              anchoCompleto
              cargando={guardando}
              aria-disabled={borrador.monto <= 0 || guardando ? 'true' : undefined}
              data-sin-scroll
              onClick={() => void intentarGuardar(false)}
            >
              {borrador.monto > 0 ? `Guardar ${formatearPesos(borrador.monto)}` : 'Guardar compra'}
            </Boton>
            <BotonIcono
              etiqueta={
                descripcionCombinada
                  ? `Editar comentario: ${descripcionCombinada}`
                  : 'Agregar comentario o fecha'
              }
              variante="secundario"
              aria-expanded={panelNotaAbierto}
              aria-haspopup="dialog"
              onClick={alternarPanelNota}
              className="relative shrink-0"
            >
              <IconoComentario className="size-5" />
              {descripcionCombinada ? (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 size-2 rounded-full bg-hogar-primario ring-2 ring-hogar-superficie"
                />
              ) : null}
            </BotonIcono>
          </div>
        }
      >
        {!toastGuardado && avisoEstado ? (
          <p className="sr-only" role="status" aria-live="polite">
            {avisoEstado}
          </p>
        ) : null}

        {sync && sync.rechazados.length > 0 ? (
          <>
            {sync.rechazados
              .filter((rechazo) => rechazo.codigo === 'vinculos_lista_descartados')
              .map((rechazo) => (
                <Aviso
                  key={rechazo.loteId}
                  variante="ambar"
                  icono={<Info />}
                  role="status"
                >
                  <p>{rechazo.motivo}</p>
                </Aviso>
              ))}
            {sync.rechazados
              .filter((rechazo) => rechazo.codigo !== 'vinculos_lista_descartados')
              .map((rechazo) => (
                <Aviso
                  key={rechazo.loteId}
                  variante="peligro"
                  icono={<Alerta />}
                  role="alert"
                >
                  <p className="font-semibold">La sincronización rechazó un registro pendiente:</p>
                  <p>{rechazo.motivo}</p>
                </Aviso>
              ))}
          </>
        ) : sync && sync.pendientes > 0 ? (
          <p className={claseAyudaCampo} role="status">
            {sync.pendientes} {sync.pendientes === 1 ? 'pendiente' : 'pendientes'} por sincronizar
          </p>
        ) : null}

        {errorCarga ? (
          <Aviso variante="peligro" icono={<Alerta />} role="alert">
            <p>{errorCarga}</p>
            <Boton variante="secundario" tamano="sm" className="mt-1" onClick={recargarCatalogo}>
              Reintentar
            </Boton>
          </Aviso>
        ) : null}

        {errorValidacion ? (
          <Aviso variante="peligro" icono={<Alerta />} role="alert">
            <p>{errorValidacion.mensaje}</p>
          </Aviso>
        ) : null}

        {confirmacionDuplicado ? (
          <Aviso variante="ambar" icono={<Alerta />} role="alert">
            <p className="font-semibold">Posible compra duplicada</p>
            <p>
              Ya registraste {formatearPesos(borrador.monto)} con esta categoría y medio hace menos
              de un minuto.
            </p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <Boton
                variante="secundario"
                tamano="sm"
                className="border-hogar-ambar"
                onClick={() => void intentarGuardar(true)}
              >
                Guardar de todas formas
              </Boton>
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={descartarConfirmacionDuplicado}
              >
                Cancelar
              </Boton>
            </div>
          </Aviso>
        ) : null}

        {lista ? (
          <BotonEnlace to="/lista" variante="secundario" anchoCompleto>
            <IconoLista className="size-5" />
            Lista de mercado
          </BotonEnlace>
        ) : null}

        <section aria-labelledby="ambito-heading">
          <h2 id="ambito-heading" className="sr-only">
            Ámbito de la compra
          </h2>
          {lineasLista.length > 0 ? (
            <p className="m-0 text-sm font-medium leading-snug text-hogar-tinta-suave">
              Compra del hogar. El ámbito queda fijo en Hogar mientras haya ítems de la lista.
            </p>
          ) : (
            <SelectorAmbito
              ambito={borrador.ambito}
              onCambiar={(siguiente) => {
                setErrorValidacion(null)
                cambiarAmbito(siguiente)
              }}
            />
          )}
        </section>

        {lineasLista.length > 0 ? (
          <section aria-labelledby="lista-compra-heading" className="flex flex-col gap-2">
            <EncabezadoSeccion
              id="lista-compra-heading"
              titulo={`Ítems de la lista (${lineasLista.length})`}
              accion={
                <Boton variante="secundario" tamano="sm" onClick={quitarLista}>
                  Quitar de esta compra
                </Boton>
              }
            />
            <Aviso variante="indigo" icono={<Info />} role="status">
              <p>Los precios de referencia son estimados y no suman al total de la compra.</p>
            </Aviso>
            <Lista etiqueta="Ítems de la lista vinculados a la compra">
              {lineasLista.map((linea) => (
                <FilaLista
                  key={linea.itemListaId}
                  titulo={linea.nombre}
                  meta={linea.cantidad ?? undefined}
                  pieCompleto
                  pie={
                    <Campo
                      id={`precio-lista-${linea.itemListaId}`}
                      etiqueta="Precio de referencia (estimado)"
                      ayuda="Opcional. Solo informativo."
                    >
                      <CampoMontoCop
                        valor={linea.precioReferencia}
                        onCambiar={(monto) => cambiarPrecioEstimado(linea.itemListaId, monto)}
                        placeholder="Ej. $12.000"
                      />
                    </Campo>
                  }
                />
              ))}
            </Lista>
          </section>
        ) : null}

        {/* Opaque band flush under the header (-top-3 offsets the scroll container padding) so scrolled content never peeks above the sticky card. */}
        <section
          aria-labelledby="monto-heading"
          className="pointer-events-none sticky -top-3 z-20 -mx-4 -mt-2 bg-hogar-fondo px-4 pt-2"
        >
          <h2 id="monto-heading" className="sr-only">
            Monto en pesos colombianos
          </h2>
          <div className="pointer-events-auto rounded-[var(--radius-card)] bg-hogar-superficie px-4 py-3 shadow-[var(--elev-2)]">
            <div
              data-cabecera-monto
              className="flex min-w-0 items-center justify-between gap-2"
            >
              <label
                htmlFor="monto-input"
                onClick={(evento) => evento.preventDefault()}
                className="inline-flex min-w-0 select-none items-center gap-2 text-sm font-medium text-hogar-tinta-suave"
              >
                {medioSeleccionado ? (
                  <TarjetaMedio
                    variante="mini"
                    medioId={medioSeleccionado.id}
                    nombre={medioSeleccionado.nombre}
                    tipo={tipoMedioSeleccionado}
                  />
                ) : null}
                <span>Monto</span>
              </label>
              {etiquetaCuotas ? (
                <span data-chip className="shrink-0">
                  <Insignia variante="neutral">{etiquetaCuotas}</Insignia>
                </span>
              ) : null}
            </div>
            <div ref={montoBoxRef} className="mt-1">
              <CampoMonto
                id="monto-input"
                ref={montoRef}
                valor={borrador.monto}
                invalido={errorValidacion?.campo === 'monto'}
              />
            </div>
            {descripcionCombinada ? (
              <p
                data-meta-monto
                className="m-0 mt-2 w-full truncate text-sm leading-snug text-hogar-tinta-suave"
              >
                {descripcionCombinada}
              </p>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="medio-heading" className="flex flex-col gap-2">
          <EncabezadoSeccion
            id="medio-heading"
            titulo="Método de pago"
            valor={
              medioSeleccionado ? (
                <span className="max-w-[180px] truncate text-xs font-medium text-hogar-tinta-suave">
                  {medioSeleccionado.ownerMiembroId && nombresMiembro.get(medioSeleccionado.ownerMiembroId)
                    ? `${medioSeleccionado.nombre} · ${nombresMiembro.get(medioSeleccionado.ownerMiembroId)}`
                    : medioSeleccionado.nombre}
                </span>
              ) : undefined
            }          />

          {mostrarQuienPago ? (
            <div className="flex flex-col gap-2">
              <div role="group" aria-label="¿Quién pagó?" className="flex flex-wrap items-center gap-2">
                {/* Label on its own line so the chips share one row from 320px up. */}
                <span className="basis-full text-sm font-medium text-hogar-tinta-suave">
                  ¿Quién pagó?
                </span>
                {miembrosActivos.map((miembro) => (
                  <ChipSeleccion
                    key={miembro.id}
                    seleccionado={pagadorActivoId === miembro.id && !pagadorSinMedioNombre}
                    etiqueta={miembro.nombre}
                    avatar={
                      <AvatarMiembro
                        nombre={miembro.nombre}
                        indice={hogar.miembros.findIndex((m) => m.id === miembro.id)}
                        tamano={24}
                      />
                    }
                    onClick={() => elegirPagador(miembro.id, miembro.nombre)}
                  >
                    {miembro.nombre}
                  </ChipSeleccion>
                ))}
                {mediosFondoComun.length > 0 ? (
                  <ChipSeleccion
                    seleccionado={pagadorActivoId === 'hogar' && !pagadorSinMedioNombre}
                    etiqueta="Fondo común"
                    avatar={
                      <AvatarMarca
                        nombre="Fondo común"
                        logo={<IconoHogar className="size-3.5" />}
                        tamano={24}
                        forma="circulo"
                      />
                    }
                    onClick={() => elegirPagador('hogar', 'Fondo común')}
                  >
                    Fondo común
                  </ChipSeleccion>
                ) : null}
              </div>
              {pagadorSinMedioNombre ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-superficie px-3 py-2 text-sm text-hogar-tinta-suave">
                  <span>{pagadorSinMedioNombre} no tiene un método de pago asignado.</span>
                  <Link
                    to="/hogar#medios-de-pago"
                    className="font-semibold text-hogar-primario no-underline hover:underline"
                  >
                    Crear método
                  </Link>
                </div>
              ) : null}
            </div>
          ) : null}

          {mediosSinPrestamo.length > 0 ? (
            <CarruselMedios
              medios={mediosSinPrestamo}
              seleccionadoId={borrador.medioId}
              primerMedioRef={primerMedioRef}
              invalido={errorValidacion?.campo === 'medio'}
              nombresMiembro={mostrarQuienPago ? nombresMiembro : undefined}
              onElegir={cambiarMedio}
            />
          ) : cargando ? (
            <EsqueletoMedios />
          ) : (
            <div className="rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie">
              <EstadoVacio
                icono={<IconoHogar />}
                titulo="Sin medios de pago"
                accion={{
                  etiqueta: 'Agregar medio',
                  onClick: () => navigate('/hogar#medios-de-pago'),
                }}
              >
                Agrega el medio con el que pagaste para guardar la compra sin salir de aquí.
              </EstadoVacio>
            </div>
          )}

          {prestamos.length > 0 ? (
            <div className="flex items-center gap-2">
              <label htmlFor="prestamo-origen" className="sr-only">
                Compra financiada con préstamo
              </label>
              <Selector
                id="prestamo-origen"
                value={medioSeleccionado?.tipo === 'prestamo' ? medioSeleccionado.id : ''}
                onChange={(evento) => {
                  const id = evento.target.value
                  if (id) cambiarMedio(id)
                  else if (mediosSinPrestamo[0]) cambiarMedio(mediosSinPrestamo[0].id)
                }}
                opciones={[
                  { valor: '', etiqueta: 'Usar un préstamo' },
                  ...prestamos.map((prestamo) => ({
                    valor: prestamo.id,
                    etiqueta: `${prestamo.nombre} (${formatearPesos(prestamo.disponible)})`,
                  })),
                ]}
              />
            </div>
          ) : null}

          {medioSeleccionado?.tipo === 'prestamo' ? (
            <Aviso variante="indigo" icono={<Info />}>
              <p>
                Préstamo con {formatearPesos(medioSeleccionado.disponible)} disponible. No suma
                aporte hoy.
              </p>
            </Aviso>
          ) : null}

          {medioSeleccionado?.tipo === 'tarjeta' ? (
            <ChipsCuotas
              cuotas={borrador.cuotas}
              ariaLabel={`Número de cuotas en ${medioSeleccionado.nombre}`}
              onElegir={(numero, esOtro) => {
                setBorrador((p) => ({ ...p, cuotas: numero }))
                if (numero > 1 || esOtro) {
                  navigate('/compra/cuotas', { state: esOtro ? { abrirOtro: true } : undefined })
                }
              }}
            />
          ) : avisoCuotas ? (
            <p className={claseAyudaCampo}>{avisoCuotas}</p>
          ) : null}
        </section>

        <section aria-labelledby="categoria-heading" className="flex flex-col gap-2">
          <EncabezadoSeccion
            id="categoria-heading"
            titulo="Categoría"
            accion={
              categorias.length > 6 ? (
                <Boton
                  variante="fantasma"
                  tamano="sm"
                  onClick={() => setVerTodas((valor) => !valor)}
                >
                  {verTodas ? 'Ver menos' : 'Ver todas'}
                </Boton>
              ) : undefined
            }          />
          {cargando && categoriasVisibles.length === 0 ? (
            <EsqueletoCategorias />
          ) : (
            <GrillaCategorias
              categorias={categoriasVisibles}
              seleccionadaId={borrador.categoriaId}
              primerChipRef={primerChipRef}
              invalida={errorValidacion?.campo === 'categoria'}
              onElegir={(categoriaId) => {
                setErrorValidacion(null)
                setBorrador((p) => ({
                  ...p,
                  categoriaId: p.categoriaId === categoriaId ? null : categoriaId,
                }))
              }}
            />
          )}
          {comentariosRapidosCategoria.length > 0 ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Comentarios frecuentes">
              {comentariosRapidosCategoria.map((comentario) => {
                const activo =
                  borrador.descripcion.trim().toLowerCase() === comentario.texto.toLowerCase()
                return (
                  <ChipSeleccion
                    key={comentario.id}
                    seleccionado={activo}
                    onClick={() =>
                      setBorrador((p) => ({
                        ...p,
                        descripcion: activo ? '' : comentario.texto,
                      }))
                    }
                  >
                    {comentario.texto}
                  </ChipSeleccion>
                )
              })}
            </div>
          ) : null}
        </section>

        <section aria-labelledby="comercios-heading" className="flex flex-col gap-2">
          <EncabezadoSeccion id="comercios-heading" titulo="Comercio" />
          <CarruselComercios
            comercios={catalogo?.comercios}
            seleccionadoNombre={comercioSeleccionado}
            onElegir={elegirComercio}
          />
        </section>

        <section aria-labelledby="teclado-heading">
          <h2 id="teclado-heading" className="sr-only">
            Teclado numérico en pesos colombianos
          </h2>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Teclado numérico COP">
            {TECLAS.map((tecla) => (
              <button
                key={tecla}
                type="button"
                className={`inline-flex min-h-14 w-full min-w-0 cursor-pointer items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-superficie font-medium text-hogar-tinta transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] active:bg-hogar-superficie-suave ${
                  tecla === '000' || tecla === 'borrar'
                    ? 'text-hogar-tinta-suave'
                    : 'text-xl'
                }`}
                aria-label={
                  tecla === '000'
                    ? 'Agregar tres ceros (miles)'
                    : tecla === 'borrar'
                      ? 'Borrar último dígito'
                      : undefined
                }
                onClick={() => {
                  pulsarMonto()
                  setErrorValidacion(null)
                  setBorrador((p) => ({ ...p, monto: aplicarTeclaCop(p.monto, tecla) }))
                }}
              >
                {tecla === 'borrar' ? <Retroceso className="size-5" /> : tecla}
              </button>
            ))}
          </div>
        </section>
      </ShellApp>

      <HojaInferior
        abierto={panelNotaAbierto}
        onCerrar={cerrarPanelNota}
        titulo="Comentario y fecha"
        etiquetaCerrar="Cerrar comentario y fecha"
        pie={
          <Boton anchoCompleto onClick={cerrarPanelNota}>
            Listo
          </Boton>
        }
      >
        <div className="flex flex-col gap-4">
          <Campo id="nota-compra" etiqueta="Comentario">
            <Entrada
              ref={notaRef}
              type="text"
              autoComplete="off"
              placeholder="Ej. Almuerzo, tanqueada…"
              value={borrador.descripcion}
              onChange={(evento) =>
                setBorrador((p) => ({ ...p, descripcion: evento.target.value }))
              }
              onKeyDown={(evento) => {
                if (evento.key === 'Enter') {
                  evento.preventDefault()
                  cerrarPanelNota()
                }
              }}
            />
          </Campo>
          {comentariosRapidosCategoria.length > 0 ? (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-hogar-tinta">Comentarios frecuentes</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Comentarios de esta categoría">
                {comentariosRapidosCategoria.map((comentario) => {
                  const activo =
                    borrador.descripcion.trim().toLowerCase() === comentario.texto.toLowerCase()
                  return (
                    <ChipSeleccion
                      key={comentario.id}
                      seleccionado={activo}
                      onClick={() =>
                        setBorrador((p) => ({
                          ...p,
                          descripcion: activo ? '' : comentario.texto,
                        }))
                      }
                    >
                      {comentario.texto}
                    </ChipSeleccion>
                  )
                })}
              </div>
            </div>
          ) : null}
          <Campo id="fecha-compra" etiqueta="Fecha">
            <Entrada
              ref={fechaRef}
              className="min-w-0 max-w-full"
              type="date"
              value={borrador.fecha}
              onChange={(evento) => setBorrador((p) => ({ ...p, fecha: evento.target.value }))}
            />
          </Campo>
          <Link
            to="/hogar#comentarios-rapidos"
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-hogar-primario no-underline hover:underline"
            onClick={cerrarPanelNota}
          >
            Administrar comentarios
          </Link>
        </div>
      </HojaInferior>

      <HojaInferior
        abierto={fasePostCompra !== null}
        onCerrar={irALaLista}
        titulo="Ajustar despensa"
        etiquetaCerrar="Cerrar ajuste de despensa"
        pie={
          fasePostCompra?.fallos && fasePostCompra.fallos.length > 0 ? (
            <Boton anchoCompleto onClick={irALaLista}>
              Ir a la lista
            </Boton>
          ) : (
            <div className="flex flex-col gap-2">
              <Boton anchoCompleto cargando={ajustando} onClick={() => void ponerInsumosAl100()}>
                Poner al 100 %
              </Boton>
              <Boton variante="secundario" anchoCompleto onClick={irALaLista}>
                Ahora no
              </Boton>
            </div>
          )
        }
      >
        <div className="flex flex-col gap-3">
          <Aviso variante="primario" icono={<Check />} role="status">
            <p>La compra quedó guardada y vinculada a la lista.</p>
          </Aviso>
          {fasePostCompra ? (
            <p className="m-0 text-sm leading-relaxed text-hogar-tinta-suave">
              ¿Poner al 100 % el nivel de{' '}
              {fasePostCompra.ids.length === 1 ? 'este insumo' : 'estos insumos'} de mascotas? Cada
              ajuste se registra por separado.
            </p>
          ) : null}
          {fasePostCompra?.fallos?.map((mensaje, indice) => (
            <Aviso
              key={`${mensaje}-${indice}`}
              variante="peligro"
              icono={<Alerta />}
              role="alert"
            >
              <p>{mensaje}</p>
            </Aviso>
          ))}
        </div>
      </HojaInferior>
    </>
  )
}
