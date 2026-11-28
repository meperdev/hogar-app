import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso } from '../ComponentesBase'
import { ShellApp } from '../ShellApp'
import { parsearDigitosCop } from '../compraRapida/formatoCop'
import {
  AvatarMiembro,
  Boton,
  BotonEnlace,
  Campo,
  ChipSeleccion,
  ControlSegmentado,
  Entrada,
  Panel,
} from '../sistema'
import { useBalance } from './ContextoBalance'
import { Alerta, Info } from '../Iconos'

type TipoIngreso = 'fijo' | 'variable'

export function PantallaRegistrarIngreso() {
  const navigate = useNavigate()
  const { hogar, controlador, periodo, notificar, recargar } = useBalance()
  const miembros = hogar.miembros.filter((m) => m.activo)
  const hoy = hoyCivil(new Date())

  const [miembroId, setMiembroId] = useState(hogar.miembroActual.id)
  const [tipo, setTipo] = useState<TipoIngreso>('variable')
  const [descripcion, setDescripcion] = useState('')
  const [montoTexto, setMontoTexto] = useState('')
  const [fecha, setFecha] = useState(hoy)
  const [diaEsperado, setDiaEsperado] = useState('30')
  const [yaRecibido, setYaRecibido] = useState(false)
  const [fechaRecepcion, setFechaRecepcion] = useState(hoy)
  const [montoRecibidoTexto, setMontoRecibidoTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [errorMonto, setErrorMonto] = useState('')

  const monto = parsearDigitosCop(montoTexto)

  async function guardar(e?: FormEvent) {
    e?.preventDefault()
    if (monto <= 0) {
      setErrorMonto('Ingresa un monto mayor a $0.')
      return
    }
    setErrorMonto('')
    setError('')
    setEnviando(true)
    try {
      const borrador =
        tipo === 'variable'
          ? {
              tipo: 'variable' as const,
              miembroId,
              descripcion,
              monto,
              fecha,
            }
          : {
              tipo: 'fijo' as const,
              miembroId,
              descripcion,
              monto,
              diaEsperado: Number(diaEsperado),
              vigenteDesde: fecha,
              marcarRecibido: yaRecibido
                ? {
                    periodo: fecha.slice(0, 7) || periodo,
                    fechaRecepcion,
                    montoRecibido: parsearDigitosCop(montoRecibidoTexto) || null,
                  }
                : null,
            }
      const r = await controlador.registrarIngreso(borrador)
      notificar(r.resumen)
      recargar()
      navigate('/balance')
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No pudimos guardar el ingreso.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <ShellApp
      titulo="Registrar ingreso"
      subtitulo="Fijo (recurrente) o variable"
      volverA="/balance"
      etiquetaVolver="Volver a Balance de pareja"
      etiquetaBarraAccion="Guardar ingreso"
      barraAccion={
        <Boton cargando={enviando} anchoCompleto data-sin-scroll onClick={() => void guardar()}>
          Guardar ingreso
        </Boton>
      }
    >
      {error ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{error}</p>
        </Aviso>
      ) : null}

      <form className="flex flex-col gap-3.5" onSubmit={(e) => void guardar(e)} noValidate>
        <Panel className="flex flex-col gap-3.5">
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1 text-[13px] font-semibold text-hogar-tinta">Miembro</legend>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Miembro del hogar">
              {miembros.map((m) => {
                const elegido = miembroId === m.id
                return (
                  <ChipSeleccion
                    key={m.id}
                    seleccionado={elegido}
                    onClick={() => setMiembroId(m.id)}
                    icono={<AvatarMiembro nombre={m.nombre} tamano={24} />}
                  >
                    {m.nombre}
                  </ChipSeleccion>
                )
              })}
            </div>
            <p className="m-0 text-[12px] text-hogar-tinta-suave">
              Ambos miembros ven los ingresos declarados.
            </p>
          </fieldset>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1 text-[13px] font-semibold text-hogar-tinta">
              Tipo de ingreso
            </legend>
            <ControlSegmentado<TipoIngreso>
              etiqueta="Tipo de ingreso"
              valor={tipo}
              onCambiar={setTipo}
              opciones={[
                { valor: 'fijo', etiqueta: 'Fijo' },
                { valor: 'variable', etiqueta: 'Variable' },
              ]}
            />
            <p className="m-0 text-[12px] text-hogar-tinta-suave">
              Los fijos se marcan recibidos cada mes; los variables se registran cuando llegan.
            </p>
          </fieldset>

          <Campo id="concepto-ingreso" etiqueta="Descripción">
            <Entrada
              type="text"
              value={descripcion}
              placeholder="Ej. Salario, Comisión, Freelance"
              disabled={enviando}
              onChange={(e) => setDescripcion(e.target.value)}
            />
          </Campo>

          <Campo
            id="monto-ingreso"
            etiqueta="Monto"
            ayuda="COP enteros, sin centavos."
            error={errorMonto || undefined}
          >
            <Entrada
              type="text"
              inputMode="numeric"
              className="tabular-nums text-[20px] font-semibold"
              value={montoTexto}
              placeholder="$0"
              disabled={enviando}
              onChange={(e) => {
                const n = parsearDigitosCop(e.target.value)
                setMontoTexto(n > 0 ? formatearPesos(n) : '')
              }}
            />
          </Campo>

          <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
            <Campo
              id="fecha-ingreso"
              etiqueta={tipo === 'fijo' ? 'Vigente desde' : 'Fecha recibido'}
            >
              <Entrada
                type="date"
                value={fecha}
                disabled={enviando}
                onChange={(e) => setFecha(e.target.value)}
              />
            </Campo>
            {tipo === 'fijo' ? (
              <Campo id="dia-esperado" etiqueta="Día esperado (1–31)">
                <Entrada
                  type="number"
                  min={1}
                  max={31}
                  value={diaEsperado}
                  disabled={enviando}
                  onChange={(e) => setDiaEsperado(e.target.value)}
                />
              </Campo>
            ) : null}
          </div>
        </Panel>

        {tipo === 'fijo' ? (
          <Panel className="flex flex-col gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-hogar-tinta">
              <input
                type="checkbox"
                checked={yaRecibido}
                disabled={enviando}
                onChange={(e) => setYaRecibido(e.target.checked)}
                className="size-5 accent-hogar-primario"
              />
              <span>Ya lo recibí este mes</span>
            </label>
            {yaRecibido ? (
              <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
                <Campo id="fecha-rec-alta" etiqueta="Fecha recepción">
                  <Entrada
                    type="date"
                    value={fechaRecepcion}
                    disabled={enviando}
                    onChange={(e) => setFechaRecepcion(e.target.value)}
                  />
                </Campo>
                <Campo id="monto-rec-alta" etiqueta="Monto real (opcional)">
                  <Entrada
                    type="text"
                    inputMode="numeric"
                    placeholder="Igual al base"
                    className="tabular-nums"
                    value={montoRecibidoTexto}
                    disabled={enviando}
                    onChange={(e) => {
                      const n = parsearDigitosCop(e.target.value)
                      setMontoRecibidoTexto(n > 0 ? formatearPesos(n) : '')
                    }}
                  />
                </Campo>
              </div>
            ) : null}
          </Panel>
        ) : null}

        <Aviso variante="indigo" icono={<Info />}>
          <p>«% de su ingreso» viene apagado por defecto y no calcula aportes mínimos.</p>
        </Aviso>

        <BotonEnlace to="/balance" variante="secundario" anchoCompleto>
          Cancelar
        </BotonEnlace>
      </form>
    </ShellApp>
  )
}
