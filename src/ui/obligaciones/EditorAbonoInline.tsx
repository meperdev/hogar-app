import { useState, type FormEvent } from 'react'
import type { EditarPagoDivisaEntrada, EditarPagoEntrada } from '../../app/obligaciones'
import type { CentavosUsd } from '../../domain/dolares'
import { CampoMontoCop, CampoMontoUsd } from '../sistema'
import {
  PieAccionesEdicion,
  Campo,
  Casilla,
  Entrada,
  useConfirmacion,
  Selector,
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

/** USD part of a payment being edited (D6); both numbers travel in one save. */
export type DatosAbonoDolares = {
  centavos: CentavosUsd
  montoCop: number
  seq: number
  periodoCubierto: string | null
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
  dolares,
  medios,
  categorias,
  sinMarco = false,
  onGuardar,
  onGuardarDolares,
  onEliminar,
  onEliminarDolares,
  onCerrar,
}: {
  abono: DatosAbonoEditable
  /** Present for a payment that reduced the USD debt. */
  dolares?: DatosAbonoDolares | undefined
  medios: OpcionMedioAbono[]
  categorias: OpcionCategoriaAbono[]
  /** Renders without the inline card frame, for use inside a sheet. */
  sinMarco?: boolean | undefined
  onGuardar: (entrada: EditarPagoEntrada) => Promise<void>
  onGuardarDolares?: ((entrada: EditarPagoDivisaEntrada) => Promise<void>) | undefined
  onEliminar?: ((pagoId: string) => Promise<void>) | undefined
  onEliminarDolares?: ((pagoDivisaId: string) => Promise<void>) | undefined
  onCerrar: () => void
}) {
  const [monto, setMonto] = useState(dolares ? dolares.montoCop : abono.monto)
  const [centavos, setCentavos] = useState<CentavosUsd | null>(dolares?.centavos ?? null)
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
    if (dolares && centavos === null) {
      setError('Completa los dos valores de los dólares.')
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
      if (dolares) {
        if (!onGuardarDolares || centavos === null) {
          throw new Error('La edición de abonos en dólares no está disponible.')
        }
        await onGuardarDolares({
          pagoDivisaId: abono.id,
          baseSeq: dolares.seq,
          centavos,
          montoCop: monto,
          fecha,
          medioId,
          periodoCubierto: dolares.periodoCubierto,
          nota: nota.trim(),
          incluirEnGastos,
          categoriaGastoId: incluirEnGastos ? categoriaGastoId || null : null,
        })
      } else {
        await onGuardar({
          pagoId: abono.id,
          monto,
          fecha,
          medioId,
          nota: nota.trim(),
          incluirEnGastos,
          categoriaGastoId: incluirEnGastos ? categoriaGastoId || null : null,
        })
      }
      onCerrar()
    } catch (causa) {
      setError(
        causa instanceof Error && causa.message
          ? causa.message
          : 'No pudimos actualizar el abono.',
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
      if (dolares) await onEliminarDolares?.(abono.id)
      else await onEliminar?.(abono.id)
      onCerrar()
    } catch (causa) {
      setError(
        causa instanceof Error && causa.message
          ? causa.message
          : 'No pudimos eliminar el abono.',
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
        {dolares ? (
          <>
            <Campo id={`${idPrefijo}-centavos`} etiqueta="Dólares pagados">
              <CampoMontoUsd
                valor={centavos}
                onCambiar={(siguiente) => {
                  setError('')
                  setCentavos(siguiente)
                }}
                disabled={ocupado}
              />
            </Campo>
            <Campo id={`${idPrefijo}-monto`} etiqueta="Pesos que salieron">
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
          </>
        ) : (
          <>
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
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {dolares ? (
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
        ) : null}
        <Campo id={`${idPrefijo}-medio`} etiqueta="Método de pago">
          <Selector
            value={medioId}
            onChange={(e) => {
              setError('')
              setMedioId(e.target.value)
            }}
            disabled={ocupado || medios.length === 0}
            opciones={
              medios.length === 0
                ? [{ valor: '', etiqueta: 'Sin medios activos' }]
                : medios.map((m) => ({
                    valor: m.id,
                    etiqueta:
                      m.ownerNombre &&
                      !m.nombre.toLowerCase().includes(m.ownerNombre.toLowerCase())
                        ? `${m.nombre} (${m.ownerNombre})`
                        : m.nombre,
                  }))
            }
          />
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
        <Casilla
          checked={incluirEnGastos}
          onChange={(activar) => {
            setIncluirEnGastos(activar)
            if (activar && !categoriaGastoId) {
              setCategoriaGastoId(elegirCategoriaInicial(null, categorias))
            }
          }}
          disabled={ocupado}
        >
          Contar como gasto del mes
        </Casilla>

        {incluirEnGastos && categorias.length > 0 ? (
          <Campo id={`${idPrefijo}-categoria`} etiqueta="Categoría del gasto">
            <Selector
              value={categoriaGastoId}
              onChange={(e) => setCategoriaGastoId(e.target.value)}
              disabled={ocupado}
              opciones={categorias.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
            />
          </Campo>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="m-0 text-sm font-medium text-hogar-peligro">
          {error}
        </p>
      ) : null}

      <PieAccionesEdicion
        principal="Guardar abono"
        onCancelar={onCerrar}
        cargando={guardando}
        ocupado={ocupado}
        destructiva={
          (dolares ? onEliminarDolares : onEliminar)
            ? { etiqueta: 'Eliminar abono', onClick: () => void pedirEliminar() }
            : undefined
        }
      />

      {dialogo}
    </form>
  )
}
