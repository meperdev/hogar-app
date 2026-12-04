import { esPeriodo, periodoDe } from './agenda';
import { recorrerLibro, type LibroPasivo, type PagoLibro } from './deuda';
import {
  estadoTarjetaConDivisas,
  fechaCierreDePeriodo,
  esCero,
  maximoCero,
  recorrerLibroDivisa,
  type CentavosUsd,
  type FaltaDeuda,
  type MovimientoDivisa,
} from './dolares';
import { fechaConDia } from './fechas';

/**
 * Reglas de una tarjeta en modo mensual libre (S2-S4, C7-C8).
 *
 * Una tarjeta con `pagoLibreDesde` (fecha civil) deja de inventar cuotas: cada
 * mes se muestra su vencimiento (`diaPago` ajustado al último día del mes) y se
 * marca pagada con cualquier abono que cubra ese periodo. El dinero siempre
 * cuenta en el mes de la fecha del pago; `periodoCubierto` solo decide qué mes
 * queda pagado.
 */

export type PagoMes = PagoLibro & {
  pasivoId: string;
};

export type PagoDivisaMes = {
  id: string;
  fecha: string;
  centavos: CentavosUsd;
  /** Valor en pesos que salió de la cuenta al pagar los dólares (E11). */
  montoCop: number;
  registradoPor: string;
  /** Mes que cubre; ausente/null = el de `fecha` (C2). */
  periodoCubierto?: string | null | undefined;
};

export type LibroMes = {
  pasivoId: string;
  tipo: 'tarjeta' | 'credito' | 'deuda';
  ambito: 'hogar' | 'personal';
  ownerMiembroId: string | null;
  /** Día de pago de la tarjeta; `null` en deudas y créditos. */
  diaPago: number | null;
  /** `null` = comportamiento anterior (cuotas por compra). */
  pagoLibreDesde: string | null;
  libro: LibroPasivo;
  /** Libro de dólares de la tarjeta (E2); ausente/null = sin soporte de dólares. */
  dolares?: {
    movimientos: MovimientoDivisa[];
    pagos: PagoDivisaMes[];
    /** `false` = la tarjeta tiene los dólares apagados: `falta` nunca los nombra. */
    habilitado: boolean;
  } | null | undefined;
};

export type EstadoTarjetaMes = 'pagada' | 'pendiente' | 'vencida';

export type ItemTarjetaMesDominio = {
  periodo: string;
  fechaVencimiento: string;
  estado: EstadoTarjetaMes;
  montoPagado: number;
  pagos: PagoLibro[];
  saldoPendiente: number;
  /** Solo en tarjetas con dólares: pagos en dólares que cubren el periodo. */
  pagosDolares?: PagoDivisaMes[] | undefined;
  /** Solo en tarjetas con dólares: deuda que sigue abierta en el periodo (E10). */
  falta?: FaltaDeuda | null | undefined;
};

export type AbonoMesDominio = {
  pasivoId: string;
  pago: PagoMes;
};

export type AbonoDivisaMesDominio = {
  pasivoId: string;
  pago: PagoDivisaMes;
};

function anioYMes(periodo: string): { anio: number; mes: number } {
  if (!esPeriodo(periodo)) {
    throw new RangeError(`Periodo inválido: ${periodo}`);
  }
  return { anio: Number(periodo.slice(0, 4)), mes: Number(periodo.slice(5, 7)) };
}

/** Mes que cubre un pago: el explícito o el de su fecha (C2). */
export function periodoCubiertoDePago(pago: {
  fecha: string;
  periodoCubierto?: string | null | undefined;
}): string {
  return pago.periodoCubierto ?? periodoDe(pago.fecha);
}

function pagoCubre(pago: PagoLibro, periodo: string): boolean {
  return pago.tipo === 'abono' && periodoCubiertoDePago(pago) === periodo;
}

const ordenPagos = (a: PagoLibro, b: PagoLibro): number =>
  a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id);

/**
 * Ítem mensual de una tarjeta libre (C7). `null` si la tarjeta no está en modo
 * libre, si el vencimiento del mes es anterior a `pagoLibreDesde` y ningún pago
 * cubre el mes, o si falta el día de pago.
 */
export function itemTarjetaMes(
  tarjeta: Pick<LibroMes, 'diaPago' | 'pagoLibreDesde' | 'libro' | 'dolares'>,
  periodo: string,
  hoy: string,
): ItemTarjetaMesDominio | null {
  if (tarjeta.pagoLibreDesde === null || tarjeta.diaPago === null) {
    return null;
  }
  const { anio, mes } = anioYMes(periodo);
  const fechaVencimiento = fechaConDia(anio, mes, tarjeta.diaPago);
  const pagosCubren = tarjeta.libro.pagos.filter((pago) => pagoCubre(pago, periodo)).sort(ordenPagos);
  const pagosDolares =
    tarjeta.dolares === undefined || tarjeta.dolares === null
      ? []
      : tarjeta.dolares.pagos
          .filter((pago) => periodoCubiertoDePago(pago) === periodo)
          .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  const existe =
    fechaVencimiento >= tarjeta.pagoLibreDesde ||
    pagosCubren.length > 0 ||
    pagosDolares.length > 0;
  if (!existe) {
    return null;
  }
  const estado: EstadoTarjetaMes =
    pagosCubren.length > 0 ? 'pagada' : fechaVencimiento < hoy ? 'vencida' : 'pendiente';
  const item: ItemTarjetaMesDominio = {
    periodo,
    fechaVencimiento,
    estado,
    montoPagado: pagosCubren.reduce((total, pago) => total + pago.monto, 0),
    pagos: pagosCubren,
    // S8: el saldo de la deuda abierta es información, no el monto del mes.
    saldoPendiente: Math.max(0, recorrerLibro(tarjeta.libro, null).saldo),
  };
  if (tarjeta.dolares !== undefined && tarjeta.dolares !== null) {
    const cierre = fechaCierreDePeriodo(periodo, hoy);
    const saldoPesos = Math.max(0, recorrerLibro(tarjeta.libro, cierre).saldo);
    const saldoDolares = maximoCero(recorrerLibroDivisa(tarjeta.dolares.movimientos, cierre).saldo);
    const conDivisas = estadoTarjetaConDivisas({
      vencimiento: fechaVencimiento,
      hoy,
      pesos: { liquidada: saldoPesos === 0, pagoCubreMes: pagosCubren.length > 0 },
      dolares: {
        // Apagados, la deuda en dólares no impide cerrar el mes.
        liquidada: !tarjeta.dolares.habilitado || esCero(saldoDolares),
        pagoCubreMes: pagosDolares.length > 0,
      },
    });
    item.estado = conDivisas.estado;
    item.falta =
      !tarjeta.dolares.habilitado && conDivisas.falta === 'dolares'
        ? null
        : conDivisas.falta;
    item.pagosDolares = pagosDolares;
    item.montoPagado += pagosDolares.reduce((total, pago) => total + pago.montoCop, 0);
  }
  return item;
}

function visible(
  libro: LibroMes,
  actorId: string,
  incluirPersonales: boolean,
): boolean {
  return (
    libro.ambito === 'hogar' ||
    (incluirPersonales && libro.ownerMiembroId === actorId)
  );
}

/**
 * Pagos de un mes (C11, reemplaza el total de C8): todo pago (abono o saldo a
 * favor, con o sin cuota enlazada) de un libro visible cuya fecha cae en el
 * periodo. `abonos` trae los que no están ya representados por un ítem de
 * tarjeta del mismo mes (otras deudas, o un pago que cubre otro mes), más
 * cualquier saldo a favor, para no duplicarlos en la lista de Pagadas.
 */
export function pagosDelMes(
  libros: LibroMes[],
  opciones: {
    periodo: string;
    actorId: string;
    incluirPersonales: boolean;
    hoy: string;
  },
): { total: number; abonos: AbonoMesDominio[]; abonosDivisa: AbonoDivisaMesDominio[] } {
  if (!esPeriodo(opciones.periodo)) {
    throw new RangeError(`Periodo inválido: ${opciones.periodo}`);
  }
  let total = 0;
  const abonos: AbonoMesDominio[] = [];
  const abonosDivisa: AbonoDivisaMesDominio[] = [];

  for (const libro of libros) {
    if (!visible(libro, opciones.actorId, opciones.incluirPersonales)) {
      continue;
    }
    for (const pago of libro.dolares?.pagos ?? []) {
      if (periodoDe(pago.fecha) !== opciones.periodo) continue;
      // S5: un pago en dólares suma su valor en pesos una sola vez, por su fecha.
      total += pago.montoCop;
      // Igual que un abono en pesos (C11): si ya está en el ítem de la tarjeta
      // de ese mes, no se repite en la lista de Pagadas.
      const cubierto = periodoCubiertoDePago(pago);
      const representadoPorTarjeta =
        cubierto === opciones.periodo &&
        itemTarjetaMes(libro, opciones.periodo, opciones.hoy) !== null;
      if (!representadoPorTarjeta) {
        abonosDivisa.push({ pasivoId: libro.pasivoId, pago });
      }
    }
    const pagosFecha = libro.libro.pagos.filter(
      (pago) => periodoDe(pago.fecha) === opciones.periodo,
    );
    for (const pago of pagosFecha) {
      // C11: cada pago cuenta una sola vez por su fecha; nunca el capital FIFO.
      total += pago.monto;
      // Un pago enlazado a una cuota ya se ve como el ítem de esa cuota.
      if (pago.cuotaId !== null) {
        continue;
      }
      const cubierto = periodoCubiertoDePago(pago);
      const representadoPorTarjeta =
        pago.tipo === 'abono' &&
        cubierto === opciones.periodo &&
        itemTarjetaMes(libro, opciones.periodo, opciones.hoy) !== null;
      if (!representadoPorTarjeta) {
        abonos.push({ pasivoId: libro.pasivoId, pago: { ...pago, pasivoId: libro.pasivoId } });
      }
    }
  }

  abonos.sort(
    (a, b) =>
      b.pago.fecha.localeCompare(a.pago.fecha) || b.pago.id.localeCompare(a.pago.id),
  );
  abonosDivisa.sort(
    (a, b) =>
      b.pago.fecha.localeCompare(a.pago.fecha) || b.pago.id.localeCompare(a.pago.id),
  );
  return { total, abonos, abonosDivisa };
}
