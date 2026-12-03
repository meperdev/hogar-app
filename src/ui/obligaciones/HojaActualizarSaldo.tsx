import { useEffect, useState } from 'react'
import { formatearPesos } from '../../domain/pesos'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { Alerta } from '../Iconos'
import {
  Aviso,
  Boton,
  Campo,
  CampoMontoCop,
  FilasDato,
  HojaInferior,
  Monto,
  claseAyudaCampo,
} from '../sistema'

/** "Actualizar saldo" sheet (D9): matches the bank balance up or down. */
export function HojaActualizarSaldo({
  abierto,
  pasivoNombre,
  saldoActual,
  valorInicial,
  fecha,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean
  pasivoNombre: string
  saldoActual: number
  valorInicial?: number | undefined
  /** Payment date when the sheet opens from a payment (C12). */
  fecha?: string | undefined
  onCerrar: () => void
  onGuardar: (saldoNuevo: number) => Promise<void>
}) {
  const [valor, setValor] = useState(valorInicial ?? saldoActual)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setValor(valorInicial ?? saldoActual)
    setGuardando(false)
    setError('')
  }, [abierto, valorInicial, saldoActual])

  const diferencia = valor - saldoActual
  const igual = diferencia === 0

  async function guardar() {
    if (guardando || igual) return
    setGuardando(true)
    setError('')
    try {
      await onGuardar(valor)
    } catch (causa) {
      setError(
        causa instanceof Error && causa.message
          ? causa.message
          : 'No pudimos actualizar el saldo.',
      )
    } finally {
      setGuardando(false)
    }
  }

  return (
    <HojaInferior
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Actualizar saldo"
      descripcion={pasivoNombre}
      pie={
        <Boton anchoCompleto cargando={guardando} disabled={igual} onClick={() => void guardar()}>
          Guardar saldo
        </Boton>
      }
    >
      <div className="flex flex-col gap-3.5">
        <FilasDato
          filas={[{ etiqueta: 'Saldo actual', valor: <Monto valor={saldoActual} tamano="sm" /> }]}
        />

        <Campo id="saldo-banco" etiqueta="Saldo según el banco">
          <CampoMontoCop
            className="text-xl font-semibold"
            placeholder="$0"
            valor={valor}
            onCambiar={(siguiente) => {
              setError('')
              setValor(siguiente)
            }}
          />
        </Campo>

        {igual ? null : (
          <p className="m-0 text-sm font-medium text-hogar-tinta">
            {diferencia > 0 ? `Sube ${formatearPesos(diferencia)}` : `Baja ${formatearPesos(Math.abs(diferencia))}`}
          </p>
        )}

        <p className={claseAyudaCampo}>No cuenta como compra ni como gasto.</p>

        {fecha ? (
          <p className="m-0 text-xs leading-snug text-hogar-tinta-suave">
            {`Se registra con fecha ${formatearFechaCortaEs(fecha)}.`}
          </p>
        ) : null}

        {error ? (
          <Aviso variante="peligro" icono={<Alerta />} role="alert">
            <p>{error}</p>
          </Aviso>
        ) : null}
      </div>
    </HojaInferior>
  )
}
