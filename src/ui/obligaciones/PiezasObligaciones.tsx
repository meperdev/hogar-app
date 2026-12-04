import type { Ambito, ItemAgenda, Titular } from '../../app/obligaciones'
import { CERO_USD, esCero, formatearDolares, sumar, type CentavosUsd } from '../../domain/dolares'
import { formatearPesos } from '../../domain/pesos'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import { BotonEnlace, Estado, Insignia, MenuAcciones, Monto, Panel, type TonoEstado } from '../sistema'
import { Editar, Papelera, Tarjeta } from '../Iconos'
import { nombreMesPeriodoEs } from '../periodos'
export { desplazarPeriodo, formatearPeriodoEs, nombreMesPeriodoEs } from '../periodos'

export function diasEntreFechasCiviles(desdeIso: string, hastaIso: string): number | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(desdeIso)
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hastaIso)
  if (!a || !b) return null
  return Math.round(
    (Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3])) - Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]))) / 86_400_000,
  )
}

export function parsearPorcentajeEs(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.')
  if (!limpio || !/^\d+(\.\d+)?$/.test(limpio)) return null
  const valor = Number(limpio)
  return Number.isFinite(valor) && valor >= 0 ? valor : null
}

export function etiquetaTipoPasivo(tipo: 'tarjeta' | 'credito' | 'deuda'): string {
  if (tipo === 'tarjeta') return 'Tarjeta de crédito'
  if (tipo === 'credito') return 'Crédito libre'
  return 'Deuda externa'
}

export function etiquetaAmbitoTitular(ambito: Ambito, titular: Titular): string {
  return `${ambito === 'hogar' ? 'Hogar' : 'Personal'} · titular ${titular.tipo === 'hogar' ? 'Hogar' : titular.nombre}`
}

export function montoPendienteItem(item: ItemAgenda): number {
  if (item.tipo === 'cuota') return item.restante
  if (item.tipo === 'obligacion') return item.montoEstimado ?? 0
  // La tarjeta libre no inventa monto del mes; el abono ya está pagado.
  return 0
}

export function montoPagadoItem(item: ItemAgenda): number {
  if (item.tipo === 'cuota') return item.pagoEnlazado?.monto ?? 0
  if (item.tipo === 'obligacion') return item.pago?.monto ?? 0
  if (item.tipo === 'tarjeta') return item.montoPagado
  return item.monto
}

function estadoDelItem(
  item: ItemAgenda,
  dias: number | null,
): { tono: TonoEstado; texto: string } {
  if (item.estado === 'pagada') return { tono: 'activo', texto: 'Pagado' }
  if (item.estado === 'vencida') {
    const atraso = dias !== null && dias < 0 ? Math.abs(dias) : null
    return {
      tono: 'vencido',
      texto: atraso ? `Vencida hace ${atraso} ${atraso === 1 ? 'día' : 'días'}` : 'Vencida',
    }
  }
  if (item.tipo === 'cuota' && item.estado === 'parcial') {
    return { tono: 'pendiente', texto: `Parcial, faltan ${formatearPesos(item.restante)}` }
  }
  if (dias === 0) return { tono: 'pendiente', texto: 'Vence hoy' }
  if (dias !== null && dias > 0) {
    return { tono: 'neutro', texto: `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}` }
  }
  return { tono: 'neutro', texto: 'Pendiente' }
}

function estadoDeTarjeta(
  estado: 'pagada' | 'pendiente' | 'vencida',
  dias: number | null,
): { tono: TonoEstado; texto: string } {
  if (estado === 'pagada') return { tono: 'activo', texto: 'Pagado' }
  if (estado === 'vencida') {
    const atraso = dias !== null && dias < 0 ? Math.abs(dias) : null
    return {
      tono: 'vencido',
      texto: atraso ? `Vencida hace ${atraso} ${atraso === 1 ? 'día' : 'días'}` : 'Vencida',
    }
  }
  if (dias === 0) return { tono: 'pendiente', texto: 'Vence hoy' }
  if (dias === 1) return { tono: 'neutro', texto: 'Vence mañana' }
  if (dias !== null && dias > 1) return { tono: 'neutro', texto: `Vence en ${dias} días` }
  return { tono: 'neutro', texto: 'Pendiente' }
}

export type AccionesTarjetaMes = {
  onEditar: () => void
  onActualizarSaldo: () => void
  onEliminar: () => void
  eliminando?: boolean | undefined
}

export function TarjetaItemAgenda({
  item,
  hoy,
  acciones,
}: {
  item: ItemAgenda
  hoy: string
  acciones?: AccionesTarjetaMes | undefined
}) {
  const dias = diasEntreFechasCiviles(hoy, item.fechaVencimiento)

  if (item.tipo === 'tarjeta') {
    const pagada = item.estado === 'pagada'
    const estado = estadoDeTarjeta(item.estado, dias)
    const titular = item.titular.tipo === 'miembro' ? item.titular.nombre : 'Hogar'
    const ultimoPago = item.pagos.length > 0 ? item.pagos[item.pagos.length - 1]! : null
    const sumaDolares = item.pagosDolares.reduce<CentavosUsd>(
      (acumulado, pago) => sumar(acumulado, pago.centavos),
      CERO_USD,
    )
    const dolaresPagados = !esCero(sumaDolares)
    const pagadoEnPesos = item.pagos.reduce((acumulado, pago) => acumulado + pago.monto, 0)
    const lineaPagado = [
      pagadoEnPesos > 0 ? `Pagaste ${formatearPesos(pagadoEnPesos)}` : '',
      dolaresPagados ? `Pagaste ${formatearDolares(sumaDolares)}` : '',
    ].filter(Boolean).join(' y ')
    const estadoConFalta =
      !pagada && item.falta
        ? {
            tono: item.estado === 'vencida' ? ('vencido' as const) : ('pendiente' as const),
            texto: `Falta pagar ${item.falta === 'dolares' ? 'dólares' : 'pesos'}`,
          }
        : estado
    const fechasPagos = [
      ...item.pagos.map((pago) => pago.fecha),
      ...item.pagosDolares.map((pago) => pago.fecha),
    ].sort()
    const totalPagos = item.pagos.length + item.pagosDolares.length
    const metaPagada =
      totalPagos > 1
        ? `${totalPagos} pagos · último ${formatearFechaCortaEs(fechasPagos[fechasPagos.length - 1]!)}${dolaresPagados ? ` · incluye ${formatearDolares(sumaDolares)}` : ''}`
        : ultimoPago
          ? `${formatearFechaCortaEs(ultimoPago.fecha)} · ${ultimoPago.registradoPor}${dolaresPagados ? ` · incluye ${formatearDolares(sumaDolares)}` : ''}`
          : dolaresPagados
            ? `Pagado · ${titular} · incluye ${formatearDolares(sumaDolares)}`
            : `Pagado · ${titular}`
    return (
      <li className="min-w-0">
        <Panel className="flex h-full flex-col gap-2.5">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <h3 className="m-0 min-w-0 flex-1 text-base font-medium leading-snug break-words text-hogar-tinta">
              {item.nombre}
            </h3>
            {pagada ? (
              <Monto valor={item.montoPagado} tamano="md" className="shrink-0" />
            ) : null}
            {acciones ? (
              <MenuAcciones
                etiqueta={`Acciones de ${item.nombre}`}
                className="-my-2.5 -mr-2"
                items={[
                  { etiqueta: 'Editar', ariaLabel: `Editar ${item.nombre}`, icono: <Editar />, onSelect: acciones.onEditar },
                  {
                    etiqueta: 'Actualizar saldo',
                    ariaLabel: `Actualizar saldo de ${item.nombre}`,
                    icono: <Tarjeta />,
                    onSelect: acciones.onActualizarSaldo,
                  },
                  {
                    etiqueta: 'Eliminar',
                    ariaLabel: `Eliminar ${item.nombre}`,
                    icono: <Papelera />,
                    peligro: true,
                    deshabilitado: acciones.eliminando,
                    onSelect: acciones.onEliminar,
                  },
                ]}
              />
            ) : null}
          </div>

          {pagada ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <Estado tono={estado.tono}>{estado.texto}</Estado>
              <span className="min-w-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                {metaPagada}
              </span>
            </div>
          ) : (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <Estado tono={estadoConFalta.tono}>{estadoConFalta.texto}</Estado>
                <span className="min-w-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                  {`Vence el ${formatearFechaCortaEs(item.fechaVencimiento)} · ${titular}`}
                </span>
              </div>
              {lineaPagado ? (
                <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
                  {lineaPagado}
                </p>
              ) : null}
              <BotonEnlace
                to={`/obligaciones/pagar/pasivo/${encodeURIComponent(item.pasivoId)}?periodo=${encodeURIComponent(item.periodo)}`}
                variante="secundario"
                anchoCompleto
                className="mt-auto"
              >
                Registrar pago
              </BotonEnlace>
            </>
          )}
        </Panel>
      </li>
    )
  }

  if (item.tipo === 'abono') {
    const cubreOtroMes =
      item.periodoCubierto !== null && item.periodoCubierto !== item.fecha.slice(0, 7)
    return (
      <li className="min-w-0">
        <Panel className="flex h-full flex-col gap-2.5">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <h3 className="m-0 min-w-0 text-base font-medium leading-snug break-words text-hogar-tinta">
              {item.pasivoNombre}
            </h3>
            <Monto valor={item.monto} tamano="md" className="shrink-0" />
          </div>
          <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
            {item.centavosUsd !== null && item.centavosUsd !== undefined
              ? cubreOtroMes
                ? `Abono en dólares · ${formatearDolares(item.centavosUsd)} · cubre ${nombreMesPeriodoEs(item.periodoCubierto!)}`
                : `Abono en dólares · ${formatearDolares(item.centavosUsd)} · ${formatearFechaCortaEs(item.fecha)} · ${item.registradoPor}`
              : cubreOtroMes
                ? `Abono · cubre ${nombreMesPeriodoEs(item.periodoCubierto!)}`
                : `Abono · ${formatearFechaCortaEs(item.fecha)} · ${item.registradoPor}`}
          </p>
        </Panel>
      </li>
    )
  }

  const estado = estadoDelItem(item, dias)
  const esPagada = item.estado === 'pagada'
  const esCuota = item.tipo === 'cuota'

  const titulo = esCuota
    ? item.nCuotas > 0
      ? `Cuota ${item.numero}/${item.nCuotas} · ${item.descripcion}`
      : item.descripcion
    : item.nombre

  const alcance = esCuota ? etiquetaAmbitoTitular(item.ambito, item.titular) : 'Hogar'
  const meta = esCuota
    ? esPagada && item.pagoEnlazado
      ? `${item.pasivoNombre} · ${alcance} · Pagó ${item.pagoEnlazado.registradoPor} el ${formatearFechaCortaEs(item.pagoEnlazado.fecha)}`
      : `${item.pasivoNombre} · ${alcance}`
    : esPagada && item.pago
      ? `${item.categoriaNombre} · ${alcance} · Pagada el ${formatearFechaCortaEs(item.pago.fecha)}`
      : `${item.categoriaNombre} · ${alcance}`

  const monto = esCuota
    ? esPagada
      ? (item.pagoEnlazado?.monto ?? item.capital + (item.interes ?? 0))
      : item.restante
    : item.pago
      ? item.pago.monto
      : (item.montoEstimado ?? null)

  const insignia =
    esCuota && item.interesOrigen === 'manual' ? (
      <Insignia variante="neutral">Interés manual</Insignia>
    ) : null

  const destinoPago = esCuota
    ? `/obligaciones/pagar/cuota/${encodeURIComponent(item.cuotaId)}`
    : `/obligaciones/pagar/obligacion/${encodeURIComponent(item.obligacionId)}`

  return (
    <li className="min-w-0">
      <Panel className="flex h-full flex-col gap-2.5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h3 className="m-0 min-w-0 text-base font-medium leading-snug break-words text-hogar-tinta">
            {titulo}
          </h3>
          {monto === null ? (
            <span className="shrink-0 text-base font-medium text-hogar-tinta-suave">
              Por definir
            </span>
          ) : (
            <Monto valor={monto} tamano="md" className="shrink-0" />
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Estado tono={estado.tono}>{estado.texto}</Estado>
          <span className="min-w-0 text-xs leading-snug break-words text-hogar-tinta-suave">
            {meta}
          </span>
          {insignia}
        </div>

        {!esPagada ? (
          <BotonEnlace to={destinoPago} variante="secundario" anchoCompleto className="mt-auto">
            Registrar pago
          </BotonEnlace>
        ) : null}

        {esPagada && !esCuota && item.pago && !item.pago.fecha.startsWith(item.periodo) ? (
          <p className="m-0 text-xs leading-snug break-words text-hogar-tinta-suave">
            Cerró {nombreMesPeriodoEs(item.periodo)} en agenda; sumó al consumo en la fecha de pago (
            {formatearFechaCortaEs(item.pago.fecha)}).
          </p>
        ) : null}
      </Panel>
    </li>
  )
}
