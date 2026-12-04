import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { BorradorPago, EvaluacionPago } from '../../app/obligaciones'
import { hoyCivil } from '../../domain/fechas'
import {
  CERO_USD,
  copPorDolar,
  formatearDolares,
  sumar,
  type CentavosUsd,
} from '../../domain/dolares'
import { formatearPesos } from '../../domain/pesos'
import {
  Aviso,
  AyudaInfo,
  CampoMontoCop,
  CampoMontoUsd,
} from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { notificarComprasActualizadas } from '../eventosDatos'
import { useObligaciones } from './ContextoObligaciones'
import { desplazarPeriodo, etiquetaAmbitoTitular, nombreMesPeriodoEs } from './PiezasObligaciones'
import { formatearPeriodoEs } from '../periodos'
import { HojaActualizarSaldo } from './HojaActualizarSaldo'
import { Alerta } from '../Iconos'
import {
  Boton,
  BotonEnlace,
  Campo,
  Casilla,
  ControlSegmentado,
  Desplegable,
  Entrada,
  EsqueletoLinea,
  Monto,
  MontoUsd,
  Panel,
  Selector,
} from '../sistema'

function PagoCuota({ cuotaId, pasivoId }: { cuotaId?: string; pasivoId?: string }) {
  const navigate = useNavigate()
  const [parametros] = useSearchParams()
  const periodoOrigen = parametros.get('periodo')
  const { hogar, controlador, agenda, medios, buscarCuota, buscarPasivo, recargar, mostrarToast } = useObligaciones()
  const categoriasGasto = useMemo(() => agenda?.categorias ?? [], [agenda?.categorias])
  const item = cuotaId ? buscarCuota(cuotaId) : null
  const pasivoInfo = pasivoId ? buscarPasivo(pasivoId) : null
  const esPagoLibre = Boolean(pasivoInfo?.pagoLibreDesde)

  const [borrador, setBorrador] = useState<BorradorPago | null>(null)
  const [cuotaIdInicial, setCuotaIdInicial] = useState<string | null>(cuotaId ?? null)
  const [capitalInicial, setCapitalInicial] = useState(0)
  const [interesInicial, setInteresInicial] = useState<number | null>(null)
  const [enlazarCuota, setEnlazarCuota] = useState(Boolean(cuotaId))
  const [evaluacion, setEvaluacion] = useState<EvaluacionPago | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [errorAccion, setErrorAccion] = useState('')
  const [mes, setMes] = useState<string | null>(null)
  const [hojaSaldo, setHojaSaldo] = useState(false)
  const [centavosDolares, setCentavosDolares] = useState<CentavosUsd | null>(null)
  const [pesosDolares, setPesosDolares] = useState(0)

  const capitalRef = useRef<HTMLInputElement>(null)
  const evalSeqRef = useRef(0)
  const mediosRef = useRef(medios)
  mediosRef.current = medios

  useEffect(() => {
    let vigente = true
    setCargando(true)
    setErrorAccion('')
    const promesa = pasivoId
      ? controlador.prepararPagoPasivo(pasivoId)
      : controlador.prepararPagoCuota(cuotaId ?? '')
    void promesa
      .then((inicial) => {
        if (!vigente) return
        const listaMedios = mediosRef.current
        const medioPorDefecto =
          inicial.medioId ??
          listaMedios.find((m) => m.duenoMiembroId === hogar.miembroActual.id)?.id ??
          listaMedios[0]?.id ??
          null
        setBorrador({ ...inicial, medioId: medioPorDefecto })
        setCuotaIdInicial(inicial.cuotaId)
        setCapitalInicial(inicial.capital)
        setInteresInicial(inicial.interes)
        setEnlazarCuota(inicial.cuotaId !== null)
        setMes(
          periodoOrigen && /^\d{4}-(0[1-9]|1[0-2])$/.test(periodoOrigen)
            ? periodoOrigen
            : inicial.fecha.slice(0, 7),
        )
        setCargando(false)
      })
      .catch(() => {
        if (!vigente) return
        setErrorAccion(
          pasivoId
            ? 'No pudimos preparar el abono de esta obligación.'
            : 'No pudimos preparar el pago de esta cuota.',
        )
        setCargando(false)
      })
    return () => { vigente = false }
  }, [controlador, cuotaId, pasivoId, hogar.miembroActual.id, periodoOrigen])

  useEffect(() => {
    if (medios.length === 0) return
    const defecto =
      medios.find((m) => m.duenoMiembroId === hogar.miembroActual.id)?.id ?? medios[0]?.id ?? null
    setBorrador((prev) => {
      if (!prev) return prev
      const actualValido = prev.medioId !== null && medios.some((m) => m.id === prev.medioId)
      if (actualValido) return prev
      return { ...prev, medioId: defecto }
    })
  }, [medios, hogar.miembroActual.id])

  const borradorEfectivo = useMemo<BorradorPago | null>(() => {
    if (!borrador) return null
    const esParcial = capitalInicial > 0 && borrador.capital > 0 && borrador.capital < capitalInicial
    const mesFecha = borrador.fecha.slice(0, 7)
    const periodoCubierto =
      esPagoLibre && mes !== null && mes !== mesFecha ? mes : undefined
    const dolares =
      centavosDolares !== null && pesosDolares > 0
        ? { centavos: centavosDolares, montoCop: pesosDolares }
        : null
    return {
      ...borrador,
      cuotaId: enlazarCuota && !esParcial ? cuotaIdInicial : null,
      ...(periodoCubierto ? { periodoCubierto } : {}),
      ...(dolares ? { dolares } : {}),
    }
  }, [borrador, capitalInicial, cuotaIdInicial, enlazarCuota, esPagoLibre, mes, centavosDolares, pesosDolares])

  useEffect(() => {
    if (!borradorEfectivo) return
    const seq = ++evalSeqRef.current
    void controlador.evaluarPago(borradorEfectivo)
      .then((res) => { if (evalSeqRef.current === seq) setEvaluacion(res) })
      .catch(() => {
        if (evalSeqRef.current === seq) {
          setEvaluacion({ estado: 'invalido', campo: 'monto', mensaje: 'No pudimos evaluar el pago en este momento.' })
        }
      })
  }, [borradorEfectivo, controlador, pasivoInfo?.saldoPendiente])

  const miembrosActivos = useMemo(() => hogar.miembros.filter((m) => m.activo), [hogar.miembros])
  const medioSeleccionado = useMemo(() => medios.find((m) => m.id === borrador?.medioId) ?? null, [medios, borrador?.medioId])
  const nombreMiembro = (id: string | null) => hogar.miembros.find((m) => m.id === id)?.nombre ?? 'Miembro'

  const montoMostrado = (borrador?.capital ?? 0) + (borrador?.interes ?? 0)
  const tieneDolares = Boolean(pasivoInfo?.dolares)
  const dolaresCompletos = centavosDolares !== null && pesosDolares > 0
  const dolaresIncompletos =
    tieneDolares && (centavosDolares !== null ? pesosDolares <= 0 : pesosDolares > 0)
  const equivalenciaDolar = copPorDolar(pesosDolares, centavosDolares)
  const montoConDolares = montoMostrado + (dolaresCompletos ? pesosDolares : 0)
  const interesEditado = borrador !== null && borrador.interes !== interesInicial
  const aporteEvaluado = evaluacion && 'aporte' in evaluacion ? evaluacion.aporte : undefined
  const saldoDisponible = pasivoInfo?.saldoPendiente ?? 0
  const hoy = hoyCivil(new Date())
  const mesFecha = borrador?.fecha.slice(0, 7) ?? ''
  const opcionesMes = mesFecha
    ? [desplazarPeriodo(mesFecha, -1), mesFecha, desplazarPeriodo(mesFecha, 1)]
    : []

  useEffect(() => {
    if (!esPagoLibre || !mesFecha) return
    if (mes === null || ![desplazarPeriodo(mesFecha, -1), mesFecha, desplazarPeriodo(mesFecha, 1)].includes(mes)) {
      setMes(mesFecha)
    }
  }, [esPagoLibre, mesFecha, mes])

  const opcionesPagador = useMemo(() => {
    const deMiembros = miembrosActivos
      .filter((miembro) => medios.some((m) => m.duenoMiembroId === miembro.id))
      .map((miembro) => ({ valor: miembro.id, etiqueta: miembro.nombre }))
    const hogarDisponible = medios.some((m) => !m.duenoMiembroId)
    return hogarDisponible ? [...deMiembros, { valor: 'hogar', etiqueta: 'Hogar' }] : deMiembros
  }, [medios, miembrosActivos])

  const valorPagador = medioSeleccionado?.duenoMiembroId ?? 'hogar'

  function cambiarPagador(valor: string) {
    const medio =
      valor === 'hogar'
        ? medios.find((m) => !m.duenoMiembroId)
        : medios.find((m) => m.duenoMiembroId === valor)
    if (medio) setBorrador((p) => (p ? { ...p, medioId: medio.id } : p))
  }

  async function ejecutarRegistro(dividirSobrepago: boolean) {
    if (!borradorEfectivo || guardando) return
    setGuardando(true)
    setErrorAccion('')
    try {
      const res = await controlador.registrarPago(borradorEfectivo, { dividirSobrepago })
      mostrarToast(res.resumen)
      notificarComprasActualizadas()
      recargar()
      navigate('/obligaciones')
    } catch (causa) {
      setErrorAccion(causa instanceof Error && causa.message ? causa.message : 'No pudimos registrar el pago.')
    } finally {
      setGuardando(false)
    }
  }

  const verboBoton = esPagoLibre || !pasivoId ? 'Confirmar pago' : 'Confirmar abono'
  const ctaBarra = !borradorEfectivo || !evaluacion ? (
    <Boton anchoCompleto cargando disabled data-sin-scroll>
      Preparando pago
    </Boton>
  ) : evaluacion.estado === 'duplicado' ? (
    <Boton anchoCompleto disabled data-sin-scroll>Pago duplicado</Boton>
  ) : dolaresIncompletos ? (
    <Boton anchoCompleto disabled data-sin-scroll>
      {`${verboBoton} (${formatearPesos(montoConDolares)})`}
    </Boton>
  ) : evaluacion.estado === 'sobrepago' ? (
    <Boton anchoCompleto onClick={() => document.getElementById('pago-sobrepago-confirmar')?.focus()} data-sin-scroll>
      Revisar sobrepago ({formatearPesos(evaluacion.monto)})
    </Boton>
  ) : evaluacion.estado === 'actualizar_saldo' ? (
    <Boton anchoCompleto disabled data-sin-scroll>
      {verboBoton} ({formatearPesos(evaluacion.monto)})
    </Boton>
  ) : evaluacion.estado === 'invalido' ? (
    <Boton anchoCompleto disabled data-sin-scroll>
      {`${verboBoton} (${formatearPesos(montoConDolares)})`}
    </Boton>
  ) : (
    <Boton
      anchoCompleto
      cargando={guardando}
      onClick={() => void ejecutarRegistro(false)}
      data-sin-scroll
    >
      {`${verboBoton} (${formatearPesos(evaluacion.montoTotalCop)})`}
    </Boton>
  )

  const subtitulo = item
    ? (item.nCuotas > 0 ? `Cuota ${item.numero}/${item.nCuotas} · ${item.descripcion}` : item.descripcion)
    : pasivoInfo
      ? pasivoInfo.nombre
      : 'Abono a obligación'

  async function guardarSaldoPago(nuevo: number) {
    if (!pasivoId) return
    if (!controlador.actualizarSaldo) {
      throw new Error('Actualización de saldo no disponible en este dispositivo.')
    }
    await controlador.actualizarSaldo({
      pasivoId,
      saldoNuevo: nuevo,
      ...(evaluacion?.estado === 'actualizar_saldo' ? { fecha: evaluacion.fecha } : {}),
    })
    mostrarToast('Saldo actualizado')
    recargar()
    setHojaSaldo(false)
    // The warning that opened the sheet disappears with it; keep the user on the amount.
    window.setTimeout(() => document.getElementById('pago-capital')?.focus(), 0)
  }

  async function guardarSaldoDolaresPago(nuevo: CentavosUsd) {
    if (!pasivoId) return
    if (!controlador.actualizarSaldoDolares) {
      throw new Error('Actualización de saldo no disponible en este dispositivo.')
    }
    await controlador.actualizarSaldoDolares({
      pasivoId,
      saldoNuevo: nuevo,
      ...(evaluacion?.estado === 'actualizar_saldo' ? { fecha: evaluacion.fecha } : {}),
    })
    mostrarToast('Saldo actualizado')
    recargar()
    setHojaSaldo(false)
    // What was typed stays on screen; only the notice goes away.
    window.setTimeout(() => document.getElementById('pago-dolares-centavos')?.focus(), 0)
  }

  return (
    <ShellApp
      titulo={pasivoId && !esPagoLibre ? 'Registrar abono' : 'Registrar pago'}
      subtitulo={subtitulo}
      volverA="/obligaciones"
      etiquetaVolver="Volver a Obligaciones"
      etiquetaBarraAccion="Confirmar pago de obligación"
      barraAccion={ctaBarra}
    >
      {errorAccion ? <Aviso variante="peligro" icono={<Alerta />} role="alert"><p>{errorAccion}</p></Aviso> : null}

      {cargando || !borrador || !borradorEfectivo ? (
        <EsqueletoPago />
      ) : (
        <>
          {item ? (
            <Panel className="flex flex-col gap-1.5">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <h2 className="m-0 min-w-0 text-base font-medium leading-snug break-words text-hogar-tinta">
                  {item.pasivoNombre} · Vence {formatearFechaCortaEs(item.fechaVencimiento)}
                </h2>
                <AyudaInfo
                  etiqueta="Información sobre el pago"
                  texto="El abono reduce la deuda sin duplicar compras en tu consumo del mes."
                />
              </div>
              <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                {etiquetaAmbitoTitular(item.ambito, item.titular)}
              </p>
            </Panel>
          ) : pasivoInfo ? (
            <Panel className="flex flex-col gap-1.5">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <h2 className="m-0 min-w-0 text-base font-medium leading-snug break-words text-hogar-tinta">
                  {pasivoInfo.nombre}
                </h2>
                <AyudaInfo
                  etiqueta="Información sobre abonos"
                  texto="El abono reduce el saldo de esta obligación sin duplicar compras a cuotas."
                />
              </div>
              <p className="m-0 text-sm leading-snug text-hogar-tinta-suave">
                Saldo pendiente: <Monto valor={pasivoInfo.saldoPendiente} tamano="sm" />
              </p>
              {pasivoInfo.dolares ? (
                <p className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm leading-snug text-hogar-tinta-suave">
                  <span>Deuda en dólares:</span>
                  <MontoUsd valor={pasivoInfo.dolares.saldoCentavos} tamano="sm" />
                </p>
              ) : null}
              <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                {etiquetaAmbitoTitular(pasivoInfo.ambito, pasivoInfo.titular)}
              </p>
            </Panel>
          ) : null}

          <div className="flex flex-col gap-3.5">
            {tieneDolares ? (
              <>
                <Panel className="flex flex-col gap-3">
                  <h2 className="m-0 text-base font-semibold text-hogar-tinta">Pesos</h2>
                  {pasivoId && !esPagoLibre && saldoDisponible > 0 ? (
                    <div className="flex justify-end">
                      <Boton
                        variante="secundario"
                        tamano="sm"
                        onClick={() => {
                          setErrorAccion('')
                          setBorrador((p) => (p ? { ...p, capital: saldoDisponible } : p))
                        }}
                      >
                        Pagar todo ({formatearPesos(saldoDisponible)})
                      </Boton>
                    </div>
                  ) : null}

                  <Campo
                    id="pago-capital"
                    etiqueta={pasivoId ? 'Monto a abonar (COP)' : 'Monto a capital (COP)'}
                  >
                    <CampoMontoCop
                      inputRef={capitalRef}
                      className="text-2xl font-semibold"
                      placeholder="$0"
                      valor={borrador.capital}
                      onCambiar={(capital) => {
                        setErrorAccion('')
                        setBorrador((p) => (p ? { ...p, capital } : p))
                      }}
                    />
                  </Campo>

                  {evaluacion?.estado === 'valido' && (borrador?.capital ?? 0) > 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hogar-borde pt-2 text-xs text-hogar-tinta-suave">
                      <span>
                        Saldo restante:{' '}
                        <strong className="hogar-cop text-hogar-tinta">{formatearPesos(evaluacion.saldoDespues)}</strong>
                      </span>
                    </div>
                  ) : null}
                </Panel>

                <Panel className="flex flex-col gap-3">
                  <h2 className="m-0 text-base font-semibold text-hogar-tinta">Dólares</h2>
                  <Campo id="pago-dolares-centavos" etiqueta="Dólares que pagas">
                    <CampoMontoUsd
                      className="text-2xl font-semibold"
                      valor={centavosDolares}
                      onCambiar={(siguiente) => {
                        setErrorAccion('')
                        setCentavosDolares(siguiente)
                      }}
                    />
                  </Campo>
                  <Campo id="pago-dolares-cop" etiqueta="Pesos que salieron">
                    <CampoMontoCop
                      className="text-xl font-semibold"
                      placeholder="$0"
                      valor={pesosDolares}
                      onCambiar={(siguiente) => {
                        setErrorAccion('')
                        setPesosDolares(siguiente)
                      }}
                    />
                  </Campo>
                  {dolaresIncompletos ? (
                    <p role="alert" className="m-0 text-sm font-medium text-hogar-peligro">
                      Completa los dos valores de los dólares.
                    </p>
                  ) : (
                    <div
                      data-resumen-dolares
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-snug text-hogar-tinta-suave"
                    >
                      {equivalenciaDolar !== null && equivalenciaDolar >= 1 ? (
                        <span>{`Equivale a ${formatearPesos(equivalenciaDolar)} por dólar`}</span>
                      ) : null}
                      {evaluacion?.estado === 'valido' &&
                      evaluacion.saldoDolaresDespues !== null &&
                      evaluacion.saldoDolaresDespues !== undefined ? (
                        <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                          <span>Deuda restante:</span>
                          <MontoUsd valor={evaluacion.saldoDolaresDespues} tamano="sm" />
                        </span>
                      ) : null}
                    </div>
                  )}
                </Panel>

                {evaluacion?.estado === 'valido' ? (
                  <p data-aporte-pago className="m-0 text-xs leading-snug text-hogar-tinta-suave">
                    {aporteEvaluado
                      ? `Aporte de ${nombreMiembro(aporteEvaluado.miembroId)}`
                      : 'Sin aporte individual ($0)'}
                  </p>
                ) : null}
              </>
            ) : (
              <Panel className="flex flex-col gap-3">
                {pasivoId && !esPagoLibre && saldoDisponible > 0 ? (
                  <div className="flex justify-end">
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => {
                        setErrorAccion('')
                        setBorrador((p) => (p ? { ...p, capital: saldoDisponible } : p))
                      }}
                    >
                      Pagar todo ({formatearPesos(saldoDisponible)})
                    </Boton>
                  </div>
                ) : null}

                <Campo
                  id="pago-capital"
                  etiqueta={pasivoId ? 'Monto a abonar (COP)' : 'Monto a capital (COP)'}
                >
                  <CampoMontoCop
                    inputRef={capitalRef}
                    className="text-2xl font-semibold"
                    placeholder="$0"
                    valor={borrador.capital}
                    onCambiar={(capital) => {
                      setErrorAccion('')
                      setBorrador((p) => (p ? { ...p, capital } : p))
                    }}
                  />
                </Campo>

                {evaluacion?.estado === 'valido' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hogar-borde pt-2 text-xs text-hogar-tinta-suave">
                    <span>
                      Saldo restante:{' '}
                      <strong className="hogar-cop text-hogar-tinta">{formatearPesos(evaluacion.saldoDespues)}</strong>
                    </span>
                    <span>
                      {aporteEvaluado
                        ? `Aporte de ${nombreMiembro(aporteEvaluado.miembroId)}`
                        : 'Sin aporte individual ($0)'}
                    </span>
                  </div>
                ) : null}
              </Panel>
            )}

            {evaluacion?.estado === 'actualizar_saldo' ? (
              <div className="flex flex-col gap-2.5">
                <Aviso variante="ambar" icono={<Alerta />} role="alert">
                  <p>
                    {evaluacion.fecha !== hoy
                      ? `El ${formatearFechaCortaEs(evaluacion.fecha)} la deuda registrada era ${evaluacion.moneda === 'COP' ? formatearPesos(evaluacion.tope) : formatearDolares(evaluacion.tope)}. Actualiza el saldo para continuar.`
                      : `El pago supera la deuda registrada (${evaluacion.moneda === 'COP' ? formatearPesos(evaluacion.tope) : formatearDolares(evaluacion.tope)}). Actualiza el saldo para continuar.`}
                  </p>
                </Aviso>
                <Boton
                  variante="secundario"
                  anchoCompleto
                  onClick={() => setHojaSaldo(true)}
                >
                  Actualizar saldo
                </Boton>
              </div>
            ) : null}

            {opcionesPagador.length > 1 ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-hogar-tinta">¿Quién paga?</span>
                <ControlSegmentado<string>
                  etiqueta="¿Quién paga?"
                  valor={valorPagador}
                  opciones={opcionesPagador}
                  onCambiar={cambiarPagador}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2">
              <Campo id="cuenta-origen" etiqueta="Medio de pago">
                <Selector
                  value={borrador.medioId ?? ''}
                  onChange={(e) => setBorrador((p) => (p ? { ...p, medioId: e.target.value || null } : p))}
                  opciones={
                    medios.length === 0
                      ? [{ valor: '', etiqueta: 'Sin medios' }]
                      : medios.map((m) => ({ valor: m.id, etiqueta: m.nombre }))
                  }
                />
              </Campo>
              <Campo id="fecha-pago" etiqueta="Fecha">
                <Entrada
                  type="date"
                  value={borrador.fecha}
                  onChange={(e) => setBorrador((p) => (p ? { ...p, fecha: e.target.value } : p))}
                />
              </Campo>
            </div>

            {esPagoLibre ? (
              <Campo id="pago-mes" etiqueta="Mes que pagas">
                <Selector
                  id="pago-mes"
                  value={mes ?? mesFecha}
                  onChange={(e) => setMes(e.target.value)}
                  opciones={opcionesMes.map((valor) => ({
                    valor,
                    etiqueta: formatearPeriodoEs(valor),
                  }))}
                />
              </Campo>
            ) : null}

            <div className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie px-3.5 py-2.5">
              <Casilla
                id="pago-incluir-en-gastos"
                ayuda={esPagoLibre ? 'Déjalo apagado si ya registraste las compras.' : undefined}
                checked={Boolean(borrador.incluirEnGastos)}
                onChange={(activar) => {
                  const defectoCat =
                    borrador.categoriaGastoId ??
                    categoriasGasto.find((c) => c.nombre.trim().toLowerCase() === 'otros')?.id ??
                    categoriasGasto[0]?.id ??
                    null
                  setBorrador((p) =>
                    p
                      ? {
                          ...p,
                          incluirEnGastos: activar,
                          categoriaGastoId: activar ? defectoCat : null,
                        }
                      : p,
                  )
                }}
              >
                Contar como gasto del mes
              </Casilla>
              {borrador.incluirEnGastos && categoriasGasto.length > 0 ? (
                <Campo id="pago-categoria-gasto" etiqueta="Categoría del gasto">
                  <Selector
                    value={
                      borrador.categoriaGastoId ??
                      categoriasGasto.find((c) => c.nombre.trim().toLowerCase() === 'otros')?.id ??
                      categoriasGasto[0]?.id ??
                      ''
                    }
                    onChange={(e) =>
                      setBorrador((p) =>
                        p ? { ...p, categoriaGastoId: e.target.value || null } : p,
                      )
                    }
                    opciones={categoriasGasto.map((c) => ({
                      valor: c.id,
                      etiqueta: c.nombre,
                    }))}
                  />
                </Campo>
              ) : null}
            </div>

            <Desplegable
              titulo="Intereses o nota (opcional)"
              abiertoInicial={interesInicial !== null}
            >
              <div className="flex flex-col gap-3">
                <Campo
                  id="pago-intereses"
                  etiqueta="Intereses / costo financiero"
                  ayuda={
                    interesEditado
                      ? 'Interés editado manualmente.'
                      : 'Solo si tu extracto cobra intereses o comisiones.'
                  }
                >
                  <CampoMontoCop
                    className="text-lg font-semibold"
                    placeholder="$0 (opcional)"
                    valor={borrador.interes ?? 0}
                    onCambiar={(siguiente) => {
                      setErrorAccion('')
                      setBorrador((p) => (p ? { ...p, interes: siguiente > 0 ? siguiente : null } : p))
                    }}
                  />
                </Campo>
                <Campo id="nota-pago" etiqueta="Nota">
                  <Entrada
                    type="text"
                    placeholder="Ej. Comprobante o referencia"
                    value={borrador.nota}
                    onChange={(e) => setBorrador((p) => (p ? { ...p, nota: e.target.value } : p))}
                  />
                </Campo>
              </div>
            </Desplegable>

            {evaluacion?.estado === 'invalido' && montoMostrado > 0 ? (
              <Aviso variante="peligro" icono={<Alerta />} role="alert"><p>{evaluacion.mensaje}</p></Aviso>
            ) : null}

            {evaluacion?.estado === 'duplicado' ? (
              <Panel className="flex flex-col gap-2.5">
                <Aviso variante="peligro" icono={<Alerta />} role="alert">
                  <p><strong className="text-hogar-tinta">Cuota ya pagada</strong> el {formatearFechaCortaEs(evaluacion.existente.fecha)} por <strong className="hogar-cop">{formatearPesos(evaluacion.existente.monto)}</strong>.</p>
                </Aviso>
                <div className="flex flex-wrap gap-2">
                  <BotonEnlace to="/obligaciones" variante="secundario" className="flex-1 basis-[130px]">Volver</BotonEnlace>
                  <Boton variante="secundario" className="flex-1 basis-[130px]" onClick={() => { setEnlazarCuota(false); capitalRef.current?.focus() }}>Registrar adelanto libre</Boton>
                </div>
              </Panel>
            ) : null}

            {evaluacion?.estado === 'sobrepago' ? (
              <Panel className="flex flex-col gap-2.5">
                <Aviso variante="ambar" icono={<Alerta />} role="alert">
                  <p>
                    El abono ({formatearPesos(evaluacion.monto)}) supera el saldo actual ({formatearPesos(evaluacion.tope)}).
                    Si confirmas, {formatearPesos(evaluacion.excedente)} quedará como saldo a favor.
                  </p>
                </Aviso>
                <div className="flex flex-wrap gap-2">
                  <BotonEnlace to="/obligaciones" variante="secundario" className="flex-1 basis-[130px]">Cancelar</BotonEnlace>
                  <Boton id="pago-sobrepago-confirmar" variante="secundario" className="flex-1 basis-[130px]" disabled={guardando} cargando={guardando} onClick={() => void ejecutarRegistro(true)}>
                    Dividir: abono + saldo a favor
                  </Boton>
                </div>
              </Panel>
            ) : null}

          </div>
        </>
      )}

      <HojaActualizarSaldo
        abierto={hojaSaldo}
        pasivoNombre={pasivoInfo?.nombre ?? 'Tarjeta'}
        saldoActual={saldoDisponible}
        valorInicial={
          evaluacion?.estado === 'actualizar_saldo' && evaluacion.moneda === 'COP'
            ? saldoDisponible + evaluacion.excedente
            : saldoDisponible
        }
        tieneDolares={tieneDolares}
        saldoUsdActual={pasivoInfo?.dolares?.saldoCentavos ?? CERO_USD}
        valorInicialUsd={
          evaluacion?.estado === 'actualizar_saldo' && evaluacion.moneda === 'USD'
            ? sumar(evaluacion.tope, evaluacion.excedente)
            : undefined
        }
        monedaInicial={
          evaluacion?.estado === 'actualizar_saldo' ? evaluacion.moneda : 'COP'
        }
        onGuardarUsd={controlador.actualizarSaldoDolares ? guardarSaldoDolaresPago : undefined}
        fecha={evaluacion?.estado === 'actualizar_saldo' ? evaluacion.fecha : undefined}
        onCerrar={() => setHojaSaldo(false)}
        onGuardar={guardarSaldoPago}
      />
    </ShellApp>
  )
}

function PagoObligacionRecurrente({ obligacionId }: { obligacionId: string }) {
  const navigate = useNavigate()
  const { hogar, controlador, medios, periodo, buscarObligacion, recargar, mostrarToast } = useObligaciones()
  const item = buscarObligacion(obligacionId)

  const [monto, setMonto] = useState(() => item?.montoEstimado ?? 0)
  const [medioId, setMedioId] = useState<string | null>(
    () => medios.find((m) => m.duenoMiembroId === hogar.miembroActual.id)?.id ?? medios[0]?.id ?? null,
  )
  const [fecha, setFecha] = useState(() => hoyCivil(new Date()))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { if (item && monto === 0 && item.montoEstimado) setMonto(item.montoEstimado) }, [item, monto])
  useEffect(() => {
    if (!medioId && medios.length > 0) setMedioId(medios.find((m) => m.duenoMiembroId === hogar.miembroActual.id)?.id ?? medios[0]?.id ?? null)
  }, [hogar.miembroActual.id, medioId, medios])

  async function confirmar() {
    if (guardando) return
    if (monto <= 0) return setError('Ingresa un monto mayor a $0.')
    if (!medioId) return setError('Elige un medio de pago.')
    setGuardando(true)
    setError('')
    try {
      const res = await controlador.registrarPagoObligacion({ obligacionId, periodo: item?.periodo ?? periodo, medioId, fecha, monto })
      mostrarToast(res.resumen)
      notificarComprasActualizadas()
      recargar()
      navigate('/obligaciones')
    } catch (causa) {
      setError(causa instanceof Error && causa.message ? causa.message : 'No pudimos registrar el pago.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <ShellApp
      titulo="Registrar pago"
      subtitulo={item ? `${item.nombre} · ${item.categoriaNombre}` : 'Obligación del mes'}
      volverA="/obligaciones"
      etiquetaVolver="Volver a Obligaciones"
      etiquetaBarraAccion="Confirmar pago de obligación recurrente"
      barraAccion={
        <Boton anchoCompleto cargando={guardando} onClick={() => void confirmar()} data-sin-scroll>
          {`Confirmar pago (${formatearPesos(monto)})`}
        </Boton>
      }
    >
      {error ? <Aviso variante="peligro" icono={<Alerta />} role="alert"><p>{error}</p></Aviso> : null}
      <Panel className="flex flex-col gap-1.5">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <h2 className="m-0 min-w-0 text-base font-medium leading-snug break-words text-hogar-tinta">
            {item ? item.nombre : 'Obligación del hogar'}
          </h2>
          <AyudaInfo
            etiqueta="Información sobre pago recurrente"
            texto={`Al pagarla se registra también un gasto en ${item?.categoriaNombre ?? 'su categoría'}.`}
          />
        </div>
        <span className="text-xs leading-snug text-hogar-tinta-suave">
          {item ? nombreMesPeriodoEs(item.periodo) : 'Hogar'}
        </span>
      </Panel>
      <Panel className="flex flex-col gap-3.5">
        <Campo id="pago-obligacion-monto" etiqueta="Monto pagado (COP)">
          <CampoMontoCop
            className="text-2xl font-semibold"
            valor={monto}
            onCambiar={(m) => { setError(''); setMonto(m) }}
          />
        </Campo>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Campo id="cuenta-origen-obligacion" etiqueta="Medio de pago">
            <Selector
              value={medioId ?? ''}
              onChange={(e) => setMedioId(e.target.value || null)}
              opciones={medios.map((m) => ({ valor: m.id, etiqueta: m.nombre }))}
            />
          </Campo>
          <Campo id="fecha-pago-obligacion" etiqueta="Fecha">
            <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Campo>
        </div>
      </Panel>
    </ShellApp>
  )
}

function EsqueletoPago() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Preparando pago</span>
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-4"
      >
        <EsqueletoLinea className="w-1/2" />
        <EsqueletoLinea className="w-1/3" />
      </div>
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-4"
      >
        <EsqueletoLinea className="w-24" />
        <EsqueletoLinea className="h-8 w-40" />
        <EsqueletoLinea className="w-1/2" />
      </div>
    </div>
  )
}

export function PantallaRegistrarPago() {
  const { tipo, id } = useParams<{ tipo: string; id: string }>()
  if (!id) {
    return (
      <ShellApp titulo="Registrar pago" volverA="/obligaciones" etiquetaVolver="Volver a Obligaciones">
        <Aviso variante="ambar" icono={<Alerta />} role="alert"><p>Elige una obligación para registrar su pago.</p></Aviso>
        <BotonEnlace to="/obligaciones" anchoCompleto data-sin-scroll>Volver a Obligaciones</BotonEnlace>
      </ShellApp>
    )
  }
  if (tipo === 'obligacion') return <PagoObligacionRecurrente obligacionId={id} />
  if (tipo === 'pasivo') return <PagoCuota pasivoId={id} />
  return <PagoCuota cuotaId={id} />
}
