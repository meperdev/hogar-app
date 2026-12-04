import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import jsQR from 'jsqr'
import type { Ambito, CompraExistente, DatosFactura } from '../../app/compraRapida'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, claseAyudaCampo, claseCampoTexto, Entrada } from '../sistema'
import { Alerta, IconoQr, Info } from '../Iconos'
import { ShellApp } from '../ShellApp'
import { useCompraRapida } from './ContextoCompraRapida'
import { useCompletarCompraDeLista } from '../lista/CompletarCompraDeLista'
import { ChipsCuotas, EnlaceDian, GrillaCategorias, SelectorAmbito } from './PiezasCompra'
import { formatearFechaCortaEs, parsearDigitosCop, truncarCufe } from './formatoCop'
import {
  Boton,
  Campo,
  EncabezadoSeccion,
  Estado,
  EstadoVacio,
  FilaLista,
  Insignia,
  Lista,
  Monto,
  clasesBoton,
} from '../sistema'

type Visor =
  | { paso: 'leyendo'; errorQr: string }
  | { paso: 'precargado'; factura: DatosFactura; sugerencia: { nombreComercio: string; categoriaId: string | null } | null }
  | { paso: 'solo_url'; factura: DatosFactura }
  | { paso: 'duplicado'; existente: CompraExistente; urlVerificacion: string | null }

interface DetectorQr { detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>> }
declare global { interface Window { BarcodeDetector?: new (opts?: { formats?: string[] }) => DetectorQr } }

export function PantallaEscanearFactura() {
  const navigate = useNavigate()
  const { controlador, catalogo, guardando, borrador, lineasLista, medioSeleccionado, setBorrador, aplicarDatosFactura, guardarBorrador } = useCompraRapida()
  const { finalizar: finalizarCompraDeLista, hoja: hojaAjusteLista } =
    useCompletarCompraDeLista()
  const conLista = lineasLista.length > 0

  // Una factura escaneada siempre es en pesos (S10): al entrar se suelta la
  // parte en dólares que el borrador traiga de Compra rápida.
  useEffect(() => {
    setBorrador((previo) => (previo.dolares ? { ...previo, dolares: null } : previo))
  }, [setBorrador])

  const hoy = hoyCivil(new Date())
  const [visor, setVisor] = useState<Visor>({ paso: 'leyendo', errorQr: '' })
  const [textoQr, setTextoQr] = useState('')
  const [camaraActiva, setCamaraActiva] = useState(false)
  const [errorCamara, setErrorCamara] = useState('')
  const [ambitoLocal, setAmbitoLocal] = useState<Ambito>(borrador.ambito)
  const [categoriaLocal, setCategoriaLocal] = useState<string | null>(borrador.categoriaId)
  const [montoLocal, setMontoLocal] = useState(0)
  const [ivaLocal, setIvaLocal] = useState<number | null>(null)
  const [fechaLocal, setFechaLocal] = useState(hoy)
  const [comercioLocal, setComercioLocal] = useState('')
  const [errorGuardar, setErrorGuardar] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const manualRef = useRef<HTMLTextAreaElement>(null)
  const categorias = catalogo ? [...catalogo.categorias].sort((a, b) => a.orden - b.orden).slice(0, 6) : []

  async function procesarQr(texto: string) {
    setErrorGuardar('')
    const res = await controlador.escanear(texto)
    if (res.estado === 'invalido') return setVisor({ paso: 'leyendo', errorQr: res.mensaje })
    if (res.estado === 'duplicado') return setVisor({ paso: 'duplicado', existente: res.existente, urlVerificacion: res.urlVerificacion })
    setMontoLocal(res.factura.montoTotal ?? 0)
    setIvaLocal(res.factura.iva)
    setFechaLocal(res.factura.fecha ?? hoy)
    setComercioLocal(res.sugerencia?.nombreComercio ?? '')
    setCategoriaLocal(res.sugerencia?.categoriaId ?? null)
    setVisor(res.formato === 'url' ? { paso: 'solo_url', factura: res.factura } : { paso: 'precargado', factura: res.factura, sugerencia: res.sugerencia })
  }

  useEffect(() => {
    if (visor.paso !== 'leyendo' || !navigator.mediaDevices?.getUserMedia) return
    let cancelado = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let leyendoFrame = false
    const lienzo = document.createElement('canvas')
    const contexto = lienzo.getContext('2d', { willReadFrequently: true })
    setErrorCamara('')

    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((media) => {
        if (cancelado) {
          media.getTracks().forEach((t) => t.stop())
          return
        }
        stream = media
        streamRef.current = media
        setCamaraActiva(true)
        if (videoRef.current) {
          videoRef.current.srcObject = media
          videoRef.current.muted = true
          videoRef.current.setAttribute('playsinline', 'true')
          void videoRef.current.play().catch(() => {})
        }
        const Detector = window.BarcodeDetector
        const detector = Detector ? new Detector({ formats: ['qr_code'] }) : null

        timer = setInterval(() => {
          const video = videoRef.current
          if (!video || cancelado || leyendoFrame) return
          leyendoFrame = true

          if (detector) {
            void detector
              .detect(video)
              .then((codes) => {
                const val = codes[0]?.rawValue
                if (val && !cancelado) {
                  if (timer) clearInterval(timer)
                  void procesarQr(val)
                }
              })
              .catch(() => {})
              .finally(() => {
                leyendoFrame = false
              })
            return
          }

          try {
            if (contexto && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
              const escala = Math.min(1, 640 / video.videoWidth)
              const ancho = Math.max(1, Math.round(video.videoWidth * escala))
              const alto = Math.max(1, Math.round(video.videoHeight * escala))
              if (lienzo.width !== ancho || lienzo.height !== alto) {
                lienzo.width = ancho
                lienzo.height = alto
              }
              contexto.drawImage(video, 0, 0, ancho, alto)
              const imagen = contexto.getImageData(0, 0, ancho, alto)
              const resultado = jsQR(imagen.data, ancho, alto, {
                inversionAttempts: 'attemptBoth',
              })
              if (resultado?.data && !cancelado) {
                if (timer) clearInterval(timer)
                void procesarQr(resultado.data)
              }
            }
          } finally {
            leyendoFrame = false
          }
        }, 280)
      })
      .catch(() => {
        if (!cancelado) {
          setCamaraActiva(false)
          setErrorCamara('No pudimos abrir la cámara. Revisa los permisos del navegador o pega el QR abajo.')
        }
      })

    return () => {
      cancelado = true
      setCamaraActiva(false)
      if (timer) clearInterval(timer)
      streamRef.current = null
      if (videoRef.current) videoRef.current.srcObject = null
      stream?.getTracks().forEach((t) => t.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visor.paso])

  useEffect(() => {
    const video = videoRef.current
    const media = streamRef.current
    if (!camaraActiva || !video || !media) return
    if (video.srcObject !== media) {
      video.srcObject = media
      video.muted = true
      video.setAttribute('playsinline', 'true')
      void video.play().catch(() => {})
    }
  }, [camaraActiva])

  function transferirABorrador(factura: DatosFactura) {
    const ambito = conLista ? 'hogar' : ambitoLocal
    aplicarDatosFactura({
      factura,
      categoriaId: categoriaLocal,
      nombreComercio: ambito === 'hogar' ? comercioLocal.trim() || null : null,
      ambito,
      monto: montoLocal,
      fecha: fechaLocal,
    })
  }

  async function guardarFactura(factura: DatosFactura) {
    setErrorGuardar('')
    const ambito = conLista ? 'hogar' : ambitoLocal
    const medios = catalogo ? controlador.mediosPara(catalogo, ambito) : []
    const medioId = borrador.medioId && medios.some((m) => m.id === borrador.medioId) ? borrador.medioId : medios[0]?.id ?? null
    const res = await guardarBorrador({
      ...borrador,
      dolares: null,
      ambito,
      monto: montoLocal,
      categoriaId: categoriaLocal,
      fecha: fechaLocal || hoy,
      medioId,
      cuotas: 1,
      descripcion: comercioLocal.trim() || borrador.descripcion,
      factura: { ...factura, fecha: fechaLocal || factura.fecha, montoTotal: montoLocal > 0 ? montoLocal : factura.montoTotal, iva: ivaLocal },
      nombreComercio: ambito === 'hogar' ? comercioLocal.trim() || null : null,
    })
    if (res.estado === 'error') return setErrorGuardar(res.error.mensaje)
    if (res.estado === 'fallo') return setErrorGuardar(res.mensaje)
    if (res.estado === 'confirmar_duplicado') return
    if (res.lista) {
      await finalizarCompraDeLista(res.lista)
      return
    }
    navigate('/compra')
  }

  const selectorAmbito = conLista ? (
    <p className="m-0 text-sm font-medium leading-snug text-hogar-tinta-suave">
      Compra del hogar. El ámbito queda fijo en Hogar mientras haya ítems de la lista.
    </p>
  ) : (
    <SelectorAmbito
      ambito={ambitoLocal}
      ariaLabel="Ámbito de la factura: Hogar o Personal"
      onCambiar={setAmbitoLocal}
    />
  )

  return (
    <>
      <ShellApp
      titulo="Escanear factura"
      subtitulo="QR DIAN o ingreso manual"
      volverA="/compra"
      etiquetaVolver="Volver a Compra rápida"
      accionDerecha={<Insignia variante="neutral">Sin DIAN</Insignia>}
      mostrarNavegacion
      etiquetaBarraAccion="Acción principal de factura escaneada"
      barraAccion={
        visor.paso === 'precargado' || visor.paso === 'solo_url' ? (
          <Boton
            anchoCompleto
            cargando={guardando}
            aria-disabled={montoLocal <= 0 || guardando ? 'true' : undefined}
            data-sin-scroll
            onClick={() => void guardarFactura(visor.factura)}
          >
            {visor.paso === 'precargado'
              ? `Guardar factura (${formatearPesos(montoLocal)})`
              : `Guardar gasto (${formatearPesos(montoLocal)})`}
          </Boton>
        ) : (
          <Link
            to="/compra"
            data-sin-scroll
            className={`${clasesBoton({ variante: 'secundario', anchoCompleto: true })} no-underline`}
          >
            Volver a Compra rápida
          </Link>
        )
      }
    >
      {errorGuardar ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorGuardar}</p>
        </Aviso>
      ) : null}

      {visor.paso === 'leyendo' ? (
        <section aria-labelledby="lectura-heading" className="flex flex-col gap-3">
          <EncabezadoSeccion
            id="lectura-heading"
            titulo="Leyendo QR DIAN"
            valor={
              <Estado tono={errorCamara ? 'vencido' : camaraActiva ? 'activo' : 'neutro'}>
                {errorCamara ? 'Sin cámara' : camaraActiva ? 'Cámara activa' : 'Lectura local'}
              </Estado>
            }
          />

          {errorCamara ? (
            <div className="rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie">
              <EstadoVacio
                icono={<IconoQr />}
                titulo="No pudimos abrir la cámara"
                accion={{
                  etiqueta: 'Pegar el QR',
                  onClick: () => {
                    manualRef.current?.focus()
                    manualRef.current?.scrollIntoView({ block: 'center' })
                  },
                }}
              >
                Revisa el permiso de cámara del navegador o pega el contenido del QR aquí abajo.
              </EstadoVacio>
            </div>
          ) : (
            <div
              className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-visor p-4 text-center text-white"
              role="region"
              aria-label="Visor de cámara para escanear código QR de factura DIAN"
            >
              <div className="relative aspect-square w-full max-w-[260px] overflow-hidden rounded-[var(--radius-control)] border-2 border-dashed border-white/35 bg-black/40">
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                {!camaraActiva ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-hogar-visor/80 p-3">
                    <span className="text-sm font-medium text-white/90">Apunta al QR de la factura</span>
                  </div>
                ) : null}
              </div>
              <p className="m-0 max-w-[34ch] text-xs leading-relaxed text-white/70">
                La lectura ocurre en tu dispositivo y no consulta la DIAN.
              </p>
            </div>
          )}

          {visor.errorQr ? (
            <Aviso variante="ambar" icono={<Alerta />} role="alert">
              <p>{visor.errorQr}</p>
            </Aviso>
          ) : null}

          <form
            className="flex flex-col gap-3"
            onSubmit={(evento: FormEvent<HTMLFormElement>) => {
              evento.preventDefault()
              void procesarQr(textoQr)
            }}
          >
            <Campo id="qr-texto-manual" etiqueta="Contenido o URL del QR DIAN">
              <textarea
                ref={manualRef}
                className={`${claseCampoTexto} min-h-[88px] font-mono`}
                placeholder={'NitFac: 890900608\nValTolFac: 85000\nCUFE: ...'}
                value={textoQr}
                onChange={(evento) => setTextoQr(evento.target.value)}
              />
            </Campo>
            <Boton type="submit" variante="secundario" anchoCompleto>
              Leer contenido QR localmente
            </Boton>
          </form>

          <Link
            to="/compra"
            className={`${clasesBoton({ variante: 'fantasma', anchoCompleto: true })} no-underline`}
          >
            Ingresar manual
          </Link>
        </section>
      ) : null}

      {visor.paso === 'precargado' ? (
        <section aria-labelledby="precargado-heading" className="flex flex-col gap-3">
          <EncabezadoSeccion
            id="precargado-heading"
            titulo="Precargado para confirmar"
            valor={<Insignia variante="primario">QR con campos</Insignia>}
          />
          <Lista>
            <FilaLista
              titulo="Comercio"
              meta={visor.factura.nitComercio ? `NIT ${visor.factura.nitComercio}` : undefined}
              valor={
                <span className="text-sm font-semibold text-hogar-tinta">
                  {visor.sugerencia?.nombreComercio ?? 'Comercio nuevo'}
                </span>
              }
            />
            <FilaLista
              titulo="Fecha"
              valor={
                <span className="text-sm font-semibold text-hogar-tinta">
                  {formatearFechaCortaEs(fechaLocal, true)}
                </span>
              }
            />
            <FilaLista titulo="Total" valor={<Monto valor={montoLocal} tamano="sm" />} />
            {ivaLocal !== null ? (
              <FilaLista
                titulo="IVA incluido"
                meta="Informativo, ya está en el total"
                valor={<Monto valor={ivaLocal} tamano="sm" />}
              />
            ) : null}
            <FilaLista
              titulo="CUFE"
              valor={
                <span className="font-mono text-xs font-medium text-hogar-tinta">
                  {truncarCufe(visor.factura.cufe)}
                </span>
              }
            />
          </Lista>
          <p className={claseAyudaCampo}>El QR no trae líneas de producto.</p>

          {selectorAmbito}

          {ambitoLocal === 'hogar' && !visor.sugerencia?.nombreComercio && visor.factura.nitComercio ? (
            <Campo id="alias-comercio-input" etiqueta="Nombre del comercio para el hogar (opcional)">
              <Entrada
                type="text"
                placeholder="Ej. Almacenes Éxito"
                value={comercioLocal}
                onChange={(evento) => setComercioLocal(evento.target.value)}
              />
            </Campo>
          ) : null}

          <section aria-labelledby="categoria-factura-heading" className="flex flex-col gap-2">
            <EncabezadoSeccion
              id="categoria-factura-heading"
              titulo={visor.sugerencia?.categoriaId ? 'Categoría sugerida' : 'Categoría'}
            />
            <GrillaCategorias
              categorias={categorias}
              seleccionadaId={categoriaLocal}
              ariaLabel="Confirmar categoría de la factura"
              onElegir={setCategoriaLocal}
            />
          </section>

          <Aviso variante="indigo" icono={<Info />}>
            <p>
              {medioSeleccionado?.tipo === 'tarjeta' && medioSeleccionado.pagoLibre
                ? `Medio recordado: ${medioSeleccionado.nombre}.`
                : `Medio recordado: ${medioSeleccionado?.nombre ?? 'sin medio'}. Se registra en 1 cuota.`}
            </p>
          </Aviso>

          {medioSeleccionado?.tipo === 'tarjeta' && medioSeleccionado.pagoLibre ? (
            <p className={claseAyudaCampo}>Suma a la deuda de la tarjeta.</p>
          ) : medioSeleccionado?.tipo === 'tarjeta' ? (
            <ChipsCuotas
              cuotas={1}
              ariaLabel="Cuotas de la compra escaneada"
              onElegir={(n, esOtro) => {
                if (n > 1 || esOtro) {
                  transferirABorrador(visor.factura)
                  navigate('/compra/cuotas', { state: esOtro ? { abrirOtro: true } : undefined })
                }
              }}
            />
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <Boton variante="secundario" onClick={() => setVisor({ paso: 'leyendo', errorQr: '' })}>
              Escanear otro QR
            </Boton>
            <Boton
              variante="secundario"
              onClick={() => {
                transferirABorrador(visor.factura)
                navigate('/compra')
              }}
            >
              Editar manualmente
            </Boton>
          </div>
          <EnlaceDian url={visor.factura.urlVerificacion} />
        </section>
      ) : null}

      {visor.paso === 'solo_url' ? (
        <section aria-labelledby="solo-url-heading" className="flex flex-col gap-3">
          <EncabezadoSeccion
            id="solo-url-heading"
            titulo="QR solo con URL"
            valor={<Insignia variante="ambar">Faltan campos</Insignia>}
          />
          <Aviso variante="ambar" icono={<Alerta />}>
            <p>
              <strong>CUFE capturado:</strong>{' '}
              <span className="font-mono text-xs">{truncarCufe(visor.factura.cufe)}</span>
            </p>
            <p>Este QR no trae total ni fecha y la app no consulta la DIAN. Completa los datos a mano.</p>
          </Aviso>

          {selectorAmbito}

          <Campo id="url-total-cop" etiqueta="Total de la factura en COP">
            <Entrada
              className="hogar-cop"
              type="text"
              inputMode="numeric"
              placeholder="Ej. $85.000"
              value={montoLocal > 0 ? formatearPesos(montoLocal) : ''}
              onChange={(evento) => setMontoLocal(parsearDigitosCop(evento.target.value))}
            />
          </Campo>
          <Campo id="url-comercio" etiqueta="NIT o nombre del comercio">
            <Entrada
              type="text"
              placeholder="Ej. 890900608 · D1"
              value={comercioLocal}
              onChange={(evento) => setComercioLocal(evento.target.value)}
            />
          </Campo>
          <div className="grid grid-cols-2 gap-2">
            <Campo id="url-fecha" etiqueta="Fecha factura" className="min-w-0 overflow-hidden">
              <Entrada
                className="min-w-0 max-w-full"
                type="date"
                value={fechaLocal}
                onChange={(evento) => setFechaLocal(evento.target.value)}
              />
            </Campo>
            <Campo id="url-iva" etiqueta="IVA (opcional)" className="min-w-0">
              <Entrada
                className="hogar-cop"
                type="text"
                inputMode="numeric"
                placeholder="Ej. $13.571"
                value={ivaLocal !== null ? formatearPesos(ivaLocal) : ''}
                onChange={(evento) => {
                  const valor = parsearDigitosCop(evento.target.value)
                  setIvaLocal(valor > 0 ? valor : null)
                }}
              />
            </Campo>
          </div>
          <GrillaCategorias categorias={categorias} seleccionadaId={categoriaLocal} ariaLabel="Categoría" onElegir={setCategoriaLocal} />
          <Campo id="url-cufe" etiqueta="CUFE extraído">
            <Entrada
              className="font-mono"
              type="text"
              value={visor.factura.cufe}
              readOnly
            />
          </Campo>
          <Boton
            variante="secundario"
            anchoCompleto
            onClick={() => {
              transferirABorrador(visor.factura)
              navigate('/compra')
            }}
          >
            Ir a ingreso manual
          </Boton>
          <EnlaceDian url={visor.factura.urlVerificacion} />
        </section>
      ) : null}

      {visor.paso === 'duplicado' ? (
        <section aria-labelledby="duplicado-heading" className="flex flex-col gap-3">
          <EncabezadoSeccion id="duplicado-heading" titulo="Factura duplicada" />
          <Aviso variante="peligro" icono={<Alerta />} role="alert">
            <p>
              Ya hay una compra guardada en el hogar o en tus personales. No se creó un segundo
              registro.
            </p>
          </Aviso>
          <Lista>
            <FilaLista
              titulo="Detalle"
              valor={
                <span className="text-sm font-semibold text-hogar-tinta">
                  {visor.existente.descripcion}
                </span>
              }
            />
            <FilaLista titulo="Monto" valor={<Monto valor={visor.existente.montoTotal} tamano="sm" />} />
            <FilaLista
              titulo="Fecha"
              valor={
                <span className="text-sm font-semibold text-hogar-tinta">
                  {formatearFechaCortaEs(visor.existente.fecha, true)}
                </span>
              }
            />
          </Lista>
          <Aviso variante="indigo" icono={<Info />}>
            <p>
              La detección revisa las compras del hogar y tus personales. Las compras personales de
              los demás no se detectan.
            </p>
          </Aviso>
          <div className="grid grid-cols-2 gap-2">
            <Boton
              onClick={() => {
                setTextoQr('')
                setVisor({ paso: 'leyendo', errorQr: '' })
              }}
            >
              Escanear otra factura
            </Boton>
            <Link
              to="/compra"
              className={`${clasesBoton({ variante: 'secundario', anchoCompleto: true })} no-underline`}
            >
              Volver a Compra rápida
            </Link>
          </div>
          <EnlaceDian url={visor.urlVerificacion} />
        </section>
      ) : null}
      </ShellApp>
      {hojaAjusteLista}
    </>
  )
}
