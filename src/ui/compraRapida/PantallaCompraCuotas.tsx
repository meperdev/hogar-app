import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CHIPS_CUOTAS, type ErrorBorrador } from '../../app/compraRapida'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, claseAyudaCampo, Entrada } from '../sistema'
import { Alerta, Info } from '../Iconos'
import { ShellApp } from '../ShellApp'
import { useCompraRapida } from './ContextoCompraRapida'
import { useCompletarCompraDeLista } from '../lista/CompletarCompraDeLista'
import { CampoMonto, ChipsCuotas, GrillaCategorias, SelectorAmbito } from './PiezasCompra'
import { formatearFechaCortaEs, formatearPorcentajeEs, nombreMesEs } from './formatoCop'
import {
  Boton,
  BotonEnlace,
  Campo,
  EncabezadoSeccion,
  EstadoVacio,
  FilaLista,
  Insignia,
  Lista,
  Monto,
  clasesBoton,
} from '../sistema'

export function PantallaCompraCuotas() {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    hogar,
    controlador,
    catalogo,
    guardando,
    borrador,
    lineasLista,
    medioSeleccionado,
    setBorrador,
    cambiarAmbito,
    guardarBorrador,
  } = useCompraRapida()
  const { finalizar: finalizarCompraDeLista, hoja: hojaAjusteLista } =
    useCompletarCompraDeLista()
  const conLista = lineasLista.length > 0

  const navState = location.state as { abrirOtro?: boolean } | null
  const [otroAbierto, setOtroAbierto] = useState(
    Boolean(navState?.abrirOtro) || !(CHIPS_CUOTAS as readonly number[]).includes(borrador.cuotas),
  )
  const [errorValidacion, setErrorValidacion] = useState<ErrorBorrador | null>(null)
  const cuotasPersonalizadasRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (otroAbierto) cuotasPersonalizadasRef.current?.focus()
  }, [otroAbierto])

  const tarjeta = medioSeleccionado?.tipo === 'tarjeta' ? medioSeleccionado : null

  const categorias = catalogo ? [...catalogo.categorias].sort((a, b) => a.orden - b.orden) : []
  const nombreCategoria =
    categorias.find((c) => c.id === borrador.categoriaId)?.nombre ?? 'Sin categoría'
  const cuotas = borrador.cuotas >= 2 ? borrador.cuotas : 3
  const borradorCalculo = { ...borrador, dolares: null, medioId: tarjeta?.id ?? borrador.medioId, cuotas }
  const desglose = catalogo && tarjeta ? controlador.desglose(borradorCalculo, catalogo) : null

  const primeraCap = desglose?.cuotas[0]?.capital ?? 0
  const primeraInt = desglose?.cuotas[0]?.interes ?? null
  const resumenCap =
    desglose && desglose.cuotas.length > 0
      ? desglose.cuotas.every((c) => c.capital === primeraCap)
        ? `${desglose.cuotas.length} cuotas de ${formatearPesos(primeraCap)}`
        : `${desglose.cuotas.length} cuotas (total ${formatearPesos(desglose.consumoHoy)})`
      : `${cuotas} cuotas`

  const tieneTasa = Boolean(tarjeta?.tasa)
  const textoTasa = tarjeta?.tasa
    ? desglose?.tasaMensualPct != null
      ? `${formatearPorcentajeEs(tarjeta.tasa.ppm / 10_000, 2)} ${tarjeta.tasa.tipo === 'EA' ? 'E.A.' : 'M.V.'} equivale a ${formatearPorcentajeEs(desglose.tasaMensualPct, 4)} M.V.`
      : `${formatearPorcentajeEs(tarjeta.tasa.ppm / 10_000, 2)} ${tarjeta.tasa.tipo === 'EA' ? 'E.A.' : 'M.V.'}`
    : 'Sin tasa configurada'

  if (tarjeta?.pagoLibre) {
    return (
      <ShellApp
        titulo="Compra a cuotas"
        volverA="/compra"
        etiquetaVolver="Volver a Compra rápida"
      >
        <EstadoVacio icono={<Info />} titulo="Esta tarjeta no usa cuotas" />
        <p className={claseAyudaCampo}>Suma a la deuda de la tarjeta.</p>
        <BotonEnlace to="/compra" variante="secundario" anchoCompleto>
          Volver a Compra rápida
        </BotonEnlace>
      </ShellApp>
    )
  }

  async function manejarGuardar() {
    if (guardando) return
    const resultado = await guardarBorrador(borradorCalculo)
    if (resultado.estado === 'error') return setErrorValidacion(resultado.error)
    if (resultado.estado === 'fallo') {
      return setErrorValidacion({ campo: 'monto', mensaje: resultado.mensaje })
    }
    if (resultado.estado === 'confirmar_duplicado') return
    setErrorValidacion(null)
    if (resultado.lista) {
      await finalizarCompraDeLista(resultado.lista)
      return
    }
    navigate('/compra')
  }

  return (
    <>
      <ShellApp
      titulo="Compra a cuotas"
      subtitulo={
        <>
          <strong className="text-hogar-tinta">{hogar.miembroActual.nombre}</strong> ·{' '}
          {formatearFechaCortaEs(borrador.fecha)} ·{' '}
          {borrador.ambito === 'hogar' ? 'Hogar' : 'Personal'}
        </>
      }
      volverA="/compra"
      etiquetaVolver="Volver a Compra rápida a 1 cuota"
      accionDerecha={<Insignia variante="indigo">{cuotas} cuotas</Insignia>}
      mostrarNavegacion
      etiquetaBarraAccion="Guardar compra a cuotas"
      barraAccion={
        tarjeta ? (
          <Boton
            anchoCompleto
            cargando={guardando}
            aria-disabled={borrador.monto <= 0 || guardando ? 'true' : undefined}
            data-sin-scroll
            onClick={() => void manejarGuardar()}
          >
            {`Guardar ${formatearPesos(borrador.monto)} en ${cuotas} cuotas`}
          </Boton>
        ) : (
          <Link
            to="/compra"
            data-sin-scroll
            className={`${clasesBoton({ variante: 'primario', anchoCompleto: true })} no-underline`}
          >
            Volver a Compra rápida
          </Link>
        )
      }
    >
      {errorValidacion ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorValidacion.mensaje}</p>
        </Aviso>
      ) : null}

      {conLista ? (
        <p className="m-0 text-sm font-medium leading-snug text-hogar-tinta-suave">
          Compra del hogar. El ámbito queda fijo en Hogar mientras haya ítems de la lista.
        </p>
      ) : (
        <SelectorAmbito
          ambito={borrador.ambito}
          ariaLabel="Ámbito de la compra a cuotas"
          onCambiar={(siguiente) => {
            setErrorValidacion(null)
            cambiarAmbito(siguiente)
          }}
        />
      )}

      {!tarjeta ? (
        <div className="rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie">
          <EstadoVacio
            icono={<Alerta />}
            titulo="No hay una tarjeta en este ámbito"
            accion={{ etiqueta: 'Volver a Compra rápida', onClick: () => navigate('/compra') }}
          >
            Cambia a Hogar o registra la compra con un medio de contado.
          </EstadoVacio>
        </div>
      ) : (
        <>
          <section aria-labelledby="monto-cuotas-heading">
            <h2 id="monto-cuotas-heading" className="sr-only">
              Valor total de la compra
            </h2>
            <div className="rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie px-4 py-3">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <label
                  htmlFor="monto-cuotas-input"
                  className="text-sm font-medium text-hogar-tinta-suave"
                >
                  Valor total
                </label>
                <Insignia variante="neutral">{nombreCategoria}</Insignia>
              </div>
              <div className="mt-1">
                <CampoMonto
                  id="monto-cuotas-input"
                  valor={borrador.monto}
                  invalido={errorValidacion?.campo === 'monto'}
                  onCambiar={(monto) => {
                    setErrorValidacion(null)
                    setBorrador((p) => ({ ...p, monto }))
                  }}
                />
              </div>
              <p id="monto-cuotas-ayuda" className={`${claseAyudaCampo} mt-1 text-right`}>
                {`${tarjeta.nombre} · Corte día ${tarjeta.diaCorte} · Pago día ${tarjeta.diaPago} (${textoTasa})`}
              </p>
            </div>
          </section>

          {!borrador.categoriaId ? (
            <section aria-labelledby="categoria-cuotas-heading" className="flex flex-col gap-2">
              <EncabezadoSeccion id="categoria-cuotas-heading" titulo="Categoría" />
              <GrillaCategorias
                categorias={categorias.slice(0, 6)}
                seleccionadaId={borrador.categoriaId}
                ariaLabel="Categorías"
                onElegir={(categoriaId) => {
                  setErrorValidacion(null)
                  setBorrador((p) => ({ ...p, categoriaId }))
                }}
              />
            </section>
          ) : null}

          <section aria-labelledby="cuotas-heading" className="flex flex-col gap-2">
            <EncabezadoSeccion id="cuotas-heading" titulo={`Cuotas en ${tarjeta.nombre}`} />
            <ChipsCuotas
              cuotas={cuotas}
              otroActivo={otroAbierto}
              ariaLabel="Elegir número de cuotas"
              onElegir={(numero, esOtro) => {
                if (esOtro) {
                  setOtroAbierto(true)
                  setBorrador((p) => ({ ...p, cuotas: Math.max(2, numero) }))
                } else if (numero === 1) {
                  setBorrador((p) => ({ ...p, cuotas: 1 }))
                  navigate('/compra')
                } else {
                  setOtroAbierto(false)
                  setBorrador((p) => ({ ...p, cuotas: numero }))
                }
              }}
            />
            {otroAbierto ? (
              <Campo
                id="cuotas-personalizadas"
                etiqueta="Número exacto de cuotas"
                ayuda="Entre 2 y 48."
              >
                <Entrada
                  ref={cuotasPersonalizadasRef}
                  type="number"
                  min={2}
                  max={48}
                  value={cuotas}
                  onChange={(evento) => {
                    const valor = Number.parseInt(evento.target.value, 10)
                    if (Number.isFinite(valor) && valor >= 2 && valor <= 48) {
                      setBorrador((p) => ({ ...p, cuotas: valor }))
                    }
                  }}
                />
              </Campo>
            ) : null}
          </section>

          <section aria-labelledby="registro-heading" className="flex flex-col gap-2">
            <EncabezadoSeccion id="registro-heading" titulo="Cómo se registra" />
            <Lista>
              <FilaLista
                titulo="Consumo hoy"
                meta={`Compra en ${nombreCategoria}`}
                valor={<Monto valor={desglose?.consumoHoy ?? borrador.monto} tamano="sm" />}
              />
              <FilaLista
                titulo="Plan de cuotas"
                meta="Capital en Obligaciones"
                valor={
                  <span className="tabular-nums text-sm font-semibold text-hogar-tinta">
                    {resumenCap}
                  </span>
                }
              />
              <FilaLista
                titulo="Costo financiero"
                meta="Primera cuota, en un balde aparte"
                valor={
                  primeraInt !== null ? (
                    <Monto valor={primeraInt} tamano="sm" />
                  ) : !tieneTasa ? (
                    <span className="text-sm font-medium text-hogar-tinta-suave">Sin tasa</span>
                  ) : (
                    <span className="text-sm font-medium text-hogar-tinta-suave">
                      Por definir
                    </span>
                  )
                }
              />
            </Lista>
            <Aviso variante="indigo" icono={<Info />}>
              <p>
                Tu gasto en {nombreCategoria} de{' '}
                {nombreMesEs(borrador.fecha) || 'este mes'} será {formatearPesos(borrador.monto)}
                {desglose?.cuotas[0]
                  ? `, nunca ${formatearPesos(desglose.consumoHoy + desglose.cuotas[0].capital)}.`
                  : '.'}
              </p>
              {!tieneTasa ? (
                <p>Sin tasa. Los intereses se registran a mano en Obligaciones.</p>
              ) : (
                <p>
                  Financiar no cuenta como aporte hoy. Las cuotas pasan a Obligaciones y los
                  intereses a Costo financiero.
                </p>
              )}
            </Aviso>
          </section>

          {desglose && desglose.cuotas.length > 0 ? (
            <section aria-labelledby="calendario-heading" className="flex flex-col gap-2">
              <EncabezadoSeccion id="calendario-heading" titulo="Cuotas programadas" />
              <Lista>
                {desglose.cuotas.map((cuota) => (
                  <FilaLista
                    key={cuota.numero}
                    titulo={`Cuota ${cuota.numero} de ${desglose.cuotas.length}`}
                    meta={formatearFechaCortaEs(cuota.fechaVencimiento, true)}
                    valor={
                      <span className="flex flex-col items-end gap-0.5">
                        <Monto valor={cuota.capital} tamano="sm" />
                        {cuota.interes !== null ? (
                          <span className="text-xs font-medium text-hogar-tinta-suave">
                            {`+ ${formatearPesos(cuota.interes)} int.`}
                          </span>
                        ) : null}
                      </span>
                    }
                  />
                ))}
                {desglose.interesTotal !== null ? (
                  <FilaLista
                    titulo="Interés total"
                    meta="En Costo financiero"
                    valor={<Monto valor={desglose.interesTotal} tamano="sm" />}
                  />
                ) : null}
              </Lista>
              <p className={claseAyudaCampo}>
                {`Corte día ${tarjeta.diaCorte} · pago día ${tarjeta.diaPago}.`}
              </p>
            </section>
          ) : (
            <p className={claseAyudaCampo}>
              {`Ingresa un monto mayor o igual a ${cuotas} COP para ver el calendario de cuotas.`}
            </p>
          )}

          <Campo id="nota-cuotas" etiqueta="Descripción de la compra (opcional)">
            <Entrada
              type="text"
              placeholder="Ej. Mercado Éxito"
              value={borrador.descripcion}
              onChange={(evento) =>
                setBorrador((p) => ({ ...p, descripcion: evento.target.value }))
              }
            />
          </Campo>

          <Link
            to="/obligaciones"
            className={`${clasesBoton({ variante: 'secundario', anchoCompleto: true })} no-underline`}
          >
            Ver cómo queda en Obligaciones
          </Link>
        </>
      )}
      </ShellApp>
      {hojaAjusteLista}
    </>
  )
}
