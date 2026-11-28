import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ErrorMascotas } from '../../app/controladorMascotas'
import { hoyCivil, partesFecha, ultimoDiaDelMes } from '../../domain/fechas'
import type { TipoInsumo } from '../../domain/mascotas'
import { formatearPesos } from '../../domain/pesos'
import {
  Aviso,
  AyudaInfo,
  TarjetaSeleccion,
  claseCampoTexto,
} from '../ComponentesBase'
import { ShellApp } from '../ShellApp'
import { parsearDigitosCop } from '../compraRapida/formatoCop'
import {
  Boton,
  BotonEnlace,
  Campo,
  ChipSeleccion,
  Entrada,
  EsqueletoTarjeta,
  Panel,
} from '../sistema'
import { useMascotas } from './ContextoMascotas'
import { Alerta } from '../Iconos'

const TIPOS: { valor: TipoInsumo; label: string }[] = [
  { valor: 'comida', label: 'Comida' },
  { valor: 'higiene', label: 'Higiene' },
  { valor: 'salud', label: 'Salud' },
  { valor: 'otro', label: 'Otro' },
]

export function PantallaNuevoInsumo() {
  const navigate = useNavigate()
  const { controlador, vista, cargando, recargar, mostrarToast } = useMascotas()

  const mascotas = vista?.mascotasActivas ?? []
  const categoriaPorDefecto = vista?.categoriaMascotasId ?? vista?.categorias[0]?.id ?? ''

  const [nombre, setNombre] = useState('')
  const [mascotaIds, setMascotaIds] = useState<string[]>([])
  const [tipo, setTipo] = useState<TipoInsumo>('comida')
  const [categoriaId, setCategoriaId] = useState('')
  const [frecuenciaTexto, setFrecuenciaTexto] = useState(() => {
    const { anio, mes } = partesFecha(vista?.hoy ?? hoyCivil(new Date()))
    return String(ultimoDiaDelMes(anio, mes))
  })
  const [umbralTexto, setUmbralTexto] = useState('20')
  const [montoTexto, setMontoTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const categoriaEfectiva = categoriaId || categoriaPorDefecto

  async function manejarSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!categoriaEfectiva) {
      setError('Falta una categoría disponible para registrar el insumo.')
      return
    }
    const freqLimpia = frecuenciaTexto.trim()
    const frecuenciaDias = freqLimpia === '' ? null : Number(freqLimpia)
    if (frecuenciaDias !== null && (!Number.isSafeInteger(frecuenciaDias) || frecuenciaDias <= 0)) {
      setError('La frecuencia en días debe ser un número entero mayor a 0.')
      return
    }
    const umbralAlertaPct = Number(umbralTexto.trim() || '20')
    const montoLimpio = montoTexto.trim()
    const montoHabitual = montoLimpio === '' ? null : parsearDigitosCop(montoLimpio)
    if (montoLimpio !== '' && (montoHabitual === null || montoHabitual <= 0)) {
      setError('El monto habitual debe ser mayor a $0.')
      return
    }

    setGuardando(true)
    setError('')
    try {
      await controlador.crearInsumo({
        nombre,
        mascotaId: mascotaIds.length === 1 ? mascotaIds[0]! : null,
        mascotaIds,
        tipo,
        categoriaId: categoriaEfectiva,
        frecuenciaDias,
        umbralAlertaPct,
        montoHabitual,
      })
      mostrarToast('Insumo agregado a la despensa')
      recargar()
      navigate('/mascotas')
    } catch (err) {
      setError(err instanceof ErrorMascotas ? err.message : 'No se pudo guardar el insumo.')
    } finally {
      setGuardando(false)
    }
  }

  if (cargando && !vista) {
    return (
      <ShellApp titulo="Nuevo insumo" volverA="/mascotas" etiquetaVolver="Volver a Despensa de mascotas">
        <EsqueletoTarjeta />
      </ShellApp>
    )
  }

  return (
    <ShellApp
      titulo="Nuevo insumo"
      subtitulo="Comida, higiene, salud u otro"
      volverA="/mascotas"
      etiquetaVolver="Volver a Despensa de mascotas"
      etiquetaBarraAccion="Guardar insumo"
      barraAccion={
        <Boton
          type="submit"
          form="form-nuevo-insumo"
          cargando={guardando}
          anchoCompleto
          data-sin-scroll
        >
          Guardar insumo
        </Boton>
      }
    >
      <form id="form-nuevo-insumo" className="flex flex-col gap-3" onSubmit={manejarSubmit} noValidate>
        <Panel className="flex flex-col gap-3.5">
          <Campo id="nombre-insumo" etiqueta="Nombre del producto o gasto">
            <Entrada
              type="text"
              placeholder="Ej. Concentrado adulto 12 kg"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={guardando}
              required
            />
          </Campo>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <div className="flex items-center gap-1.5">
              <legend className="text-[13px] font-semibold text-hogar-tinta">
                ¿Para qué mascotas es?
              </legend>
              <AyudaInfo
                etiqueta="Información sobre selección de mascotas"
                texto="Marca una, varias o deja Todas para compartirlo entre las mascotas del hogar."
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {mascotas.map((m) => {
                const marcada = mascotaIds.includes(m.id)
                return (
                  <TarjetaSeleccion
                    key={m.id}
                    id={`insumo-mascota-${m.id}`}
                    checked={marcada}
                    disabled={guardando}
                    onChange={(checked) =>
                      setMascotaIds((prev) =>
                        checked
                          ? prev.includes(m.id)
                            ? prev
                            : [...prev, m.id]
                          : prev.filter((id) => id !== m.id),
                      )
                    }
                  >
                    {m.nombre}
                  </TarjetaSeleccion>
                )
              })}
              <TarjetaSeleccion
                id="insumo-mascota-todas"
                checked={mascotaIds.length === 0}
                disabled={guardando}
                onChange={(checked) => {
                  if (checked) setMascotaIds([])
                }}
              >
                Todas
              </TarjetaSeleccion>
            </div>
          </fieldset>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1 text-[13px] font-semibold text-hogar-tinta">
              Tipo de insumo
            </legend>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de insumo">
              {TIPOS.map((opcion) => (
                <ChipSeleccion
                  key={opcion.valor}
                  seleccionado={tipo === opcion.valor}
                  onClick={() => setTipo(opcion.valor)}
                >
                  {opcion.label}
                </ChipSeleccion>
              ))}
            </div>
          </fieldset>

          {vista && vista.categorias.length > 0 ? (
            <Campo id="categoria-insumo" etiqueta="Categoría sugerida">
              <select
                className={claseCampoTexto}
                value={categoriaEfectiva}
                onChange={(e) => setCategoriaId(e.target.value)}
                disabled={guardando}
              >
                {vista.categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </Campo>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
            <Campo id="duracion-dias" etiqueta="Frecuencia (días)">
              <Entrada
                type="number"
                min={1}
                max={32767}
                className="tabular-nums"
                value={frecuenciaTexto}
                onChange={(e) => setFrecuenciaTexto(e.target.value)}
                disabled={guardando}
              />
            </Campo>
            <Campo id="umbral-alerta" etiqueta="Umbral de alerta (%)" ayuda="Avisa bajo este %.">
              <Entrada
                type="number"
                min={0}
                max={100}
                className="tabular-nums"
                value={umbralTexto}
                onChange={(e) => setUmbralTexto(e.target.value)}
                disabled={guardando}
              />
            </Campo>
          </div>

          <Campo
            id="precio-insumo"
            etiqueta="Monto habitual (opcional)"
            ayuda="Se precarga al recomprar."
          >
            <Entrada
              type="text"
              inputMode="numeric"
              placeholder="Ej. $165.000"
              className="tabular-nums font-semibold"
              value={montoTexto}
              onChange={(e) => {
                const n = parsearDigitosCop(e.target.value)
                setMontoTexto(n > 0 ? formatearPesos(n) : '')
              }}
              disabled={guardando}
            />
          </Campo>

          {error ? (
            <Aviso variante="peligro" icono={<Alerta />} role="alert">
              <p>{error}</p>
            </Aviso>
          ) : null}
        </Panel>

        <BotonEnlace to="/mascotas" variante="secundario" anchoCompleto>
          Cancelar
        </BotonEnlace>
      </form>
    </ShellApp>
  )
}
