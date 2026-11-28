import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { BorradorPago, EvaluacionPago } from '../../app/obligaciones'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import {
  Aviso,
  AyudaInfo,
  CampoMontoCop,
  claseCampoTexto,
} from '../ComponentesBase'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { useObligaciones } from './ContextoObligaciones'
import { etiquetaAmbitoTitular, nombreMesPeriodoEs } from './PiezasObligaciones'
import { Alerta } from '../Iconos'
import {
  Boton,
  BotonEnlace,
  Campo,
  ControlSegmentado,
  Desplegable,
  Entrada,
  EsqueletoLinea,
  Monto,
  Panel,
} from '../sistema'

function PagoCuota({ cuotaId, pasivoId }: { cuotaId?: string; pasivoId?: string }) {
  const navigate = useNavigate()
  const { hogar, controlador, agenda, medios, buscarCuota, buscarPasivo, recargar, mostrarToast } = useObligaciones()
  const categoriasGasto = useMemo(() => agenda?.categorias ?? [], [agenda?.categorias])
  const item = cuotaId ? buscarCuota(cuotaId) : null
  const pasivoInfo = pasivoId ? buscarPasivo(pasivoId) : null

  const [borrador, setBorrador] = useState<BorradorPago | null>(null)
  const [cuotaIdInicial, setCuotaIdInicial] = useState<string | null>(cuotaId ?? null)
  const [capitalInicial, setCapitalInicial] = useState(0)
  const [interesInicial, setInteresInicial] = useState<number | null>(null)
  const [enlazarCuota, setEnlazarCuota] = useState(Boolean(cuotaId))
  const [evaluacion, setEvaluacion] = useState<EvaluacionPago | null>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [errorAccion, setErrorAccion] = useState('')

  const capitalRef = useRef<HTMLInputElement>(null)
  const evalSeqRef = useRef(0)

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
        const medioPorDefecto =
          inicial.medioId ?? medios.find((m) => m.duenoMiembroId === hogar.miembroActual.id)?.id ?? medios[0]?.id ?? null
        setBorrador({ ...inicial, medioId: medioPorDefecto })
        setCuotaIdInicial(inicial.cuotaId)
        setCapitalInicial(inicial.capital)
        setInteresInicial(inicial.interes)
        setEnlazarCuota(inicial.cuotaId !== null)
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
  }, [controlador, cuotaId, pasivoId, hogar.miembroActual.id, medios])

  const borradorEfectivo = useMemo<BorradorPago | null>(() => {
    if (!borrador) return null
    const esParcial = capitalInicial > 0 && borrador.capital > 0 && borrador.capital < capitalInicial
    return { ...borrador, cuotaId: enlazarCuota && !esParcial ? cuotaIdInicial : null }
  }, [borrador, capitalInicial, cuotaIdInicial, enlazarCuota])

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
  }, [borradorEfectivo, controlador])

  const miembrosActivos = useMemo(() => hogar.miembros.filter((m) => m.activo), [hogar.miembros])
  const medioSeleccionado = useMemo(() => medios.find((m) => m.id === borrador?.medioId) ?? null, [medios, borrador?.medioId])
  const nombreMiembro = (id: string | null) => hogar.miembros.find((m) => m.id === id)?.nombre ?? 'Miembro'

  const montoMostrado = (borrador?.capital ?? 0) + (borrador?.interes ?? 0)
  const interesEditado = borrador !== null && borrador.interes !== interesInicial
  const aporteEvaluado = evaluacion && 'aporte' in evaluacion ? evaluacion.aporte : undefined
  const saldoDisponible = pasivoInfo?.saldoPendiente ?? 0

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
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('hogar:compras-actualizadas'))
      }
      recargar()
      navigate('/obligaciones')
    } catch (causa) {
      setErrorAccion(causa instanceof Error && causa.message ? causa.message : 'No pudimos registrar el pago.')
    } finally {
      setGuardando(false)
    }
  }

  const verboBoton = pasivoId ? 'Confirmar abono' : 'Confirmar pago'
  const ctaBarra = !borradorEfectivo || !evaluacion ? (
    <Boton anchoCompleto cargando disabled data-sin-scroll>
      Preparando pago
    </Boton>
  ) : evaluacion.estado === 'duplicado' ? (
    <Boton anchoCompleto disabled data-sin-scroll>Pago duplicado</Boton>
  ) : evaluacion.estado === 'sobrepago' ? (
    <Boton anchoCompleto onClick={() => document.getElementById('pago-sobrepago-confirmar')?.focus()} data-sin-scroll>
      Revisar sobrepago ({formatearPesos(evaluacion.monto)})
    </Boton>
  ) : evaluacion.estado === 'invalido' ? (
    <Boton anchoCompleto disabled data-sin-scroll>
      {verboBoton} ({formatearPesos(montoMostrado)})
    </Boton>
  ) : (
    <Boton
      anchoCompleto
      cargando={guardando}
      onClick={() => void ejecutarRegistro(false)}
      data-sin-scroll
    >
      {`${verboBoton} (${formatearPesos(evaluacion.monto)})`}
    </Boton>
  )

  const subtitulo = item
    ? (item.nCuotas > 0 ? `Cuota ${item.numero}/${item.nCuotas} · ${item.descripcion}` : item.descripcion)
    : pasivoInfo
      ? pasivoInfo.nombre
      : 'Abono a obligación'

  return (
    <ShellApp
      titulo={pasivoId ? 'Registrar abono' : 'Registrar pago'}
      subtitulo={subtitulo}
      volverA="/obligaciones"
      etiquetaVolver="Volver a Obligaciones del mes"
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
                <h2 className="m-0 min-w-0 text-[15px] font-medium leading-snug break-words text-hogar-tinta">
                  {item.pasivoNombre} · Vence {formatearFechaCortaEs(item.fechaVencimiento)}
                </h2>
                <AyudaInfo
                  etiqueta="Información sobre el pago"
                  texto="El abono reduce la deuda sin duplicar compras en tu consumo del mes."
                />
              </div>
              <p className="m-0 text-[12px] leading-snug break-words text-hogar-tinta-suave">
                {etiquetaAmbitoTitular(item.ambito, item.titular)}
              </p>
            </Panel>
          ) : pasivoInfo ? (
            <Panel className="flex flex-col gap-1.5">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <h2 className="m-0 min-w-0 text-[15px] font-medium leading-snug break-words text-hogar-tinta">
                  {pasivoInfo.nombre}
                </h2>
                <AyudaInfo
                  etiqueta="Información sobre abonos"
                  texto="El abono reduce el saldo de esta obligación sin duplicar compras a cuotas."
                />
              </div>
              <p className="m-0 text-[13px] leading-snug text-hogar-tinta-suave">
                Saldo pendiente: <Monto valor={pasivoInfo.saldoPendiente} tamano="sm" />
              </p>
              <p className="m-0 text-[12px] leading-snug break-words text-hogar-tinta-suave">
                {etiquetaAmbitoTitular(pasivoInfo.ambito, pasivoInfo.titular)}
              </p>
            </Panel>
          ) : null}

          <div className="flex flex-col gap-3.5">
            <Panel className="flex flex-col gap-3">
              {pasivoId && saldoDisponible > 0 ? (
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
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hogar-borde pt-2 text-[12px] text-hogar-tinta-suave">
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

            {opcionesPagador.length > 1 ? (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-hogar-tinta">¿Quién paga?</span>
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
                <select
                  className={claseCampoTexto}
                  value={borrador.medioId ?? ''}
                  onChange={(e) => setBorrador((p) => (p ? { ...p, medioId: e.target.value || null } : p))}
                >
                  {medios.length === 0 ? <option value="">Sin medios</option> : null}
                  {medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </Campo>
              <Campo id="fecha-pago" etiqueta="Fecha">
                <Entrada
                  type="date"
                  value={borrador.fecha}
                  onChange={(e) => setBorrador((p) => (p ? { ...p, fecha: e.target.value } : p))}
                />
              </Campo>
            </div>

            <div className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie px-3.5 py-2.5">
              <label className="flex min-h-9 cursor-pointer items-center justify-between gap-2 text-[13px] font-medium text-hogar-tinta">
                <span>Contar como gasto del mes</span>
                <input
                  id="pago-incluir-en-gastos"
                  type="checkbox"
                  className="size-4 accent-hogar-primario"
                  checked={Boolean(borrador.incluirEnGastos)}
                  onChange={(e) => {
                    const activar = e.target.checked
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
                />
              </label>
              {borrador.incluirEnGastos && categoriasGasto.length > 0 ? (
                <Campo id="pago-categoria-gasto" etiqueta="Categoría del gasto">
                  <select
                    className={claseCampoTexto}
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
                  >
                    {categoriasGasto.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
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
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('hogar:compras-actualizadas'))
      }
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
      etiquetaVolver="Volver a Obligaciones del mes"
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
          <h2 className="m-0 min-w-0 text-[15px] font-medium leading-snug break-words text-hogar-tinta">
            {item ? item.nombre : 'Obligación del hogar'}
          </h2>
          <AyudaInfo
            etiqueta="Información sobre pago recurrente"
            texto={`Al pagarla se registra también un gasto en ${item?.categoriaNombre ?? 'su categoría'}.`}
          />
        </div>
        <span className="text-[12px] leading-snug text-hogar-tinta-suave">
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
            <select
              className={claseCampoTexto}
              value={medioId ?? ''}
              onChange={(e) => setMedioId(e.target.value || null)}
            >
              {medios.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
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
      <ShellApp titulo="Registrar pago" volverA="/obligaciones" etiquetaVolver="Volver a Obligaciones del mes">
        <Aviso variante="ambar" icono={<Alerta />} role="alert"><p>Elige una obligación para registrar su pago.</p></Aviso>
        <BotonEnlace to="/obligaciones" anchoCompleto data-sin-scroll>Volver a Obligaciones</BotonEnlace>
      </ShellApp>
    )
  }
  if (tipo === 'obligacion') return <PagoObligacionRecurrente obligacionId={id} />
  if (tipo === 'pasivo') return <PagoCuota pasivoId={id} />
  return <PagoCuota cuotaId={id} />
}
