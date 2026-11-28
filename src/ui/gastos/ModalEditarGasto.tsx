import { useState, type FormEvent } from 'react'
import type { EditarCompraEntrada } from '../../app/gastos'
import type { CategoriaGasto, MedioGasto, MovimientoGasto } from '../../domain/gastos'
import { Aviso, CampoMontoCop, claseCampoTexto } from '../ComponentesBase'
import { Info } from '../Iconos'
import {
  Boton,
  BotonEliminar,
  Campo,
  Entrada,
  HojaInferior,
  useConfirmacion,
} from '../sistema'

export function ModalEditarGasto({
  movimiento,
  categorias,
  medios,
  nombresMiembro,
  onCerrar,
  onGuardar,
  onAnular,
}: {
  movimiento: MovimientoGasto | null
  categorias: CategoriaGasto[]
  medios: MedioGasto[]
  nombresMiembro?: Map<string, string> | undefined
  onCerrar: () => void
  onGuardar: (entrada: EditarCompraEntrada) => Promise<void>
  onAnular: (compraId: string) => Promise<void>
}) {
  return (
    <HojaInferior
      abierto={Boolean(movimiento)}
      onCerrar={onCerrar}
      titulo="Editar compra"
      descripcion="Ajusta la descripción, el monto o el medio de pago."
    >
      {movimiento ? (
        <ContenidoEditarGasto
          key={movimiento.id}
          movimiento={movimiento}
          categorias={categorias}
          medios={medios}
          nombresMiembro={nombresMiembro}
          onCerrar={onCerrar}
          onGuardar={onGuardar}
          onAnular={onAnular}
        />
      ) : null}
    </HojaInferior>
  )
}

function ContenidoEditarGasto({
  movimiento,
  categorias,
  medios,
  nombresMiembro,
  onCerrar,
  onGuardar,
  onAnular,
}: {
  movimiento: MovimientoGasto
  categorias: CategoriaGasto[]
  medios: MedioGasto[]
  nombresMiembro?: Map<string, string> | undefined
  onCerrar: () => void
  onGuardar: (entrada: EditarCompraEntrada) => Promise<void>
  onAnular: (compraId: string) => Promise<void>
}) {
  const [descripcion, setDescripcion] = useState(movimiento.descripcion)
  const [monto, setMonto] = useState(movimiento.montoTotal)
  const [fecha, setFecha] = useState(movimiento.fecha)
  const [categoriaId, setCategoriaId] = useState(movimiento.categoriaId)
  const [medioDePagoId, setMedioDePagoId] = useState(movimiento.medioDePagoId ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const { confirmar, dialogo } = useConfirmacion()

  const esFinanciado = movimiento.pagoTipo === 'financiado'
  const esObligacion = Boolean(movimiento.obligacionId)
  const esContadoConPasivo =
    movimiento.pagoTipo === 'contado' && Boolean(movimiento.financiadaPorPasivoId)

  const categoriasOpciones = categorias.some((c) => c.id === movimiento.categoriaId)
    ? categorias
    : [
        ...categorias,
        { id: movimiento.categoriaId, nombre: movimiento.categoriaNombre, icono: null, orden: 999 },
      ]

  const mediosOpciones =
    movimiento.medioDePagoId && !medios.some((m) => m.id === movimiento.medioDePagoId)
      ? [
          ...medios,
          { id: movimiento.medioDePagoId, nombre: movimiento.medioNombre, tipo: 'cuenta' as const },
        ]
      : medios

  async function manejarSubmit(evento: FormEvent) {
    evento.preventDefault()
    if (guardando) return
    setError('')

    const descripcionLimpia = descripcion.trim()
    if (!descripcionLimpia) {
      setError('Escribe una descripción para la compra.')
      return
    }
    if (!esFinanciado) {
      if (monto <= 0) {
        setError('Ingresa un monto mayor a cero.')
        return
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        setError('Ingresa una fecha válida.')
        return
      }
    }

    setGuardando(true)
    try {
      await onGuardar({
        compraId: movimiento.id,
        descripcion: descripcionLimpia,
        categoriaId,
        ...(!esFinanciado
          ? {
              montoTotal: monto,
              fecha,
              ...(!esContadoConPasivo ? { medioDePagoId: medioDePagoId || null } : {}),
            }
          : {}),
      })
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar los cambios.')
    } finally {
      setGuardando(false)
    }
  }

  async function pedirAnular() {
    if (guardando) return
    const confirmado = await confirmar({
      titulo: `¿Anular «${movimiento.descripcion.trim() || movimiento.categoriaNombre}»?`,
      mensaje: esFinanciado
        ? 'Dejará de contar en los gastos y se anularán su plan y cuotas pendientes.'
        : 'Dejará de contar en los gastos del mes y saldrá de Movimientos.',
      confirmar: 'Anular',
    })
    if (!confirmado) return
    setError('')
    setGuardando(true)
    try {
      await onAnular(movimiento.id)
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos anular la compra.')
    } finally {
      setGuardando(false)
    }
  }

  const tipoTexto = esFinanciado ? 'Compra a cuotas' : 'Compra de contado'
  const ambitoTexto = movimiento.ambito === 'personal' ? 'Solo tú' : 'Hogar'

  return (
    <form onSubmit={manejarSubmit} className="flex flex-col gap-4">
      <p className="m-0 text-[13px] text-hogar-tinta-suave">
        {tipoTexto} · {ambitoTexto}
      </p>

      {esFinanciado ? (
        <Aviso variante="indigo" icono={<Info />}>
          <p className="m-0">
            Compra a cuotas: solo puedes editar descripción y categoría. Para cambiar monto, fecha
            o tarjeta, anúlala y vuelve a registrarla.
          </p>
        </Aviso>
      ) : null}

      {error ? (
        <p role="alert" className="m-0 text-[13px] font-medium text-hogar-peligro">
          {error}
        </p>
      ) : null}

      <Campo id="editar-gasto-descripcion" etiqueta="Descripción">
        <Entrada
          type="text"
          maxLength={200}
          value={descripcion}
          onChange={(evento) => setDescripcion(evento.target.value)}
          disabled={guardando}
        />
      </Campo>

      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
        <Campo id="editar-gasto-monto" etiqueta="Monto total (COP)">
          <CampoMontoCop
            valor={monto}
            onCambiar={setMonto}
            disabled={guardando || esFinanciado}
            className="font-semibold"
          />
        </Campo>

        <Campo id="editar-gasto-fecha" etiqueta="Fecha">
          <Entrada
            type="date"
            value={fecha}
            onChange={(evento) => setFecha(evento.target.value)}
            disabled={guardando || esFinanciado}
          />
        </Campo>
      </div>

      <Campo
        id="editar-gasto-categoria"
        etiqueta="Categoría"
        ayuda={
          esObligacion ? 'Las compras asociadas a una obligación mantienen su categoría.' : undefined
        }
      >
        <select
          value={categoriaId}
          onChange={(evento) => setCategoriaId(evento.target.value)}
          disabled={guardando || esObligacion}
          className={claseCampoTexto}
        >
          {categoriasOpciones.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.nombre}
            </option>
          ))}
        </select>
      </Campo>

      {!esFinanciado ? (
        <Campo
          id="editar-gasto-medio"
          etiqueta="Medio de pago"
          ayuda={
            esContadoConPasivo
              ? 'Compra pagada con pasivo; no se puede cambiar el medio aquí.'
              : undefined
          }
        >
          {esContadoConPasivo ? (
            <Entrada type="text" value={movimiento.medioNombre} disabled readOnly />
          ) : (
            <select
              value={medioDePagoId}
              onChange={(evento) => setMedioDePagoId(evento.target.value)}
              disabled={guardando}
              className={claseCampoTexto}
            >
              <option value="">Sin medio asignado</option>
              {mediosOpciones.map((medio) => {
                const dueno = medio.ownerMiembroId
                  ? nombresMiembro?.get(medio.ownerMiembroId)
                  : null
                const nombreMostrado =
                  dueno && !medio.nombre.toLowerCase().includes(dueno.toLowerCase())
                    ? `${medio.nombre} (${dueno})`
                    : medio.nombre
                return (
                  <option key={medio.id} value={medio.id}>
                    {nombreMostrado}
                  </option>
                )
              })}
            </select>
          )}
        </Campo>
      ) : null}

      <div className="flex flex-col gap-2 border-t border-hogar-borde pt-4">
        <Boton type="submit" cargando={guardando} anchoCompleto>
          Guardar cambios
        </Boton>
        <Boton variante="secundario" anchoCompleto onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Boton>
        <BotonEliminar
          etiqueta={`Anular ${movimiento.descripcion.trim() || 'compra'}`}
          onClick={() => void pedirAnular()}
          disabled={guardando}
          className="w-full"
        >
          Anular compra
        </BotonEliminar>
      </div>
      {dialogo}
    </form>
  )
}
