import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ErrorMascotas } from '../../app/controladorMascotas'
import type { Ambito } from '../../app/mascotas'
import { hoyCivil } from '../../domain/fechas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, claseCampoTexto } from '../ComponentesBase'
import { ShellApp } from '../ShellApp'
import { parsearDigitosCop } from '../compraRapida/formatoCop'
import {
  Boton,
  BotonEnlace,
  Campo,
  ControlSegmentado,
  Entrada,
  EsqueletoTarjeta,
  Panel,
} from '../sistema'
import { useMascotas } from './ContextoMascotas'
import { nombreMascotaOCompartido } from './PiezasMascotas'
import { Alerta, Info } from '../Iconos'

export function PantallaRecomprarInsumo() {
  const { itemId } = useParams<{ itemId: string }>()
  const navigate = useNavigate()
  const { controlador, vista, cargando, recargar, mostrarToast } = useMascotas()

  const itemEstado = vista?.items.find((e) => e.item.id === itemId) ?? null
  const item = itemEstado?.item ?? null
  const mediosDisponibles = vista?.medios ?? []

  const [ambito, setAmbito] = useState<Ambito>('hogar')
  const [montoTexto, setMontoTexto] = useState('')
  const [fecha, setFecha] = useState(() => vista?.hoy ?? hoyCivil(new Date()))
  const [fechaTocado, setFechaTocado] = useState(false)
  const [mascotaElegidaId, setMascotaElegidaId] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [medioId, setMedioId] = useState('')
  const [cuotasTexto, setCuotasTexto] = useState('1')
  const [actualizarHabitual, setActualizarHabitual] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!item || !vista) return
    setMontoTexto((actual) =>
      actual === '' && item.montoHabitual !== null && item.montoHabitual > 0
        ? formatearPesos(item.montoHabitual)
        : actual,
    )
    if (!fechaTocado) setFecha(vista.hoy)
    setDescripcion((actual) => {
      if (actual !== '') return actual
      const sufijo = item.mascotaId
        ? ` · ${nombreMascotaOCompartido(item.mascotaId, vista.mascotas)}`
        : ''
      return `${item.nombre}${sufijo}`
    })
  }, [item, vista, fechaTocado])

  const mediosDelAmbito = mediosDisponibles.filter(
    (m) => m.ambito === null || m.ambito === ambito,
  )
  const medioEfectivo =
    mediosDelAmbito.find((m) => m.id === medioId) ?? mediosDelAmbito[0] ?? null

  if (cargando && !vista) {
    return (
      <ShellApp
        titulo="Recomprar insumo"
        volverA="/mascotas"
        etiquetaVolver="Volver a Despensa de mascotas"
      >
        <EsqueletoTarjeta />
      </ShellApp>
    )
  }

  if (!item) {
    return (
      <ShellApp titulo="Recomprar insumo" subtitulo="Insumo no disponible" volverA="/mascotas">
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>No encontramos este insumo en tu despensa.</p>
        </Aviso>
        <BotonEnlace to="/mascotas" variante="secundario" anchoCompleto>
          Volver a Despensa de mascotas
        </BotonEnlace>
      </ShellApp>
    )
  }

  async function manejarSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!item || !medioEfectivo) {
      setError('Selecciona un medio de pago disponible para este ámbito.')
      return
    }
    const monto = parsearDigitosCop(montoTexto)
    const cuotas = medioEfectivo.tipo === 'tarjeta' ? Number(cuotasTexto || '1') : 1

    setGuardando(true)
    setError('')
    try {
      await controlador.recomprar({
        itemId: item.id,
        mascotaId: item.mascotaId ?? (mascotaElegidaId || null),
        fecha,
        descripcion,
        monto,
        ambito,
        medioId: medioEfectivo.id,
        cuotas,
        actualizarMontoHabitual: ambito === 'hogar' ? actualizarHabitual : false,
      })
      mostrarToast('Recompra guardada · Nivel en 100 %')
      recargar()
      navigate('/mascotas')
    } catch (err) {
      setError(err instanceof ErrorMascotas ? err.message : 'No se pudo guardar la recompra.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <ShellApp
      titulo="Recomprar insumo"
      subtitulo={item.nombre}
      volverA="/mascotas"
      etiquetaVolver="Volver a Despensa de mascotas"
      etiquetaBarraAccion="Guardar recompra"
      barraAccion={
        <Boton
          type="submit"
          form="form-recomprar"
          cargando={guardando}
          disabled={!medioEfectivo}
          anchoCompleto
          data-sin-scroll
        >
          Guardar compra y nivel 100 %
        </Boton>
      }
    >
      <form id="form-recomprar" className="flex flex-col gap-3" onSubmit={manejarSubmit} noValidate>
        <Panel className="flex flex-col gap-3.5">
          <ControlSegmentado<Ambito>
            etiqueta="Ámbito de la compra"
            valor={ambito}
            onCambiar={(valor) => {
              setAmbito(valor)
              if (valor === 'personal') setActualizarHabitual(false)
            }}
            opciones={[
              { valor: 'hogar', etiqueta: 'Hogar' },
              { valor: 'personal', etiqueta: 'Personal' },
            ]}
          />

          <Campo id="recompra-monto" etiqueta="Monto pagado" ayuda="COP enteros.">
            <Entrada
              type="text"
              inputMode="numeric"
              className="tabular-nums font-semibold"
              placeholder="Ej. $165.000"
              value={montoTexto}
              onChange={(e) => {
                const n = parsearDigitosCop(e.target.value)
                setMontoTexto(n > 0 ? formatearPesos(n) : '')
              }}
              disabled={guardando}
              required
            />
          </Campo>

          <Campo id="recompra-fecha" etiqueta="Fecha de la compra">
            <Entrada
              type="date"
              value={fecha}
              onChange={(e) => {
                setFechaTocado(true)
                setFecha(e.target.value)
              }}
              disabled={guardando}
              required
            />
          </Campo>

          {item.mascotaId === null && vista && vista.mascotasActivas.length > 0 ? (
            <Campo id="recompra-mascota" etiqueta="Mascota para el desglose (opcional)">
              <select
                className={claseCampoTexto}
                value={mascotaElegidaId}
                onChange={(e) => setMascotaElegidaId(e.target.value)}
                disabled={guardando}
              >
                <option value="">Compartida</option>
                {vista.mascotasActivas.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </Campo>
          ) : null}

          <Campo id="recompra-medio" etiqueta="Medio de pago">
            <select
              className={claseCampoTexto}
              value={medioEfectivo?.id ?? ''}
              onChange={(e) => setMedioId(e.target.value)}
              disabled={guardando || mediosDelAmbito.length === 0}
            >
              {mediosDelAmbito.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </Campo>

          {medioEfectivo?.tipo === 'tarjeta' ? (
            <Campo
              id="recompra-cuotas"
              etiqueta="Número de cuotas"
              ayuda="El total suma una vez en Mascotas y sus cuotas van a Obligaciones."
            >
              <Entrada
                type="number"
                min={1}
                max={360}
                className="tabular-nums"
                value={cuotasTexto}
                onChange={(e) => setCuotasTexto(e.target.value)}
                disabled={guardando}
              />
            </Campo>
          ) : null}

          <Campo id="recompra-descripcion" etiqueta="Descripción">
            <Entrada
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              disabled={guardando}
            />
          </Campo>

          {ambito === 'hogar' ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-hogar-tinta">
              <input
                id="recompra-actualizar-habitual"
                type="checkbox"
                className="size-5 accent-hogar-primario"
                checked={actualizarHabitual}
                onChange={(e) => setActualizarHabitual(e.target.checked)}
                disabled={guardando}
              />
              <span>Actualizar el monto habitual del insumo</span>
            </label>
          ) : (
            <Aviso variante="indigo" icono={<Info />}>
              <p>Compra personal: solo tú la ves y no cambia la despensa compartida.</p>
            </Aviso>
          )}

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
