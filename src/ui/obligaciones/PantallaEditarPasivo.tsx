import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { EdicionPasivo, ErrorFormulario, ItemPasivoSaldo } from '../../app/obligaciones'
import { comparar, esCero, type CentavosUsd } from '../../domain/dolares'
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
  LineaTipoAmbito,
  type ModalidadTasa,
} from './CamposPasivo'
import { parsearPorcentajeEs } from './PiezasObligaciones'
import { Alerta } from '../Iconos'
import { Aviso, Boton, EsqueletoTarjeta } from '../sistema'

type TipoPasivo = 'tarjeta' | 'credito' | 'deuda'

const TITULOS: Record<TipoPasivo, string> = {
  tarjeta: 'Editar tarjeta',
  credito: 'Editar crédito',
  deuda: 'Editar deuda',
}

function textoPorcentaje(valor: number): string {
  return String(valor).replace('.', ',')
}

type Inicial = {
  nombre: string
  titularMiembroId: string | null
  modalidad: ModalidadTasa
  valorTasa: string
  diaCorte: string
  diaPago: string
  ultimos4: string
  cupo: number
  pagoLibre: boolean
  dolares: boolean
  entidad: string
  referencia: string
  acreedor: string
}

function inicialDe(editable: EdicionPasivo): Inicial {
  return {
    nombre: editable.nombre,
    titularMiembroId: editable.titularMiembroId,
    modalidad: editable.tasa?.tipo ?? 'ninguna',
    valorTasa: editable.tasa ? textoPorcentaje(editable.tasa.porcentaje) : '',
    diaCorte: String(editable.tarjeta?.diaCorte ?? 1),
    diaPago: String(editable.tarjeta?.diaPago ?? 1),
    ultimos4: editable.tarjeta?.ultimos4 ?? '',
    cupo: editable.tarjeta?.cupo ?? 0,
    pagoLibre: editable.pagoLibre,
    dolares: editable.tarjeta?.dolares === true,
    entidad: editable.credito?.entidad ?? '',
    referencia: editable.credito?.referencia ?? '',
    acreedor: editable.deuda?.acreedor ?? '',
  }
}

export function PantallaEditarPasivo() {
  const { pasivoId } = useParams<{ pasivoId: string }>()
  const { agenda, cargando } = useObligaciones()
  const pasivo = pasivoId ? (agenda?.pasivos?.find((p) => p.pasivoId === pasivoId) ?? null) : null

  if (!pasivoId) {
    return <NoEncontrada />
  }
  if (!agenda) {
    return cargando ? <EsqueletoEdicion /> : <NoEncontrada />
  }
  if (!pasivo || !pasivo.editable || pasivo.seq === null || pasivo.seq === undefined) {
    return <NoEncontrada />
  }

  return (
    <FormularioEditarPasivo
      key={`${pasivoId}:${pasivo.seq}`}
      pasivoId={pasivoId}
      pasivo={pasivo}
      baseSeq={pasivo.seq}
      editable={pasivo.editable}
    />
  )
}

function EsqueletoEdicion() {
  return (
    <ShellApp titulo="Editar obligación" volverA="/obligaciones" etiquetaVolver="Volver a Obligaciones">
      <EsqueletoTarjeta />
    </ShellApp>
  )
}

function NoEncontrada() {
  return (
    <ShellApp titulo="Editar obligación" volverA="/obligaciones" etiquetaVolver="Volver a Obligaciones">
      <Aviso variante="peligro" icono={<Alerta />} role="alert">
        <p>No encontramos esta obligación. Puede que la hayan eliminado.</p>
      </Aviso>
    </ShellApp>
  )
}

function FormularioEditarPasivo({
  pasivoId,
  pasivo,
  baseSeq,
  editable,
}: {
  pasivoId: string
  pasivo: ItemPasivoSaldo
  baseSeq: number
  editable: EdicionPasivo
}) {
  const navigate = useNavigate()
  const { hogar, controlador, periodo, recargar, mostrarToast } = useObligaciones()
  const miembrosActivos = useMemo(() => hogar.miembros.filter((m) => m.activo), [hogar.miembros])

  const tipo: TipoPasivo = pasivo.tipo
  const ambito = pasivo.ambito
  // The initial values are derived once from the row the form opened with, so
  // the first commit already shows the fields and never a not-found frame.
  const [inicial, setInicial] = useState<Inicial>(() => inicialDe(editable))
  const [seqBase, setSeqBase] = useState(baseSeq)
  /** La tarjeta ya se guardó en este formulario (para el aviso del saldo). */
  const tarjetaGuardadaRef = useRef(false)
  const [nombre, setNombre] = useState(inicial.nombre)
  const [titularMiembroId, setTitularMiembroId] = useState<string | null>(inicial.titularMiembroId)
  const [modalidad, setModalidad] = useState<ModalidadTasa>(inicial.modalidad)
  const [valorTasa, setValorTasa] = useState(inicial.valorTasa)
  const [diaCorte, setDiaCorte] = useState(inicial.diaCorte)
  const [diaPago, setDiaPago] = useState(inicial.diaPago)
  const [ultimos4, setUltimos4] = useState(inicial.ultimos4)
  const [cupo, setCupo] = useState(inicial.cupo)
  const [pagoLibre, setPagoLibre] = useState(inicial.pagoLibre)
  const [dolares, setDolares] = useState(inicial.dolares)
  const [saldoPesosInicial, setSaldoPesosInicial] = useState(pasivo.saldoPendiente)
  const [saldoPesos, setSaldoPesos] = useState(pasivo.saldoPendiente)
  const [saldoDolaresInicial, setSaldoDolaresInicial] = useState<CentavosUsd | null>(
    inicial.dolares ? (pasivo.dolares?.saldoCentavos ?? null) : null,
  )
  const [deudaDolares, setDeudaDolares] = useState<CentavosUsd | null>(
    inicial.dolares ? (pasivo.dolares?.saldoCentavos ?? null) : null,
  )
  const [fechaSaldo, setFechaSaldo] = useState(() => hoyCivil(new Date()))
  const hoy = hoyCivil(new Date())
  const pesosGuardadosRef = useRef(false)
  const [entidad, setEntidad] = useState(inicial.entidad)
  const [referencia, setReferencia] = useState(inicial.referencia)
  const [acreedor, setAcreedor] = useState(inicial.acreedor)
  const [guardando, setGuardando] = useState(false)
  const [errorGuardado, setErrorGuardado] = useState<ErrorFormulario | null>(null)

  const porcentaje = modalidad === 'ninguna' ? null : parsearPorcentajeEs(valorTasa)
  const esTarjetaLibre = tipo === 'tarjeta' && pagoLibre
  const equivalencia = useMemo(() => {
    if (modalidad === 'ninguna' || porcentaje === null) return null
    try {
      return controlador.equivalenciaTasa({ tipo: modalidad, porcentaje })
    } catch {
      return null
    }
  }, [controlador, modalidad, porcentaje])

  const permiteTitularHogar = tipo === 'deuda' && ambito === 'hogar'
  const opcionesTitular = [
    ...miembrosActivos.map((miembro) => ({ valor: miembro.id, etiqueta: miembro.nombre })),
    ...(permiteTitularHogar ? [{ valor: 'hogar', etiqueta: 'Hogar' }] : []),
  ]

  const cambios = useMemo(() => {
    const salida: Record<string, unknown> = {}
    if (nombre.trim() !== inicial.nombre) salida.nombre = nombre.trim()
    if (titularMiembroId !== inicial.titularMiembroId) salida.titularMiembroId = titularMiembroId
    if (modalidad !== inicial.modalidad || valorTasa !== inicial.valorTasa) {
      salida.tasa =
        modalidad === 'ninguna' || porcentaje === null ? null : { tipo: modalidad, porcentaje }
    }
    if (tipo === 'tarjeta') {
      const tarjeta: Record<string, unknown> = {}
      if (diaCorte !== inicial.diaCorte) tarjeta.diaCorte = Number.parseInt(diaCorte, 10)
      if (diaPago !== inicial.diaPago) tarjeta.diaPago = Number.parseInt(diaPago, 10)
      if (ultimos4 !== inicial.ultimos4) tarjeta.ultimos4 = ultimos4.trim() || null
      if (cupo !== inicial.cupo) tarjeta.cupo = cupo > 0 ? cupo : null
      if (pagoLibre !== inicial.pagoLibre) tarjeta.pagoLibre = pagoLibre
      if (dolares !== inicial.dolares) tarjeta.dolares = dolares
      if (Object.keys(tarjeta).length > 0) salida.tarjeta = tarjeta
    }
    if (tipo === 'credito') {
      const credito: Record<string, unknown> = {}
      if (entidad.trim() !== inicial.entidad) credito.entidad = entidad.trim()
      if (referencia !== inicial.referencia) credito.referencia = referencia.trim() || null
      if (Object.keys(credito).length > 0) salida.credito = credito
    }
    if (tipo === 'deuda' && acreedor.trim() !== inicial.acreedor) {
      salida.deuda = { acreedor: acreedor.trim() }
    }
    return salida
  }, [
    inicial, nombre, titularMiembroId, modalidad, valorTasa, porcentaje, tipo,
    diaCorte, diaPago, ultimos4, cupo, pagoLibre, dolares, entidad, referencia, acreedor,
  ])

  const saldoPesosCambio = saldoPesos > 0 && saldoPesos !== saldoPesosInicial
  const saldoDolaresCambio =
    dolares &&
    deudaDolares !== null &&
    (saldoDolaresInicial === null || comparar(deudaDolares, saldoDolaresInicial) !== 0)
  const hayCambios =
    Object.keys(cambios).length > 0 || saldoPesosCambio || saldoDolaresCambio

  function enfocar(campo: string) {
    document.getElementById(campo)?.focus()
  }

  async function seqFrescoDeLaTarjeta(): Promise<number | null> {
    const enCache = controlador.vistaEnCache?.(periodo)?.agenda.pasivos?.find(
      (candidato) => candidato.pasivoId === pasivoId,
    )?.seq
    if (enCache !== null && enCache !== undefined) return enCache
    const agenda = await controlador.cargarMes(periodo)
    return agenda.pasivos?.find((candidato) => candidato.pasivoId === pasivoId)?.seq ?? null
  }

  /** Rebase tras un `editarPasivo` exitoso: lo guardado pasa a ser el punto de comparación. */
  async function rebasarFormulario() {
    const nombreGuardado = nombre.trim()
    const ultimos4Guardado = ultimos4.trim()
    const entidadGuardada = entidad.trim()
    const referenciaGuardada = referencia.trim()
    const acreedorGuardado = acreedor.trim()
    setNombre(nombreGuardado)
    setUltimos4(ultimos4Guardado)
    setEntidad(entidadGuardada)
    setReferencia(referenciaGuardada)
    setAcreedor(acreedorGuardado)
    setInicial({
      nombre: nombreGuardado,
      titularMiembroId,
      modalidad,
      valorTasa,
      diaCorte,
      diaPago,
      ultimos4: ultimos4Guardado,
      cupo,
      pagoLibre,
      dolares,
      entidad: entidadGuardada,
      referencia: referenciaGuardada,
      acreedor: acreedorGuardado,
    })
    const seq = await seqFrescoDeLaTarjeta()
    if (seq !== null) setSeqBase(seq)
  }

  function enfocarDolares() {
    window.setTimeout(() => document.getElementById('tarjeta-dolares')?.focus(), 0)
  }

  function cambiarPagoLibre(siguiente: boolean) {
    setPagoLibre(siguiente)
    if (!siguiente && dolares) {
      setErrorGuardado({ campo: 'dolares', mensaje: 'Apaga primero la deuda en dólares.' })
      enfocarDolares()
    } else {
      setErrorGuardado((actual) => (actual?.campo === 'dolares' ? null : actual))
    }
  }

  async function manejarGuardar() {
    if (guardando || !hayCambios) return
    if (tipo === 'tarjeta' && dolares && !pagoLibre) {
      setErrorGuardado({ campo: 'dolares', mensaje: 'Apaga primero la deuda en dólares.' })
      enfocarDolares()
      return
    }
    if (
      tipo === 'tarjeta' &&
      pagoLibre &&
      !dolares &&
      inicial.dolares &&
      saldoDolaresInicial !== null &&
      !esCero(saldoDolaresInicial)
    ) {
      setErrorGuardado({ campo: 'general', mensaje: 'Lleva la deuda en dólares a cero para apagarla.' })
      return
    }
    if (!nombre.trim()) {
      setErrorGuardado({ campo: 'nombre', mensaje: 'Ingresa un nombre o alias.' })
      enfocar('nombre-tarjeta')
      return
    }
    if (tipo === 'tarjeta' && ultimos4 !== '' && !/^\d{4}$/.test(ultimos4)) {
      setErrorGuardado({ campo: 'ultimos4', mensaje: 'Los últimos 4 son cuatro dígitos' })
      enfocar('ultimos-4')
      return
    }
    if (modalidad !== 'ninguna' && porcentaje === null) {
      setErrorGuardado({ campo: 'tasa', mensaje: 'Ingresa una tasa válida (ej. 28,32) o elige Sin tasa.' })
      enfocar('valor-tasa')
      return
    }
    if (!controlador.editarPasivo) {
      setErrorGuardado({ campo: 'general', mensaje: 'La edición no está disponible en este dispositivo.' })
      return
    }
    if (saldoDolaresCambio && !controlador.actualizarSaldoDolares) {
      setErrorGuardado({ campo: 'general', mensaje: 'La actualización del saldo en dólares no está disponible en este dispositivo.' })
      return
    }
    if (saldoPesosCambio && !controlador.actualizarSaldo) {
      setErrorGuardado({ campo: 'general', mensaje: 'La actualización del saldo en pesos no está disponible en este dispositivo.' })
      return
    }
    if ((saldoPesosCambio || saldoDolaresCambio) && (!fechaSaldo || fechaSaldo > hoy)) {
      setErrorGuardado({ campo: 'general', mensaje: 'La fecha del ajuste no puede ser futura.' })
      enfocar('fecha-saldo-inicial')
      return
    }
    if (tipo === 'tarjeta') {
      const corte = Number.parseInt(diaCorte, 10)
      const pago = Number.parseInt(diaPago, 10)
      if (!Number.isFinite(corte) || corte < 1 || corte > 31 || !Number.isFinite(pago) || pago < 1 || pago > 31) {
        setErrorGuardado({ campo: 'tarjeta', mensaje: 'El día de corte y el día de pago van entre 1 y 31.' })
        return
      }
    }
    setGuardando(true)
    setErrorGuardado(null)
    const mensajeDe = (causa: unknown, porDefecto: string) =>
      causa instanceof Error && causa.message ? causa.message : porDefecto
    try {
      if (Object.keys(cambios).length > 0) {
        await controlador.editarPasivo({ pasivoId, baseSeq: seqBase, ...(cambios as object) })
        tarjetaGuardadaRef.current = true
        await rebasarFormulario()
      }
      if (saldoPesosCambio && controlador.actualizarSaldo) {
        try {
          await controlador.actualizarSaldo({
            pasivoId,
            saldoNuevo: saldoPesos,
            fecha: fechaSaldo,
          })
          pesosGuardadosRef.current = true
          setSaldoPesosInicial(saldoPesos)
        } catch (causa) {
          const encabezado = tarjetaGuardadaRef.current
            ? 'Guardamos la tarjeta, pero no el saldo en pesos.'
            : 'No pudimos guardar el saldo en pesos.'
          setErrorGuardado({
            campo: 'general',
            mensaje: mensajeDe(causa, encabezado) === encabezado
              ? encabezado
              : `${encabezado} ${mensajeDe(causa, encabezado)}`,
          })
          enfocar('saldo-inicial-cop')
          return
        }
      }
      if (saldoDolaresCambio && deudaDolares !== null && controlador.actualizarSaldoDolares) {
        try {
          await controlador.actualizarSaldoDolares({
            pasivoId,
            saldoNuevo: deudaDolares,
            fecha: fechaSaldo,
          })
          setSaldoDolaresInicial(deudaDolares)
        } catch (causa) {
          const guardados: string[] = []
          if (tarjetaGuardadaRef.current) guardados.push('la tarjeta')
          if (pesosGuardadosRef.current) guardados.push('el saldo en pesos')
          const encabezado = guardados.length === 0
            ? 'No pudimos guardar el saldo en dólares.'
            : `Guardamos ${guardados.join(' y ')}, pero no el saldo en dólares.`
          const detalle = causa instanceof Error ? causa.message.trim() : ''
          setErrorGuardado({
            campo: 'general',
            mensaje: detalle && detalle !== encabezado ? `${encabezado} ${detalle}` : encabezado,
          })
          enfocar('deuda-dolares')
          return
        }
      }
      mostrarToast('Obligación actualizada')
      notificarCatalogoActualizado()
      recargar()
      navigate('/obligaciones')
    } catch (causa) {
      setErrorGuardado({
        campo: 'general',
        mensaje: mensajeDe(causa, 'No pudimos guardar los cambios.'),
      })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <ShellApp
      titulo={TITULOS[tipo]}
      volverA="/obligaciones"
      etiquetaVolver="Volver a Obligaciones"
      etiquetaBarraAccion="Guardar cambios de la obligación"
      barraAccion={
        <Boton
          anchoCompleto
          cargando={guardando}
          disabled={!hayCambios}
          onClick={() => void manejarGuardar()}
          data-sin-scroll
        >
          Guardar cambios
        </Boton>
      }
    >
      <LineaTipoAmbito tipo={tipo} ambito={ambito} />

      {errorGuardado?.campo === 'general' ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorGuardado.mensaje}</p>
        </Aviso>
      ) : null}

      <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); void manejarGuardar() }} noValidate>
        <CampoNombrePasivo
          tipo={tipo}
          nombre={nombre}
          onNombre={(siguiente) => { setErrorGuardado(null); setNombre(siguiente) }}
          error={errorGuardado?.campo === 'nombre' ? errorGuardado.mensaje : undefined}
        />

        {ambito === 'personal' ? null : (
          <CampoTitular
            titularMiembroId={titularMiembroId}
            onTitular={setTitularMiembroId}
            opciones={opcionesTitular}
          />
        )}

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
              setErrorGuardado((actual) => (actual?.campo === 'dolares' ? null : actual))
              setDolares(siguiente)
              setDeudaDolares(siguiente ? saldoDolaresInicial : null)
            }}
            errorDolares={errorGuardado?.campo === 'dolares' ? errorGuardado.mensaje : undefined}
            errorUltimos4={errorGuardado?.campo === 'ultimos4' ? errorGuardado.mensaje : undefined}
          />
        ) : tipo === 'credito' ? (
          <CamposCredito
            entidad={entidad}
            onEntidad={(siguiente) => { setErrorGuardado(null); setEntidad(siguiente) }}
            referencia={referencia}
            onReferencia={setReferencia}
            error={errorGuardado?.campo === 'entidad' || errorGuardado?.campo === 'credito' ? errorGuardado.mensaje : undefined}
          />
        ) : (
          <CampoDeuda
            acreedor={acreedor}
            onAcreedor={(siguiente) => { setErrorGuardado(null); setAcreedor(siguiente) }}
            error={errorGuardado?.campo === 'acreedor' || errorGuardado?.campo === 'deuda' ? errorGuardado.mensaje : undefined}
          />
        )}

        <CamposTasa
          modalidad={modalidad}
          onModalidad={(siguiente) => { setModalidad(siguiente); setErrorGuardado(null) }}
          valorTexto={valorTasa}
          onValor={(siguiente) => { setErrorGuardado(null); setValorTasa(siguiente) }}
          equivalencia={
            equivalencia
              ? `${formatearPorcentajeEs(equivalencia.ea, 2)} E.A. ⇄ ${formatearPorcentajeEs(equivalencia.mv, 4)} M.V.`
              : null
          }
          tasaEsSoloDato={esTarjetaLibre}
          error={errorGuardado?.campo === 'tasa' ? errorGuardado.mensaje : undefined}
        />

        {tipo === 'tarjeta' && pagoLibre ? (
          <CamposSaldoNuevo
            esTarjetaLibre
            capital={saldoPesos}
            onCapital={(siguiente) => {
              setErrorGuardado(null)
              setSaldoPesos(siguiente)
            }}
            dolares={dolares}
            deudaDolares={deudaDolares}
            onDeudaDolares={(siguiente) => {
              setErrorGuardado(null)
              setDeudaDolares(siguiente)
            }}
            permiteDesembolso={false}
            origen="saldo_inicial"
            onOrigen={() => {}}
            fecha={fechaSaldo}
            onFecha={(siguiente) => {
              setErrorGuardado(null)
              setFechaSaldo(siguiente)
            }}
            fechaMaxima={hoy}
            sistema="sin_calendario"
            onSistema={() => {}}
            nCuotas=""
            onNCuotas={() => {}}
            fechaPrimeraCuota=""
            onFechaPrimeraCuota={() => {}}
          />
        ) : null}

        {errorGuardado?.campo === 'tarjeta' ? (
          <p role="alert" className="m-0 text-sm font-medium text-hogar-peligro">
            {errorGuardado.mensaje}
          </p>
        ) : null}
      </form>
    </ShellApp>
  )
}
