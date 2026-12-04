import { esPeriodo, periodoDe } from './agenda'
import type { CentavosUsd } from './dolares'
import { formatearPorcentaje } from './balance'
import { pesos } from './pesos'

export type FiltroAmbitoGastos = 'hogar' | 'personal' | 'todos'
export type TipoMedioGasto = 'efectivo' | 'cuenta' | 'tarjeta' | 'prestamo' | 'otro'

export type CompraGasto = {
  id: string
  fecha: string
  creadoEn?: string | undefined
  descripcion: string
  montoTotal: number
  categoriaId: string
  ambito: 'hogar' | 'personal'
  miembroId: string | null
  pagoTipo: 'contado' | 'financiado'
  medioDePagoId: string | null
  financiadaPorPasivoId: string | null
  obligacionId: string | null
  registradoPor: string
  origen: 'manual' | 'qr' | 'ocr' | 'correo'
  /** Compra en dólares: su valor en centavos, para mostrarlo aparte (S3). */
  centavosUsd?: CentavosUsd | null | undefined
  /** Tarjeta de una compra en dólares, tomada de su movimiento (P4). */
  pasivoUsdId?: string | null | undefined
}

export type CategoriaGasto = {
  id: string
  nombre: string
  icono: string | null
  orden: number
  activa?: boolean | undefined
}

export type MedioGasto = {
  id: string
  nombre: string
  tipo: 'efectivo' | 'cuenta'
  ownerMiembroId?: string | null | undefined
  activo?: boolean | undefined
  orden?: number | undefined
}

export type PasivoGasto = {
  id: string
  nombre: string
  tipo: 'tarjeta' | 'credito' | 'deuda'
  ownerMiembroId?: string | null | undefined
}

export type PlanCompraGasto = {
  compraId: string
  pasivoId: string
  nCuotas: number | null
}

export type MiembroGasto = {
  id: string
  nombre: string
}

export type PagoDeudaGasto = {
  id: string
  pasivoId: string
  pasivoNombre: string
  pasivoTipo: 'tarjeta' | 'credito' | 'deuda'
  pasivoAmbito: 'hogar' | 'personal'
  pasivoOwnerMiembroId: string | null
  tipo: 'abono' | 'saldo_a_favor'
  monto: number
  fecha: string
  medioDePagoId: string | null
  registradoPor: string
  nota: string | null
  incluirEnGastos?: boolean | undefined
  categoriaGastoId?: string | null | undefined
  creadoEn?: string | undefined
  /** Pago en dólares: centavos de dólar que redujeron esa deuda (S3). */
  centavosUsd?: CentavosUsd | null | undefined
}

export type AbonoDeudaGasto = {
  id: string
  fecha: string
  pasivoNombre: string
  pasivoTipo: 'tarjeta' | 'credito' | 'deuda'
  ambito: 'hogar' | 'personal'
  monto: number
  medioDePagoId?: string | null | undefined
  medioNombre: string
  medioTipo: TipoMedioGasto
  registradoPorNombre: string
  pagadoPorNombre?: string | undefined
  nota: string | null
  incluirEnGastos?: boolean | undefined
  categoriaGastoId?: string | null | undefined
  /** Pago en dólares: centavos de dólar, nunca sumados a los pesos (S3). */
  centavosUsd?: CentavosUsd | null | undefined
}

export type EntradaResumenGastos = {
  periodo: string
  actorId: string
  ambito: FiltroAmbitoGastos
  compras: CompraGasto[]
  categorias: CategoriaGasto[]
  medios: MedioGasto[]
  pasivos: PasivoGasto[]
  planes: PlanCompraGasto[]
  miembros: MiembroGasto[]
  pagosDeuda?: PagoDeudaGasto[] | undefined
}

export type CategoriaResumenGasto = {
  categoriaId: string
  nombre: string
  icono: string | null
  total: number
  cantidad: number
  pctTexto: string
  proporcionPct: number
}

export type MovimientoGasto = {
  id: string
  fecha: string
  creadoEn?: string | undefined
  descripcion: string
  montoTotal: number
  categoriaId: string
  categoriaNombre: string
  categoriaIcono: string | null
  ambito: 'hogar' | 'personal'
  pagoTipo: 'contado' | 'financiado'
  medioDePagoId: string | null
  financiadaPorPasivoId: string | null
  obligacionId: string | null
  medioNombre: string
  medioTipo: TipoMedioGasto
  cuotas: number | null
  registradoPorNombre: string
  pagadoPorNombre?: string | undefined
  esAbonoDeuda?: boolean | undefined
  pasivoNombre?: string | undefined
  nota?: string | null | undefined
  origen: 'manual' | 'qr' | 'ocr' | 'correo'
  /** Compra o abono en dólares: centavos de dólar, aparte del monto en COP. */
  centavosUsd?: CentavosUsd | null | undefined
}

export type ComparativaMesAnterior = {
  totalAnterior: number
  diferencia: number
  pctTexto: string
}

export type ResumenGastosMes = {
  periodo: string
  ambito: FiltroAmbitoGastos
  total: number
  cantidadCompras: number
  promedioPorCompra: number
  comparativaAnterior: ComparativaMesAnterior | null
  categorias: CategoriaResumenGasto[]
  movimientos: MovimientoGasto[]
  abonosDeuda?: AbonoDeudaGasto[] | undefined
  totalAbonosDeuda?: number | undefined
  categoriasDisponibles: CategoriaGasto[]
  mediosDisponibles: MedioGasto[]
}

export function periodoAnterior(periodo: string): string {
  if (!esPeriodo(periodo)) {
    throw new RangeError(`Periodo inválido: ${periodo}`)
  }
  const anio = Number(periodo.slice(0, 4))
  const mes = Number(periodo.slice(5, 7))
  if (mes === 1) {
    return `${String(anio - 1).padStart(4, '0')}-12`
  }
  return `${String(anio).padStart(4, '0')}-${String(mes - 1).padStart(2, '0')}`
}

function compraEnAmbito(
  compra: CompraGasto,
  ambito: FiltroAmbitoGastos,
  actorId: string,
): boolean {
  if (ambito === 'hogar') return compra.ambito === 'hogar'
  if (ambito === 'personal') {
    return compra.ambito === 'personal' && compra.miembroId === actorId
  }
  return (
    compra.ambito === 'hogar' ||
    (compra.ambito === 'personal' && compra.miembroId === actorId)
  )
}

function resolverMedioMovimiento(
  compra: CompraGasto,
  mediosPorId: Map<string, MedioGasto>,
  pasivosPorId: Map<string, PasivoGasto>,
  planesPorCompraId: Map<string, PlanCompraGasto>,
): { medioNombre: string; medioTipo: TipoMedioGasto; cuotas: number | null } {
  if (compra.pagoTipo === 'contado' && compra.medioDePagoId) {
    const medio = mediosPorId.get(compra.medioDePagoId)
    if (medio) {
      return { medioNombre: medio.nombre, medioTipo: medio.tipo, cuotas: null }
    }
  }
  if (compra.pasivoUsdId) {
    const pasivo = pasivosPorId.get(compra.pasivoUsdId)
    if (pasivo) {
      return { medioNombre: pasivo.nombre, medioTipo: 'tarjeta', cuotas: null }
    }
  }
  if (compra.financiadaPorPasivoId) {
    const pasivo = pasivosPorId.get(compra.financiadaPorPasivoId)
    if (pasivo) {
      return { medioNombre: pasivo.nombre, medioTipo: 'prestamo', cuotas: null }
    }
  }
  const plan = planesPorCompraId.get(compra.id)
  if (plan) {
    const pasivo = pasivosPorId.get(plan.pasivoId)
    return {
      medioNombre: pasivo?.nombre ?? 'Tarjeta / crédito',
      medioTipo: pasivo?.tipo === 'tarjeta' ? 'tarjeta' : 'prestamo',
      cuotas: plan.nCuotas,
    }
  }
  return { medioNombre: 'Medio de pago', medioTipo: 'otro', cuotas: null }
}

function resolverPagadoPorCompra(
  compra: CompraGasto,
  mediosPorId: Map<string, MedioGasto>,
  pasivosPorId: Map<string, PasivoGasto>,
  planesPorCompraId: Map<string, PlanCompraGasto>,
  miembrosPorId: Map<string, string>,
  fallbackNombre: string,
): string {
  if (compra.pagoTipo === 'contado' && compra.medioDePagoId) {
    const medio = mediosPorId.get(compra.medioDePagoId)
    if (medio && medio.ownerMiembroId !== undefined) {
      return medio.ownerMiembroId === null
        ? 'Fondo común'
        : (miembrosPorId.get(medio.ownerMiembroId) ?? fallbackNombre)
    }
  }
  if (compra.pasivoUsdId) {
    const pasivo = pasivosPorId.get(compra.pasivoUsdId)
    if (pasivo && pasivo.ownerMiembroId !== undefined) {
      return pasivo.ownerMiembroId === null
        ? 'Hogar'
        : (miembrosPorId.get(pasivo.ownerMiembroId) ?? fallbackNombre)
    }
  }
  const pasivoId = compra.financiadaPorPasivoId ?? planesPorCompraId.get(compra.id)?.pasivoId
  if (pasivoId) {
    const pasivo = pasivosPorId.get(pasivoId)
    if (pasivo && pasivo.ownerMiembroId !== undefined) {
      return pasivo.ownerMiembroId === null
        ? 'Hogar'
        : (miembrosPorId.get(pasivo.ownerMiembroId) ?? fallbackNombre)
    }
  }
  return fallbackNombre
}

function resolverPagadoPorMedio(
  medio: MedioGasto | undefined,
  miembrosPorId: Map<string, string>,
  fallbackNombre: string,
): string {
  if (medio && medio.ownerMiembroId !== undefined) {
    return medio.ownerMiembroId === null
      ? 'Fondo común'
      : (miembrosPorId.get(medio.ownerMiembroId) ?? fallbackNombre)
  }
  return fallbackNombre
}

/**
 * Resume los gastos del mes por categoría y lista cada compra una sola vez
 * en su fecha civil (sin doble conteo de cuotas ni pagos a pasivos).
 */
export function calcularResumenGastos(entrada: EntradaResumenGastos): ResumenGastosMes {
  if (!esPeriodo(entrada.periodo)) {
    throw new RangeError(`Periodo inválido: ${entrada.periodo}`)
  }

  const prevPeriodo = periodoAnterior(entrada.periodo)
  const categoriasPorId = new Map(entrada.categorias.map((c) => [c.id, c]))
  const mediosPorId = new Map(entrada.medios.map((m) => [m.id, m]))
  const pasivosPorId = new Map(entrada.pasivos.map((p) => [p.id, p]))
  const planesPorCompraId = new Map(entrada.planes.map((pl) => [pl.compraId, pl]))
  const miembrosPorId = new Map(entrada.miembros.map((m) => [m.id, m.nombre]))

  let total = 0
  let totalAnterior = 0
  const gruposCategoria = new Map<
    string,
    { categoriaId: string; nombre: string; icono: string | null; total: number; cantidad: number }
  >()
  const movimientos: MovimientoGasto[] = []

  const agregarAGrupoCategoria = (categoriaId: string, monto: number) => {
    const categoria = categoriasPorId.get(categoriaId)
    const categoriaNombre = categoria?.nombre ?? 'Otro'
    const categoriaIcono = categoria?.icono ?? null
    const grupo = gruposCategoria.get(categoriaId) ?? {
      categoriaId,
      nombre: categoriaNombre,
      icono: categoriaIcono,
      total: 0,
      cantidad: 0,
    }
    grupo.total += monto
    grupo.cantidad += 1
    gruposCategoria.set(categoriaId, grupo)
    return { categoriaNombre, categoriaIcono }
  }

  for (const compra of entrada.compras) {
    if (!compraEnAmbito(compra, entrada.ambito, entrada.actorId)) continue

    const periodoCompra = periodoDe(compra.fecha)
    const monto = pesos(compra.montoTotal)

    if (periodoCompra === prevPeriodo) {
      totalAnterior += monto
      continue
    }

    if (periodoCompra !== entrada.periodo) continue

    total += monto

    const { categoriaNombre, categoriaIcono } = agregarAGrupoCategoria(compra.categoriaId, monto)

    const medioResuelto = resolverMedioMovimiento(
      compra,
      mediosPorId,
      pasivosPorId,
      planesPorCompraId,
    )
    const registradoPorNombre = miembrosPorId.get(compra.registradoPor) ?? 'Miembro'
    const pagadoPorNombre = resolverPagadoPorCompra(
      compra,
      mediosPorId,
      pasivosPorId,
      planesPorCompraId,
      miembrosPorId,
      registradoPorNombre,
    )

    movimientos.push({
      id: compra.id,
      fecha: compra.fecha,
      creadoEn: compra.creadoEn,
      descripcion: compra.descripcion,
      montoTotal: monto,
      categoriaId: compra.categoriaId,
      categoriaNombre,
      categoriaIcono,
      ambito: compra.ambito,
      pagoTipo: compra.pagoTipo,
      medioDePagoId: compra.medioDePagoId,
      financiadaPorPasivoId: compra.financiadaPorPasivoId,
      obligacionId: compra.obligacionId,
      medioNombre: medioResuelto.medioNombre,
      medioTipo: medioResuelto.medioTipo,
      cuotas: medioResuelto.cuotas,
      registradoPorNombre,
      pagadoPorNombre,
      origen: compra.origen,
      ...(compra.centavosUsd != null ? { centavosUsd: compra.centavosUsd } : {}),
    })
  }

  // Los abonos pueden contarse en Gastos explícitamente (incluirEnGastos) o verse aparte en abonosDeuda.
  const abonosDeuda: AbonoDeudaGasto[] = []
  let totalAbonosDeuda = 0
  for (const pago of entrada.pagosDeuda ?? []) {
    if (pago.tipo !== 'abono') continue
    const periodoPago = periodoDe(pago.fecha)
    const visibleEnAmbito =
      entrada.ambito === 'hogar'
        ? pago.pasivoAmbito === 'hogar'
        : entrada.ambito === 'personal'
          ? pago.pasivoAmbito === 'personal' && pago.pasivoOwnerMiembroId === entrada.actorId
          : pago.pasivoAmbito === 'hogar' ||
            (pago.pasivoAmbito === 'personal' && pago.pasivoOwnerMiembroId === entrada.actorId)
    if (!visibleEnAmbito) continue

    const montoAbono = pesos(pago.monto)
    const esGastoIncluido = Boolean(pago.incluirEnGastos && pago.categoriaGastoId)

    if (esGastoIncluido) {
      if (periodoPago === prevPeriodo) {
        totalAnterior += montoAbono
        continue
      }
      if (periodoPago !== entrada.periodo) continue

      const categoriaId = pago.categoriaGastoId!
      const { categoriaNombre, categoriaIcono } = agregarAGrupoCategoria(categoriaId, montoAbono)
      const medio = pago.medioDePagoId ? mediosPorId.get(pago.medioDePagoId) : undefined
      const registradoPorNombre = miembrosPorId.get(pago.registradoPor) ?? 'Miembro'
      const pagadoPorNombre = resolverPagadoPorMedio(medio, miembrosPorId, registradoPorNombre)
      total += montoAbono

      movimientos.push({
        id: pago.id,
        fecha: pago.fecha,
        creadoEn: pago.creadoEn,
        descripcion: pago.nota
          ? `Abono · ${pago.pasivoNombre} · ${pago.nota}`
          : `Abono · ${pago.pasivoNombre}`,
        montoTotal: montoAbono,
        categoriaId,
        categoriaNombre,
        categoriaIcono,
        ambito: pago.pasivoAmbito,
        pagoTipo: 'contado',
        medioDePagoId: pago.medioDePagoId,
        financiadaPorPasivoId: null,
        obligacionId: null,
        medioNombre: medio?.nombre ?? 'Medio de pago',
        medioTipo: medio?.tipo ?? 'otro',
        cuotas: null,
        registradoPorNombre,
        pagadoPorNombre,
        esAbonoDeuda: true,
        pasivoNombre: pago.pasivoNombre,
        nota: pago.nota,
        origen: 'manual',
        ...(pago.centavosUsd != null ? { centavosUsd: pago.centavosUsd } : {}),
      })
      continue
    }

    if (periodoPago !== entrada.periodo) continue

    const medio = pago.medioDePagoId ? mediosPorId.get(pago.medioDePagoId) : undefined
    const registradoPorNombre = miembrosPorId.get(pago.registradoPor) ?? 'Miembro'
    const pagadoPorNombre = resolverPagadoPorMedio(medio, miembrosPorId, registradoPorNombre)
    totalAbonosDeuda += montoAbono
    abonosDeuda.push({
      id: pago.id,
      fecha: pago.fecha,
      pasivoNombre: pago.pasivoNombre,
      pasivoTipo: pago.pasivoTipo,
      ambito: pago.pasivoAmbito,
      monto: montoAbono,
      medioDePagoId: pago.medioDePagoId,
      medioNombre: medio?.nombre ?? 'Medio de pago',
      medioTipo: medio?.tipo ?? 'otro',
      registradoPorNombre,
      pagadoPorNombre,
      nota: pago.nota,
      incluirEnGastos: false,
      categoriaGastoId: null,
      ...(pago.centavosUsd != null ? { centavosUsd: pago.centavosUsd } : {}),
    })
  }

  const cantidadCompras = movimientos.length
  const promedioPorCompra = cantidadCompras > 0 ? Math.round(total / cantidadCompras) : 0

  const categorias: CategoriaResumenGasto[] = [...gruposCategoria.values()]
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))
    .map((g) => {
      const pct = total > 0 ? (g.total * 100) / total : 0
      return {
        categoriaId: g.categoriaId,
        nombre: g.nombre,
        icono: g.icono,
        total: g.total,
        cantidad: g.cantidad,
        pctTexto: formatearPorcentaje(pct),
        proporcionPct: pct,
      }
    })

  movimientos.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      (b.creadoEn ?? '').localeCompare(a.creadoEn ?? '') ||
      b.id.localeCompare(a.id),
  )

  const comparativaAnterior: ComparativaMesAnterior | null =
    totalAnterior > 0
      ? {
          totalAnterior,
          diferencia: total - totalAnterior,
          pctTexto: formatearPorcentaje((Math.abs(total - totalAnterior) * 100) / totalAnterior),
        }
      : null

  const categoriasDisponibles = entrada.categorias
    .filter((c) => c.activa !== false)
    .slice()
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))

  const mediosDisponibles = entrada.medios
    .filter((m) => m.activo !== false)
    .slice()
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, 'es'))

  abonosDeuda.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      b.monto - a.monto ||
      a.id.localeCompare(b.id),
  )

  return {
    periodo: entrada.periodo,
    ambito: entrada.ambito,
    total,
    cantidadCompras,
    promedioPorCompra,
    comparativaAnterior,
    categorias,
    movimientos,
    abonosDeuda,
    totalAbonosDeuda,
    categoriasDisponibles,
    mediosDisponibles,
  }
}
