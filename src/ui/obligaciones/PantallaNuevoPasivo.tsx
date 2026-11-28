import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Ambito, BorradorPasivo, ErrorFormulario } from '../../app/obligaciones'
import { hoyCivil } from '../../domain/fechas'
import {
  AyudaInfo,
  CampoMontoCop,
} from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearPorcentajeEs } from '../compraRapida/formatoCop'
import { notificarCatalogoActualizado } from '../eventosDatos'
import { useObligaciones } from './ContextoObligaciones'
import { ATAJOS_ENTIDADES_FINANCIERAS, identidadMedio } from '../marcas'
import { parsearPorcentajeEs } from './PiezasObligaciones'
import { Alerta, Banco, Tarjeta as IconoTarjeta, Usuario } from '../Iconos'
import {
  Boton,
  Campo,
  ChipSeleccion,
  ControlSegmentado,
  Entrada,
  Panel,
  Selector,
} from '../sistema'

type TipoPasivo = BorradorPasivo['tipo']
type ModalidadTasa = 'ninguna' | 'EA' | 'MV'
type SistemaPlan = 'sin_calendario' | 'capital_fijo'

export function PantallaNuevoPasivo() {
  const navigate = useNavigate()
  const { hogar, controlador, recargar, mostrarToast } = useObligaciones()
  const miembrosActivos = useMemo(() => hogar.miembros.filter((m) => m.activo), [hogar.miembros])

  const [tipo, setTipo] = useState<TipoPasivo>('tarjeta')
  const [ambito, setAmbito] = useState<Ambito>('hogar')
  const [nombre, setNombre] = useState('')
  const [titularMiembroId, setTitularMiembroId] = useState<string | null>(hogar.miembroActual.id)
  const [diaCorte, setDiaCorte] = useState('15')
  const [diaPago, setDiaPago] = useState('25')
  const [ultimos4, setUltimos4] = useState('')
  const [cupo, setCupo] = useState(0)
  const [entidad, setEntidad] = useState('')
  const [referencia, setReferencia] = useState('')
  const [acreedor, setAcreedor] = useState('')
  const [modalidadTasa, setModalidadTasa] = useState<ModalidadTasa>('ninguna')
  const [valorTasaTexto, setValorTasaTexto] = useState('')
  const [origenPlan, setOrigenPlan] = useState<'saldo_inicial' | 'desembolso'>('saldo_inicial')
  const [capitalPlan, setCapitalPlan] = useState(0)
  const [fechaPlan, setFechaPlan] = useState(() => hoyCivil(new Date()))
  const [sistemaPlan, setSistemaPlan] = useState<SistemaPlan>('sin_calendario')
  const [nCuotasPlan, setNCuotasPlan] = useState('')
  const [fechaPrimeraCuota, setFechaPrimeraCuota] = useState('')
  const [errorForm, setErrorForm] = useState<ErrorFormulario | null>(null)
  const [guardando, setGuardando] = useState(false)

  const permiteTitularHogar = tipo === 'deuda' && ambito === 'hogar'
  const permiteDesembolso = tipo !== 'tarjeta'
  const porcentajeParseado = modalidadTasa === 'ninguna' ? null : parsearPorcentajeEs(valorTasaTexto)

  const equivalencia = useMemo(() => {
    if (modalidadTasa === 'ninguna' || porcentajeParseado === null) return null
    try { return controlador.equivalenciaTasa({ tipo: modalidadTasa, porcentaje: porcentajeParseado }) } catch { return null }
  }, [controlador, modalidadTasa, porcentajeParseado])

  function cambiarTipo(siguiente: TipoPasivo) {
    setTipo(siguiente)
    setErrorForm(null)
    if (siguiente !== 'deuda' && titularMiembroId === null) setTitularMiembroId(hogar.miembroActual.id)
    if (siguiente === 'tarjeta' && origenPlan === 'desembolso') setOrigenPlan('saldo_inicial')
  }

  function cambiarAmbito(siguiente: Ambito) {
    setAmbito(siguiente)
    setErrorForm(null)
    if (siguiente === 'personal' && titularMiembroId === null) setTitularMiembroId(hogar.miembroActual.id)
  }

  function construirBorrador(): BorradorPasivo {
    const nCuotas = Number.parseInt(nCuotasPlan, 10)
    const corteNum = Number.parseInt(diaCorte, 10)
    const pagoNum = Number.parseInt(diaPago, 10)
    return {
      tipo,
      nombre: nombre.trim(),
      ambito,
      titularMiembroId: permiteTitularHogar ? titularMiembroId : (titularMiembroId ?? hogar.miembroActual.id),
      tasa: modalidadTasa !== 'ninguna' && porcentajeParseado !== null ? { tipo: modalidadTasa, porcentaje: porcentajeParseado } : null,
      tarjeta: tipo === 'tarjeta' ? { diaCorte: Number.isFinite(corteNum) ? corteNum : 0, diaPago: Number.isFinite(pagoNum) ? pagoNum : 0, ultimos4: ultimos4.trim() || null, cupo: cupo > 0 ? cupo : null } : null,
      credito: tipo === 'credito' ? { entidad: entidad.trim(), referencia: referencia.trim() || null } : null,
      deuda: tipo === 'deuda' ? { acreedor: acreedor.trim() } : null,
      plan: capitalPlan > 0 ? {
        origen: permiteDesembolso ? origenPlan : 'saldo_inicial',
        capital: capitalPlan,
        fechaInicio: fechaPlan,
        calendario: sistemaPlan === 'capital_fijo' && Number.isFinite(nCuotas) && nCuotas > 0 && fechaPrimeraCuota ? { nCuotas, fechaPrimeraCuota } : null,
      } : null,
    }
  }

  function enfocarCampo(campo: string) {
    const objetivos: Record<string, string> = {
      nombre: 'nombre-tarjeta',
      entidad: 'entidad-credito',
      credito: 'entidad-credito',
      acreedor: 'acreedor-deuda',
      deuda: 'acreedor-deuda',
      tasa: 'valor-tasa',
    }
    const id = objetivos[campo]
    if (id) document.getElementById(id)?.focus()
  }

  async function manejarGuardar() {
    if (guardando) return
    if (modalidadTasa !== 'ninguna' && porcentajeParseado === null) {
      const error = { campo: 'tasa', mensaje: 'Ingresa una tasa válida (ej. 28,32) o elige Sin tasa.' }
      setErrorForm(error)
      enfocarCampo('tasa')
      return
    }
    if (capitalPlan > 0 && sistemaPlan === 'capital_fijo') {
      const n = Number.parseInt(nCuotasPlan, 10)
      if (!Number.isFinite(n) || n < 1 || !fechaPrimeraCuota) {
        setErrorForm({ campo: 'plan', mensaje: 'Completa el número de cuotas y la primera fecha, o elige Abonos libres.' })
        return
      }
    }
    const borrador = construirBorrador()
    const errorValidacion = controlador.validarPasivo(borrador)
    if (errorValidacion) {
      setErrorForm(errorValidacion)
      enfocarCampo(errorValidacion.campo)
      return
    }
    setGuardando(true)
    setErrorForm(null)
    try {
      const res = await controlador.crearPasivo(borrador)
      mostrarToast(res.resumen)
      notificarCatalogoActualizado()
      recargar()
      navigate('/obligaciones')
    } catch (causa) {
      setErrorForm({ campo: 'general', mensaje: causa instanceof Error && causa.message ? causa.message : 'No pudimos guardar la obligación.' })
    } finally {
      setGuardando(false)
    }
  }

  const placeholderNombre =
    tipo === 'tarjeta'
      ? 'Ej. Visa ••4521'
      : tipo === 'credito'
        ? 'Ej. Crédito libre inversión'
        : 'Ej. Préstamo remodelación'

  const opcionesTitular = [
    ...miembrosActivos.map((miembro) => ({ valor: miembro.id, etiqueta: miembro.nombre })),
    ...(permiteTitularHogar ? [{ valor: 'hogar', etiqueta: 'Hogar' }] : []),
  ]

  return (
    <ShellApp
      titulo="Nueva obligación"
      volverA="/obligaciones"
      etiquetaVolver="Volver a Obligaciones"
      etiquetaBarraAccion="Guardar obligación"
      barraAccion={
        <Boton anchoCompleto cargando={guardando} onClick={() => void manejarGuardar()} data-sin-scroll>
          Guardar obligación
        </Boton>
      }
    >
      {errorForm?.campo === 'general' ? (
        <p role="alert" className="m-0 flex items-start gap-2 rounded-[var(--radius-card)] border border-hogar-peligro/20 bg-hogar-peligro-suave px-3.5 py-3 text-sm leading-snug text-hogar-tinta">
          <Alerta className="mt-0.5 size-4 shrink-0 text-hogar-peligro" />
          <span className="min-w-0 break-words">{errorForm.mensaje}</span>
        </p>
      ) : null}

      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); void manejarGuardar() }} noValidate>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-hogar-tinta">Tipo de deuda</span>
            <AyudaInfo
              etiqueta="Información sobre tipo de deuda"
              texto="Deuda externa puede quedar a nombre del Hogar o de un miembro. Tarjeta y Crédito libre van a nombre de un miembro."
            />
          </div>
          <ControlSegmentado<TipoPasivo>
            etiqueta="Tipo de deuda"
            valor={tipo}
            onCambiar={cambiarTipo}
            opciones={[
              { valor: 'tarjeta', etiqueta: 'Tarjeta', icono: <IconoTarjeta /> },
              { valor: 'credito', etiqueta: 'Crédito', icono: <Banco /> },
              { valor: 'deuda', etiqueta: 'Deuda', icono: <Usuario /> },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-hogar-tinta">Ámbito</span>
            <AyudaInfo
              etiqueta="Información sobre ámbito"
              texto="Hogar lo ven y lo pagan todos los miembros. Personal solo lo ves tú."
            />
          </div>
          <ControlSegmentado<Ambito>
            etiqueta="Ámbito"
            valor={ambito}
            onCambiar={cambiarAmbito}
            opciones={[
              { valor: 'hogar', etiqueta: 'Hogar' },
              { valor: 'personal', etiqueta: 'Personal' },
            ]}
          />
        </div>

        <Campo
          id="nombre-tarjeta"
          etiqueta="Nombre o alias"
          error={errorForm?.campo === 'nombre' ? errorForm.mensaje : undefined}
        >
          <Entrada
            type="text"
            value={nombre}
            placeholder={placeholderNombre}
            onChange={(e) => { setErrorForm(null); setNombre(e.target.value) }}
          />
        </Campo>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-hogar-tinta">Titular</span>
            <AyudaInfo
              etiqueta="Información sobre titular"
              texto="Titular Hogar aplica para Deuda externa compartida. Cualquier miembro puede abonar a obligaciones del hogar."
            />
          </div>
          <ControlSegmentado<string>
            etiqueta="Titular"
            valor={titularMiembroId ?? 'hogar'}
            opciones={opcionesTitular}
            onCambiar={(valor) => setTitularMiembroId(valor === 'hogar' ? null : valor)}
          />
        </div>

        {tipo === 'tarjeta' ? (
          <>
            <div className="grid grid-cols-2 items-start gap-2.5">
              <Campo id="dia-corte" etiqueta="Día de corte">
                <Entrada type="number" min={1} max={31} value={diaCorte} onChange={(e) => setDiaCorte(e.target.value)} />
              </Campo>
              <Campo id="dia-pago" etiqueta="Día límite de pago">
                <Entrada type="number" min={1} max={31} value={diaPago} onChange={(e) => setDiaPago(e.target.value)} />
              </Campo>
            </div>
            <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
              <Campo id="ultimos-4" etiqueta="Últimos 4 (opcional)">
                <Entrada type="text" inputMode="numeric" maxLength={4} placeholder="Ej. 4521" value={ultimos4} onChange={(e) => setUltimos4(e.target.value.replace(/\D+/g, '').slice(0, 4))} />
              </Campo>
              <Campo id="cupo-cop" etiqueta="Cupo (opcional)">
                <CampoMontoCop className="font-semibold" placeholder="Ej. $6.000.000" valor={cupo} onCambiar={setCupo} />
              </Campo>
            </div>
          </>
        ) : tipo === 'credito' ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-hogar-tinta">Entidades frecuentes</span>
              <div
                className="hogar-carrusel"
                role="group"
                aria-label="Entidades financieras frecuentes"
              >
                {ATAJOS_ENTIDADES_FINANCIERAS.map((banco) => {
                  const activo = entidad.trim().toLowerCase() === banco.toLowerCase()
                  const idVisual = identidadMedio(banco, 'cuenta')
                  const { Logo } = idVisual
                  return (
                    <ChipSeleccion
                      key={banco}
                      seleccionado={activo}
                      className="shrink-0 snap-start"
                      icono={<Logo className="size-4" />}
                      onClick={() => {
                        setErrorForm(null)
                        setEntidad(activo ? '' : banco)
                      }}
                    >
                      {banco}
                    </ChipSeleccion>
                  )
                })}
              </div>
              <Campo
                id="entidad-credito"
                etiqueta="Entidad financiera"
                error={
                  errorForm?.campo === 'entidad' || errorForm?.campo === 'credito'
                    ? errorForm.mensaje
                    : undefined
                }
              >
                <Entrada type="text" placeholder="Ej. Bancolombia, Davivienda" value={entidad} onChange={(e) => { setErrorForm(null); setEntidad(e.target.value) }} />
              </Campo>
            </div>
            <Campo id="referencia-credito" etiqueta="Referencia (opcional)">
              <Entrada type="text" placeholder="Ej. Obligación 004192" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
            </Campo>
          </div>
        ) : (
          <Campo
            id="acreedor-deuda"
            etiqueta="¿A quién se le debe?"
            error={
              errorForm?.campo === 'acreedor' || errorForm?.campo === 'deuda'
                ? errorForm.mensaje
                : undefined
            }
          >
            <Entrada type="text" placeholder="Ej. Familiar, amigo o empresa" value={acreedor} onChange={(e) => { setErrorForm(null); setAcreedor(e.target.value) }} />
          </Campo>
        )}

        <Panel className="flex flex-col gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <h2 className="m-0 text-base font-semibold text-hogar-tinta">Tasa de interés (opcional)</h2>
            <AyudaInfo
              etiqueta="Información sobre tasa de interés"
              texto="En Sin tasa puedes ingresar intereses manualmente si aparecen en tu extracto."
            />
          </div>
          <ControlSegmentado<ModalidadTasa>
            etiqueta="Modalidad de tasa"
            valor={modalidadTasa}
            onCambiar={(siguiente) => {
              setModalidadTasa(siguiente)
              setErrorForm(null)
            }}
            opciones={[
              { valor: 'ninguna', etiqueta: 'Sin tasa' },
              { valor: 'EA', etiqueta: '% E.A.' },
              { valor: 'MV', etiqueta: '% M.V.' },
            ]}
          />
          {modalidadTasa !== 'ninguna' ? (
            <Campo
              id="valor-tasa"
              etiqueta={`Valor (${modalidadTasa === 'EA' ? '% E.A.' : '% M.V.'})`}
              error={errorForm?.campo === 'tasa' ? errorForm.mensaje : undefined}
            >
              <Entrada type="text" inputMode="decimal" placeholder={modalidadTasa === 'EA' ? 'Ej. 28,32' : 'Ej. 2,10'} value={valorTasaTexto} onChange={(e) => { setErrorForm(null); setValorTasaTexto(e.target.value) }} />
            </Campo>
          ) : null}
          {equivalencia ? (
            <p className="m-0 text-xs leading-snug text-hogar-tinta-suave">
              Equivale a <strong className="hogar-cop text-hogar-tinta">{formatearPorcentajeEs(equivalencia.ea, 2)} E.A. ⇄ {formatearPorcentajeEs(equivalencia.mv, 4)} M.V.</strong>
            </p>
          ) : null}
        </Panel>

        <Panel className="flex flex-col gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <h2 className="m-0 text-base font-semibold text-hogar-tinta">Saldo o monto actual</h2>
            <AyudaInfo
              etiqueta="Información sobre saldo inicial"
              texto="Si ya venías pagando esta deuda elige Deuda previa; si recibiste plata nueva elige Préstamo en efectivo."
            />
          </div>
          <Campo id="saldo-inicial-cop" etiqueta="Monto en COP (opcional)">
            <CampoMontoCop className="text-xl font-semibold" placeholder="$0" valor={capitalPlan} onCambiar={setCapitalPlan} />
          </Campo>
          <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
            <Campo id="origen-plan" etiqueta="Origen">
              <Selector
                id="origen-plan"
                value={permiteDesembolso ? origenPlan : 'saldo_inicial'}
                onChange={(e) =>
                  setOrigenPlan(e.target.value === 'desembolso' ? 'desembolso' : 'saldo_inicial')
                }
                opciones={[
                  { valor: 'saldo_inicial', etiqueta: 'Deuda previa' },
                  {
                    valor: 'desembolso',
                    etiqueta: 'Préstamo en efectivo',
                    deshabilitada: !permiteDesembolso,
                  },
                ]}
              />
            </Campo>
            <Campo id="fecha-saldo-inicial" etiqueta="Fecha">
              <Entrada type="date" value={fechaPlan} onChange={(e) => setFechaPlan(e.target.value)} />
            </Campo>
          </div>
          <Campo id="sistema-amortizacion" etiqueta="Forma de pago">
            <Selector
              id="sistema-amortizacion"
              value={sistemaPlan}
              onChange={(e) =>
                setSistemaPlan(e.target.value === 'capital_fijo' ? 'capital_fijo' : 'sin_calendario')
              }
              opciones={[
                { valor: 'sin_calendario', etiqueta: 'Abonos libres' },
                { valor: 'capital_fijo', etiqueta: 'Cuotas mensuales fijas' },
              ]}
            />
          </Campo>
          {sistemaPlan === 'capital_fijo' ? (
            <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
              <Campo id="n-cuotas-inicial" etiqueta="N.º cuotas">
                <Entrada type="number" min={1} max={360} placeholder="Ej. 24" value={nCuotasPlan} onChange={(e) => setNCuotasPlan(e.target.value)} />
              </Campo>
              <Campo id="fecha-primera-cuota" etiqueta="Primera cuota">
                <Entrada type="date" value={fechaPrimeraCuota} onChange={(e) => setFechaPrimeraCuota(e.target.value)} />
              </Campo>
            </div>
          ) : null}
          {errorForm?.campo === 'plan' ? (
            <p role="alert" className="m-0 text-sm font-medium text-hogar-peligro">
              {errorForm.mensaje}
            </p>
          ) : null}
        </Panel>
      </form>
    </ShellApp>
  )
}
