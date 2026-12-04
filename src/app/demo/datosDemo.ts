/**
 * Coherent in-memory dataset for the dev-only demo mode (`VITE_DEMO=1`).
 *
 * One canonical set of household facts feeds every port, so the same purchase
 * shows up in Gastos, Balance and the pets pantry without being duplicated.
 * Dates are derived from "today" in America/Bogota so the demo always has a
 * current month with realistic movements.
 */

import { porcentajeAPpm } from '../../domain/agenda'
import { centavosUsd, type CentavosUsd } from '../../domain/dolares'
import { hoyCivil } from '../../domain/fechas'
import type { ItemDespensa, MascotaLeida, ObservacionNivel } from '../../domain/mascotas'
import type { SeccionLista } from '../../domain/seccionesLista'
import type { ComercioFrecuenteItem } from '../comercios'
import type { ComentarioRapidoItem } from '../comentariosRapidos'
import type { CatalogoCompra, MedioOpcion } from '../compraRapida'
import type { Miembro } from '../fundacion'
import type { MedioDePagoItem } from '../mediosDePago'

export const HOGAR_DEMO_ID = 'hogar-demo'
export const MIEMBRO_SANTIAGO = 'miembro-santiago'
export const MIEMBRO_CAMILA = 'miembro-camila'

export type CategoriaDemo = {
  id: string
  nombre: string
  icono: string
  orden: number
  activa: boolean
}

export type MiembroDemo = Miembro & { usuarioId: string }

export type CompraDemo = {
  id: string
  fecha: string
  descripcion: string
  monto: number
  categoriaId: string
  ambito: 'hogar' | 'personal'
  miembroId: string | null
  pagoTipo: 'contado' | 'financiado'
  medioId: string | null
  pasivoId: string | null
  obligacionId: string | null
  periodo: string | null
  registradoPor: string
  origen: 'manual' | 'qr' | 'ocr'
  creadoEn: string
  itemDespensaId?: string | null
  mascotaId?: string | null
}

export type PasivoDemo = {
  id: string
  nombre: string
  tipo: 'tarjeta' | 'credito' | 'deuda'
  ambito: 'hogar' | 'personal'
  ownerMiembroId: string | null
  ultimos4: string | null
  diaCorte?: number | undefined
  diaPago?: number | undefined
  tasaTipo?: 'EA' | 'MV' | undefined
  tasaPpm?: number | undefined
  entidad?: string | undefined
  referencia?: string | undefined
  acreedor?: string | undefined
  seq?: number | undefined
  cupo?: number | undefined
  pagoLibreDesde?: string | null | undefined
  /** `true` si la tarjeta tiene deuda en dólares (S1). */
  dolares?: boolean | undefined
}

export type PlanDemo = {
  id: string
  pasivoId: string
  compraId: string | null
  fechaInicio: string
  capital: number
  sistema: 'capital_fijo' | 'cuota_fija' | 'sin_calendario'
  nCuotas: number | null
  fechaPrimeraCuota: string | null
  tasaTipo: 'EA' | 'MV' | null
  tasaPpm: number | null
}

export type CuotaDemo = {
  id: string
  planId: string
  numero: number
  fechaVencimiento: string
  capital: number
}

export type CostoDemo = {
  id: string
  pasivoId: string
  cuotaId: string | null
  monto: number
  fechaCausacion: string
  origen: 'calculado' | 'manual'
  seq: number
  medioId: string | null
}

/** Ítem de la lista de mercado de la demo, con el `seq` local. */
export type ItemListaDemo = {
  id: string
  nombre: string
  cantidad: string | null
  itemDespensaId: string | null
  seccion: SeccionLista | null
  eliminadoEn: string | null
  seq: number
}

/** Vínculo de una compra con un ítem de la lista (solo inserción, L2). */
export type VinculoListaDemo = {
  id: string
  compraId: string
  itemListaId: string
  precioReferencia: number | null
  eliminadoEn: string | null
}

export type PagoDemo = {
  id: string
  pasivoId: string
  tipo: 'abono' | 'saldo_a_favor'
  cuotaId: string | null
  monto: number
  fecha: string
  medioId: string | null
  registradoPor: string
  nota: string | null
  incluirEnGastos: boolean
  categoriaGastoId: string | null
  periodoCubierto?: string | null | undefined
  creadoEn: string
}

export type MovimientoDivisaDemo = {
  id: string
  pasivoId: string
  tipo: 'saldo' | 'compra' | 'pago'
  fecha: string
  centavos: CentavosUsd
  montoCop: number | null
  compraId: string | null
  medioId: string | null
  periodoCubierto: string | null
  nota: string | null
  incluirEnGastos: boolean
  categoriaGastoId: string | null
  registradoPor: string
  creadoEn: string
}

export type ObligacionDemo = {
  id: string
  nombre: string
  categoriaId: string
  montoEstimado: number
  diaVencimiento: number
  periodicidad: 'mensual' | 'bimestral' | 'trimestral' | 'anual'
  mesInicio: string
  activa: boolean
}

export type AporteDemo = {
  id: string
  medioOrigenId: string
  medioDestinoId: string
  monto: number
  fecha: string
  nota: string | null
}

export type IngresoDemo = {
  id: string
  serieId: string | null
  miembroId: string
  tipo: 'fijo' | 'variable'
  descripcion: string
  monto: number
  diaEsperado: number | null
  vigenteDesde: string | null
  vigenteHasta: string | null
  fecha: string | null
}

export type RecepcionDemo = {
  id: string
  ingresoId: string
  serieId: string
  periodo: string
  recibido: boolean
  montoRecibido: number | null
  fechaRecepcion: string | null
  seq: number
}

export type DatosDemo = {
  ahora: () => Date
  periodo: string
  hoy: string
  hogar: { id: string; nombre: string; miembros: MiembroDemo[] }
  categorias: CategoriaDemo[]
  medios: MedioDePagoItem[]
  comercios: ComercioFrecuenteItem[]
  comentarios: ComentarioRapidoItem[]
  compras: CompraDemo[]
  pasivos: PasivoDemo[]
  planes: PlanDemo[]
  cuotas: CuotaDemo[]
  costos: CostoDemo[]
  pagos: PagoDemo[]
  movimientosDivisa: MovimientoDivisaDemo[]
  obligaciones: ObligacionDemo[]
  aportes: AporteDemo[]
  ingresos: IngresoDemo[]
  recepciones: RecepcionDemo[]
  mascotas: MascotaLeida[]
  itemsDespensa: ItemDespensa[]
  observaciones: ObservacionNivel[]
  itemsLista: ItemListaDemo[]
  vinculosLista: VinculoListaDemo[]
  catalogo: CatalogoCompra
  nuevoId: () => string
}

function mesConDesplazamiento(periodo: string, delta: number): string {
  const anio = Number(periodo.slice(0, 4))
  const mes = Number(periodo.slice(5, 7))
  const indice = anio * 12 + (mes - 1) + delta
  const anioFinal = Math.floor(indice / 12)
  const mesFinal = indice - anioFinal * 12 + 1
  return `${String(anioFinal).padStart(4, '0')}-${String(mesFinal).padStart(2, '0')}`
}

function fechaEnMes(periodo: string, delta: number, dia: number): string {
  return `${mesConDesplazamiento(periodo, delta)}-${String(dia).padStart(2, '0')}`
}

export function crearDatosDemo(ahora: () => Date = () => new Date()): DatosDemo {
  const hoy = hoyCivil(ahora())
  const periodo = hoy.slice(0, 7)
  const diaHoy = Number(hoy.slice(8, 10))
  const diaManana = Math.min(diaHoy + 1, 28)
  const diaAyer = Math.max(diaHoy - 1, 1)
  /** Un pago nunca queda con fecha posterior a hoy. */
  const fechaPagoMes = (dia: number) => fechaEnMes(periodo, 0, Math.min(dia, diaHoy))
  let secuencia = 0
  const nuevoId = () => `demo-${periodo}-${(secuencia += 1).toString(36)}`
  const creadoEn = (fecha: string) => `${fecha}T15:00:00.000Z`

  const santiago: MiembroDemo = {
    id: MIEMBRO_SANTIAGO,
    nombre: 'Santiago',
    rol: 'admin',
    activo: true,
    tieneCuenta: true,
    usuarioId: 'usuario-santiago',
  }
  const camila: MiembroDemo = {
    id: MIEMBRO_CAMILA,
    nombre: 'Camila',
    rol: 'miembro',
    activo: true,
    tieneCuenta: true,
    usuarioId: 'usuario-camila',
  }
  const miembros = [santiago, camila]

  const categorias: CategoriaDemo[] = [
    { id: 'cat-mercado', nombre: 'Mercado', icono: 'mercado', orden: 1, activa: true },
    { id: 'cat-servicios', nombre: 'Servicios', icono: 'servicios', orden: 2, activa: true },
    { id: 'cat-arriendo', nombre: 'Arriendo', icono: 'arriendo', orden: 3, activa: true },
    { id: 'cat-transporte', nombre: 'Transporte', icono: 'transporte', orden: 4, activa: true },
    { id: 'cat-salud', nombre: 'Salud', icono: 'salud', orden: 5, activa: true },
    { id: 'cat-mascotas', nombre: 'Mascotas', icono: 'mascotas', orden: 6, activa: true },
    { id: 'cat-hogar', nombre: 'Hogar y electrodomésticos', icono: 'hogar', orden: 7, activa: true },
    { id: 'cat-entretenimiento', nombre: 'Entretenimiento', icono: 'entretenimiento', orden: 8, activa: true },
    { id: 'cat-otros', nombre: 'Otros', icono: 'otros', orden: 9, activa: true },
  ]

  const medios: MedioDePagoItem[] = [
    {
      id: 'mp-bancolombia',
      nombre: 'Bancolombia · Santiago',
      tipo: 'cuenta',
      ownerTipo: 'miembro',
      ownerMiembroId: MIEMBRO_SANTIAGO,
      activo: true,
      orden: 0,
    },
    {
      id: 'mp-davivienda',
      nombre: 'Davivienda · Camila',
      tipo: 'cuenta',
      ownerTipo: 'miembro',
      ownerMiembroId: MIEMBRO_CAMILA,
      activo: true,
      orden: 1,
    },
    {
      id: 'mp-efectivo',
      nombre: 'Efectivo · Santiago',
      tipo: 'efectivo',
      ownerTipo: 'miembro',
      ownerMiembroId: MIEMBRO_SANTIAGO,
      activo: true,
      orden: 2,
    },
    {
      id: 'mp-cuenta-comun',
      nombre: 'Cuenta común · Hogar',
      tipo: 'cuenta',
      ownerTipo: 'hogar',
      ownerMiembroId: null,
      activo: true,
      orden: 3,
    },
  ]

  const pasivos: PasivoDemo[] = [
    {
      id: 'pas-visa',
      nombre: 'Visa',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_SANTIAGO,
      ultimos4: '4521',
      diaCorte: 20,
      diaPago: 25,
      tasaTipo: 'EA',
      tasaPpm: porcentajeAPpm(28.32),
      seq: 1,
      pagoLibreDesde: null,
    },
    {
      id: 'pas-nu',
      nombre: 'Nu',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_CAMILA,
      ultimos4: '8834',
      diaCorte: 15,
      diaPago: 20,
      tasaTipo: 'MV',
      tasaPpm: porcentajeAPpm(2.0997),
      seq: 2,
      pagoLibreDesde: null,
    },
    {
      id: 'pas-cocina',
      nombre: 'Obra cocina',
      tipo: 'deuda',
      ambito: 'hogar',
      ownerMiembroId: null,
      ultimos4: null,
      acreedor: 'Obras & Diseño',
      seq: 3,
    },
    {
      id: 'pas-alkosto',
      nombre: 'Alkosto',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_SANTIAGO,
      ultimos4: '9012',
      diaCorte: 5,
      diaPago: diaManana,
      seq: 4,
      cupo: 3_000_000,
      pagoLibreDesde: fechaEnMes(periodo, -3, 1),
      dolares: true,
    },
    {
      id: 'pas-falabella',
      nombre: 'Falabella CMR · tarjeta de crédito del hogar',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_CAMILA,
      ultimos4: '3344',
      diaCorte: 10,
      diaPago: diaManana,
      seq: 5,
      cupo: 2_500_000,
      pagoLibreDesde: fechaEnMes(periodo, -3, 1),
    },
    {
      id: 'pas-exito',
      nombre: 'Almacenes Éxito',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_SANTIAGO,
      ultimos4: '7788',
      diaCorte: 28,
      diaPago: diaAyer,
      seq: 6,
      cupo: 4_000_000,
      pagoLibreDesde: fechaEnMes(periodo, -3, 1),
    },
    {
      id: 'pas-krediya',
      nombre: 'Krediya',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_CAMILA,
      ultimos4: '5566',
      diaCorte: 18,
      diaPago: diaAyer,
      seq: 7,
      cupo: 1_500_000,
      pagoLibreDesde: fechaEnMes(periodo, -3, 1),
      dolares: true,
    },
    {
      id: 'pas-dollarcity',
      nombre: 'Dollarcity',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_CAMILA,
      ultimos4: '2210',
      diaCorte: 12,
      diaPago: diaManana,
      seq: 8,
      cupo: 2_000_000,
      pagoLibreDesde: fechaEnMes(periodo, -3, 1),
      dolares: true,
    },
    {
      id: 'pas-dos-pagos',
      nombre: 'Tarjeta dos pagos',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_SANTIAGO,
      ultimos4: '6677',
      diaCorte: 9,
      diaPago: diaManana,
      seq: 9,
      cupo: 1_800_000,
      pagoLibreDesde: fechaEnMes(periodo, -3, 1),
      dolares: true,
    },
    {
      id: 'pas-usd-cero',
      nombre: 'Krediya al día',
      tipo: 'tarjeta',
      ambito: 'hogar',
      ownerMiembroId: MIEMBRO_CAMILA,
      ultimos4: '8899',
      diaCorte: 20,
      diaPago: diaManana,
      seq: 10,
      cupo: 1_200_000,
      pagoLibreDesde: fechaEnMes(periodo, -3, 1),
      dolares: true,
    },
  ]

  const planes: PlanDemo[] = [
    {
      id: 'plan-visa',
      pasivoId: 'pas-visa',
      compraId: 'compra-visa-mercado',
      fechaInicio: fechaEnMes(periodo, -2, 10),
      capital: 1_050_000,
      sistema: 'capital_fijo',
      nCuotas: 4,
      fechaPrimeraCuota: fechaEnMes(periodo, -2, 15),
      tasaTipo: 'EA',
      tasaPpm: porcentajeAPpm(28.32),
    },
    {
      id: 'plan-nu',
      pasivoId: 'pas-nu',
      compraId: 'compra-nu-ropa',
      fechaInicio: fechaEnMes(periodo, 0, 8),
      capital: 468_000,
      sistema: 'capital_fijo',
      nCuotas: 3,
      fechaPrimeraCuota: fechaEnMes(periodo, 0, 20),
      tasaTipo: 'MV',
      tasaPpm: porcentajeAPpm(2.0997),
    },
    {
      id: 'plan-cocina',
      pasivoId: 'pas-cocina',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 5),
      capital: 1_200_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
    {
      id: 'plan-alkosto',
      pasivoId: 'pas-alkosto',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 1),
      capital: 1_240_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
    {
      id: 'plan-falabella',
      pasivoId: 'pas-falabella',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 1),
      capital: 380_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
    {
      id: 'plan-exito',
      pasivoId: 'pas-exito',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 1),
      capital: 2_100_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
    {
      id: 'plan-krediya',
      pasivoId: 'pas-krediya',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 1),
      capital: 640_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
    {
      id: 'plan-dollarcity',
      pasivoId: 'pas-dollarcity',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 1),
      capital: 850_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
    {
      id: 'plan-dos-pagos',
      pasivoId: 'pas-dos-pagos',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 1),
      capital: 600_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
    {
      id: 'plan-usd-cero',
      pasivoId: 'pas-usd-cero',
      compraId: null,
      fechaInicio: fechaEnMes(periodo, -3, 1),
      capital: 300_000,
      sistema: 'sin_calendario',
      nCuotas: null,
      fechaPrimeraCuota: null,
      tasaTipo: null,
      tasaPpm: null,
    },
  ]

  const cuotas: CuotaDemo[] = [
    ...[0, 1, 2, 3].map((indice) => ({
      id: `cuota-visa-${indice + 1}`,
      planId: 'plan-visa',
      numero: indice + 1,
      fechaVencimiento: fechaEnMes(periodo, indice - 2, 15),
      capital: 262_500,
    })),
    ...[0, 1, 2].map((indice) => ({
      id: `cuota-nu-${indice + 1}`,
      planId: 'plan-nu',
      numero: indice + 1,
      fechaVencimiento: fechaEnMes(periodo, indice, 20),
      capital: 156_000,
    })),
  ]

  const costos: CostoDemo[] = [
    ...[0, 1, 2, 3].map((indice) => ({
      id: `costo-visa-${indice + 1}`,
      pasivoId: 'pas-visa',
      cuotaId: `cuota-visa-${indice + 1}`,
      monto: 4_900,
      fechaCausacion: fechaEnMes(periodo, indice - 2, 15),
      origen: 'calculado' as const,
      seq: indice + 1,
      medioId: null,
    })),
    ...[0, 1, 2].map((indice) => ({
      id: `costo-nu-${indice + 1}`,
      pasivoId: 'pas-nu',
      cuotaId: `cuota-nu-${indice + 1}`,
      monto: 3_900,
      fechaCausacion: fechaEnMes(periodo, indice, 20),
      origen: 'calculado' as const,
      seq: indice + 5,
      medioId: null,
    })),
  ]

  const pagos: PagoDemo[] = [
    {
      id: 'pago-visa-1',
      pasivoId: 'pas-visa',
      tipo: 'abono',
      cuotaId: 'cuota-visa-1',
      monto: 267_400,
      fecha: fechaEnMes(periodo, -2, 15),
      medioId: 'mp-bancolombia',
      registradoPor: MIEMBRO_SANTIAGO,
      nota: 'Cuota Visa de septiembre',
      incluirEnGastos: false,
      categoriaGastoId: null,
      creadoEn: creadoEn(fechaEnMes(periodo, -2, 15)),
    },
    {
      id: 'pago-visa-2',
      pasivoId: 'pas-visa',
      tipo: 'abono',
      cuotaId: 'cuota-visa-2',
      monto: 267_400,
      fecha: fechaEnMes(periodo, -1, 15),
      medioId: 'mp-bancolombia',
      registradoPor: MIEMBRO_SANTIAGO,
      nota: 'Cuota Visa de octubre',
      incluirEnGastos: false,
      categoriaGastoId: null,
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 15)),
    },
    {
      id: 'pago-nu-1',
      pasivoId: 'pas-nu',
      tipo: 'abono',
      cuotaId: 'cuota-nu-1',
      monto: 159_900,
      fecha: fechaPagoMes(20),
      medioId: 'mp-davivienda',
      registradoPor: MIEMBRO_CAMILA,
      nota: 'Primera cuota de ropa',
      incluirEnGastos: false,
      categoriaGastoId: null,
      creadoEn: creadoEn(fechaPagoMes(20)),
    },
    {
      id: 'pago-cocina-1',
      pasivoId: 'pas-cocina',
      tipo: 'abono',
      cuotaId: null,
      monto: 200_000,
      fecha: fechaEnMes(periodo, -2, 18),
      medioId: 'mp-bancolombia',
      registradoPor: MIEMBRO_SANTIAGO,
      nota: 'Abono extra a la obra',
      incluirEnGastos: true,
      categoriaGastoId: 'cat-hogar',
      creadoEn: creadoEn(fechaEnMes(periodo, -2, 18)),
    },
    {
      id: 'pago-cocina-2',
      pasivoId: 'pas-cocina',
      tipo: 'abono',
      cuotaId: null,
      monto: 130_000,
      fecha: fechaEnMes(periodo, -1, 18),
      medioId: 'mp-davivienda',
      registradoPor: MIEMBRO_CAMILA,
      nota: 'Abono mes pasado',
      incluirEnGastos: true,
      categoriaGastoId: 'cat-hogar',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 18)),
    },
    {
      id: 'pago-cocina-3',
      pasivoId: 'pas-cocina',
      tipo: 'abono',
      cuotaId: null,
      monto: 150_000,
      fecha: fechaPagoMes(10),
      medioId: 'mp-bancolombia',
      registradoPor: MIEMBRO_SANTIAGO,
      nota: 'Abono de este mes',
      incluirEnGastos: true,
      categoriaGastoId: 'cat-hogar',
      creadoEn: creadoEn(fechaPagoMes(10)),
    },
    {
      id: 'pago-dollarcity-1',
      pasivoId: 'pas-dollarcity',
      tipo: 'abono',
      cuotaId: null,
      monto: 850_000,
      fecha: fechaPagoMes(15),
      medioId: 'mp-davivienda',
      registradoPor: MIEMBRO_CAMILA,
      nota: 'Pago de pesos; los dólares siguen abiertos',
      incluirEnGastos: false,
      categoriaGastoId: null,
      creadoEn: creadoEn(fechaPagoMes(15)),
    },
    {
      id: 'pago-dos-pagos-1',
      pasivoId: 'pas-dos-pagos',
      tipo: 'abono',
      cuotaId: null,
      monto: 600_000,
      fecha: fechaPagoMes(16),
      medioId: 'mp-bancolombia',
      registradoPor: MIEMBRO_SANTIAGO,
      nota: 'Pago de pesos y de dólares del mes',
      incluirEnGastos: false,
      categoriaGastoId: null,
      creadoEn: creadoEn(fechaPagoMes(16)),
    },
    {
      id: 'pago-exito-1',
      pasivoId: 'pas-exito',
      tipo: 'abono',
      cuotaId: null,
      monto: 1_000_000,
      fecha: fechaEnMes(periodo, -1, 28),
      medioId: 'mp-bancolombia',
      registradoPor: MIEMBRO_SANTIAGO,
      nota: 'Pago adelantado del mes',
      incluirEnGastos: false,
      categoriaGastoId: null,
      periodoCubierto: periodo,
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 28)),
    },
  ]

  const movimientosDivisa: MovimientoDivisaDemo[] = [
    {
      id: 'divisa-saldo-alkosto',
      pasivoId: 'pas-alkosto',
      tipo: 'saldo',
      fecha: fechaEnMes(periodo, -3, 1),
      centavos: centavosUsd(50_000),
      montoCop: null,
      compraId: null,
      medioId: null,
      periodoCubierto: null,
      nota: 'Saldo en dólares de la tarjeta',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_SANTIAGO,
      creadoEn: creadoEn(fechaEnMes(periodo, -3, 1)),
    },
    {
      id: 'divisa-saldo-krediya',
      pasivoId: 'pas-krediya',
      tipo: 'saldo',
      fecha: fechaEnMes(periodo, -2, 1),
      centavos: centavosUsd(25_000),
      montoCop: null,
      compraId: null,
      medioId: null,
      periodoCubierto: null,
      nota: 'Deuda en dólares de la tarjeta',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_CAMILA,
      creadoEn: creadoEn(fechaEnMes(periodo, -2, 1)),
    },
    {
      id: 'divisa-saldo-dollarcity',
      pasivoId: 'pas-dollarcity',
      tipo: 'saldo',
      fecha: fechaEnMes(periodo, -2, 1),
      centavos: centavosUsd(1_234_567),
      montoCop: null,
      compraId: null,
      medioId: null,
      periodoCubierto: null,
      nota: 'Deuda larga en dólares',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_CAMILA,
      creadoEn: creadoEn(fechaEnMes(periodo, -2, 1)),
    },
    {
      id: 'divisa-saldo-dos-pagos',
      pasivoId: 'pas-dos-pagos',
      tipo: 'saldo',
      fecha: fechaEnMes(periodo, -2, 1),
      centavos: centavosUsd(50_000),
      montoCop: null,
      compraId: null,
      medioId: null,
      periodoCubierto: null,
      nota: 'Deuda en dólares de la tarjeta',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_SANTIAGO,
      creadoEn: creadoEn(fechaEnMes(periodo, -2, 1)),
    },
    {
      id: 'divisa-pago-dos-pagos',
      pasivoId: 'pas-dos-pagos',
      tipo: 'pago',
      fecha: fechaPagoMes(16),
      centavos: centavosUsd(20_000),
      montoCop: 720_000,
      compraId: null,
      medioId: 'mp-bancolombia',
      periodoCubierto: periodo,
      nota: 'Pago de dólares del mes',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_SANTIAGO,
      creadoEn: creadoEn(fechaPagoMes(16)),
    },
    {
      id: 'divisa-saldo-cero-entra',
      pasivoId: 'pas-usd-cero',
      tipo: 'saldo',
      fecha: fechaEnMes(periodo, -2, 1),
      centavos: centavosUsd(10_000),
      montoCop: null,
      compraId: null,
      medioId: null,
      periodoCubierto: null,
      nota: null,
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_CAMILA,
      creadoEn: creadoEn(fechaEnMes(periodo, -2, 1)),
    },
    {
      id: 'divisa-saldo-cero-sale',
      pasivoId: 'pas-usd-cero',
      tipo: 'pago',
      fecha: fechaEnMes(periodo, -1, 5),
      centavos: centavosUsd(10_000),
      montoCop: 400_000,
      compraId: null,
      medioId: 'mp-davivienda',
      periodoCubierto: mesConDesplazamiento(periodo, -1),
      nota: 'Dejó la deuda en dólares en cero',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_CAMILA,
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 5)),
    },
    {
      id: 'divisa-compra-alkosto',
      pasivoId: 'pas-alkosto',
      tipo: 'compra',
      fecha: fechaEnMes(periodo, 0, 8),
      centavos: centavosUsd(35_000),
      montoCop: 1_400_000,
      compraId: 'compra-alkosto-dolares',
      medioId: null,
      periodoCubierto: null,
      nota: 'Compra en dólares',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_SANTIAGO,
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 8)),
    },
    {
      id: 'divisa-pago-alkosto',
      pasivoId: 'pas-alkosto',
      tipo: 'pago',
      fecha: fechaPagoMes(12),
      centavos: centavosUsd(10_000),
      montoCop: 400_000,
      compraId: null,
      medioId: 'mp-bancolombia',
      periodoCubierto: periodo,
      nota: 'Pago de dólares de la tarjeta',
      incluirEnGastos: false,
      categoriaGastoId: null,
      registradoPor: MIEMBRO_SANTIAGO,
      creadoEn: creadoEn(fechaPagoMes(12)),
    },
  ]

  const compras: CompraDemo[] = [
    {
      id: 'compra-alkosto-dolares',
      fecha: fechaEnMes(periodo, 0, 8),
      descripcion: 'Compra en dólares · Alkosto',
      monto: 1_400_000,
      categoriaId: 'cat-hogar',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'financiado',
      medioId: null,
      pasivoId: 'pas-alkosto',
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 8)),
    },
    {
      id: 'compra-mes-pasado-arriendo',
      fecha: fechaEnMes(periodo, -1, 5),
      descripcion: 'Arriendo apartamento',
      monto: 1_850_000,
      categoriaId: 'cat-arriendo',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-cuenta-comun',
      pasivoId: null,
      obligacionId: 'obl-arriendo',
      periodo: mesConDesplazamiento(periodo, -1),
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 5)),
    },
    {
      id: 'compra-mes-pasado-d1',
      fecha: fechaEnMes(periodo, -1, 9),
      descripcion: 'D1',
      monto: 146_300,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 9)),
    },
    {
      id: 'compra-mes-pasado-exito',
      fecha: fechaEnMes(periodo, -1, 16),
      descripcion: 'Mercado Éxito',
      monto: 298_700,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 16)),
    },
    {
      id: 'compra-mes-pasado-epm',
      fecha: fechaEnMes(periodo, -1, 12),
      descripcion: 'Servicios públicos EPM',
      monto: 274_500,
      categoriaId: 'cat-servicios',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-cuenta-comun',
      pasivoId: null,
      obligacionId: 'obl-epm',
      periodo: mesConDesplazamiento(periodo, -1),
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 12)),
    },
    {
      id: 'compra-mes-pasado-internet',
      fecha: fechaEnMes(periodo, -1, 20),
      descripcion: 'Internet Claro 500 Mbps',
      monto: 119_900,
      categoriaId: 'cat-servicios',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-cuenta-comun',
      pasivoId: null,
      obligacionId: 'obl-internet',
      periodo: mesConDesplazamiento(periodo, -1),
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 20)),
    },
    {
      id: 'compra-mes-pasado-homecenter',
      fecha: fechaEnMes(periodo, -1, 24),
      descripcion: 'Homecenter',
      monto: 165_400,
      categoriaId: 'cat-hogar',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 24)),
    },
    {
      id: 'compra-mes-pasado-uber',
      fecha: fechaEnMes(periodo, -1, 22),
      descripcion: 'Uber al trabajo',
      monto: 34_600,
      categoriaId: 'cat-transporte',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 22)),
    },
    {
      id: 'compra-mes-pasado-farmatodo',
      fecha: fechaEnMes(periodo, -1, 11),
      descripcion: 'Farmatodo',
      monto: 42_900,
      categoriaId: 'cat-salud',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-efectivo',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 11)),
    },
    {
      id: 'compra-mes-pasado-rappi',
      fecha: fechaEnMes(periodo, -1, 18),
      descripcion: 'Rappi domicilio',
      monto: 88_700,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 18)),
    },
    {
      id: 'compra-mes-pasado-laika',
      fecha: fechaEnMes(periodo, -1, 7),
      descripcion: 'Concentrado Luna',
      monto: 118_900,
      categoriaId: 'cat-mascotas',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -1, 7)),
    },
    {
      id: 'compra-visa-mercado',
      fecha: fechaEnMes(periodo, -2, 10),
      descripcion: 'Mercado Éxito a cuotas',
      monto: 1_050_000,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: null,
      pagoTipo: 'financiado',
      medioId: null,
      pasivoId: 'pas-visa',
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, -2, 10)),
    },
    {
      id: 'compra-nu-ropa',
      fecha: fechaEnMes(periodo, 0, 8),
      descripcion: 'Ropa y calzado Nu',
      monto: 468_000,
      categoriaId: 'cat-otros',
      ambito: 'hogar',
      miembroId: null,
      pagoTipo: 'financiado',
      medioId: null,
      pasivoId: 'pas-nu',
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 8)),
    },
    {
      id: 'compra-arriendo',
      fecha: fechaEnMes(periodo, 0, 5),
      descripcion: 'Arriendo apartamento',
      monto: 1_850_000,
      categoriaId: 'cat-arriendo',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-cuenta-comun',
      pasivoId: null,
      obligacionId: 'obl-arriendo',
      periodo,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 5)),
    },
    {
      id: 'compra-internet',
      fecha: fechaEnMes(periodo, 0, 20),
      descripcion: 'Internet Claro 500 Mbps',
      monto: 119_900,
      categoriaId: 'cat-servicios',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-cuenta-comun',
      pasivoId: null,
      obligacionId: 'obl-internet',
      periodo,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 20)),
    },
    {
      id: 'compra-d1',
      fecha: fechaEnMes(periodo, 0, 21),
      descripcion: 'D1',
      monto: 128_450,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 21)),
    },
    {
      id: 'compra-exito',
      fecha: fechaEnMes(periodo, 0, 17),
      descripcion: 'Mercado Éxito',
      monto: 342_780,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 17)),
    },
    {
      id: 'compra-ara',
      fecha: fechaEnMes(periodo, 0, 12),
      descripcion: 'Tiendas Ara',
      monto: 96_320,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-efectivo',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 12)),
    },
    {
      id: 'compra-rappi',
      fecha: fechaEnMes(periodo, 0, 19),
      descripcion: 'Rappi domicilio',
      monto: 74_900,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 19)),
    },
    {
      id: 'compra-mercado-central',
      fecha: fechaEnMes(periodo, 0, 25),
      descripcion: 'Mercado Central Villa',
      monto: 84_700,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-efectivo',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 25)),
    },
    {
      id: 'compra-uber',
      fecha: fechaEnMes(periodo, 0, 22),
      descripcion: 'Uber al trabajo',
      monto: 23_800,
      categoriaId: 'cat-transporte',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 22)),
    },
    {
      id: 'compra-farmatodo',
      fecha: fechaEnMes(periodo, 0, 9),
      descripcion: 'Farmatodo',
      monto: 58_650,
      categoriaId: 'cat-salud',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 9)),
    },
    {
      id: 'compra-laika',
      fecha: fechaEnMes(periodo, 0, 7),
      descripcion: 'Concentrado Luna',
      monto: 118_900,
      categoriaId: 'cat-mascotas',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 7)),
      itemDespensaId: 'item-comida',
      mascotaId: 'mascota-luna',
    },
    {
      id: 'compra-arena',
      fecha: fechaEnMes(periodo, 0, 14),
      descripcion: 'Arena aglomerante Milo',
      monto: 39_900,
      categoriaId: 'cat-mascotas',
      ambito: 'hogar',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 14)),
      itemDespensaId: 'item-arena',
      mascotaId: 'mascota-milo',
    },
    {
      id: 'compra-dollarcity',
      fecha: fechaEnMes(periodo, 0, 16),
      descripcion: 'Dollarcity',
      monto: 45_990,
      categoriaId: 'cat-hogar',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-cuenta-comun',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 16)),
    },
    {
      id: 'compra-homecenter',
      fecha: fechaEnMes(periodo, 0, 23),
      descripcion: 'Homecenter',
      monto: 189_900,
      categoriaId: 'cat-hogar',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 23)),
    },
    {
      id: 'compra-juan-valdez',
      fecha: fechaEnMes(periodo, 0, 11),
      descripcion: 'Juan Valdez',
      monto: 32_500,
      categoriaId: 'cat-entretenimiento',
      ambito: 'hogar',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-efectivo',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 11)),
    },
    {
      id: 'compra-personal-santiago',
      fecha: fechaEnMes(periodo, 0, 18),
      descripcion: 'Café con el equipo',
      monto: 18_000,
      categoriaId: 'cat-entretenimiento',
      ambito: 'personal',
      miembroId: MIEMBRO_SANTIAGO,
      pagoTipo: 'contado',
      medioId: 'mp-bancolombia',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_SANTIAGO,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 18)),
    },
    {
      id: 'compra-personal-camila',
      fecha: fechaEnMes(periodo, 0, 13),
      descripcion: 'Skincare',
      monto: 89_900,
      categoriaId: 'cat-salud',
      ambito: 'personal',
      miembroId: MIEMBRO_CAMILA,
      pagoTipo: 'contado',
      medioId: 'mp-davivienda',
      pasivoId: null,
      obligacionId: null,
      periodo: null,
      registradoPor: MIEMBRO_CAMILA,
      origen: 'manual',
      creadoEn: creadoEn(fechaEnMes(periodo, 0, 13)),
    },
  ]

  const obligaciones: ObligacionDemo[] = [
    {
      id: 'obl-arriendo',
      nombre: 'Arriendo apartamento',
      categoriaId: 'cat-arriendo',
      montoEstimado: 1_850_000,
      diaVencimiento: 5,
      periodicidad: 'mensual',
      mesInicio: '2026-01',
      activa: true,
    },
    {
      id: 'obl-internet',
      nombre: 'Internet Claro',
      categoriaId: 'cat-servicios',
      montoEstimado: 119_900,
      diaVencimiento: 20,
      periodicidad: 'mensual',
      mesInicio: '2026-01',
      activa: true,
    },
    {
      id: 'obl-epm',
      nombre: 'Servicios públicos EPM',
      categoriaId: 'cat-servicios',
      montoEstimado: 285_000,
      diaVencimiento: 12,
      periodicidad: 'mensual',
      mesInicio: '2026-01',
      activa: true,
    },
    {
      id: 'obl-gimnasio',
      nombre: 'Gimnasio Bodytech',
      categoriaId: 'cat-salud',
      montoEstimado: 149_000,
      diaVencimiento: 28,
      periodicidad: 'mensual',
      mesInicio: '2026-01',
      activa: true,
    },
  ]

  const aportes: AporteDemo[] = [
    {
      id: 'aporte-1',
      medioOrigenId: 'mp-bancolombia',
      medioDestinoId: 'mp-cuenta-comun',
      monto: 1_200_000,
      fecha: fechaEnMes(periodo, 0, 3),
      nota: 'Aporte al fondo común',
    },
    {
      id: 'aporte-2',
      medioOrigenId: 'mp-davivienda',
      medioDestinoId: 'mp-cuenta-comun',
      monto: 900_000,
      fecha: fechaEnMes(periodo, 0, 5),
      nota: 'Aporte al fondo común',
    },
    {
      id: 'aporte-3',
      medioOrigenId: 'mp-bancolombia',
      medioDestinoId: 'mp-cuenta-comun',
      monto: 350_000,
      fecha: fechaEnMes(periodo, 0, 22),
      nota: 'Aporte extra para mercado',
    },
  ]

  const ingresos: IngresoDemo[] = [
    {
      id: 'ing-santiago-fijo',
      serieId: 'serie-santiago-sueldo',
      miembroId: MIEMBRO_SANTIAGO,
      tipo: 'fijo',
      descripcion: 'Salario',
      monto: 8_500_000,
      diaEsperado: 30,
      vigenteDesde: '2026-01-01',
      vigenteHasta: null,
      fecha: null,
    },
    {
      id: 'ing-camila-fijo',
      serieId: 'serie-camila-sueldo',
      miembroId: MIEMBRO_CAMILA,
      tipo: 'fijo',
      descripcion: 'Salario',
      monto: 6_200_000,
      diaEsperado: 30,
      vigenteDesde: '2026-01-01',
      vigenteHasta: null,
      fecha: null,
    },
    {
      id: 'ing-santiago-variable',
      serieId: null,
      miembroId: MIEMBRO_SANTIAGO,
      tipo: 'variable',
      descripcion: 'Freelance de diseño',
      monto: 1_250_000,
      diaEsperado: null,
      vigenteDesde: null,
      vigenteHasta: null,
      fecha: fechaEnMes(periodo, 0, 15),
    },
    {
      id: 'ing-camila-variable',
      serieId: null,
      miembroId: MIEMBRO_CAMILA,
      tipo: 'variable',
      descripcion: 'Venta de ilustraciones',
      monto: 480_000,
      diaEsperado: null,
      vigenteDesde: null,
      vigenteHasta: null,
      fecha: fechaEnMes(periodo, 0, 20),
    },
  ]

  const recepciones: RecepcionDemo[] = [
    {
      id: 'recepcion-santiago-fijo',
      ingresoId: 'ing-santiago-fijo',
      serieId: 'serie-santiago-sueldo',
      periodo,
      recibido: true,
      montoRecibido: null,
      fechaRecepcion: fechaEnMes(periodo, 0, 27),
      seq: 1,
    },
  ]

  const mascotas: MascotaLeida[] = [
    {
      id: 'mascota-luna',
      nombre: 'Luna',
      especie: 'perro',
      fechaNacimiento: '2022-04-18',
      colores: ['blanco'],
      activa: true,
      seq: 1,
    },
    {
      id: 'mascota-milo',
      nombre: 'Milo',
      especie: 'gato',
      fechaNacimiento: '2023-09-02',
      colores: ['negro'],
      activa: true,
      seq: 2,
    },
  ]

  const itemsDespensa: ItemDespensa[] = [
    {
      id: 'item-comida',
      mascotaId: 'mascota-luna',
      nombre: 'Concentrado premium',
      tipo: 'comida',
      categoriaId: 'cat-mascotas',
      frecuenciaDias: 30,
      umbralAlertaPct: 25,
      montoHabitual: 118_900,
      activo: true,
    },
    {
      id: 'item-arena',
      mascotaId: 'mascota-milo',
      nombre: 'Arena aglomerante',
      tipo: 'higiene',
      categoriaId: 'cat-mascotas',
      frecuenciaDias: 21,
      umbralAlertaPct: 20,
      montoHabitual: 39_900,
      activo: true,
    },
    {
      id: 'item-antipulgas',
      mascotaId: null,
      nombre: 'Antipulgas',
      tipo: 'salud',
      categoriaId: 'cat-mascotas',
      frecuenciaDias: 90,
      umbralAlertaPct: 30,
      montoHabitual: 62_400,
      activo: true,
    },
    {
      id: 'item-shampoo',
      mascotaId: null,
      nombre: 'Shampoo hipoalergénico',
      tipo: 'higiene',
      categoriaId: 'cat-mascotas',
      frecuenciaDias: null,
      umbralAlertaPct: 15,
      montoHabitual: 34_500,
      activo: true,
    },
  ]

  const observaciones: ObservacionNivel[] = [
    {
      id: 'obs-comida',
      itemDespensaId: 'item-comida',
      compraId: 'compra-laika',
      fecha: fechaEnMes(periodo, 0, 5),
      nivelPct: 30,
      origen: 'compra',
      ambito: 'hogar',
    },
    {
      id: 'obs-arena',
      itemDespensaId: 'item-arena',
      compraId: 'compra-arena',
      fecha: fechaEnMes(periodo, 0, 14),
      nivelPct: 18,
      origen: 'compra',
      ambito: 'hogar',
    },
    {
      id: 'obs-antipulgas',
      itemDespensaId: 'item-antipulgas',
      compraId: null,
      fecha: fechaEnMes(periodo, 0, 1),
      nivelPct: 55,
      origen: 'ajuste',
      ambito: 'hogar',
    },
    {
      id: 'obs-shampoo',
      itemDespensaId: 'item-shampoo',
      compraId: null,
      fecha: fechaEnMes(periodo, 0, 2),
      nivelPct: 85,
      origen: 'ajuste',
      ambito: 'hogar',
    },
  ]

  const itemsLista: ItemListaDemo[] = [
    {
      id: 'lista-leche',
      nombre: 'Leche',
      cantidad: '2 L',
      itemDespensaId: null,
      seccion: 'lacteos',
      eliminadoEn: null,
      seq: 1,
    },
    {
      id: 'lista-pan',
      nombre: 'Pan',
      cantidad: null,
      itemDespensaId: null,
      seccion: 'panaderia',
      eliminadoEn: null,
      seq: 2,
    },
    {
      // Referencia el concentrado de Luna: deja de aparecer como sugerencia.
      id: 'lista-concentrado',
      nombre: 'Concentrado premium',
      cantidad: null,
      itemDespensaId: 'item-comida',
      seccion: 'mascotas',
      eliminadoEn: null,
      seq: 3,
    },
    {
      id: 'lista-detergente',
      nombre: 'Detergente',
      cantidad: null,
      itemDespensaId: null,
      seccion: 'aseo_hogar',
      eliminadoEn: null,
      seq: 4,
    },
  ]

  const vinculosLista: VinculoListaDemo[] = [
    {
      id: 'vinculo-lista-1',
      compraId: 'compra-exito',
      itemListaId: 'lista-detergente',
      precioReferencia: 18_500,
      eliminadoEn: null,
    },
  ]

  const comercios: ComercioFrecuenteItem[] = [
    { id: 'com-d1', nombre: 'D1', categoriaSugeridaId: 'cat-mercado', activo: true, orden: 0 },
    { id: 'com-exito', nombre: 'Éxito', categoriaSugeridaId: 'cat-mercado', activo: true, orden: 1 },
    { id: 'com-ara', nombre: 'Ara', categoriaSugeridaId: 'cat-mercado', activo: true, orden: 2 },
    { id: 'com-carulla', nombre: 'Carulla', categoriaSugeridaId: 'cat-mercado', activo: true, orden: 3 },
    { id: 'com-rappi', nombre: 'Rappi', categoriaSugeridaId: 'cat-mercado', activo: true, orden: 4 },
    { id: 'com-uber', nombre: 'Uber', categoriaSugeridaId: 'cat-transporte', activo: true, orden: 5 },
    { id: 'com-laika', nombre: 'Laika', categoriaSugeridaId: 'cat-mascotas', activo: true, orden: 6 },
    {
      id: 'com-mercado-central',
      nombre: 'Mercado Central Villa',
      categoriaSugeridaId: 'cat-mercado',
      activo: true,
      orden: 7,
    },
  ]

  const comentarios: ComentarioRapidoItem[] = [
    { id: 'coment-mercado', categoriaId: 'cat-mercado', texto: 'Mercado de la semana', activo: true, orden: 0 },
    { id: 'coment-uber', categoriaId: 'cat-transporte', texto: 'Uber al trabajo', activo: true, orden: 1 },
    { id: 'coment-luna', categoriaId: 'cat-mascotas', texto: 'Concentrado de Luna', activo: true, orden: 2 },
  ]

  const mediosCatalogo: MedioOpcion[] = medios.map((medio) => ({
    tipo: 'medio',
    id: medio.id,
    nombre: medio.nombre,
    ambito: null,
    ownerMiembroId: medio.ownerMiembroId,
  }))

  const tarjetasCatalogo: MedioOpcion[] = pasivos
    .filter((pasivo) => pasivo.tipo === 'tarjeta')
    .map((pasivo, indice) => ({
      tipo: 'tarjeta',
      orden: mediosCatalogo.length + indice,
      id: pasivo.id,
      nombre: pasivo.nombre,
      ambito: pasivo.ambito,
      ownerMiembroId: pasivo.ownerMiembroId,
      ultimos4: pasivo.ultimos4,
      diaCorte: pasivo.diaCorte ?? 20,
      diaPago: pasivo.diaPago ?? 25,
      tasa:
        pasivo.tasaTipo && pasivo.tasaPpm !== undefined
          ? { tipo: pasivo.tasaTipo, ppm: pasivo.tasaPpm }
          : null,
      pagoLibre: (pasivo.pagoLibreDesde ?? null) !== null,
      dolares: pasivo.dolares === true,
    }))

  const catalogo: CatalogoCompra = {
    categorias: categorias.map((categoria) => ({
      id: categoria.id,
      nombre: categoria.nombre,
      icono: categoria.icono,
      orden: categoria.orden,
    })),
    medios: [...mediosCatalogo, ...tarjetasCatalogo],
    comercios: comercios.map((comercio) => ({
      id: comercio.id,
      nombre: comercio.nombre,
      categoriaSugeridaId: comercio.categoriaSugeridaId,
    })),
    comentariosRapidos: comentarios.map((comentario) => ({
      id: comentario.id,
      categoriaId: comentario.categoriaId,
      texto: comentario.texto,
    })),
  }

  return {
    ahora,
    periodo,
    hoy,
    hogar: { id: HOGAR_DEMO_ID, nombre: 'Casa Villa', miembros },
    categorias,
    medios,
    comercios,
    comentarios,
    compras,
    pasivos,
    planes,
    cuotas,
    costos,
    pagos,
    movimientosDivisa,
    obligaciones,
    aportes,
    ingresos,
    recepciones,
    mascotas,
    itemsDespensa,
    observaciones,
    itemsLista,
    vinculosLista,
    catalogo,
    nuevoId,
  }
}
