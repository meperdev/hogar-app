import { esPeriodo } from './agenda'
import { esFechaCivil, fechaConDia } from './fechas'

/**
 * Deuda en dólares de una tarjeta (S1-S3, E8).
 *
 * Los centavos de dólar viven en un tipo propio (`CentavosUsd`) que nunca se
 * puede asignar a pesos: en la app ningún total mezcla monedas. El libro de
 * dólares es aparte del libro en pesos (`deuda.ts`) y se recorre por fecha.
 */

declare const marcaCentavosUsd: unique symbol

/**
 * Centavos de dólar. En tiempo de ejecución es un entero normal (sirve para
 * JSON, zod, Dexie y los payloads de RPC); en tipos es opaco: no es un
 * `number`, así que no se suma, resta ni pasa como pesos por accidente.
 */
export type CentavosUsd = { readonly [marcaCentavosUsd]: true }

/** Cero en dólares, ya tipado: el único cero que controllers y pantallas pueden usar. */
export const CERO_USD: CentavosUsd = centavosUsd(0)

export function esCentavosUsd(n: unknown): n is CentavosUsd {
  return typeof n === 'number' && Number.isSafeInteger(n)
}

/** Única entrada de `number` a centavos; lanza si no es entero seguro. */
export function centavosUsd(n: number): CentavosUsd {
  if (!esCentavosUsd(n)) {
    throw new RangeError(`No es un monto entero en dólares: ${String(n)}`)
  }
  return n as unknown as CentavosUsd
}

/** Única salida a `number`: solo al armar payloads de RPC o de lote. */
export function aNumeroParaEnvio(c: CentavosUsd): number {
  return c as unknown as number
}

export function sumar(a: CentavosUsd, b: CentavosUsd): CentavosUsd {
  return centavosUsd(aNumeroParaEnvio(a) + aNumeroParaEnvio(b))
}

export function restar(a: CentavosUsd, b: CentavosUsd): CentavosUsd {
  return centavosUsd(aNumeroParaEnvio(a) - aNumeroParaEnvio(b))
}

export function comparar(a: CentavosUsd, b: CentavosUsd): number {
  const x = aNumeroParaEnvio(a)
  const y = aNumeroParaEnvio(b)
  return x < y ? -1 : x > y ? 1 : 0
}

export function maximoCero(a: CentavosUsd): CentavosUsd {
  return centavosUsd(Math.max(0, aNumeroParaEnvio(a)))
}

export function esCero(a: CentavosUsd): boolean {
  return aNumeroParaEnvio(a) === 0
}

/**
 * Línea de la pantalla de pago: pesos por dólar, entero COP redondeado.
 * `null` si falta alguno de los dos números o si los centavos no son positivos.
 */
export function copPorDolar(
  montoCop: number | null | undefined,
  centavos: CentavosUsd | null | undefined,
): number | null {
  if (montoCop === null || montoCop === undefined || centavos === null || centavos === undefined) {
    return null
  }
  const c = aNumeroParaEnvio(centavos)
  if (!Number.isSafeInteger(montoCop) || montoCop < 0 || c <= 0) return null
  return Math.round((montoCop * 100) / c)
}

/** Formato con prefijo y coma decimal: 35000 -> "US$350,00", -35000 -> "-US$350,00". */
export function formatearDolares(n: CentavosUsd): string {
  const valor = aNumeroParaEnvio(n)
  if (!Number.isSafeInteger(valor)) {
    throw new RangeError(`No es un monto entero en dólares: ${String(valor)}`)
  }
  const negativo = valor < 0
  const absoluto = Math.abs(valor)
  const enteros = String(Math.trunc(absoluto / 100))
  const decimales = String(absoluto % 100).padStart(2, '0')
  const grupos: string[] = []
  for (let fin = enteros.length; fin > 0; fin -= 3) {
    grupos.unshift(enteros.slice(Math.max(0, fin - 3), fin))
  }
  return `${negativo ? '-' : ''}US$${grupos.join('.')},${decimales}`
}

const ENTERO = /^\d+$/
const ENTERO_CON_MILES = /^\d{1,3}(?:\.\d{3})+$/
const DECIMAL = /^\d+,\d{1,2}$/
const DECIMAL_CON_MILES = /^\d{1,3}(?:\.\d{3})*,\d{1,2}$/

/**
 * Texto de un campo de dólares a centavos. Acepta `350`, `350,5`, `350,50` y
 * `1.234,56` (punto de miles, coma decimal); más de dos decimales es inválido.
 */
export function parsearDolares(texto: string): CentavosUsd | null {
  const limpio = texto
    .trim()
    .replace(/^US\$/i, '')
    .replace(/\s/g, '')
  if (limpio === '') return null
  let enteros: string
  let decimales = ''
  if (DECIMAL_CON_MILES.test(limpio) || DECIMAL.test(limpio)) {
    const [parteEntera, parteDecimal] = limpio.split(',')
    if (parteEntera === undefined || parteDecimal === undefined) return null
    enteros = parteEntera.replace(/\./g, '')
    decimales = parteDecimal
  } else if (ENTERO_CON_MILES.test(limpio)) {
    enteros = limpio.replace(/\./g, '')
  } else if (ENTERO.test(limpio)) {
    enteros = limpio
  } else {
    return null
  }
  const centavos = Number(enteros) * 100 + Number(decimales.padEnd(2, '0'))
  if (!Number.isSafeInteger(centavos) || centavos < 0) return null
  return centavosUsd(centavos)
}

/** Movimiento del libro de dólares de una tarjeta (E2). `saldo` va con signo. */
export type MovimientoDivisa = {
  id: string
  tipo: 'saldo' | 'compra' | 'pago'
  fecha: string
  /** Positivo en compra y pago; con signo en `saldo`. */
  centavos: CentavosUsd
}

export type RecorridoDivisa = {
  saldo: CentavosUsd
  violacion: { fecha: string } | null
}

/**
 * Recorre el libro de dólares fecha por fecha (E3): en cada fecha primero las
 * compras y los saldos positivos, luego los pagos y los saldos negativos. El
 * saldo nunca es negativo; la primera fecha que lo intenta queda como violación.
 */
export function recorrerLibroDivisa(
  movimientos: readonly MovimientoDivisa[],
  hasta: string | null,
): RecorridoDivisa {
  const visibles = movimientos.filter(
    (movimiento) => hasta === null || movimiento.fecha <= hasta,
  )
  const fechas = [...new Set(visibles.map((movimiento) => movimiento.fecha))].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  )
  let saldo = 0
  let violacion: { fecha: string } | null = null

  for (const fecha of fechas) {
    const delDia = visibles
      .filter((movimiento) => movimiento.fecha === fecha)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    const primeraMitad = delDia.filter(
      (movimiento) =>
        movimiento.tipo === 'compra' ||
        (movimiento.tipo === 'saldo' && aNumeroParaEnvio(movimiento.centavos) > 0),
    )
    const segundaMitad = delDia.filter(
      (movimiento) =>
        movimiento.tipo === 'pago' ||
        (movimiento.tipo === 'saldo' && aNumeroParaEnvio(movimiento.centavos) < 0),
    )

    for (const movimiento of primeraMitad) {
      saldo += aNumeroParaEnvio(movimiento.centavos)
    }
    for (const movimiento of segundaMitad) {
      const delta =
        movimiento.tipo === 'pago'
          ? -aNumeroParaEnvio(movimiento.centavos)
          : aNumeroParaEnvio(movimiento.centavos)
      const nuevo = saldo + delta
      if (nuevo < 0 && violacion === null) {
        violacion = { fecha }
      }
      saldo = nuevo
    }
  }

  return { saldo: centavosUsd(saldo), violacion }
}

/** Tope de un pago en dólares a esa fecha: el saldo causado antes de aplicarlo. */
export function saldoDivisaCausado(
  movimientos: readonly MovimientoDivisa[],
  fecha: string,
): CentavosUsd {
  if (!esFechaCivil(fecha)) {
    throw new RangeError(`No es una fecha civil válida: ${fecha}`)
  }
  return maximoCero(recorrerLibroDivisa(movimientos, fecha).saldo)
}

/**
 * Mayor pago en dólares que cabe en la fecha sin dejar ningún saldo negativo
 * en el resto del libro (P8). Un pago retroactivo puede romper un saldo
 * posterior aunque hoy haya deuda: se busca el tope exacto.
 */
export function topePagoDivisa(
  movimientos: readonly MovimientoDivisa[],
  fecha: string,
  maximo: CentavosUsd,
): CentavosUsd {
  const factible = (cantidad: number): boolean =>
    recorrerLibroDivisa(
      [
        ...movimientos,
        { id: '~nuevo-pago', tipo: 'pago', fecha, centavos: centavosUsd(cantidad) },
      ],
      null,
    ).violacion === null
  let bajo = 0
  let alto = aNumeroParaEnvio(maximo)
  let mejor = 0
  while (bajo <= alto) {
    const medio = Math.floor((bajo + alto) / 2)
    if (factible(medio)) {
      mejor = medio
      bajo = medio + 1
    } else {
      alto = medio - 1
    }
  }
  return centavosUsd(mejor)
}

/** Último día del periodo o hoy si es anterior (cierre para comparar saldos). */
export function fechaCierreDePeriodo(periodo: string, hoy: string): string {
  if (!esPeriodo(periodo)) {
    throw new RangeError(`Periodo inválido: ${periodo}`)
  }
  const finDeMes = fechaConDia(Number(periodo.slice(0, 4)), Number(periodo.slice(5, 7)), 31)
  return finDeMes < hoy ? finDeMes : hoy
}

export type FaltaDeuda = 'pesos' | 'dolares'

export type EstadoTarjetaDivisas = {
  estado: 'pagada' | 'pendiente' | 'vencida'
  falta: FaltaDeuda | null
}

/**
 * Estado del mes de una tarjeta con dólares (E10, S6). Cada deuda queda
 * liquidada en M si un pago de esa deuda cubre M o si su saldo al cierre de M
 * (o hoy si es anterior) es 0. Con pago de una sola deuda, `falta` nombra la
 * otra; sin ningún pago que cubra M la tarjeta no está pagada.
 */
export function estadoTarjetaConDivisas(entrada: {
  vencimiento: string
  hoy: string
  pesos: { liquidada: boolean; pagoCubreMes: boolean }
  dolares: { liquidada: boolean; pagoCubreMes: boolean }
}): EstadoTarjetaDivisas {
  const pesosLiquidada = entrada.pesos.pagoCubreMes || entrada.pesos.liquidada
  const dolaresLiquidada = entrada.dolares.pagoCubreMes || entrada.dolares.liquidada
  const hayPagoQueCubre = entrada.pesos.pagoCubreMes || entrada.dolares.pagoCubreMes

  if (hayPagoQueCubre && pesosLiquidada && dolaresLiquidada) {
    return { estado: 'pagada', falta: null }
  }

  const falta: FaltaDeuda | null = hayPagoQueCubre
    ? !pesosLiquidada && dolaresLiquidada
      ? 'pesos'
      : !dolaresLiquidada && pesosLiquidada
        ? 'dolares'
        : null
    : null

  return {
    estado: entrada.vencimiento < entrada.hoy ? 'vencida' : 'pendiente',
    falta,
  }
}
