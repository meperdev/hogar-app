import { expect, it } from 'vitest'
import type { EvaluacionPago } from '../app/obligaciones'
import { aNumeroParaEnvio, centavosUsd, formatearDolares, type CentavosUsd } from './dolares'
import { formatearPesos, pesos, type Pesos } from './pesos'

/**
 * Prueba de tipos (E8): centavos de dólar y pesos nunca se mezclan. El
 * `@ts-expect-error` solo pasa si la línea siguiente NO compila; si los tipos
 * se relajan, `npm run typecheck` falla con "unused @ts-expect-error".
 */
// @ts-expect-error centavos de dólar no son pesos
export const centavosNoSonPesos: Pesos = centavosUsd(35_000)

// @ts-expect-error pesos no son centavos de dólar
export const pesosNoSonCentavos: CentavosUsd = pesos(350)

// @ts-expect-error formatearDolares no acepta pesos
export const formatearDolaresNoAceptaPesos: string = formatearDolares(pesos(1))

// @ts-expect-error un número suelto no es un monto en dólares
export const crudoNoEsCentavos: CentavosUsd = 1_000

const c = centavosUsd(100)

// @ts-expect-error los centavos no se suman con `+`
export const sumaProhibida = c + c

// @ts-expect-error los centavos no se restan con `-`
export const restaProhibida = c - c

// @ts-expect-error un reduce hacia `number` no acepta centavos
export const reduceProhibido = [c].reduce((total, valor) => total + valor, 0)

// @ts-expect-error Math.max no acepta centavos
export const maxProhibido = Math.max(0, c)

// @ts-expect-error formatearPesos no acepta centavos
export const formatoPesosProhibido: string = formatearPesos(c)

// @ts-expect-error pesos() no acepta centavos
export const convertirPesosProhibido = pesos(c)

// @ts-expect-error asignar centavos a number no compila
export const asignarNumberProhibido: number = c

export const salidaPermitida: number = aNumeroParaEnvio(c)

// @ts-expect-error montoTotalCop es obligatorio en un pago válido
export const pagoSinTotalCop: EvaluacionPago = {
  estado: 'valido',
  monto: 1000,
  saldoAntes: 0,
  saldoDespues: 0,
  capitalAplicado: 0,
  aporte: null,
}

it('los tipos prohibidos siguen sin compilar', () => {
  expect(true).toBe(true)
})
