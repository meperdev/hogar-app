import { useEffect, useState } from 'react'
import {
  CERO_USD,
  comparar,
  formatearDolares,
  restar,
  type CentavosUsd,
} from '../../domain/dolares'
import { formatearPesos } from '../../domain/pesos'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { Alerta } from '../Iconos'
import {
  Aviso,
  Boton,
  Campo,
  CampoMontoCop,
  CampoMontoUsd,
  ControlSegmentado,
  FilasDato,
  HojaInferior,
  Monto,
  MontoUsd,
  claseAyudaCampo,
} from '../sistema'

type MonedaSaldo = 'COP' | 'USD'

/** "Actualizar saldo" sheet (D9): one debt at a time, in its own currency. */
export function HojaActualizarSaldo({
  abierto,
  pasivoNombre,
  saldoActual,
  valorInicial,
  fecha,
  tieneDolares = false,
  saldoUsdActual = CERO_USD,
  valorInicialUsd,
  monedaInicial = 'COP',
  onCerrar,
  onGuardar,
  onGuardarUsd,
}: {
  abierto: boolean
  pasivoNombre: string
  saldoActual: number
  valorInicial?: number | undefined
  /** Payment date when the sheet opens from a payment (C12). */
  fecha?: string | undefined
  /** Card with a USD debt: the sheet offers both debts (D9). */
  tieneDolares?: boolean | undefined
  saldoUsdActual?: CentavosUsd | undefined
  valorInicialUsd?: CentavosUsd | undefined
  /** Debt the notice named; the sheet opens on it. */
  monedaInicial?: MonedaSaldo | undefined
  onCerrar: () => void
  onGuardar: (saldoNuevo: number) => Promise<void>
  onGuardarUsd?: ((saldoNuevo: CentavosUsd) => Promise<void>) | undefined
}) {
  const [moneda, setMoneda] = useState<MonedaSaldo>(monedaInicial)
  const [valor, setValor] = useState(valorInicial ?? saldoActual)
  const [valorUsd, setValorUsd] = useState<CentavosUsd>(valorInicialUsd ?? saldoUsdActual)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setMoneda(monedaInicial)
    setValor(valorInicial ?? saldoActual)
    setValorUsd(valorInicialUsd ?? saldoUsdActual)
    setGuardando(false)
    setError('')
  }, [abierto, valorInicial, valorInicialUsd, saldoActual, saldoUsdActual, monedaInicial])

  const diferencia = valor - saldoActual
  const diferenciaUsd = restar(valorUsd, saldoUsdActual)
  const igual = moneda === 'USD' ? comparar(valorUsd, saldoUsdActual) === 0 : diferencia === 0

  async function guardar() {
    if (guardando || igual) return
    setGuardando(true)
    setError('')
    try {
      if (moneda === 'USD') {
        if (!onGuardarUsd) throw new Error('La deuda en dólares no está disponible.')
        await onGuardarUsd(valorUsd)
      } else {
        await onGuardar(valor)
      }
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
        {tieneDolares && onGuardarUsd ? (
          <ControlSegmentado<MonedaSaldo>
            etiqueta="Deuda que actualizas"
            valor={moneda}
            onCambiar={(siguiente) => {
              setError('')
              setMoneda(siguiente)
            }}
            opciones={[
              { valor: 'COP', etiqueta: 'Pesos' },
              { valor: 'USD', etiqueta: 'Dólares' },
            ]}
          />
        ) : null}

        <FilasDato
          filas={[
            {
              etiqueta: 'Saldo actual',
              valor:
                moneda === 'USD' ? (
                  <MontoUsd valor={saldoUsdActual} tamano="sm" />
                ) : (
                  <Monto valor={saldoActual} tamano="sm" />
                ),
            },
          ]}
        />

        {moneda === 'USD' ? (
          <Campo id="saldo-banco-dolares" etiqueta="Saldo en dólares según el banco">
            <CampoMontoUsd
              className="text-xl font-semibold"
              placeholder="US$0,00"
              valor={valorUsd}
              onCambiar={(siguiente) => {
                setError('')
                setValorUsd(siguiente ?? CERO_USD)
              }}
            />
          </Campo>
        ) : (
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
        )}

        {igual ? null : moneda === 'USD' ? (
          <p className="m-0 text-sm font-medium text-hogar-tinta">
            {comparar(diferenciaUsd, CERO_USD) > 0
              ? `Sube ${formatearDolares(diferenciaUsd)}`
              : `Baja ${formatearDolares(restar(CERO_USD, diferenciaUsd))}`}
          </p>
        ) : (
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
