import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Ambito, BorradorPasivo, ErrorFormulario } from '../../app/obligaciones'
import { CERO_USD, type CentavosUsd } from '../../domain/dolares'
import { hoyCivil } from '../../domain/fechas'
import { ShellApp } from '../ShellApp'
import { formatearPorcentajeEs } from '../compraRapida/formatoCop'
import { notificarCatalogoActualizado } from '../eventosDatos'
import { useObligaciones } from './ContextoObligaciones'
import {
  CamposCredito,
  CamposSaldoNuevo,
  CamposTarjeta,
  CamposTasa,
  CampoDeuda,
  CampoNombrePasivo,
  CampoTitular,
  CamposTipoAmbito,
  type ModalidadTasa,
  type SistemaPlan,
} from './CamposPasivo'
import { parsearPorcentajeEs } from './PiezasObligaciones'
import { Alerta } from '../Iconos'
import { Boton } from '../sistema'

type TipoPasivo = BorradorPasivo['tipo']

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
  const [pagoLibre, setPagoLibre] = useState(true)
  const [dolares, setDolares] = useState(false)
  const [deudaDolares, setDeudaDolares] = useState<CentavosUsd | null>(null)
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
  const esTarjetaLibre = tipo === 'tarjeta' && pagoLibre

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
      tarjeta: tipo === 'tarjeta' ? { diaCorte: Number.isFinite(corteNum) ? corteNum : 0, diaPago: Number.isFinite(pagoNum) ? pagoNum : 0, ultimos4: ultimos4.trim() || null, cupo: cupo > 0 ? cupo : null, pagoLibre, ...(pagoLibre && dolares ? { dolares: { centavos: deudaDolares ?? CERO_USD, fecha: fechaPlan } } : {}) } : null,
      credito: tipo === 'credito' ? { entidad: entidad.trim(), referencia: referencia.trim() || null } : null,
      deuda: tipo === 'deuda' ? { acreedor: acreedor.trim() } : null,
      plan: capitalPlan > 0 ? {
        origen: permiteDesembolso ? origenPlan : 'saldo_inicial',
        capital: capitalPlan,
        fechaInicio: fechaPlan,
        calendario: !esTarjetaLibre && sistemaPlan === 'capital_fijo' && Number.isFinite(nCuotas) && nCuotas > 0 && fechaPrimeraCuota ? { nCuotas, fechaPrimeraCuota } : null,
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

  function enfocarDolares() {
    window.setTimeout(() => document.getElementById('tarjeta-dolares')?.focus(), 0)
  }

  function cambiarPagoLibre(siguiente: boolean) {
    setPagoLibre(siguiente)
    if (!siguiente && dolares) {
      setErrorForm({ campo: 'dolares', mensaje: 'Apaga primero la deuda en dólares.' })
      enfocarDolares()
    } else {
      setErrorForm((actual) => (actual?.campo === 'dolares' ? null : actual))
    }
  }

  async function manejarGuardar() {
    if (guardando) return
    if (tipo === 'tarjeta' && dolares && !pagoLibre) {
      setErrorForm({ campo: 'dolares', mensaje: 'Apaga primero la deuda en dólares.' })
      enfocarDolares()
      return
    }
    if (modalidadTasa !== 'ninguna' && porcentajeParseado === null) {
      const error = { campo: 'tasa', mensaje: 'Ingresa una tasa válida (ej. 28,32) o elige Sin tasa.' }
      setErrorForm(error)
      enfocarCampo('tasa')
      return
    }
    if (capitalPlan > 0 && sistemaPlan === 'capital_fijo' && !esTarjetaLibre) {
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
        <CamposTipoAmbito tipo={tipo} onTipo={cambiarTipo} ambito={ambito} onAmbito={cambiarAmbito} />

        <CampoNombrePasivo
          tipo={tipo}
          nombre={nombre}
          onNombre={(siguiente) => { setErrorForm(null); setNombre(siguiente) }}
          error={errorForm?.campo === 'nombre' ? errorForm.mensaje : undefined}
        />

        <CampoTitular
          titularMiembroId={titularMiembroId}
          onTitular={setTitularMiembroId}
          opciones={opcionesTitular}
        />

        {tipo === 'tarjeta' ? (
          <CamposTarjeta
            diaCorte={diaCorte}
            onDiaCorte={setDiaCorte}
            diaPago={diaPago}
            onDiaPago={setDiaPago}
            ultimos4={ultimos4}
            onUltimos4={setUltimos4}
            cupo={cupo}
            onCupo={setCupo}
            pagoLibre={pagoLibre}
            onPagoLibre={cambiarPagoLibre}
            dolares={dolares}
            onDolares={(siguiente) => {
              setErrorForm((actual) => (actual?.campo === 'dolares' ? null : actual))
              setDolares(siguiente)
            }}
            errorDolares={errorForm?.campo === 'dolares' ? errorForm.mensaje : undefined}
          />
        ) : tipo === 'credito' ? (
          <CamposCredito
            entidad={entidad}
            onEntidad={(siguiente) => { setErrorForm(null); setEntidad(siguiente) }}
            referencia={referencia}
            onReferencia={setReferencia}
            error={errorForm?.campo === 'entidad' || errorForm?.campo === 'credito' ? errorForm.mensaje : undefined}
          />
        ) : (
          <CampoDeuda
            acreedor={acreedor}
            onAcreedor={(siguiente) => { setErrorForm(null); setAcreedor(siguiente) }}
            error={errorForm?.campo === 'acreedor' || errorForm?.campo === 'deuda' ? errorForm.mensaje : undefined}
          />
        )}

        <CamposTasa
          modalidad={modalidadTasa}
          onModalidad={(siguiente) => { setModalidadTasa(siguiente); setErrorForm(null) }}
          valorTexto={valorTasaTexto}
          onValor={(siguiente) => { setErrorForm(null); setValorTasaTexto(siguiente) }}
          equivalencia={
            equivalencia
              ? `${formatearPorcentajeEs(equivalencia.ea, 2)} E.A. ⇄ ${formatearPorcentajeEs(equivalencia.mv, 4)} M.V.`
              : null
          }
          tasaEsSoloDato={esTarjetaLibre}
          error={errorForm?.campo === 'tasa' ? errorForm.mensaje : undefined}
        />

        <CamposSaldoNuevo
          esTarjetaLibre={esTarjetaLibre}
          capital={capitalPlan}
          onCapital={setCapitalPlan}
          dolares={dolares}
          deudaDolares={deudaDolares}
          onDeudaDolares={setDeudaDolares}
          permiteDesembolso={permiteDesembolso}
          origen={origenPlan}
          onOrigen={setOrigenPlan}
          fecha={fechaPlan}
          onFecha={setFechaPlan}
          sistema={sistemaPlan}
          onSistema={setSistemaPlan}
          nCuotas={nCuotasPlan}
          onNCuotas={setNCuotasPlan}
          fechaPrimeraCuota={fechaPrimeraCuota}
          onFechaPrimeraCuota={setFechaPrimeraCuota}
        />

        {errorForm?.campo === 'plan' ? (
          <p role="alert" className="m-0 text-sm font-medium text-hogar-peligro">
            {errorForm.mensaje}
          </p>
        ) : null}
      </form>
    </ShellApp>
  )
}
