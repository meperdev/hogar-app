import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { ErrorBorrador } from '../../app/compraRapida'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, claseAyudaCampo, claseCampoTexto } from '../ComponentesBase'
import {
  Alerta,
  IconoComentario,
  IconoHogar,
  IconoQr,
  Info,
} from '../Iconos'
import { ShellApp } from '../ShellApp'
import type { TipoMedioVisual } from '../marcas'
import { useCompraRapida, type DatosRecompra } from './ContextoCompraRapida'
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
  BotonIcono,
  Campo,
  ChipSeleccion,
  EncabezadoSeccion,
  EstadoVacio,
  HojaInferior,
  Insignia,
  TarjetaMedio,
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

function IconoBorrar({ className = 'size-5' }: { className?: string | undefined }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20 5H9.6L3 12l6.6 7H20a1.6 1.6 0 0 0 1.6-1.6V6.6A1.6 1.6 0 0 0 20 5Z" />
      <path d="m14.8 9.2-5.6 5.6M9.2 9.2l5.6 5.6" />
    </svg>
  )
}

function ChipPagador({
  nombre,
  activo,
  avatar,
  onClick,
}: {
  nombre: string
  activo: boolean
  avatar: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      aria-label={nombre}
      onClick={onClick}
      className={`inline-flex min-h-11 max-w-[190px] shrink-0 cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-[13px] font-medium transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.98] ${
        activo
          ? 'border-hogar-primario bg-hogar-primario-suave text-hogar-primario shadow-[0_0_0_1.5px_var(--color-hogar-primario)]'
          : 'border-hogar-borde bg-hogar-superficie text-hogar-tinta hover:border-hogar-borde-fuerte'
      }`}
    >
      {avatar}
      <span className="min-w-0 truncate">{nombre}</span>
    </button>
  )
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
    guardarBorrador,
    descartarConfirmacionDuplicado,
    anunciarEstado,
  } = useCompraRapida()

  const [verTodas, setVerTodas] = useState(false)
  const [comercioSeleccionado, setComercioSeleccionado] = useState<string | null>(null)
  const [panelNotaAbierto, setPanelNotaAbierto] = useState(false)
  const [errorValidacion, setErrorValidacion] = useState<ErrorBorrador | null>(null)
  const [avisoCuotas, setAvisoCuotas] = useState('')
  const [pagadorSinMedioNombre, setPagadorSinMedioNombre] = useState<string | null>(null)
  const montoRef = useRef<HTMLInputElement>(null)
  const montoBoxRef = useRef<HTMLDivElement>(null)
  const primerChipRef = useRef<HTMLButtonElement>(null)
  const primerMedioRef = useRef<HTMLButtonElement>(null)
  const notaRef = useRef<HTMLInputElement>(null)
  const fechaRef = useRef<HTMLInputElement>(null)
  const focoPendienteRef = useRef<'nota' | 'fecha'>('nota')
  const recompraRef = useRef(false)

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

  async function intentarGuardar(ignorarDuplicado = false) {
    if (guardando) return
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
    setErrorValidacion(null)
    setAvisoCuotas('')
    setComercioSeleccionado(null)
    cerrarPanelNota()
  }

  return (
    <>
      <ShellApp
        titulo="Compra rápida"
        subtitulo={subtituloFecha}
        accionDerecha={
          <Link
            to="/compra/escanear"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-superficie px-3 text-[13px] font-semibold text-hogar-tinta no-underline transition-colors duration-150 hover:bg-hogar-superficie-suave"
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
          <Aviso variante="peligro" icono={<Alerta />} role="alert">
            <p className="font-semibold">Un registro pendiente fue rechazado al sincronizar:</p>
            <p>{sync.rechazados[0]?.motivo}</p>
          </Aviso>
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

        <section aria-labelledby="ambito-heading">
          <h2 id="ambito-heading" className="sr-only">
            Ámbito de la compra
          </h2>
          <SelectorAmbito
            ambito={borrador.ambito}
            onCambiar={(siguiente) => {
              setErrorValidacion(null)
              cambiarAmbito(siguiente)
            }}
          />
        </section>

        <section aria-labelledby="monto-heading" className="pointer-events-none sticky top-2 z-20">
          <h2 id="monto-heading" className="sr-only">
            Monto en pesos colombianos
          </h2>
          <div className="pointer-events-auto rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie px-4 py-3 shadow-[var(--elev-2)]">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <label
                htmlFor="monto-input"
                className="inline-flex min-w-0 items-center gap-2 text-[13px] font-medium text-hogar-tinta-suave"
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
              <div className="flex min-w-0 items-center gap-1.5">
                {descripcionCombinada ? (
                  <span className="max-w-[128px] truncate rounded-full border border-hogar-borde bg-hogar-fondo px-2 py-0.5 text-[12px] font-medium text-hogar-tinta-suave">
                    {descripcionCombinada}
                  </span>
                ) : null}
                {etiquetaCuotas ? <Insignia variante="neutral">{etiquetaCuotas}</Insignia> : null}
              </div>
            </div>
            <div ref={montoBoxRef} className="mt-1">
              <CampoMonto
                id="monto-input"
                ref={montoRef}
                valor={borrador.monto}
                invalido={errorValidacion?.campo === 'monto'}
                onCambiar={(monto) => {
                  setErrorValidacion(null)
                  setBorrador((p) => ({ ...p, monto }))
                }}
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="medio-heading" className="flex flex-col gap-2">
          <EncabezadoSeccion
            titulo="Método de pago"
            valor={
              medioSeleccionado ? (
                <span className="max-w-[180px] truncate text-[12px] font-medium text-hogar-tinta-suave">
                  {medioSeleccionado.ownerMiembroId && nombresMiembro.get(medioSeleccionado.ownerMiembroId)
                    ? `${medioSeleccionado.nombre} · ${nombresMiembro.get(medioSeleccionado.ownerMiembroId)}`
                    : medioSeleccionado.nombre}
                </span>
              ) : undefined
            }          />

          {mostrarQuienPago ? (
            <div className="flex flex-col gap-2">
              <div role="group" aria-label="¿Quién pagó?" className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium text-hogar-tinta">
                  ¿Quién pagó?
                </span>
                {miembrosActivos.map((miembro) => (
                  <ChipPagador
                    key={miembro.id}
                    nombre={miembro.nombre}
                    activo={pagadorActivoId === miembro.id && !pagadorSinMedioNombre}
                    avatar={<AvatarMiembro nombre={miembro.nombre} tamano={24} />}
                    onClick={() => elegirPagador(miembro.id, miembro.nombre)}
                  />
                ))}
                {mediosFondoComun.length > 0 ? (
                  <ChipPagador
                    nombre="Fondo común"
                    activo={pagadorActivoId === 'hogar' && !pagadorSinMedioNombre}
                    avatar={
                      <AvatarMarca
                        nombre="Fondo común"
                        logo={<IconoHogar className="size-3.5" />}
                        tamano={24}
                        forma="circulo"
                      />
                    }
                    onClick={() => elegirPagador('hogar', 'Fondo común')}
                  />
                ) : null}
              </div>
              {pagadorSinMedioNombre ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-superficie px-3 py-2 text-[13px] text-hogar-tinta-suave">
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
              <select
                id="prestamo-origen"
                className={`${claseCampoTexto} text-[13px]`}
                value={medioSeleccionado?.tipo === 'prestamo' ? medioSeleccionado.id : ''}
                onChange={(evento) => {
                  const id = evento.target.value
                  if (id) cambiarMedio(id)
                  else if (mediosSinPrestamo[0]) cambiarMedio(mediosSinPrestamo[0].id)
                }}
              >
                <option value="">Usar un préstamo</option>
                {prestamos.map((prestamo) => (
                  <option key={prestamo.id} value={prestamo.id}>
                    {prestamo.nombre} ({formatearPesos(prestamo.disponible)})
                  </option>
                ))}
              </select>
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
            <div className="flex flex-wrap gap-2" role="group" aria-label="Comentarios rápidos">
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
          <EncabezadoSeccion titulo="Comercio" />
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
                    : 'text-[20px]'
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
                {tecla === 'borrar' ? <IconoBorrar className="size-5" /> : tecla}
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
            <input
              ref={notaRef}
              className={claseCampoTexto}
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
              <span className="text-[13px] font-medium text-hogar-tinta">Comentarios frecuentes</span>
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
            <input
              ref={fechaRef}
              className={`${claseCampoTexto} min-w-0 max-w-full`}
              type="date"
              value={borrador.fecha}
              onChange={(evento) => setBorrador((p) => ({ ...p, fecha: evento.target.value }))}
            />
          </Campo>
          <Link
            to="/hogar#comentarios-rapidos"
            className="inline-flex min-h-11 items-center self-start text-[13px] font-semibold text-hogar-primario no-underline hover:underline"
            onClick={cerrarPanelNota}
          >
            Administrar comentarios
          </Link>
        </div>
      </HojaInferior>
    </>
  )
}
