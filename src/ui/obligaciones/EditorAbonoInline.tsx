import { useState, type FormEvent } from 'react'
import type { EditarPagoEntrada } from '../../app/obligaciones'
import { formatearPesos } from '../../domain/pesos'
import { CampoMontoCop, claseCampoTexto } from '../ComponentesBase'
import {
  Boton,
  BotonEliminar,
  Campo,
  Entrada,
  useConfirmacion,
} from '../sistema'

export type DatosAbonoEditable = {
  id: string
  monto: number
  fecha: string
  medioDePagoId: string | null
  nota: string | null
  incluirEnGastos: boolean
  categoriaGastoId: string | null
}

export type OpcionMedioAbono = {
  id: string
  nombre: string
  ownerNombre?: string | null | undefined
}

export type OpcionCategoriaAbono = {
  id: string
  nombre: string
}

function elegirCategoriaInicial(
  actualId: string | null,
  categorias: OpcionCategoriaAbono[],
): string {
  if (actualId && categorias.some((c) => c.id === actualId)) return actualId
  const otros = categorias.find((c) => c.nombre.trim().toLowerCase() === 'otros')
  return otros?.id ?? categorias[0]?.id ?? ''
}

export function EditorAbonoInline({
  abono,
  medios,
  categorias,
  sinMarco = false,
  onGuardar,
  onEliminar,
  onCerrar,
}: {
  abono: DatosAbonoEditable
  medios: OpcionMedioAbono[]
  categorias: OpcionCategoriaAbono[]
  /** Renders without the inline card frame, for use inside a sheet. */
  sinMarco?: boolean | undefined
  onGuardar: (entrada: EditarPagoEntrada) => Promise<void>
  onEliminar?: ((pagoId: string) => Promise<void>) | undefined
  onCerrar: () => void
}) {
  const [monto, setMonto] = useState(abono.monto)
  const [fecha, setFecha] = useState(abono.fecha)
  const [medioId, setMedioId] = useState(() => abono.medioDePagoId ?? medios[0]?.id ?? '')
  const [nota, setNota] = useState(abono.nota ?? '')
  const [incluirEnGastos, setIncluirEnGastos] = useState(abono.incluirEnGastos)
  const [categoriaGastoId, setCategoriaGastoId] = useState(() =>
    elegirCategoriaInicial(abono.categoriaGastoId, categorias),
  )
  const [guardando, setGuardando] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [error, setError] = useState('')
  const { confirmar, dialogo } = useConfirmacion()

  const ocupado = guardando || eliminando
  const idPrefijo = `editar-abono-${abono.id.slice(0, 8)}`

  async function manejarGuardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (ocupado) return
    if (!Number.isFinite(monto) || monto <= 0) {
      setError('El monto debe ser mayor que cero.')
      return
    }
    if (!fecha) {
      setError('Selecciona una fecha válida.')
      return
    }
    if (!medioId) {
      setError('Selecciona un método de pago.')
      return
    }
    if (incluirEnGastos && categorias.length > 0 && !categoriaGastoId) {
      setError('Selecciona una categoría para el gasto.')
      return
    }
    setError('')
    setGuardando(true)
    try {
      await onGuardar({
        pagoId: abono.id,
        monto,
        fecha,
        medioId,
        nota: nota.trim(),
        incluirEnGastos,
        categoriaGastoId: incluirEnGastos ? categoriaGastoId || null : null,
      })
      onCerrar()
    } catch (causa) {
      setError(
        causa instanceof Error && causa.message
          ? causa.message
          : 'No se pudo actualizar el abono.',
      )
    } finally {
      setGuardando(false)
    }
  }

  async function manejarEliminar() {
    if (ocupado) return
    setError('')
    setEliminando(true)
    try {
      await onEliminar?.(abono.id)
      onCerrar()
    } catch (causa) {
      setError(
        causa instanceof Error && causa.message
          ? causa.message
          : 'No se pudo eliminar el abono.',
      )
    } finally {
      setEliminando(false)
    }
  }

  async function pedirEliminar() {
    if (ocupado) return
    const confirmado = await confirmar({
      titulo: '¿Eliminar este abono?',
      mensaje: 'Dejará de contar en los gastos del mes.',
      confirmar: 'Eliminar',
    })
    if (confirmado) await manejarEliminar()
  }

  return (
    <form
      onSubmit={(e) => void manejarGuardar(e)}
      className={
        sinMarco
          ? 'flex flex-col gap-4'
          : 'mt-2 flex flex-col gap-3 rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-3'
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo id={`${idPrefijo}-monto`} etiqueta="Monto (COP)">
          <CampoMontoCop
            valor={monto}
            onCambiar={(valor) => {
              setError('')
              setMonto(valor)
            }}
            disabled={ocupado}
            className="hogar-cop"
          />
        </Campo>

        <Campo id={`${idPrefijo}-fecha`} etiqueta="Fecha">
          <Entrada
            type="date"
            value={fecha}
            onChange={(e) => {
              setError('')
              setFecha(e.target.value)
            }}
            disabled={ocupado}
          />
        </Campo>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo id={`${idPrefijo}-medio`} etiqueta="Método de pago">
          <select
            className={claseCampoTexto}
            value={medioId}
            onChange={(e) => {
              setError('')
              setMedioId(e.target.value)
            }}
            disabled={ocupado || medios.length === 0}
          >
            {medios.length === 0 ? <option value="">Sin medios activos</option> : null}
            {medios.map((m) => (
              <option key={m.id} value={m.id}>
                {m.ownerNombre && !m.nombre.toLowerCase().includes(m.ownerNombre.toLowerCase())
                  ? `${m.nombre} (${m.ownerNombre})`
                  : m.nombre}
              </option>
            ))}
          </select>
        </Campo>

        <Campo id={`${idPrefijo}-nota`} etiqueta="Nota (opcional)">
          <Entrada
            type="text"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ej. Abono parcial quincena"
            disabled={ocupado}
          />
        </Campo>
      </div>

      <div className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-hogar-borde bg-hogar-fondo px-3 py-2.5">
        <label className="flex min-h-9 cursor-pointer items-center justify-between gap-2 text-[13px] font-medium text-hogar-tinta">
          <span>Contar como gasto del mes</span>
          <input
            type="checkbox"
            className="size-4 accent-hogar-primario"
            checked={incluirEnGastos}
            onChange={(e) => {
              const activar = e.target.checked
              setIncluirEnGastos(activar)
              if (activar && !categoriaGastoId) {
                setCategoriaGastoId(elegirCategoriaInicial(null, categorias))
              }
            }}
            disabled={ocupado}
          />
        </label>

        {incluirEnGastos && categorias.length > 0 ? (
          <Campo id={`${idPrefijo}-categoria`} etiqueta="Categoría del gasto">
            <select
              className={claseCampoTexto}
              value={categoriaGastoId}
              onChange={(e) => setCategoriaGastoId(e.target.value)}
              disabled={ocupado}
            >
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </Campo>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="m-0 text-[13px] font-medium text-hogar-peligro">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Boton
            type="submit"
            cargando={guardando}
            anchoCompleto
            className="sm:flex-1"
            disabled={ocupado}
          >
            Guardar abono
          </Boton>
          <Boton
            variante="secundario"
            anchoCompleto
            className="sm:flex-1"
            onClick={onCerrar}
            disabled={ocupado}
          >
            Cancelar
          </Boton>
        </div>
        {onEliminar ? (
          <BotonEliminar
            etiqueta={`Eliminar abono de ${formatearPesos(abono.monto)}`}
            onClick={() => void pedirEliminar()}
            disabled={ocupado}
            className="w-full"
          >
            Eliminar abono
          </BotonEliminar>
        ) : null}
      </div>

      {dialogo}
    </form>
  )
}
