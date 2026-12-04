import { equivalenciaTasa, estadoObligacion, instanciaObligacion, periodoDe, resumenMes } from '../domain/agenda'
import {
  aportePago,
  cargoCuota,
  estadosFifo,
  evaluarAbono,
  recorrerLibro,
  saldoPorCalendario,
  type LibroPasivo,
} from '../domain/deuda'
import { esFechaCivil, hoyCivil } from '../domain/fechas'
import {
  construirLotePago,
  construirLotePagoObligacion,
  construirLotePasivo,
  validarEntradaPasivo,
  type LoteObligaciones,
} from '../domain/loteObligaciones'
import { formatearPesos } from '../domain/pesos'
import { itemTarjetaMes, pagosDelMes, type LibroMes } from '../domain/tarjetasMes'
import {
  CERO_USD,
  comparar,
  esCero,
  formatearDolares,
  maximoCero,
  recorrerLibroDivisa,
  restar,
  topePagoDivisa,
  sumar,
  type CentavosUsd,
} from '../domain/dolares'
import type { AlcanceCompra } from './compraRapida'
import type {
  AgendaMes,
  BorradorPago,
  ControladorObligaciones,
  EditarPagoDivisaEntrada,
  EditarPagoEntrada,
  EditarPasivoEntrada,
  EdicionPasivo,
  EvaluacionPago,
  ItemAbonoMes,
  ItemAgenda,
  ItemCuota,
  ItemPasivoSaldo,
  ItemTarjetaMes,
  MedioPagoOpcion,
  Titular,
} from './obligaciones'
import { esRechazoLoteAjeno, MENSAJE_LOTE_AJENO } from './loteAjeno'

/** Filas visibles para el actor (RLS), tal como vienen de la base. */
export type DatosObligaciones = {
  /** Capacidades detectadas al leer; una copia vieja no las trae (N4, E12). */
  capacidades?: { dolares?: boolean } | undefined
  miembros: { id: string; nombre: string }[]
  categorias: { id: string; nombre: string }[]
  medios: { id: string; nombre: string; owner_miembro_id: string | null }[]
  pasivos: {
    id: string
    tipo: 'tarjeta' | 'credito' | 'deuda'
    nombre: string
    ambito: 'hogar' | 'personal'
    owner_miembro_id: string | null
    ultimos_4: string | null
    /** Campos opcionales: una copia local vieja sigue cargando (C10). */
    seq?: number | null | undefined
    tasa_tipo?: 'EA' | 'MV' | null | undefined
    tasa_ppm?: number | null | undefined
    dia_corte?: number | null | undefined
    dia_pago?: number | null | undefined
    cupo?: number | null | undefined
    pago_libre_desde?: string | null | undefined
    entidad?: string | null | undefined
    referencia?: string | null | undefined
    acreedor?: string | null | undefined
    /** `true` si la tarjeta tiene deuda en dólares (E1, E12). */
    dolares?: boolean | null | undefined
  }[]
  planes: {
    id: string
    pasivo_id: string
    compra_id: string | null
    fecha_inicio: string
    capital: number
    sistema: 'capital_fijo' | 'cuota_fija' | 'sin_calendario'
    n_cuotas: number | null
  }[]
  cuotas: { id: string; plan_id: string; numero: number; fecha_vencimiento: string; capital: number }[]
  costos: {
    id: string
    pasivo_id: string | null
    cuota_id: string | null
    monto: number
    fecha_causacion: string
    origen: 'calculado' | 'manual'
    seq: number
  }[]
  pagos: {
    id: string
    pasivo_id: string
    tipo: 'abono' | 'saldo_a_favor'
    cuota_id: string | null
    monto: number
    fecha: string
    medio_de_pago_id?: string | null | undefined
    registrado_por: string
    nota?: string | null | undefined
    incluir_en_gastos?: boolean | undefined
    categoria_gasto_id?: string | null | undefined
    periodo_cubierto?: string | null | undefined
  }[]
  obligaciones: {
    id: string
    nombre: string
    categoria_id: string
    monto_estimado: number | null
    dia_vencimiento: number
    periodicidad: 'mensual' | 'bimestral' | 'trimestral' | 'anual'
    mes_inicio: string
    activa: boolean
  }[]
  compras: {
    id: string
    fecha: string
    monto_total: number
    ambito: 'hogar' | 'personal'
    miembro_id: string | null
    descripcion: string
    obligacion_id: string | null
    periodo: string | null
  }[]
  /** Libro de dólares visible; ausente en una copia o base vieja (E12). */
  movimientosDivisa?: {
    id: string
    pasivo_id: string
    tipo: 'saldo' | 'compra' | 'pago'
    fecha: string
    centavos: CentavosUsd
    monto_cop: number | null
    compra_id?: string | null | undefined
    medio_de_pago_id?: string | null | undefined
    periodo_cubierto?: string | null | undefined
    nota?: string | null | undefined
    incluir_en_gastos?: boolean | undefined
    categoria_gasto_id?: string | null | undefined
    registrado_por: string
    seq?: number | null | undefined
  }[] | undefined
}

export type ResultadoEnvio =
  | { estado: 'aplicado' }
  | { estado: 'rechazado'; motivo: string; detalle?: string }

/** Puerto de datos: lecturas por RLS (con copia local) y envío por `sync_push_obligaciones`. */
export interface ObligacionesPort {
  cargar(): Promise<DatosObligaciones>
  enviar(lote: LoteObligaciones): Promise<ResultadoEnvio>
  editarPago?(entrada: EditarPagoEntrada): Promise<void>
  eliminarPago?(pagoId: string): Promise<void>
  editarPasivo?(entrada: EditarPasivoEntrada): Promise<void>
  actualizarSaldo?(entrada: {
    pasivoId: string
    saldoVisto: number
    saldoNuevo: number
    planId: string
    fecha: string
  }): Promise<void>
  actualizarSaldoDivisa?(entrada: {
    pasivoId: string
    saldoVisto: CentavosUsd
    saldoNuevo: CentavosUsd
    id: string
    fecha: string
  }): Promise<void>
  editarPagoDivisa?(entrada: EditarPagoDivisaEntrada): Promise<void>
  eliminarPagoDivisa?(pagoDivisaId: string): Promise<void>
  eliminarPasivo(pasivoId: string): Promise<{ accion: 'eliminado' | 'archivado' }>
  leerPreferencia(clave: string): Promise<string | null>
  guardarPreferencia(clave: string, valor: string): Promise<void>
}

export type DependenciasObligaciones = {
  port: ObligacionesPort
  alcance: AlcanceCompra
  ahora: () => Date
  nuevoId: () => string
}

export class ErrorObligaciones extends Error {
  readonly campo: string

  constructor(campo: string, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorObligaciones'
    this.campo = campo
  }
}

export function clavePreferenciaIncluirPersonales(miembroId: string): string {
  return `incluir_personales:${miembroId}`
}

/** Mensaje en español para un rechazo del servidor (la autoridad de I20). */
export function mensajeRechazo(r: { motivo: string; detalle?: string }): string {
  const detalle = r.detalle ?? ''
  if (esRechazoLoteAjeno(r)) return MENSAJE_LOTE_AJENO
  if (r.motivo === 'duplicado' && detalle.includes('cuota')) return '▲ Posible pago duplicado'
  if (r.motivo === 'duplicado' && detalle.includes('obligacion')) return 'Esa obligación ya está pagada en ese periodo'
  if (r.motivo === 'invalido' && (detalle.includes('saldo causado') || detalle.includes('excedente'))) {
    return '▲ Posible pago duplicado o sobrepago'
  }
  if (detalle.includes('la tarjeta no tiene deuda en dólares')) {
    return 'Esta tarjeta tiene los dólares apagados. Actívalos para hacer este cambio.'
  }
  if (detalle.includes('el pago supera la deuda en dólares de su fecha')) {
    return 'El pago en dólares supera la deuda en dólares a esa fecha.'
  }
  if (r.motivo === 'conflicto') return 'El interés cambió en otro dispositivo: vuelve a abrir el pago'
  if (r.motivo === 'no_autorizado') return 'No tienes permiso para registrar esto'
  if (r.motivo === 'actualizar_app') return 'Actualiza la app para registrar pagos'
  return 'El servidor rechazó el registro'
}

function libroDe(d: DatosObligaciones, pasivoId: string): LibroPasivo {
  const planes = d.planes.filter((p) => p.pasivo_id === pasivoId)
  const ids = new Set(planes.map((p) => p.id))
  return {
    planes: planes.map((p) => ({ id: p.id, fechaInicio: p.fecha_inicio, capital: p.capital, sistema: p.sistema })),
    cuotas: d.cuotas
      .filter((c) => ids.has(c.plan_id))
      .map((c) => ({ id: c.id, planId: c.plan_id, numero: c.numero, fechaVencimiento: c.fecha_vencimiento, capital: c.capital })),
    costos: d.costos
      .filter((k) => k.pasivo_id === pasivoId)
      .map((k) => ({ id: k.id, cuotaId: k.cuota_id, monto: k.monto, fechaCausacion: k.fecha_causacion, origen: k.origen })),
    pagos: d.pagos
      .filter((g) => g.pasivo_id === pasivoId)
      .map((g) => ({
        id: g.id,
        tipo: g.tipo,
        cuotaId: g.cuota_id,
        monto: g.monto,
        fecha: g.fecha,
        registradoPor: g.registrado_por,
        periodoCubierto: g.periodo_cubierto ?? null,
      })),
  }
}

function movimientosDivisaDe(
  d: DatosObligaciones,
  pasivoId: string,
): NonNullable<DatosObligaciones['movimientosDivisa']> {
  return (d.movimientosDivisa ?? [])
    .filter((movimiento) => movimiento.pasivo_id === pasivoId)
    .slice()
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
}

/** Libro de dólares mínimo para recorrer saldos y topes (E3). */
function libroDivisaDe(d: DatosObligaciones, pasivoId: string) {
  return movimientosDivisaDe(d, pasivoId).map((movimiento) => ({
    id: movimiento.id,
    tipo: movimiento.tipo,
    fecha: movimiento.fecha,
    centavos: movimiento.centavos,
  }))
}

/** Datos actuales del pasivo para el formulario de edición (S1, C3). */
function editableDePasivo(p: DatosObligaciones['pasivos'][number]): EdicionPasivo {
  const tarjeta =
    p.tipo === 'tarjeta'
      ? {
          diaCorte: p.dia_corte ?? 1,
          diaPago: p.dia_pago ?? 1,
          ultimos4: p.ultimos_4,
          cupo: p.cupo ?? null,
          dolares: p.dolares === true,
        }
      : null
  return {
    nombre: p.nombre,
    titularMiembroId: p.owner_miembro_id,
    tasa:
      p.tasa_tipo !== null && p.tasa_tipo !== undefined && p.tasa_ppm !== null && p.tasa_ppm !== undefined
        ? { tipo: p.tasa_tipo, porcentaje: p.tasa_ppm / 10000 }
        : null,
    tarjeta,
    credito: p.tipo === 'credito' ? { entidad: p.entidad ?? '', referencia: p.referencia ?? null } : null,
    deuda: p.tipo === 'deuda' ? { acreedor: p.acreedor ?? '' } : null,
    pagoLibre: (p.pago_libre_desde ?? null) !== null,
  }
}

export function crearControladorObligaciones(dep: DependenciasObligaciones): ControladorObligaciones {
  const { port, alcance } = dep
  const clave = clavePreferenciaIncluirPersonales(alcance.miembroId)
  let datos: DatosObligaciones | null = null
  /** Last preference read with the snapshot: keeps `vistaEnCache` synchronous. */
  let incluirEnCache: boolean | null = null
  const cargar = async () => (datos = await port.cargar())
  const vigentes = async () => datos ?? cargar()
  const hoy = () => hoyCivil(dep.ahora())
  const nombreMiembro = (d: DatosObligaciones, id: string) => d.miembros.find((m) => m.id === id)?.nombre ?? 'Otro miembro'
  const nombrePasivoDe = (p: DatosObligaciones['pasivos'][number]) =>
    p.ultimos_4 ? `${p.nombre} ••${p.ultimos_4}` : p.nombre
  const incluirPersonales = async () => (await port.leerPreferencia(clave)) === 'true'
  const visible = (ambito: 'hogar' | 'personal', dueno: string | null, incluir: boolean) =>
    ambito === 'hogar' || (incluir && dueno === alcance.miembroId)

  async function enviar(l: LoteObligaciones, resumen: string) {
    const r = await port.enviar(l)
    if (r.estado === 'rechazado') throw new ErrorObligaciones('servidor', mensajeRechazo(r))
    await cargar()
    return { loteId: l.lote_id, resumen }
  }

  /** Libro del pasivo con el interés del formulario aplicado (si se corrigió). */
  function contexto(d: DatosObligaciones, b: BorradorPago) {
    const pasivo = d.pasivos.find((p) => p.id === b.pasivoId)
    if (!pasivo) throw new ErrorObligaciones('pasivo', 'El pasivo no existe o no lo puedes ver')
    const libro = libroDe(d, b.pasivoId)
    const costo = b.cuotaId === null ? undefined : d.costos.find((k) => k.cuota_id === b.cuotaId)
    if (costo && b.interes !== null && b.interes !== costo.monto) {
      libro.costos = libro.costos.map((k) => (k.id === costo.id ? { ...k, monto: b.interes ?? k.monto, origen: 'manual' } : k))
    } else if (!costo && b.interes !== null && b.interes > 0) {
      libro.costos = [...libro.costos, { id: 'nuevo', cuotaId: b.cuotaId, monto: b.interes, fechaCausacion: b.fecha, origen: 'manual' }]
    }
    return { pasivo, libro, costo }
  }

  async function evaluar(b: BorradorPago): Promise<EvaluacionPago> {
    const d = await vigentes()
    const medio = d.medios.find((m) => m.id === b.medioId)
    if (!medio) return { estado: 'invalido', campo: 'medio', mensaje: 'Elige con qué pagaste' }
    if (b.interes !== null && (!Number.isSafeInteger(b.interes) || b.interes < 0)) {
      return { estado: 'invalido', campo: 'interes', mensaje: 'El interés es un monto entero en pesos' }
    }
    const { pasivo, libro } = contexto(d, b)
    const monto = b.capital + (b.interes ?? 0)
    const tieneDolares = b.dolares !== null && b.dolares !== undefined
    const movimientosDivisa = libroDivisaDe(d, b.pasivoId)
    let montoCopDolares = 0
    let saldoDolaresAntes: CentavosUsd | null = null
    let saldoDolaresDespues: CentavosUsd | null = null
    if (tieneDolares) {
      // S2: dos números tipados; la app nunca inventa ni consulta una tasa.
      const centavos = b.dolares?.centavos
      const montoCop = b.dolares?.montoCop ?? 0
      if (centavos === undefined || comparar(centavos, CERO_USD) <= 0) {
        return { estado: 'invalido', campo: 'monto', mensaje: 'Ingresa un monto en dólares mayor a US$0' }
      }
      if (!Number.isSafeInteger(montoCop) || montoCop <= 0) {
        return { estado: 'invalido', campo: 'monto', mensaje: 'Ingresa el valor en pesos de los dólares' }
      }
      // E3/S7 + C12: el tope es el menor entre la deuda causada a la fecha
      // del pago y la deuda actual (un pago retroactivo no usa el saldo de hoy).
      const saldoFecha = maximoCero(recorrerLibroDivisa(movimientosDivisa, b.fecha).saldo)
      const saldoActual = maximoCero(recorrerLibroDivisa(movimientosDivisa, null).saldo)
      const maximo = comparar(saldoFecha, saldoActual) <= 0 ? saldoFecha : saldoActual
      const topeUsd = topePagoDivisa(movimientosDivisa, b.fecha, maximo)
      saldoDolaresAntes = topeUsd
      saldoDolaresDespues = maximoCero(restar(topeUsd, centavos))
      if (comparar(centavos, topeUsd) > 0) {
        return {
          estado: 'actualizar_saldo',
          monto: montoCop,
          tope: topeUsd,
          excedente: restar(centavos, topeUsd),
          fecha: b.fecha,
          moneda: 'USD',
        }
      }
      montoCopDolares = montoCop
    }
    const aporte = (m: number) =>
      aportePago({ tipo: 'abono', monto: m + montoCopDolares }, pasivo.ambito, medio.owner_miembro_id)

    // S7: un pago solo en dólares no lleva capital en pesos.
    if (monto === 0 && tieneDolares) {
      // saldoAntes/saldoDespues son SOLO pesos: un pago en dólares no los mueve.
      const topeCop = Math.max(0, recorrerLibro(libro, b.fecha).saldo)
      return {
        estado: 'valido',
        monto: montoCopDolares,
        montoTotalCop: montoCopDolares,
        saldoAntes: topeCop,
        saldoDespues: topeCop,
        capitalAplicado: 0,
        aporte: aporte(0),
        saldoDolaresAntes,
        saldoDolaresDespues,
      }
    }

    const r = evaluarAbono(libro, { cuotaId: b.cuotaId, monto, fecha: b.fecha })
    // C9: en una tarjeta libre el tope es el saldo actual, no lo causado a la
    // fecha; si el pago lo supera no se divide, se pide actualizar el saldo.
    if ((pasivo.pago_libre_desde ?? null) !== null && r.estado !== 'duplicado' && r.estado !== 'invalido') {
      // C12: nunca más que la deuda causada a la fecha del pago ni más que la
      // deuda actual. Un pago retroactivo no se valida con el saldo de hoy.
      const saldoFecha = Math.max(0, recorrerLibro(libro, b.fecha).saldo)
      const saldoActual = Math.max(0, recorrerLibro(libro, null).saldo)
      const tope = Math.min(saldoFecha, saldoActual)
      if (monto > tope) {
        return {
          estado: 'actualizar_saldo',
          monto,
          tope,
          excedente: monto - tope,
          fecha: b.fecha,
          moneda: 'COP',
        }
      }
      return {
        estado: 'valido',
        monto,
        montoTotalCop: monto + montoCopDolares,
        saldoAntes: tope,
        saldoDespues: tope - monto,
        capitalAplicado: b.capital,
        aporte: aporte(monto),
        ...(tieneDolares ? { saldoDolaresAntes, saldoDolaresDespues } : {}),
      }
    }
    switch (r.estado) {
      case 'duplicado':
        return {
          estado: 'duplicado',
          existente: { fecha: r.existente.fecha, monto: r.existente.monto, registradoPor: nombreMiembro(d, r.existente.registradoPor) },
        }
      case 'sobrepago':
        return {
          estado: 'sobrepago',
          monto,
          tope: r.tope,
          excedente: r.excedente,
          aporte: r.tope > 0 || montoCopDolares > 0 ? aporte(r.tope) : null,
        }
      case 'invalido':
        return { estado: 'invalido', campo: r.mensaje.includes('fecha') ? 'fecha' : 'monto', mensaje: r.mensaje }
      case 'valido':
        return {
          estado: 'valido',
          monto,
          montoTotalCop: monto + montoCopDolares,
          saldoAntes: r.saldoAntes,
          saldoDespues: r.saldoDespues,
          capitalAplicado: b.capital,
          aporte: aporte(monto),
          ...(tieneDolares ? { saldoDolaresAntes, saldoDolaresDespues } : {}),
        }
    }
  }

  /**
   * Agenda de un periodo derivada del último snapshot (S11): cambiar de mes no
   * vuelve al puerto. Es la misma construcción que usa `cargarMes`.
   */
  function construirAgenda(
    d: DatosObligaciones,
    periodo: string,
    incluir: boolean,
  ): AgendaMes {
    const fechaHoy = hoy()
    const libros = d.pasivos.map((p) => ({ pasivo: p, libro: libroDe(d, p.id) }))
    const resumen = resumenMes({
      periodo,
      actorId: alcance.miembroId,
      incluirPersonales: incluir,
      hoy: fechaHoy,
      compras: d.compras.map((c) => ({ monto: c.monto_total, fecha: c.fecha, ambito: c.ambito, miembroId: c.miembro_id })),
      libros: libros.map(({ pasivo, libro }) => ({ ambito: pasivo.ambito, ownerMiembroId: pasivo.owner_miembro_id, libro })),
    })

    const items: ItemAgenda[] = []
    const pasivosSaldo: ItemPasivoSaldo[] = []
    let totalDeudaDolares = CERO_USD
    for (const { pasivo, libro } of libros) {
      if (!visible(pasivo.ambito, pasivo.owner_miembro_id, incluir)) continue
      const estados = estadosFifo(libro, fechaHoy)
      const titular: Titular = pasivo.owner_miembro_id === null
        ? { tipo: 'hogar' }
        : { tipo: 'miembro', miembroId: pasivo.owner_miembro_id, nombre: nombreMiembro(d, pasivo.owner_miembro_id) }
      const nombrePasivo = nombrePasivoDe(pasivo)
      const pagoLibreDesde = pasivo.pago_libre_desde ?? null
      const saldoPendiente = Math.max(0, recorrerLibro(libro, null).saldo)
      const reparto = saldoPorCalendario(libro, fechaHoy)
      const tieneComprasRegistradas = d.planes.some(
        (pl) => pl.pasivo_id === pasivo.id && pl.compra_id !== null,
      )
      const abonosPasivo = d.pagos
        .filter((g) => g.pasivo_id === pasivo.id)
        .slice()
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))
        .map((g) => ({
          id: g.id,
          fecha: g.fecha,
          monto: g.monto,
          medioDePagoId: g.medio_de_pago_id ?? null,
          medioNombre:
            (g.medio_de_pago_id
              ? d.medios.find((m) => m.id === g.medio_de_pago_id)?.nombre
              : undefined) ?? 'Medio de pago',
          registradoPor: nombreMiembro(d, g.registrado_por),
          nota: g.nota ?? null,
          tipo: g.tipo,
          incluirEnGastos: Boolean(g.incluir_en_gastos),
          categoriaGastoId: g.categoria_gasto_id ?? null,
          categoriaGastoNombre: g.categoria_gasto_id
            ? (d.categorias.find((c) => c.id === g.categoria_gasto_id)?.nombre ?? null)
            : null,
        }))
      const movimientosDivisa = movimientosDivisaDe(d, pasivo.id)
      const libroDivisa = libroDivisaDe(d, pasivo.id)
      const apagados = pasivo.dolares === false
      const llevaIngresosDivisa = pasivo.tipo === 'tarjeta' && movimientosDivisa.length > 0
      const saldoDivisa = llevaIngresosDivisa
        ? maximoCero(recorrerLibroDivisa(libroDivisa, null).saldo)
        : CERO_USD
      // Apagados se oculta el panel si no queda deuda; una deuda abierta se
      // sigue mostrando para no esconderla.
      const mostrarDolares =
        pasivo.tipo === 'tarjeta' &&
        (pasivo.dolares === true || (!apagados && llevaIngresosDivisa) || !esCero(saldoDivisa))
      if (mostrarDolares) totalDeudaDolares = sumar(totalDeudaDolares, saldoDivisa)
      pasivosSaldo.push({
        pasivoId: pasivo.id,
        nombre: nombrePasivo,
        tipo: pasivo.tipo,
        ambito: pasivo.ambito,
        titular,
        saldoPendiente,
        saldoEnCuotas: reparto.enCuotas,
        saldoFueraCalendario: reparto.fueraCalendario,
        tieneSinCalendario: libro.planes.some((p) => p.sistema === 'sin_calendario'),
        tieneComprasRegistradas,
        abonos: abonosPasivo,
        seq: pasivo.seq ?? undefined,
        pagoLibreDesde,
        editable: editableDePasivo(pasivo),
        ...(mostrarDolares
          ? {
              dolares: {
                saldoCentavos: saldoDivisa,
                movimientos: movimientosDivisa.map((movimiento) => ({
                  id: movimiento.id,
                  tipo: movimiento.tipo,
                  fecha: movimiento.fecha,
                  centavos: movimiento.centavos,
                  montoCop: movimiento.monto_cop,
                  nota: movimiento.nota ?? null,
                  registradoPor: nombreMiembro(d, movimiento.registrado_por),
                  periodoCubierto: movimiento.periodo_cubierto ?? null,
                  seq: movimiento.seq ?? 0,
                  medioDePagoId: movimiento.medio_de_pago_id ?? null,
                  incluirEnGastos: Boolean(movimiento.incluir_en_gastos),
                  categoriaGastoId: movimiento.categoria_gasto_id ?? null,
                })),
              },
            }
          : pasivo.tipo === 'tarjeta' && (pasivo.dolares != null || movimientosDivisa.length > 0)
            ? { dolares: null }
            : {}),
      })

      const itemTarjeta = itemTarjetaMes(
        {
          diaPago: pasivo.dia_pago ?? null,
          pagoLibreDesde,
          libro,
          dolares:
            llevaIngresosDivisa || pasivo.dolares === true
              ? {
                  movimientos: libroDivisa,
                  habilitado: !apagados,
                  pagos: movimientosDivisaDe(d, pasivo.id)
                  .filter((movimiento) => movimiento.tipo === 'pago')
                  .map((movimiento) => ({
                    id: movimiento.id,
                    fecha: movimiento.fecha,
                    centavos: movimiento.centavos,
                    montoCop: movimiento.monto_cop ?? 0,
                    registradoPor: movimiento.registrado_por,
                    periodoCubierto: movimiento.periodo_cubierto ?? null,
                  })),
              }
            : null,
        },
        periodo,
        fechaHoy,
      )
      if (pasivo.tipo === 'tarjeta' && itemTarjeta !== null) {
        const item: ItemTarjetaMes = {
          tipo: 'tarjeta',
          pasivoId: pasivo.id,
          nombre: nombrePasivo,
          ambito: pasivo.ambito,
          titular,
          periodo,
          fechaVencimiento: itemTarjeta.fechaVencimiento,
          estado: itemTarjeta.estado,
          montoPagado: itemTarjeta.montoPagado,
          pagos: itemTarjeta.pagos.map((pago) => ({
            id: pago.id,
            fecha: pago.fecha,
            monto: pago.monto,
            registradoPor: nombreMiembro(d, pago.registradoPor),
          })),
          pagosDolares: (itemTarjeta.pagosDolares ?? []).map((pago) => ({
            id: pago.id,
            fecha: pago.fecha,
            centavos: pago.centavos,
            montoCop: pago.montoCop,
            registradoPor: nombreMiembro(d, pago.registradoPor),
          })),
          saldoPendiente: itemTarjeta.saldoPendiente,
          ...(itemTarjeta.falta !== undefined ? { falta: itemTarjeta.falta } : {}),
        }
        items.push(item)
      }

      for (const cuota of libro.cuotas) {
        if (periodoDe(cuota.fechaVencimiento) !== periodo) continue
        const plan = d.planes.find((p) => p.id === cuota.planId)
        const compra = d.compras.find((c) => c.id === plan?.compra_id)
        const costo = libro.costos.find((k) => k.cuotaId === cuota.id)
        const enlace = libro.pagos.find((g) => g.tipo === 'abono' && g.cuotaId === cuota.id)
        const e = estados.get(cuota.id)
        const item: ItemCuota = {
          tipo: 'cuota',
          cuotaId: cuota.id,
          pasivoId: pasivo.id,
          pasivoNombre: pasivo.ultimos_4 ? `${pasivo.nombre} ••${pasivo.ultimos_4}` : pasivo.nombre,
          pasivoTipo: pasivo.tipo,
          ambito: pasivo.ambito,
          titular,
          descripcion: compra?.descripcion ?? pasivo.nombre,
          numero: cuota.numero,
          nCuotas: plan?.n_cuotas ?? 1,
          fechaVencimiento: cuota.fechaVencimiento,
          capital: cuota.capital,
          interes: costo?.monto ?? null,
          interesOrigen: costo?.origen ?? null,
          estado: e?.estado ?? 'pendiente',
          restante: e?.restante ?? cuota.capital,
          pagoEnlazado: enlace ? { fecha: enlace.fecha, monto: enlace.monto, registradoPor: nombreMiembro(d, enlace.registradoPor) } : null,
        }
        items.push(item)
      }
    }
    const librosMes: LibroMes[] = libros.map(({ pasivo, libro }) => {
      const movimientos = movimientosDivisaDe(d, pasivo.id)
      const conDolares =
        pasivo.tipo === 'tarjeta' && (pasivo.dolares === true || movimientos.length > 0)
      return {
        pasivoId: pasivo.id,
        tipo: pasivo.tipo,
        ambito: pasivo.ambito,
        ownerMiembroId: pasivo.owner_miembro_id,
        diaPago: pasivo.dia_pago ?? null,
        pagoLibreDesde: pasivo.pago_libre_desde ?? null,
        libro,
        dolares: conDolares
          ? {
              habilitado: pasivo.dolares !== false,
              movimientos: movimientos.map((movimiento) => ({
                id: movimiento.id,
                tipo: movimiento.tipo,
                fecha: movimiento.fecha,
                centavos: movimiento.centavos,
              })),
              pagos: movimientos
                .filter((movimiento) => movimiento.tipo === 'pago')
                .map((movimiento) => ({
                  id: movimiento.id,
                  fecha: movimiento.fecha,
                  centavos: movimiento.centavos,
                  montoCop: movimiento.monto_cop ?? 0,
                  registradoPor: movimiento.registrado_por,
                  periodoCubierto: movimiento.periodo_cubierto ?? null,
                })),
            }
          : null,
      }
    })
    const pagosMes = pagosDelMes(librosMes, {
      periodo,
      actorId: alcance.miembroId,
      incluirPersonales: incluir,
      hoy: fechaHoy,
    })
    for (const { pasivoId, pago } of pagosMes.abonosDivisa) {
      const pasivo = d.pasivos.find((p) => p.id === pasivoId)
      if (!pasivo) continue
      const titular: Titular = pasivo.owner_miembro_id === null
        ? { tipo: 'hogar' }
        : { tipo: 'miembro', miembroId: pasivo.owner_miembro_id, nombre: nombreMiembro(d, pasivo.owner_miembro_id) }
      const registrado = movimientosDivisaDe(d, pasivo.id).find((movimiento) => movimiento.id === pago.id)
      items.push({
        tipo: 'abono',
        pagoId: pago.id,
        pasivoId: pasivo.id,
        pasivoNombre: nombrePasivoDe(pasivo),
        pasivoTipo: pasivo.tipo,
        ambito: pasivo.ambito,
        titular,
        fecha: pago.fecha,
        fechaVencimiento: pago.fecha,
        monto: pago.montoCop,
        medioNombre:
          (registrado?.medio_de_pago_id
            ? d.medios.find((m) => m.id === registrado.medio_de_pago_id)?.nombre
            : undefined) ?? 'Medio de pago',
        registradoPor: nombreMiembro(d, pago.registradoPor),
        periodoCubierto: pago.periodoCubierto ?? null,
        estado: 'pagada',
        centavosUsd: pago.centavos,
      })
    }

    for (const { pasivoId, pago } of pagosMes.abonos) {
      const pasivo = d.pasivos.find((p) => p.id === pasivoId)
      if (!pasivo) continue
      const titular: Titular = pasivo.owner_miembro_id === null
        ? { tipo: 'hogar' }
        : { tipo: 'miembro', miembroId: pasivo.owner_miembro_id, nombre: nombreMiembro(d, pasivo.owner_miembro_id) }
      const registrado = d.pagos.find((g) => g.id === pago.id)
      const item: ItemAbonoMes = {
        tipo: 'abono',
        pagoId: pago.id,
        pasivoId: pasivo.id,
        pasivoNombre: nombrePasivoDe(pasivo),
        pasivoTipo: pasivo.tipo,
        ambito: pasivo.ambito,
        titular,
        fecha: pago.fecha,
        fechaVencimiento: pago.fecha,
        monto: pago.monto,
        medioNombre:
          (registrado?.medio_de_pago_id
            ? d.medios.find((m) => m.id === registrado.medio_de_pago_id)?.nombre
            : undefined) ?? 'Medio de pago',
        registradoPor: nombreMiembro(d, pago.registradoPor),
        periodoCubierto: pago.periodoCubierto ?? null,
        estado: 'pagada',
      }
      items.push(item)
    }

    for (const o of d.obligaciones) {
      const instancia = instanciaObligacion(
        { diaVencimiento: o.dia_vencimiento, periodicidad: o.periodicidad, mesInicio: o.mes_inicio, activa: o.activa },
        periodo,
      )
      if (!instancia) continue
      // La agenda se lee por periodo: un recibo de noviembre pagado en diciembre cierra noviembre.
      const pago = d.compras.find((c) => c.obligacion_id === o.id && c.periodo === periodo)
      items.push({
        tipo: 'obligacion',
        obligacionId: o.id,
        nombre: o.nombre,
        categoriaNombre: d.categorias.find((c) => c.id === o.categoria_id)?.nombre ?? '',
        periodo,
        fechaVencimiento: instancia.fechaVencimiento,
        montoEstimado: o.monto_estimado,
        estado: estadoObligacion(instancia.fechaVencimiento, pago !== undefined, fechaHoy),
        pago: pago ? { fecha: pago.fecha, monto: pago.monto_total } : null,
      })
    }
    items.sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento))
    const cuotasAbiertasPorPasivo = new Map<string, number>()
    for (const item of items) {
      if (item.tipo === 'cuota' && item.estado !== 'pagada') {
        cuotasAbiertasPorPasivo.set(
          item.pasivoId,
          (cuotasAbiertasPorPasivo.get(item.pasivoId) ?? 0) + 1,
        )
      }
    }
    for (const pasivoSaldo of pasivosSaldo) {
      pasivoSaldo.cuotasAbiertasMes = cuotasAbiertasPorPasivo.get(pasivoSaldo.pasivoId) ?? 0
    }
    pasivosSaldo.sort((a, b) => b.saldoPendiente - a.saldoPendiente || a.nombre.localeCompare(b.nombre))
    // C11: todo pago del libro con fecha en el mes (con o sin cuota, abono o
    // saldo a favor) + compras de obligación con fecha en el mes. Nunca el
    // capital FIFO: así un abono libre no se cuenta dos veces.
    const obligacionesMes = d.compras
      .filter(
        (c) =>
          c.obligacion_id !== null &&
          periodoDe(c.fecha) === periodo &&
          visible(c.ambito, c.miembro_id, incluir),
      )
      .reduce((total, compra) => total + compra.monto_total, 0)
    const agenda: AgendaMes = {
      resumen: { periodo, ...resumen },
      vencidas: [],
      pendientes: [],
      pagadas: [],
      pasivos: pasivosSaldo,
      categorias: d.categorias,
      totalPagadoMes: obligacionesMes + pagosMes.total,
      ...(!esCero(totalDeudaDolares) ? { totalDeudaDolares } : {}),
    }
    for (const item of items) {
      if (item.estado === 'pagada') agenda.pagadas.push(item)
      else if (item.estado === 'vencida' || (item.estado === 'parcial' && item.fechaVencimiento < fechaHoy)) agenda.vencidas.push(item)
      else agenda.pendientes.push(item)
    }
    return agenda
  }

  function mediosDe(d: DatosObligaciones): MedioPagoOpcion[] {
    return d.medios.map((m) => ({ id: m.id, nombre: m.nombre, duenoMiembroId: m.owner_miembro_id }))
  }

  return {
    async cargarMes(periodo) {
      const d = await cargar()
      const incluir = await incluirPersonales()
      incluirEnCache = incluir
      return construirAgenda(d, periodo, incluir)
    },

    vistaEnCache(periodo) {
      if (!datos || incluirEnCache === null) return null
      return {
        agenda: construirAgenda(datos, periodo, incluirEnCache),
        medios: mediosDe(datos),
        incluirPersonales: incluirEnCache,
      }
    },

    leerIncluirPersonales: incluirPersonales,

    async guardarIncluirPersonales(valor) {
      await port.guardarPreferencia(clave, valor ? 'true' : 'false')
    },

    async medios() {
      return mediosDe(await vigentes())
    },

    async prepararPagoCuota(cuotaId) {
      const d = await vigentes()
      const cuota = d.cuotas.find((c) => c.id === cuotaId)
      const plan = d.planes.find((p) => p.id === cuota?.plan_id)
      if (!cuota || !plan) throw new ErrorObligaciones('cuota', 'La cuota no existe o no la puedes ver')
      const costo = d.costos.find((k) => k.cuota_id === cuotaId)
      const tieneCompras = d.planes.some((p) => p.pasivo_id === plan.pasivo_id && p.compra_id !== null)
      const esLibre =
        (d.pasivos.find((p) => p.id === plan.pasivo_id)?.pago_libre_desde ?? null) !== null
      const catDefecto =
        d.categorias.find((c) => c.nombre.toLowerCase() === 'otros')?.id ?? d.categorias[0]?.id ?? null
      return {
        pasivoId: plan.pasivo_id,
        cuotaId,
        medioId: null,
        fecha: cuota.fecha_vencimiento,
        capital: cuota.capital,
        interes: costo?.monto ?? null,
        nota: '',
        ...(!tieneCompras && !esLibre && catDefecto
          ? { incluirEnGastos: true, categoriaGastoId: catDefecto }
          : {}),
      }
    },

    async prepararPagoPasivo(pasivoId) {
      const d = await vigentes()
      const pasivo = d.pasivos.find((p) => p.id === pasivoId)
      if (!pasivo) throw new ErrorObligaciones('pasivo', 'El pasivo no existe o no lo puedes ver')
      const tieneCompras = d.planes.some((p) => p.pasivo_id === pasivoId && p.compra_id !== null)
      const esLibre = (pasivo.pago_libre_desde ?? null) !== null
      const catDefecto =
        d.categorias.find((c) => c.nombre.toLowerCase() === 'otros')?.id ?? d.categorias[0]?.id ?? null
      return {
        pasivoId,
        cuotaId: null,
        medioId: null,
        fecha: hoy(),
        capital: 0,
        interes: null,
        nota: '',
        ...(!tieneCompras && !esLibre && catDefecto
          ? { incluirEnGastos: true, categoriaGastoId: catDefecto }
          : {}),
      }
    },

    evaluarPago: evaluar,

    async registrarPago(b, { dividirSobrepago }) {
      const e = await evaluar(b)
      if (e.estado === 'actualizar_saldo') {
        throw new ErrorObligaciones(
          'monto',
          e.moneda === 'USD'
            ? 'El pago en dólares supera la deuda en dólares a esa fecha. Actualiza el saldo primero.'
            : 'El pago supera el saldo de la tarjeta. Actualiza el saldo primero.',
        )
      }
      if (e.estado === 'invalido') throw new ErrorObligaciones(e.campo, e.mensaje)
      if (e.estado === 'duplicado') throw new ErrorObligaciones('cuota', '▲ Posible pago duplicado')
      if (e.estado === 'sobrepago' && !dividirSobrepago) {
        throw new ErrorObligaciones('monto', '▲ Posible pago duplicado o sobrepago')
      }
      const d = await vigentes()
      const { libro, costo } = contexto(d, b)
      const montoPesos = b.capital + (b.interes ?? 0)
      const l = construirLotePago({
        hogarId: alcance.hogarId,
        pasivoId: b.pasivoId,
        medioId: b.medioId ?? '',
        fecha: b.fecha,
        cuotaId: b.cuotaId,
        monto: montoPesos,
        interes: b.interes === null && !costo ? null : {
          costoId: costo?.id ?? null,
          baseSeq: costo?.seq ?? null,
          estimado: costo?.monto ?? null,
          final: b.interes,
        },
        nota: b.nota,
        division: e.estado === 'sobrepago'
          ? { tope: e.tope, cargoCuota: b.cuotaId === null ? null : cargoCuota(libro, b.cuotaId) }
          : null,
        incluirEnGastos: b.incluirEnGastos,
        categoriaGastoId: b.categoriaGastoId,
        periodoCubierto: b.periodoCubierto ?? null,
        dolares: b.dolares ?? null,
      }, dep.nuevoId)
      const partes: string[] = []
      if (montoPesos > 0) partes.push(formatearPesos(montoPesos))
      if (b.dolares !== null && b.dolares !== undefined) {
        partes.push(`${formatearDolares(b.dolares.centavos)} (${formatearPesos(b.dolares.montoCop)})`)
      }
      return enviar(l, `Pago registrado: ${partes.join(' + ')}`)
    },

    async editarPago(entrada) {
      if (!port.editarPago) {
        throw new ErrorObligaciones('pago', 'Edición de abonos no disponible en este dispositivo.')
      }
      if (!Number.isSafeInteger(entrada.monto) || entrada.monto <= 0) {
        throw new ErrorObligaciones('monto', 'Ingresa un monto entero mayor a $0.')
      }
      if (!entrada.medioId) {
        throw new ErrorObligaciones('medio', 'Elige con qué pagaste.')
      }
      if (entrada.incluirEnGastos && !entrada.categoriaGastoId) {
        throw new ErrorObligaciones('categoriaGasto', 'Elige una categoría para contarlo como gasto.')
      }
      await port.editarPago({ ...entrada, nota: entrada.nota.trim() })
      await cargar()
    },

    async eliminarPago(pagoId) {
      if (!port.eliminarPago) {
        throw new ErrorObligaciones('pago', 'Eliminación de abonos no disponible en este dispositivo.')
      }
      await port.eliminarPago(pagoId)
      await cargar()
    },

    async registrarPagoObligacion(b) {
      const d = await vigentes()
      const o = d.obligaciones.find((x) => x.id === b.obligacionId)
      if (!o) throw new ErrorObligaciones('obligacion', 'La obligación no existe')
      if (!b.medioId) throw new ErrorObligaciones('medio', 'Elige con qué pagaste')
      const l = construirLotePagoObligacion({
        hogarId: alcance.hogarId,
        obligacionId: o.id,
        periodo: b.periodo,
        categoriaId: o.categoria_id,
        descripcion: o.nombre,
        medioId: b.medioId,
        fecha: b.fecha,
        monto: b.monto,
      }, dep.nuevoId)
      return enviar(l, `Pagado: ${o.nombre} ${formatearPesos(b.monto)}`)
    },

    equivalenciaTasa,

    validarPasivo(b) {
      return validarEntradaPasivo({ ...b, hogarId: alcance.hogarId })
    },

    async crearPasivo(b) {
      if (b.tipo === 'tarjeta' && b.tarjeta?.dolares != null) {
        const d = await vigentes()
        if (d.capacidades?.dolares === false) {
          throw new ErrorObligaciones(
            'pasivo',
            'Esta función aún no está disponible. Intenta más tarde.',
          )
        }
      }
      const l = construirLotePasivo(
        {
          ...b,
          hogarId: alcance.hogarId,
          pagoLibreDesde: b.tarjeta?.pagoLibre ? hoy() : null,
          tarjeta: b.tarjeta
            ? { ...b.tarjeta, dolares: b.tarjeta.dolares ?? null }
            : null,
        },
        dep.nuevoId,
      )
      return enviar(l, `Obligación creada: ${b.nombre.trim()}`)
    },

    async editarPasivo(entrada) {
      if (!port.editarPasivo) {
        throw new ErrorObligaciones('pasivo', 'Edición de obligaciones no disponible en este dispositivo.')
      }
      if (entrada.nombre !== undefined && entrada.nombre.trim() === '') {
        throw new ErrorObligaciones('nombre', 'Ponle un nombre al pasivo')
      }
      await port.editarPasivo(entrada)
      await cargar()
    },

    async actualizarSaldo({ pasivoId, saldoNuevo, fecha }) {
      if (!port.actualizarSaldo) {
        throw new ErrorObligaciones('pasivo', 'Actualización de saldo no disponible en este dispositivo.')
      }
      if (!Number.isSafeInteger(saldoNuevo) || saldoNuevo < 0) {
        throw new ErrorObligaciones('saldo', 'El saldo es un monto entero en pesos, nunca negativo')
      }
      const fechaCivil = fecha ?? hoy()
      if (!esFechaCivil(fechaCivil)) {
        throw new ErrorObligaciones('fecha', 'La fecha no es válida')
      }
      if (fechaCivil > hoy()) {
        throw new ErrorObligaciones('fecha', 'No puedes actualizar el saldo con una fecha futura')
      }
      const d = await vigentes()
      const pasivo = d.pasivos.find((p) => p.id === pasivoId)
      if (!pasivo) throw new ErrorObligaciones('pasivo', 'El pasivo no existe o no lo puedes ver')
      const saldoVisto = Math.max(0, recorrerLibro(libroDe(d, pasivoId), null).saldo)
      await port.actualizarSaldo({
        pasivoId,
        saldoVisto,
        saldoNuevo,
        planId: dep.nuevoId(),
        fecha: fechaCivil,
      })
      await cargar()
    },

    async actualizarSaldoDolares({ pasivoId, saldoNuevo, fecha }) {
      if (!port.actualizarSaldoDivisa) {
        throw new ErrorObligaciones(
          'pasivo',
          'Actualización del saldo en dólares no disponible en este dispositivo.',
        )
      }
      if (comparar(saldoNuevo, CERO_USD) < 0) {
        throw new ErrorObligaciones(
          'saldo',
          'El saldo en dólares es un monto en centavos, nunca negativo',
        )
      }
      const fechaCivil = fecha ?? hoy()
      if (!esFechaCivil(fechaCivil)) {
        throw new ErrorObligaciones('fecha', 'La fecha no es válida')
      }
      if (fechaCivil > hoy()) {
        throw new ErrorObligaciones('fecha', 'No puedes actualizar el saldo con una fecha futura')
      }
      const d = await vigentes()
      const pasivo = d.pasivos.find((p) => p.id === pasivoId)
      if (!pasivo) throw new ErrorObligaciones('pasivo', 'El pasivo no existe o no lo puedes ver')
      const saldoVisto = maximoCero(recorrerLibroDivisa(libroDivisaDe(d, pasivoId), null).saldo)
      await port.actualizarSaldoDivisa({
        pasivoId,
        saldoVisto,
        saldoNuevo,
        id: dep.nuevoId(),
        fecha: fechaCivil,
      })
      await cargar()
    },

    async editarPagoDolares(entrada) {
      if (!port.editarPagoDivisa) {
        throw new ErrorObligaciones('pago', 'Edición de pagos en dólares no disponible en este dispositivo.')
      }
      if (comparar(entrada.centavos, CERO_USD) <= 0) {
        throw new ErrorObligaciones('monto', 'Ingresa un monto en dólares mayor a US$0')
      }
      if (!Number.isSafeInteger(entrada.montoCop) || entrada.montoCop <= 0) {
        throw new ErrorObligaciones('monto', 'Ingresa el valor en pesos de los dólares')
      }
      if (!esFechaCivil(entrada.fecha)) {
        throw new ErrorObligaciones('fecha', 'La fecha no es válida')
      }
      if (!entrada.medioId) {
        throw new ErrorObligaciones('medio', 'Elige con qué pagaste.')
      }
      if (entrada.incluirEnGastos && !entrada.categoriaGastoId) {
        throw new ErrorObligaciones('categoriaGasto', 'Elige una categoría para contarlo como gasto.')
      }
      await port.editarPagoDivisa({ ...entrada, nota: entrada.nota.trim() })
      await cargar()
    },

    async eliminarPagoDolares(pagoDivisaId) {
      if (!port.eliminarPagoDivisa) {
        throw new ErrorObligaciones('pago', 'Eliminación de pagos en dólares no disponible en este dispositivo.')
      }
      await port.eliminarPagoDivisa(pagoDivisaId)
      await cargar()
    },

    async eliminarPasivo(pasivoId) {
      const { accion } = await port.eliminarPasivo(pasivoId)
      await cargar()
      return {
        accion,
        resumen:
          accion === 'archivado'
            ? 'Obligación archivada (conserva sus compras)'
            : 'Obligación eliminada',
      }
    },
  }
}
