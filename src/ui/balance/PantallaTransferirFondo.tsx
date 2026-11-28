import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { MedioAporteOpcion } from '../../app/balance'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso } from '../sistema'
import { ShellApp } from '../ShellApp'
import { parsearDigitosCop } from '../compraRapida/formatoCop'
import { EVENTO_CATALOGO_ACTUALIZADO } from '../eventosDatos'
import { nombreMesPeriodoEs } from '../periodos'
import {
  Boton,
  BotonEnlace,
  Campo,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLinea,
  FilasDato,
  Insignia,
  Monto,
  Selector,
} from '../sistema'
import { useBalance } from './ContextoBalance'
import { Alerta, Check } from '../Iconos'

export function PantallaTransferirFondo() {
  const navigate = useNavigate()
  const { controlador, periodo, notificar, recargar } = useBalance()

  const [origenes, setOrigenes] = useState<MedioAporteOpcion[]>([])
  const [destinos, setDestinos] = useState<MedioAporteOpcion[]>([])
  const [medioOrigenId, setMedioOrigenId] = useState('')
  const [medioDestinoId, setMedioDestinoId] = useState('')
  const [montoTexto, setMontoTexto] = useState('')
  const [fecha, setFecha] = useState(() => hoyCivil(new Date()))
  const [nota, setNota] = useState('')
  const [cargando, setCargando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [revisionMedios, setRevisionMedios] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const refrescar = () => setRevisionMedios((n) => n + 1)
    window.addEventListener(EVENTO_CATALOGO_ACTUALIZADO, refrescar)
    return () => window.removeEventListener(EVENTO_CATALOGO_ACTUALIZADO, refrescar)
  }, [])

  useEffect(() => {
    let vigente = true
    void controlador.mediosParaAporte().then(
      (res) => {
        if (!vigente) return
        setOrigenes(res.origenes)
        setDestinos(res.destinos)
        setMedioOrigenId((actual) =>
          actual && res.origenes.some((m) => m.id === actual) ? actual : (res.origenes[0]?.id ?? ''),
        )
        setMedioDestinoId((actual) =>
          actual && res.destinos.some((m) => m.id === actual) ? actual : (res.destinos[0]?.id ?? ''),
        )
        setCargando(false)
      },
      (causa: unknown) => {
        if (!vigente) return
        setError(causa instanceof Error ? causa.message : 'No pudimos cargar los medios de pago.')
        setCargando(false)
      },
    )
    return () => {
      vigente = false
    }
  }, [controlador, revisionMedios])

  const monto = parsearDigitosCop(montoTexto)
  const origenSel = origenes.find((m) => m.id === medioOrigenId) ?? null
  const destinoSel = destinos.find((m) => m.id === medioDestinoId) ?? null
  const mes = nombreMesPeriodoEs(fecha.slice(0, 7) || periodo)

  async function guardar(e?: FormEvent) {
    e?.preventDefault()
    setError('')
    setEnviando(true)
    try {
      const r = await controlador.registrarAporte({
        medioOrigenId: medioOrigenId || null,
        medioDestinoId: medioDestinoId || null,
        monto,
        fecha,
        nota,
      })
      notificar(r.resumen)
      recargar()
      navigate('/balance')
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No pudimos registrar la transferencia.')
    } finally {
      setEnviando(false)
    }
  }

  const faltanMedios = !cargando && (origenes.length === 0 || destinos.length === 0)

  return (
    <ShellApp
      titulo="Transferir al fondo común"
      subtitulo="Aporte de un miembro al medio del hogar"
      volverA="/balance"
      etiquetaVolver="Volver a Balance"
      accionDerecha={<Insignia variante="primario">Aporte</Insignia>}
      etiquetaBarraAccion="Registrar transferencia al fondo común"
      barraAccion={
        <Boton
          cargando={enviando}
          disabled={cargando || faltanMedios}
          anchoCompleto
          data-sin-scroll
          onClick={() => void guardar()}
        >
          {monto > 0 ? `Registrar transferencia (${formatearPesos(monto)})` : 'Registrar transferencia'}
        </Boton>
      }
    >
      <Aviso variante="primario" icono={<Check />}>
        <p>Suma al aporte de {origenSel?.duenoNombre ?? 'quien envía'} y no cuenta como consumo.</p>
      </Aviso>

      {faltanMedios ? (
        <Aviso variante="ambar" icono={<Alerta />} role="alert">
          <p>Necesitas un medio de un miembro y un medio del hogar para transferir.</p>
        </Aviso>
      ) : null}

      {error ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{error}</p>
        </Aviso>
      ) : null}

      <form className="flex flex-col gap-3.5" onSubmit={(e) => void guardar(e)} noValidate>
        <Campo
          id="medio-origen"
          etiqueta="Medio de origen"
          ayuda="El aportante es el dueño del medio de origen."
        >
          <Selector
            value={medioOrigenId}
            disabled={cargando || enviando || origenes.length === 0}
            onChange={(e) => setMedioOrigenId(e.target.value)}
            opciones={origenes.map((m) => ({ valor: m.id, etiqueta: m.nombre }))}
          />
        </Campo>

        <Campo
          id="medio-destino"
          etiqueta="Medio de destino"
          ayuda="Solo medios del hogar. Entre miembros no crea deuda."
        >
          <Selector
            value={medioDestinoId}
            disabled={cargando || enviando || destinos.length === 0}
            onChange={(e) => setMedioDestinoId(e.target.value)}
            opciones={destinos.map((m) => ({ valor: m.id, etiqueta: m.nombre }))}
          />
        </Campo>

        <Campo id="monto-aporte" etiqueta="Monto a transferir" ayuda="COP enteros.">
          <Entrada
            type="text"
            inputMode="numeric"
            placeholder="$0"
            className="tabular-nums text-xl font-semibold"
            value={montoTexto}
            disabled={enviando}
            onChange={(e) => {
              const n = parsearDigitosCop(e.target.value)
              setMontoTexto(n > 0 ? formatearPesos(n) : '')
            }}
          />
        </Campo>

        <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
          <Campo id="fecha-aporte" etiqueta="Fecha">
            <Entrada
              type="date"
              value={fecha}
              disabled={enviando}
              onChange={(e) => setFecha(e.target.value)}
            />
          </Campo>
          <Campo id="nota-aporte" etiqueta="Nota (opcional)">
            <Entrada
              type="text"
              placeholder="Ej. Quincena nov"
              value={nota}
              disabled={enviando}
              onChange={(e) => setNota(e.target.value)}
            />
          </Campo>
        </div>

        <section aria-labelledby="resumen-transferencia" className="flex flex-col gap-2">
          <EncabezadoSeccion
            id="resumen-transferencia"
            titulo="Resumen de la transferencia"
            valor={monto > 0 ? <Monto valor={monto} tamano="md" /> : undefined}
          />
          <FilasDato
            filas={[
              {
                etiqueta: 'Aportante',
                valor: origenSel?.duenoNombre ?? 'Sin medio de origen',
              },
              {
                etiqueta: 'Destino',
                valor: destinoSel?.nombre ?? 'Sin medio de destino',
              },
              {
                etiqueta: `Suma al aporte de ${mes}`,
                valor: formatearPesos(monto),
                total: true,
              },
            ]}
          />
          {cargando ? <EsqueletoLinea className="w-2/3" /> : null}
        </section>

        <BotonEnlace to="/balance" variante="secundario" anchoCompleto>
          Cancelar
        </BotonEnlace>
      </form>
    </ShellApp>
  )
}
