/**
 * In-memory ports for the dev-only demo mode. They read and mutate the single
 * dataset from `datosDemo.ts`, so payments, transfers and pantry changes are
 * reflected by every screen after a reload.
 */

import { centavosUsd, comparar, esCero, restar, sumar } from '../../domain/dolares'
import type { CompraRapidaPort, RegistroLocal } from '../controladorCompraRapida'
import { PuertoEnMemoria } from '../puertoEnMemoria'
import type {
  DatosBalance,
  EstadoLocalDispositivo,
  BalancePort,
  ResultadoEnvioBalance,
} from '../controladorBalance'
import type { DatosGastos, GastosPort } from '../controladorGastos'
import type { DatosDespensa, MascotasPort, ResultadoEnvioMascotas } from '../controladorMascotas'
import type {
  DatosLista,
  LineaCarritoGuardada,
  ListaPort,
} from '../controladorLista'
import type { EstadoSincronizacionLista } from '../lista'
import type { DatosObligaciones, ObligacionesPort, ResultadoEnvio } from '../controladorObligaciones'
import type { ComentariosRapidosPort, DatosComentariosRapidos } from '../comentariosRapidos'
import { ErrorCategoria, type CategoriasPort } from '../categorias'
import type { ComerciosPort, DatosComercios } from '../comercios'
import type { InvitacionActiva, InvitacionesPort, ResultadoCanjeInvitacion } from '../invitaciones'
import { compararOrdenDeCompra, type ObligacionDeCompra } from '../compraRapida'
import type { EditarMedioEntrada, MedioDePagoItem, MediosDePagoPort, NuevoMedioEntrada } from '../mediosDePago'
import type { LoteBalance } from '../../domain/loteBalance'
import type { LoteCompra } from '../../domain/loteCompra'
import type { FilaCompraItemLista, LoteLista } from '../../domain/loteLista'
import type { LoteMascotas } from '../../domain/loteMascotas'
import type { LoteObligaciones } from '../../domain/loteObligaciones'
import type { PaqueteExportacion } from '../../domain/exportacion'
import type { CompraDemo, DatosDemo, PasivoDemo } from './datosDemo'

type Fila = Record<string, unknown>

/**
 * Demo preferences live per dataset, so every screen built from the same
 * `DatosDemo` reads the same value, exactly like the Dexie `preferencias`
 * table in the real adapters. A new dataset starts empty except for the
 * balance percentage the demo ships on.
 */
const preferenciasPorDatos = new WeakMap<DatosDemo, Map<string, string>>()

function preferenciasDe(datos: DatosDemo): Map<string, string> {
  const existentes = preferenciasPorDatos.get(datos)
  if (existentes) return existentes
  const nuevas = new Map<string, string>([['mostrar_pct_ingreso', 'true']])
  preferenciasPorDatos.set(datos, nuevas)
  return nuevas
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : String(valor ?? '')
}

function numero(valor: unknown): number {
  return typeof valor === 'number' ? valor : Number(valor ?? 0)
}

function textoONulo(valor: unknown): string | null {
  return valor === null || valor === undefined ? null : texto(valor)
}

function creadoEnDe(fecha: string): string {
  return `${fecha}T15:00:00.000Z`
}

function tabla<T extends object>(filas: T[]): Array<Record<string, unknown>> {
  return filas as unknown as Array<Record<string, unknown>>
}

function filaUnica(filas: Record<string, Fila[]> | undefined, nombre: string): Fila | undefined {
  return filas?.[nombre]?.[0]
}

function compraDesdeFila(fila: Fila, registradoPor: string, periodo: string | null): CompraDemo {
  return {
    id: texto(fila.id),
    fecha: texto(fila.fecha),
    descripcion: texto(fila.descripcion),
    monto: numero(fila.monto_total),
    categoriaId: texto(fila.categoria_id),
    ambito: fila.ambito === 'personal' ? 'personal' : 'hogar',
    miembroId: textoONulo(fila.miembro_id),
    pagoTipo: fila.pago_tipo === 'financiado' ? 'financiado' : 'contado',
    medioId: textoONulo(fila.medio_de_pago_id),
    pasivoId: textoONulo(fila.financiada_por_pasivo_id),
    obligacionId: textoONulo(fila.obligacion_id),
    periodo,
    registradoPor,
    origen: 'manual',
    creadoEn: `${texto(fila.fecha)}T15:00:00.000Z`,
  }
}

function obligacionesDemo(datos: DatosDemo): ObligacionDeCompra[] {
  return datos.catalogo.medios.filter(
    (opcion): opcion is ObligacionDeCompra => opcion.tipo !== 'medio',
  )
}

export function crearPuertoComprasDemo(datos: DatosDemo): CompraRapidaPort {
  const memoria = new PuertoEnMemoria(datos.catalogo)
  const aplicados = new Set<string>()
  const planPorCompra = new Map<string, string[]>()

  function aplicarLote(lote: LoteCompra) {
    if (aplicados.has(lote.lote_id)) return
    aplicados.add(lote.lote_id)
    const compra = lote.filas.compra[0]
    datos.compras.push({
      id: compra.id,
      fecha: compra.fecha,
      descripcion: compra.descripcion,
      monto: compra.monto_total,
      categoriaId: compra.categoria_id,
      ambito: compra.ambito,
      miembroId: compra.miembro_id,
      pagoTipo: compra.pago_tipo,
      medioId: compra.medio_de_pago_id,
      pasivoId: compra.financiada_por_pasivo_id,
      obligacionId: null,
      periodo: compra.fecha.slice(0, 7),
      registradoPor: compra.miembro_id ?? datos.hogar.miembros[0]?.id ?? '',
      origen: compra.origen,
      creadoEn: `${compra.fecha}T15:00:00.000Z`,
    })

    const planes: string[] = []
    for (const plan of lote.filas.plan_de_cuotas) {
      planes.push(plan.id)
      datos.planes.push({
        id: plan.id,
        pasivoId: plan.pasivo_id,
        compraId: plan.compra_id,
        fechaInicio: plan.fecha_inicio,
        capital: plan.capital,
        sistema: plan.sistema === 'capital_fijo' ? 'capital_fijo' : 'sin_calendario',
        nCuotas: plan.n_cuotas,
        fechaPrimeraCuota: plan.fecha_primera_cuota,
        tasaTipo: plan.tasa_tipo,
        tasaPpm: plan.tasa_ppm,
      })
    }
    planPorCompra.set(compra.id, planes)

    for (const cuota of lote.filas.cuota) {
      datos.cuotas.push({
        id: cuota.id,
        planId: cuota.plan_id,
        numero: cuota.numero,
        fechaVencimiento: cuota.fecha_vencimiento,
        capital: cuota.capital,
      })
    }
    for (const costo of lote.filas.costo_financiero) {
      datos.costos.push({
        id: costo.id,
        pasivoId: costo.pasivo_id,
        cuotaId: costo.cuota_id,
        monto: costo.monto,
        fechaCausacion: costo.fecha_causacion,
        origen: 'calculado',
        seq: 0,
        medioId: null,
      })
    }

    for (const movimiento of lote.filas.movimiento_divisa ?? []) {
      datos.movimientosDivisa.push({
        id: movimiento.id,
        pasivoId: movimiento.pasivo_id,
        tipo: 'compra',
        fecha: movimiento.fecha,
        centavos: movimiento.centavos,
        montoCop: movimiento.monto_cop,
        compraId: movimiento.compra_id,
        medioId: null,
        periodoCubierto: null,
        nota: null,
        incluirEnGastos: false,
        categoriaGastoId: null,
        registradoPor: compra.miembro_id ?? datos.hogar.miembros[0]?.id ?? '',
        creadoEn: creadoEnDe(compra.fecha),
      })
    }

    // Vínculos con la lista de mercado: solo inserción (L2) y mismo lote (S8).
    const filas = lote.filas as LoteCompra['filas'] & {
      compra_item_lista?: FilaCompraItemLista[]
    }
    for (const vinculo of filas.compra_item_lista ?? []) {
      datos.vinculosLista.push({
        id: vinculo.id,
        compraId: vinculo.compra_id,
        itemListaId: vinculo.item_lista_id,
        precioReferencia: vinculo.precio_referencia,
        eliminadoEn: null,
      })
    }
  }

  function revertirCompra(compraId: string) {
    const indice = datos.compras.findIndex((compra) => compra.id === compraId)
    if (indice === -1) return
    const [compra] = datos.compras.splice(indice, 1)
    if (!compra) return
    const planes = planPorCompra.get(compra.id) ?? []
    const cuotas = datos.cuotas.filter((cuota) => planes.includes(cuota.planId)).map((c) => c.id)
    datos.planes.splice(
      0,
      datos.planes.length,
      ...datos.planes.filter((plan) => !planes.includes(plan.id)),
    )
    datos.cuotas.splice(
      0,
      datos.cuotas.length,
      ...datos.cuotas.filter((cuota) => !planes.includes(cuota.planId)),
    )
    datos.costos.splice(
      0,
      datos.costos.length,
      ...datos.costos.filter((costo) => !cuotas.includes(costo.cuotaId ?? '')),
    )
    datos.vinculosLista.splice(
      0,
      datos.vinculosLista.length,
      ...datos.vinculosLista.filter((vinculo) => vinculo.compraId !== compra.id),
    )
    planPorCompra.delete(compra.id)
  }

  function loteDe(loteId: string): LoteCompra | null {
    // A saved lote is always the purchase itself; the id is the purchase id.
    return memoria.pendientes.get(loteId) ?? null
  }

  return {
    async cargarCatalogo() {
      const catalogo = await memoria.cargarCatalogo()
      return {
        ...catalogo,
        medios: [
          ...datos.medios.filter((medio) => medio.activo)
            .map((medio) => ({
              orden: medio.orden,
              opcion: {
                tipo: 'medio' as const,
                id: medio.id,
                nombre: medio.nombre,
                ambito: null,
                ownerMiembroId: medio.ownerMiembroId,
                ...(medio.marca ? { marca: medio.marca } : {}),
              },
            })),
          ...obligacionesDemo(datos).map((opcion) => ({ orden: opcion.orden, opcion })),
        ]
          .sort((a, b) =>
            compararOrdenDeCompra({ ...a.opcion, orden: a.orden }, { ...b.opcion, orden: b.orden }),
          )
          .map(({ opcion }) => opcion),
      }
    },
    buscarAlias: (nit: string) => memoria.buscarAlias(nit),
    buscarPorCufe: (cufe: string) => memoria.buscarPorCufe(cufe),
    async guardarLote(lote: LoteCompra, registro: RegistroLocal) {
      await memoria.guardarLote(lote, registro)
      aplicarLote(lote)
    },
    async descartarLote(loteId: string) {
      const lote = loteDe(loteId)
      const descartado = await memoria.descartarLote(loteId)
      if (descartado) {
        if (lote) revertirCompra(lote.filas.compra[0].id)
        aplicados.delete(loteId)
      }
      return descartado
    },
    registrosDesde: (desde: string) => memoria.registrosDesde(desde),
    enviarPendientes: (antes: string) => memoria.enviarPendientes(antes),
    estadoSincronizacion: () => memoria.estadoSincronizacion(),
    leerPreferencia: (clave: string) => memoria.leerPreferencia(clave),
    guardarPreferencia: (clave: string, valor: string) => memoria.guardarPreferencia(clave, valor),
  }
}

export function crearPuertoGastosDemo(datos: DatosDemo): GastosPort {
  const cargar = async (): Promise<{ datos: DatosGastos; sinConexion: boolean }> => ({
    datos: {
      compras: datos.compras.map((compra) => ({
        id: compra.id,
        fecha: compra.fecha,
        creado_en: compra.creadoEn,
        descripcion: compra.descripcion,
        monto_total: compra.monto,
        categoria_id: compra.categoriaId,
        ambito: compra.ambito,
        miembro_id: compra.miembroId,
        pago_tipo: compra.pagoTipo,
        medio_de_pago_id: compra.medioId,
        financiada_por_pasivo_id: compra.pasivoId,
        obligacion_id: compra.obligacionId,
        registrado_por: compra.registradoPor,
        origen: compra.origen,
      })),
      categorias: datos.categorias.map((categoria) => ({ ...categoria })),
      medios: datos.medios.map((medio) => ({
        id: medio.id,
        nombre: medio.nombre,
        tipo: medio.tipo,
        owner_miembro_id: medio.ownerMiembroId,
        activo: medio.activo,
        orden: medio.orden,
        marca: medio.marca,
      })),
      pasivos: datos.pasivos.map((pasivo) => ({
        id: pasivo.id,
        nombre: pasivo.nombre,
        tipo: pasivo.tipo,
        ambito: pasivo.ambito,
        owner_miembro_id: pasivo.ownerMiembroId,
      })),
      planes: datos.planes.flatMap((plan) =>
        plan.compraId === null ? [] : [{ compra_id: plan.compraId, pasivo_id: plan.pasivoId, n_cuotas: plan.nCuotas }],
      ),
      pagosDeuda: datos.pagos.map((pago) => ({
        id: pago.id,
        pasivo_id: pago.pasivoId,
        tipo: pago.tipo,
        monto: pago.monto,
        fecha: pago.fecha,
        medio_de_pago_id: pago.medioId,
        registrado_por: pago.registradoPor,
        nota: pago.nota,
        incluir_en_gastos: pago.incluirEnGastos,
        categoria_gasto_id: pago.categoriaGastoId,
        creado_en: pago.creadoEn,
      })),
      miembros: datos.hogar.miembros.map(({ id, nombre }) => ({ id, nombre })),
      movimientosDivisa: datos.movimientosDivisa.map((movimiento) => ({
        id: movimiento.id,
        pasivo_id: movimiento.pasivoId,
        tipo: movimiento.tipo,
        fecha: movimiento.fecha,
        centavos: movimiento.centavos,
        monto_cop: movimiento.montoCop,
        compra_id: movimiento.compraId,
        medio_de_pago_id: movimiento.medioId,
        periodo_cubierto: movimiento.periodoCubierto,
        nota: movimiento.nota,
        incluir_en_gastos: movimiento.incluirEnGastos,
        categoria_gasto_id: movimiento.categoriaGastoId,
        registrado_por: movimiento.registradoPor,
        creado_en: movimiento.creadoEn,
      })),
      comercios: datos.comercios.map(({ nombre, activo, marca }) => ({ nombre, activo, marca: marca ?? null })),
    },
    sinConexion: false,
  })

  return {
    cargar,
    async editarCompra(entrada) {
      const compra = datos.compras.find((candidata) => candidata.id === entrada.compraId)
      if (!compra) return
      if (entrada.descripcion !== undefined) compra.descripcion = entrada.descripcion
      if (entrada.montoTotal !== undefined) compra.monto = entrada.montoTotal
      if (entrada.fecha !== undefined) compra.fecha = entrada.fecha
      if (entrada.medioDePagoId !== undefined) compra.medioId = entrada.medioDePagoId
      compra.categoriaId = entrada.categoriaId
    },
    async anularCompra(compraId: string) {
      datos.compras.splice(0, datos.compras.length, ...datos.compras.filter((compra) => compra.id !== compraId))
    },
    async editarAbono(entrada) {
      const pago = datos.pagos.find((candidato) => candidato.id === entrada.pagoId)
      if (!pago) return
      pago.monto = entrada.monto
      pago.fecha = entrada.fecha
      pago.medioId = entrada.medioId
      pago.nota = entrada.nota
      pago.incluirEnGastos = entrada.incluirEnGastos
      pago.categoriaGastoId = entrada.categoriaGastoId
    },
    async eliminarAbono(pagoId: string) {
      datos.pagos.splice(0, datos.pagos.length, ...datos.pagos.filter((pago) => pago.id !== pagoId))
    },
    async leerPreferencia(clave: string) {
      return preferenciasDe(datos).get(clave) ?? null
    },
    async guardarPreferencia(clave: string, valor: string) {
      preferenciasDe(datos).set(clave, valor)
    },
  }
}

function pasivoDesdeFilas(filas: LoteObligaciones['filas']): PasivoDemo | null {
  const base = filaUnica(filas, 'pasivo')
  if (!base) return null
  const id = texto(base.id)
  const tarjeta = filaUnica(filas, 'tarjeta')
  const credito = filaUnica(filas, 'credito')
  const deuda = filaUnica(filas, 'deuda')
  return {
    id,
    nombre: texto(base.nombre),
    tipo: base.tipo === 'tarjeta' || base.tipo === 'credito' ? base.tipo : 'deuda',
    ambito: base.ambito === 'personal' ? 'personal' : 'hogar',
    ownerMiembroId: textoONulo(base.owner_miembro_id),
    ultimos4: tarjeta ? textoONulo(tarjeta.ultimos_4) : null,
    diaCorte: tarjeta ? numero(tarjeta.dia_corte) : undefined,
    diaPago: tarjeta ? numero(tarjeta.dia_pago) : undefined,
    tasaTipo: base.tasa_tipo === 'EA' || base.tasa_tipo === 'MV' ? base.tasa_tipo : undefined,
    tasaPpm: base.tasa_ppm === null || base.tasa_ppm === undefined ? undefined : numero(base.tasa_ppm),
    seq: base.seq === null || base.seq === undefined ? undefined : numero(base.seq),
    cupo: tarjeta?.cupo === null || tarjeta?.cupo === undefined ? undefined : numero(tarjeta.cupo),
    pagoLibreDesde: tarjeta ? textoONulo(tarjeta.pago_libre_desde) : null,
    dolares: tarjeta ? Boolean(tarjeta.dolares) : false,
    entidad: credito ? texto(credito.entidad) : undefined,
    acreedor: deuda ? texto(deuda.acreedor) : undefined,
  }
}

export function crearPuertoObligacionesDemo(
  datos: DatosDemo,
  alcance: { miembroId: string },
): ObligacionesPort {
  const preferencias = preferenciasDe(datos)

  const cargar = async (): Promise<DatosObligaciones> => ({
    miembros: datos.hogar.miembros.map(({ id, nombre }) => ({ id, nombre })),
    categorias: datos.categorias.map(({ id, nombre }) => ({ id, nombre })),
    medios: datos.medios.map((medio) => ({
      id: medio.id,
      nombre: medio.nombre,
      owner_miembro_id: medio.ownerMiembroId,
    })),
    pasivos: datos.pasivos.map((pasivo) => ({
      id: pasivo.id,
      tipo: pasivo.tipo,
      nombre: pasivo.nombre,
      ambito: pasivo.ambito,
      owner_miembro_id: pasivo.ownerMiembroId,
      ultimos_4: pasivo.ultimos4,
      seq: pasivo.seq ?? null,
      tasa_tipo: pasivo.tasaTipo ?? null,
      tasa_ppm: pasivo.tasaPpm ?? null,
      dia_corte: pasivo.diaCorte ?? null,
      dia_pago: pasivo.diaPago ?? null,
      cupo: pasivo.cupo ?? null,
      pago_libre_desde: pasivo.pagoLibreDesde ?? null,
      entidad: pasivo.entidad ?? null,
      referencia: pasivo.referencia ?? null,
      acreedor: pasivo.acreedor ?? null,
      dolares: pasivo.dolares === true,
    })),
    planes: datos.planes.map((plan) => ({
      id: plan.id,
      pasivo_id: plan.pasivoId,
      compra_id: plan.compraId,
      fecha_inicio: plan.fechaInicio,
      capital: plan.capital,
      sistema: plan.sistema,
      n_cuotas: plan.nCuotas,
    })),
    cuotas: datos.cuotas.map((cuota) => ({
      id: cuota.id,
      plan_id: cuota.planId,
      numero: cuota.numero,
      fecha_vencimiento: cuota.fechaVencimiento,
      capital: cuota.capital,
    })),
    costos: datos.costos.map((costo) => ({
      id: costo.id,
      pasivo_id: costo.pasivoId,
      cuota_id: costo.cuotaId,
      monto: costo.monto,
      fecha_causacion: costo.fechaCausacion,
      origen: costo.origen,
      seq: costo.seq,
    })),
    pagos: datos.pagos.map((pago) => ({
      id: pago.id,
      pasivo_id: pago.pasivoId,
      tipo: pago.tipo,
      cuota_id: pago.cuotaId,
      monto: pago.monto,
      fecha: pago.fecha,
      medio_de_pago_id: pago.medioId,
      registrado_por: pago.registradoPor,
      nota: pago.nota,
      incluir_en_gastos: pago.incluirEnGastos,
      categoria_gasto_id: pago.categoriaGastoId,
      periodo_cubierto: pago.periodoCubierto ?? null,
    })),
    obligaciones: datos.obligaciones.map((obligacion) => ({
      id: obligacion.id,
      nombre: obligacion.nombre,
      categoria_id: obligacion.categoriaId,
      monto_estimado: obligacion.montoEstimado,
      dia_vencimiento: obligacion.diaVencimiento,
      periodicidad: obligacion.periodicidad,
      mes_inicio: obligacion.mesInicio,
      activa: obligacion.activa,
    })),
    compras: datos.compras.map((compra) => ({
      id: compra.id,
      fecha: compra.fecha,
      monto_total: compra.monto,
      ambito: compra.ambito,
      miembro_id: compra.miembroId,
      descripcion: compra.descripcion,
      obligacion_id: compra.obligacionId,
      periodo: compra.periodo,
    })),
    movimientosDivisa: datos.movimientosDivisa.map((movimiento) => ({
      id: movimiento.id,
      pasivo_id: movimiento.pasivoId,
      tipo: movimiento.tipo,
      fecha: movimiento.fecha,
      centavos: movimiento.centavos,
      monto_cop: movimiento.montoCop,
      compra_id: movimiento.compraId,
      medio_de_pago_id: movimiento.medioId,
      periodo_cubierto: movimiento.periodoCubierto,
      nota: movimiento.nota,
      incluir_en_gastos: movimiento.incluirEnGastos,
      categoria_gasto_id: movimiento.categoriaGastoId,
      registrado_por: movimiento.registradoPor,
      seq: 1,
    })),
  })

  const aplicarPago = (fila: Fila) => {
    const id = texto(fila.id)
    datos.pagos.push({
      id,
      pasivoId: texto(fila.pasivo_id),
      tipo: fila.tipo === 'saldo_a_favor' ? 'saldo_a_favor' : 'abono',
      cuotaId: textoONulo(fila.cuota_id),
      monto: numero(fila.monto),
      fecha: texto(fila.fecha),
      medioId: textoONulo(fila.medio_de_pago_id),
      registradoPor: alcance.miembroId,
      nota: textoONulo(fila.nota),
      incluirEnGastos: Boolean(fila.incluir_en_gastos),
      categoriaGastoId: textoONulo(fila.categoria_gasto_id),
      periodoCubierto: textoONulo(fila.periodo_cubierto),
      creadoEn: `${texto(fila.fecha)}T15:00:00.000Z`,
    })
  }

  const aplicarCosto = (fila: Fila) => {
    const id = texto(fila.id)
    const existente = datos.costos.find((costo) => costo.id === id)
    if (existente) {
      existente.monto = numero(fila.monto)
      existente.origen = 'manual'
      return
    }
    datos.costos.push({
      id,
      pasivoId: texto(fila.pasivo_id),
      cuotaId: textoONulo(fila.cuota_id),
      monto: numero(fila.monto),
      fechaCausacion: texto(fila.fecha_causacion),
      origen: 'manual',
      seq: 0,
      medioId: null,
    })
  }

  const aplicarMovimientoDivisa = (fila: Fila) => {
    datos.movimientosDivisa.push({
      id: texto(fila.id),
      pasivoId: texto(fila.pasivo_id),
      tipo: fila.tipo === 'saldo' || fila.tipo === 'pago' ? fila.tipo : 'compra',
      fecha: texto(fila.fecha),
      centavos: centavosUsd(numero(fila.centavos)),
      montoCop:
        fila.monto_cop === null || fila.monto_cop === undefined ? null : numero(fila.monto_cop),
      compraId: textoONulo(fila.compra_id),
      medioId: textoONulo(fila.medio_de_pago_id),
      periodoCubierto: textoONulo(fila.periodo_cubierto),
      nota: textoONulo(fila.nota),
      incluirEnGastos: Boolean(fila.incluir_en_gastos),
      categoriaGastoId: textoONulo(fila.categoria_gasto_id),
      registradoPor: alcance.miembroId,
      creadoEn: creadoEnDe(texto(fila.fecha)),
    })
  }

  const aplicarPasivo = (filas: LoteObligaciones['filas']) => {
    const pasivo = pasivoDesdeFilas(filas)
    if (!pasivo) return
    datos.pasivos.push(pasivo)
    const plan = filaUnica(filas, 'plan_de_cuotas')
    if (plan) {
      const planId = texto(plan.id)
      datos.planes.push({
        id: planId,
        pasivoId: pasivo.id,
        compraId: null,
        fechaInicio: texto(plan.fecha_inicio),
        capital: numero(plan.capital),
        sistema: plan.sistema === 'capital_fijo' ? 'capital_fijo' : 'sin_calendario',
        nCuotas: plan.n_cuotas === null || plan.n_cuotas === undefined ? null : numero(plan.n_cuotas),
        fechaPrimeraCuota: textoONulo(plan.fecha_primera_cuota),
        tasaTipo: pasivo.tasaTipo ?? null,
        tasaPpm: pasivo.tasaPpm ?? null,
      })
    }
    for (const cuota of filas.cuota ?? []) {
      datos.cuotas.push({
        id: texto(cuota.id),
        planId: texto(cuota.plan_id),
        numero: numero(cuota.numero),
        fechaVencimiento: texto(cuota.fecha_vencimiento),
        capital: numero(cuota.capital),
      })
    }
  }

  return {
    cargar,
    async enviar(lote: LoteObligaciones): Promise<ResultadoEnvio> {
      if (lote.tipo === 'pago') {
        for (const fila of lote.filas.pago_de_deuda ?? []) aplicarPago(fila)
        for (const fila of lote.filas.costo_financiero ?? []) aplicarCosto(fila)
        for (const fila of lote.filas.movimiento_divisa ?? []) aplicarMovimientoDivisa(fila)
      } else if (lote.tipo === 'pago_obligacion') {
        const compra = filaUnica(lote.filas, 'compra')
        if (compra) datos.compras.push(compraDesdeFila(compra, alcance.miembroId, textoONulo(compra.periodo)))
      } else if (lote.tipo === 'pasivo') {
        aplicarPasivo(lote.filas)
        for (const fila of lote.filas.movimiento_divisa ?? []) aplicarMovimientoDivisa(fila)
      }
      return { estado: 'aplicado' }
    },
    async editarPago(entrada) {
      const pago = datos.pagos.find((candidato) => candidato.id === entrada.pagoId)
      if (!pago) return
      pago.monto = entrada.monto
      pago.fecha = entrada.fecha
      pago.medioId = entrada.medioId
      pago.nota = entrada.nota
      pago.incluirEnGastos = entrada.incluirEnGastos
      pago.categoriaGastoId = entrada.categoriaGastoId
    },
    async eliminarPago(pagoId: string) {
      datos.pagos.splice(0, datos.pagos.length, ...datos.pagos.filter((pago) => pago.id !== pagoId))
    },
    async editarPasivo(entrada) {
      const pasivo = datos.pasivos.find((candidato) => candidato.id === entrada.pasivoId)
      if (!pasivo) throw new Error('La obligación no existe o no la puedes ver.')
      if (entrada.baseSeq !== (pasivo.seq ?? 0)) {
        throw new Error('La obligación cambió en otro dispositivo: vuelve a abrirla.')
      }
      if (entrada.nombre !== undefined) pasivo.nombre = entrada.nombre.trim()
      if (entrada.titularMiembroId !== undefined) pasivo.ownerMiembroId = entrada.titularMiembroId
      if (entrada.tasa !== undefined) {
        if (entrada.tasa === null) {
          pasivo.tasaTipo = undefined
          pasivo.tasaPpm = undefined
        } else {
          pasivo.tasaTipo = entrada.tasa.tipo
          pasivo.tasaPpm = Math.round(entrada.tasa.porcentaje * 10000)
        }
      }
      if (entrada.tarjeta !== undefined && entrada.tarjeta !== null) {
        if (entrada.tarjeta.diaCorte !== undefined) pasivo.diaCorte = entrada.tarjeta.diaCorte
        if (entrada.tarjeta.diaPago !== undefined) pasivo.diaPago = entrada.tarjeta.diaPago
        if (entrada.tarjeta.ultimos4 !== undefined) pasivo.ultimos4 = entrada.tarjeta.ultimos4
        if (entrada.tarjeta.cupo !== undefined) pasivo.cupo = entrada.tarjeta.cupo ?? undefined
        if (entrada.tarjeta.pagoLibre !== undefined) {
          pasivo.pagoLibreDesde = entrada.tarjeta.pagoLibre
            ? (pasivo.pagoLibreDesde ?? datos.hoy)
            : null
        }
        if (entrada.tarjeta.dolares !== undefined) {
          if (!entrada.tarjeta.dolares) {
            let saldoDolares = centavosUsd(0)
            for (const movimiento of datos.movimientosDivisa.filter(
              (candidato) => candidato.pasivoId === pasivo.id,
            )) {
              saldoDolares =
                movimiento.tipo === 'pago'
                  ? restar(saldoDolares, movimiento.centavos)
                  : sumar(saldoDolares, movimiento.centavos)
            }
            if (!esCero(saldoDolares)) {
              throw new Error('No puedes quitar los dólares mientras la deuda en dólares no esté en cero.')
            }
          }
          pasivo.dolares = entrada.tarjeta.dolares
        }
      }
      if (entrada.credito !== undefined && entrada.credito !== null) {
        if (entrada.credito.entidad !== undefined) pasivo.entidad = entrada.credito.entidad.trim()
        if (entrada.credito.referencia !== undefined) pasivo.referencia = entrada.credito.referencia ?? undefined
      }
      if (entrada.deuda !== undefined && entrada.deuda !== null) {
        if (entrada.deuda.acreedor !== undefined) pasivo.acreedor = entrada.deuda.acreedor.trim()
      }
      pasivo.seq = (pasivo.seq ?? 0) + 1
    },

    async actualizarSaldo(entrada) {
      const capital = datos.planes
        .filter((plan) => plan.pasivoId === entrada.pasivoId)
        .reduce((total, plan) => total + plan.capital, 0)
      const pagado = datos.pagos
        .filter((pago) => pago.pasivoId === entrada.pasivoId && pago.tipo === 'abono')
        .reduce((total, pago) => total + pago.monto, 0)
      const saldoActual = Math.max(0, capital - pagado)
      if (saldoActual !== entrada.saldoVisto) {
        throw new Error('La obligación cambió en otro dispositivo: vuelve a abrirla.')
      }
      const diferencia = entrada.saldoNuevo - saldoActual
      if (diferencia === 0) return
      if (diferencia > 0) {
        datos.planes.push({
          id: entrada.planId,
          pasivoId: entrada.pasivoId,
          compraId: null,
          fechaInicio: entrada.fecha,
          capital: diferencia,
          sistema: 'sin_calendario',
          nCuotas: null,
          fechaPrimeraCuota: null,
          tasaTipo: null,
          tasaPpm: null,
        })
        return
      }
      let restante = -diferencia
      const reducibles = datos.planes
        .filter((plan) => plan.pasivoId === entrada.pasivoId && plan.sistema === 'sin_calendario')
        .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio))
      for (const plan of reducibles) {
        if (restante === 0) break
        const reduccion = Math.min(plan.capital, restante)
        plan.capital -= reduccion
        restante -= reduccion
      }
      if (restante > 0) {
        throw new Error('El saldo nuevo no se puede reducir con los planes sin calendario.')
      }
      datos.planes.splice(
        0,
        datos.planes.length,
        ...datos.planes.filter((plan) => plan.capital > 0),
      )
    },

    async actualizarSaldoDivisa(entrada) {
      let saldo = centavosUsd(0)
      for (const movimiento of datos.movimientosDivisa.filter(
        (candidato) => candidato.pasivoId === entrada.pasivoId,
      )) {
        saldo =
          movimiento.tipo === 'pago'
            ? restar(saldo, movimiento.centavos)
            : sumar(saldo, movimiento.centavos)
      }
      if (comparar(saldo, entrada.saldoVisto) !== 0) {
        throw new Error('La obligación cambió en otro dispositivo: vuelve a abrirla.')
      }
      const diferencia = restar(entrada.saldoNuevo, saldo)
      if (esCero(diferencia)) return
      datos.movimientosDivisa.push({
        id: entrada.id,
        pasivoId: entrada.pasivoId,
        tipo: 'saldo',
        fecha: entrada.fecha,
        centavos: diferencia,
        montoCop: null,
        compraId: null,
        medioId: null,
        periodoCubierto: null,
        nota: null,
        incluirEnGastos: false,
        categoriaGastoId: null,
        registradoPor: alcance.miembroId,
        creadoEn: creadoEnDe(entrada.fecha),
      })
    },
    async editarPagoDivisa(entrada) {
      const movimiento = datos.movimientosDivisa.find(
        (candidato) => candidato.id === entrada.pagoDivisaId,
      )
      if (!movimiento) throw new Error('No encontramos ese pago o ya fue eliminado.')
      movimiento.centavos = entrada.centavos
      movimiento.montoCop = entrada.montoCop
      movimiento.fecha = entrada.fecha
      movimiento.medioId = entrada.medioId
      movimiento.periodoCubierto = entrada.periodoCubierto
      movimiento.nota = entrada.nota
      movimiento.incluirEnGastos = entrada.incluirEnGastos
      movimiento.categoriaGastoId = entrada.categoriaGastoId
    },
    async eliminarPagoDivisa(pagoDivisaId) {
      const indice = datos.movimientosDivisa.findIndex(
        (movimiento) => movimiento.id === pagoDivisaId,
      )
      if (indice >= 0) datos.movimientosDivisa.splice(indice, 1)
    },

    async eliminarPasivo(pasivoId: string) {
      datos.pasivos.splice(0, datos.pasivos.length, ...datos.pasivos.filter((pasivo) => pasivo.id !== pasivoId))
      const planes = datos.planes.filter((plan) => plan.pasivoId === pasivoId).map((plan) => plan.id)
      datos.planes.splice(0, datos.planes.length, ...datos.planes.filter((plan) => plan.pasivoId !== pasivoId))
      datos.cuotas.splice(0, datos.cuotas.length, ...datos.cuotas.filter((cuota) => !planes.includes(cuota.planId)))
      datos.costos.splice(0, datos.costos.length, ...datos.costos.filter((costo) => costo.pasivoId !== pasivoId))
      datos.pagos.splice(0, datos.pagos.length, ...datos.pagos.filter((pago) => pago.pasivoId !== pasivoId))
      datos.movimientosDivisa.splice(
        0,
        datos.movimientosDivisa.length,
        ...datos.movimientosDivisa.filter((movimiento) => movimiento.pasivoId !== pasivoId),
      )
      return { accion: 'eliminado' }
    },
    async leerPreferencia(clave: string) {
      return preferencias.get(clave) ?? null
    },
    async guardarPreferencia(clave: string, valor: string) {
      preferencias.set(clave, valor)
    },
  }
}

export function crearPuertoMascotasDemo(datos: DatosDemo): MascotasPort {
  let instantanea: DatosDespensa | null = null
  // Una mascota editada avanza su versión, como el carril del servidor (S13).
  let seq = datos.mascotas.reduce((mayor, mascota) => Math.max(mayor, mascota.seq), 0)

  const leer = async (): Promise<DatosDespensa> => ({
    mascotas: datos.mascotas,
    items: datos.itemsDespensa,
    observaciones: datos.observaciones,
    compras: datos.compras
      .filter((compra) => compra.categoriaId === 'cat-mascotas' && compra.ambito === 'hogar')
      .map((compra) => ({
        id: compra.id,
        fecha: compra.fecha,
        descripcion: compra.descripcion,
        montoTotal: compra.monto,
        categoriaId: compra.categoriaId,
        ambito: compra.ambito,
        mascotaId: compra.mascotaId ?? null,
        itemDespensaId: compra.itemDespensaId ?? null,
      })),
    categorias: datos.categorias.map(({ id, nombre }) => ({ id, nombre })),
    medios: datos.catalogo.medios,
  })

  return {
    leer,
    async leerInstantanea() {
      return instantanea
    },
    async guardarInstantanea(remotas: DatosDespensa) {
      instantanea = remotas
    },
    async enviarLote(lote: LoteMascotas): Promise<ResultadoEnvioMascotas> {
      if (lote.tipo === 'mascota') {
        const fila = lote.filas.mascota[0]
        seq += 1
        datos.mascotas.push({
          id: fila.id,
          nombre: fila.nombre,
          especie: fila.especie,
          fechaNacimiento: fila.fecha_nacimiento,
          colores: fila.colores,
          activa: true,
          seq,
        })
        return {
          estado: 'aplicado',
          filas: [{ tabla: 'mascota', id: fila.id, seq }],
        }
      } else if (lote.tipo === 'mascota_editar') {
        // Misma regla de versión que el servidor: una fila que cambió se rechaza
        // y una edición aplicada avanza el `seq` de la mascota (S13).
        const fila = lote.filas.mascota[0]
        const mascota = datos.mascotas.find(
          (candidata) => candidata.id === fila.id && candidata.activa,
        )
        if (!mascota || mascota.seq !== fila.base_seq) {
          return { estado: 'rechazado', motivo: 'conflicto' }
        }
        mascota.nombre = fila.nombre
        mascota.especie = fila.especie
        mascota.colores = fila.colores
        seq += 1
        mascota.seq = seq
        return {
          estado: 'aplicado',
          filas: [{ tabla: 'mascota', id: mascota.id, seq: mascota.seq }],
        }
      } else if (lote.tipo === 'mascota_eliminar') {
        const fila = lote.filas.mascota[0]
        const mascota = datos.mascotas.find(
          (candidata) => candidata.id === fila.id && candidata.activa,
        )
        if (!mascota || mascota.seq !== fila.base_seq) {
          return { estado: 'rechazado', motivo: 'conflicto' }
        }
        mascota.activa = false
        seq += 1
        mascota.seq = seq
        for (const item of datos.itemsDespensa) {
          const ids = (item.mascotaIds ?? (item.mascotaId ? [item.mascotaId] : [])).filter(
            (id) => id !== mascota.id,
          )
          item.mascotaIds = ids
          item.mascotaId = ids.length === 1 ? ids[0]! : null
        }
        return {
          estado: 'aplicado',
          filas: [{ tabla: 'mascota', id: mascota.id, seq: mascota.seq }],
        }
      } else if (lote.tipo === 'item_despensa') {
        const fila = lote.filas.item_despensa[0]
        datos.itemsDespensa.push({
          id: fila.id,
          mascotaId: fila.mascota_id,
          mascotaIds: fila.mascota_ids,
          nombre: fila.nombre,
          tipo: fila.tipo,
          categoriaId: fila.categoria_id,
          frecuenciaDias: fila.frecuencia_dias,
          umbralAlertaPct: fila.umbral_alerta_pct,
          montoHabitual: fila.monto_habitual,
          activo: true,
        })
      } else if (lote.tipo === 'ajuste_nivel') {
        const fila = lote.filas.nivel_despensa[0]
        datos.observaciones.push({
          id: fila.id,
          itemDespensaId: fila.item_despensa_id,
          compraId: fila.compra_id,
          fecha: fila.fecha,
          nivelPct: fila.nivel_pct,
          origen: fila.origen,
          ambito: 'hogar',
        })
      } else {
        const compra = lote.filas.compra[0]
        datos.compras.push({
          ...compraDesdeFila(compra, compra.miembro_id ?? '', null),
          itemDespensaId: compra.item_despensa_id,
          mascotaId: compra.mascota_id,
        })
        if (lote.actualizar_monto_habitual) {
          const item = datos.itemsDespensa.find((candidato) => candidato.id === compra.item_despensa_id)
          if (item) item.montoHabitual = compra.monto_total
        }
        const nivel = lote.filas.nivel_despensa[0]
        datos.observaciones.push({
          id: nivel.id,
          itemDespensaId: nivel.item_despensa_id,
          compraId: nivel.compra_id,
          fecha: nivel.fecha,
          nivelPct: nivel.nivel_pct,
          origen: nivel.origen,
          ambito: 'hogar',
        })
      }
      return { estado: 'aplicado' }
    },
  }
}

export function crearPuertoListaDemo(datos: DatosDemo): ListaPort {
  let instantanea: DatosLista | null = null
  let carrito: LineaCarritoGuardada[] = []
  let seq =
    datos.itemsLista.reduce((mayor, item) => Math.max(mayor, item.seq), 0)

  const leer = async (): Promise<DatosLista> => ({
    items: datos.itemsLista
      .filter((item) => item.eliminadoEn === null)
      .map((item) => ({
        id: item.id,
        hogarId: datos.hogar.id,
        nombre: item.nombre,
        cantidad: item.cantidad,
        itemDespensaId: item.itemDespensaId,
        seccion: item.seccion,
        eliminadoEn: item.eliminadoEn,
        seq: item.seq,
      })),
    vinculos: datos.vinculosLista
      .filter((vinculo) => vinculo.eliminadoEn === null)
      .map((vinculo) => ({
        id: vinculo.id,
        hogarId: datos.hogar.id,
        compraId: vinculo.compraId,
        itemListaId: vinculo.itemListaId,
        precioReferencia: vinculo.precioReferencia,
        eliminadoEn: vinculo.eliminadoEn,
      })),
    comprasVigentesIds: datos.compras.map((compra) => compra.id),
    insumos: datos.itemsDespensa,
    observaciones: datos.observaciones,
  })

  return {
    leer,
    async leerInstantanea() {
      return instantanea
    },
    async guardarInstantanea(datosLeidos) {
      instantanea = datosLeidos
    },
    async enviarLote(lote: LoteLista) {
      if (lote.tipo === 'item_lista_alta') {
        for (const fila of lote.filas.item_lista) {
          seq += 1
          datos.itemsLista.push({
            id: fila.id,
            nombre: fila.nombre,
            cantidad: fila.cantidad,
            itemDespensaId: fila.item_despensa_id,
            seccion: fila.seccion,
            eliminadoEn: null,
            seq,
          })
        }
        return { estado: 'aplicado' }
      }

      // Cambio de sección con la misma regla de versión que el tombstone (S3).
      if (lote.tipo === 'item_lista_seccion') {
        for (const fila of lote.filas.item_lista) {
          const item = datos.itemsLista.find(
            (candidato) => candidato.id === fila.id && candidato.eliminadoEn === null,
          )
          if (!item || item.seq !== fila.base_seq) {
            return { estado: 'rechazado', motivo: 'conflicto' }
          }
        }
        for (const fila of lote.filas.item_lista) {
          const item = datos.itemsLista.find((candidato) => candidato.id === fila.id)
          if (item) {
            item.seccion = fila.seccion
            // Como el servidor: un cambio aplicado avanza la versión.
            item.seq += 1
          }
        }
        return { estado: 'aplicado' }
      }

      // Tombstone con conflicto de versión, como en el servidor (S8).
      for (const fila of lote.filas.item_lista) {
        const item = datos.itemsLista.find(
          (candidato) => candidato.id === fila.id && candidato.eliminadoEn === null,
        )
        if (!item || item.seq !== fila.base_seq) {
          return { estado: 'rechazado', motivo: 'conflicto' }
        }
      }
      for (const fila of lote.filas.item_lista) {
        const item = datos.itemsLista.find((candidato) => candidato.id === fila.id)
        if (item) item.eliminadoEn = datos.hoy
      }
      return { estado: 'aplicado' }
    },
    async encolarLote(lote: LoteLista) {
      // La demo no tiene red: encolar es aplicar al instante.
      await this.enviarLote(lote)
    },
    async enviarPendientes() {
      // La demo aplica los lotes al instante: nunca queda nada pendiente.
    },
    async descartarAltaPendiente() {
      return false
    },
    async moverAltaPendiente() {
      // La demo aplica los lotes al instante: un alta nunca queda pendiente.
      return false
    },
    async reescribirMovimientoPendiente() {
      // La demo aplica los lotes al instante: no hay movimientos pendientes.
      return 'ninguno' as const
    },
    async estadoSincronizacion(): Promise<EstadoSincronizacionLista> {
      return { pendientes: 0, rechazados: [] }
    },
    async leerCarrito() {
      return [...carrito]
    },
    async guardarCarrito(lineas) {
      carrito = [...lineas]
    },
  }
}

export function crearPuertoBalanceDemo(datos: DatosDemo, alcance: { miembroId: string }): BalancePort {
  const preferencias = preferenciasDe(datos)
  let mostrarPctIngreso = preferencias.get('mostrar_pct_ingreso') !== 'false'

  const cargar = async (): Promise<DatosBalance> => ({
    hogar: {
      id: datos.hogar.id,
      nombre: datos.hogar.nombre,
      mostrar_pct_ingreso: mostrarPctIngreso,
      seq: 12,
    },
    miembros: datos.hogar.miembros.map(({ id, nombre, activo }) => ({ id, nombre, activo })),
    medios: datos.medios.map((medio) => ({
      id: medio.id,
      nombre: medio.nombre,
      tipo: medio.tipo,
      owner_tipo: medio.ownerTipo,
      owner_miembro_id: medio.ownerMiembroId,
      activo: medio.activo,
    })),
    compras: datos.compras.map((compra) => ({
      id: compra.id,
      fecha: compra.fecha,
      monto_total: compra.monto,
      ambito: compra.ambito,
      miembro_id: compra.miembroId,
      pago_tipo: compra.pagoTipo,
      medio_de_pago_id: compra.medioId,
      financiada_por_pasivo_id: compra.pasivoId,
    })),
    movimientosDivisa: datos.movimientosDivisa.map((movimiento) => ({
      id: movimiento.id,
      pasivo_id: movimiento.pasivoId,
      tipo: movimiento.tipo,
      fecha: movimiento.fecha,
      centavos: movimiento.centavos,
      monto_cop: movimiento.montoCop,
      medio_de_pago_id: movimiento.medioId,
    })),
    pasivos: datos.pasivos.map((pasivo) => ({
      id: pasivo.id,
      ambito: pasivo.ambito,
      owner_miembro_id: pasivo.ownerMiembroId,
    })),
    planes: datos.planes.map((plan) => ({
      id: plan.id,
      pasivo_id: plan.pasivoId,
      fecha_inicio: plan.fechaInicio,
      capital: plan.capital,
    })),
    costos: datos.costos.map((costo) => ({
      id: costo.id,
      pasivo_id: costo.pasivoId,
      medio_de_pago_id: costo.medioId,
      monto: costo.monto,
      fecha_causacion: costo.fechaCausacion,
    })),
    pagos: datos.pagos.flatMap((pago) =>
      pago.medioId === null
        ? []
        : [{
            id: pago.id,
            pasivo_id: pago.pasivoId,
            tipo: pago.tipo,
            medio_de_pago_id: pago.medioId,
            monto: pago.monto,
            fecha: pago.fecha,
          }],
    ),
    aportes: datos.aportes.map((aporte) => ({
      id: aporte.id,
      medio_origen_id: aporte.medioOrigenId,
      medio_destino_id: aporte.medioDestinoId,
      monto: aporte.monto,
      fecha: aporte.fecha,
    })),
    ingresos: datos.ingresos.map((ingreso) => ({
      id: ingreso.id,
      serie_id: ingreso.serieId,
      miembro_id: ingreso.miembroId,
      tipo: ingreso.tipo,
      descripcion: ingreso.descripcion,
      monto: ingreso.monto,
      dia_esperado: ingreso.diaEsperado,
      vigente_desde: ingreso.vigenteDesde,
      vigente_hasta: ingreso.vigenteHasta,
      fecha: ingreso.fecha,
    })),
    recepciones: datos.recepciones.map((recepcion) => ({
      id: recepcion.id,
      ingreso_id: recepcion.ingresoId,
      serie_id: recepcion.serieId,
      periodo: recepcion.periodo,
      recibido: recepcion.recibido,
      monto_recibido: recepcion.montoRecibido,
      fecha_recepcion: recepcion.fechaRecepcion,
      seq: recepcion.seq,
    })),
  })

  return {
    cargar,
    async enviar(lote: LoteBalance): Promise<ResultadoEnvioBalance> {
      if (lote.tipo === 'aporte') {
        const fila = filaUnica(lote.filas, 'aporte')
        if (fila) {
          datos.aportes.push({
            id: texto(fila.id),
            medioOrigenId: texto(fila.medio_origen_id),
            medioDestinoId: texto(fila.medio_destino_id),
            monto: numero(fila.monto),
            fecha: texto(fila.fecha),
            nota: textoONulo(fila.nota),
          })
        }
      } else if (lote.tipo === 'ingreso') {
        const fila = filaUnica(lote.filas, 'ingreso')
        if (fila) {
          datos.ingresos.push({
            id: texto(fila.id),
            serieId: textoONulo(fila.serie_id),
            miembroId: texto(fila.miembro_id),
            tipo: fila.tipo === 'fijo' ? 'fijo' : 'variable',
            descripcion: texto(fila.descripcion),
            monto: numero(fila.monto),
            diaEsperado: fila.dia_esperado === null || fila.dia_esperado === undefined ? null : numero(fila.dia_esperado),
            vigenteDesde: textoONulo(fila.vigente_desde),
            vigenteHasta: textoONulo(fila.vigente_hasta),
            fecha: textoONulo(fila.fecha),
          })
          const recepcion = filaUnica(lote.filas, 'recepcion_ingreso')
          if (recepcion) {
            datos.recepciones.push({
              id: texto(recepcion.id),
              ingresoId: texto(fila.id),
              serieId: texto(fila.serie_id ?? fila.id),
              periodo: texto(recepcion.periodo),
              recibido: true,
              montoRecibido: recepcion.monto_recibido === null || recepcion.monto_recibido === undefined
                ? null
                : numero(recepcion.monto_recibido),
              fechaRecepcion: textoONulo(recepcion.fecha_recepcion),
              seq: 1,
            })
          }
        }
      } else if (lote.tipo === 'recepcion_ingreso') {
        const fila = filaUnica(lote.filas, 'recepcion_ingreso')
        if (fila) {
          const ingreso = datos.ingresos.find((candidato) => candidato.id === texto(fila.ingreso_id))
          const existente = datos.recepciones.find((candidato) => candidato.id === texto(fila.id))
          const mapeada = {
            id: texto(fila.id),
            ingresoId: texto(fila.ingreso_id),
            serieId: ingreso?.serieId ?? texto(fila.ingreso_id),
            periodo: texto(fila.periodo),
            recibido: true,
            montoRecibido: fila.monto_recibido === null || fila.monto_recibido === undefined
              ? null
              : numero(fila.monto_recibido),
            fechaRecepcion: textoONulo(fila.fecha_recepcion),
            seq: 1,
          }
          if (existente) Object.assign(existente, mapeada)
          else datos.recepciones.push(mapeada)
        }
      } else if (lote.tipo === 'hogar_preferencia') {
        const fila = filaUnica(lote.filas, 'hogar')
        if (fila) {
          mostrarPctIngreso = Boolean(fila.mostrar_pct_ingreso)
          preferencias.set('mostrar_pct_ingreso', String(mostrarPctIngreso))
        }
      }
      return { estado: 'aplicado' }
    },
    async leerPreferencia(clave: string) {
      return preferencias.get(clave) ?? null
    },
    async guardarPreferencia(clave: string, valor: string) {
      preferencias.set(clave, valor)
    },
    async estadoLocal(): Promise<EstadoLocalDispositivo> {
      return {
        pendientesOutbox: 0,
        ultimaCopiaLocal: `${datos.periodo}-27T21:40:00.000Z`,
        ultimoMedioNombre: 'Bancolombia · Santiago',
        historial: [
          {
            fecha: `${datos.periodo}-27`,
            alcance: 'hogar',
            nombre: `hogar-${datos.periodo}-27.zip`,
            tamanoBytes: 48_320,
          },
          {
            fecha: `${datos.periodo}-20`,
            alcance: 'personal',
            nombre: `personal-${datos.periodo}-20.zip`,
            tamanoBytes: 12_880,
          },
          {
            fecha: `${datos.periodo}-13`,
            alcance: 'hogar',
            nombre: `hogar-${datos.periodo}-13.zip`,
            tamanoBytes: 46_110,
          },
        ],
      }
    },
    async exportarAlcances(fecha: string) {
      const hogar: PaqueteExportacion = {
        alcance: 'hogar',
        fecha,
        tablas: {
          compras: tabla(datos.compras.filter((compra) => compra.ambito === 'hogar')),
          pasivos: tabla(datos.pasivos),
          cuotas: tabla(datos.cuotas),
          pagos: tabla(datos.pagos),
          aportes: tabla(datos.aportes),
          ingresos: tabla(datos.ingresos),
        },
      }
      const personal: PaqueteExportacion = {
        alcance: 'personal',
        fecha,
        tablas: {
          compras: tabla(
            datos.compras.filter(
              (compra) => compra.ambito === 'personal' && compra.miembroId === alcance.miembroId,
            ),
          ),
          ingresos: tabla(datos.ingresos.filter((ingreso) => ingreso.miembroId === alcance.miembroId)),
        },
      }
      return { hogar, personal }
    },
  }
}

export function crearPuertoMediosDePagoDemo(datos: DatosDemo): MediosDePagoPort {
  const retirados = new Set<string>()
  const listar = async (): Promise<MedioDePagoItem[]> =>
    datos.medios
      .filter((medio) => !retirados.has(medio.id))
      .map((medio) => ({ ...medio }))
      .sort((a, b) => a.orden - b.orden)

  return {
    listar,
    async crear(entrada: NuevoMedioEntrada): Promise<MedioDePagoItem> {
      const medio: MedioDePagoItem = {
        id: datos.nuevoId(),
        nombre: entrada.nombre.trim(),
        tipo: entrada.tipo,
        ...(entrada.esDebito ? { esDebito: true } : {}),
        ownerTipo: entrada.ownerTipo,
        ownerMiembroId: entrada.ownerTipo === 'miembro' ? entrada.ownerMiembroId ?? alcanceSantiago(datos) : null,
        activo: true,
        orden: datos.medios.length,
      }
      datos.medios.push(medio)
      return { ...medio }
    },
    async editar(entrada: EditarMedioEntrada): Promise<MedioDePagoItem> {
      const medio = datos.medios.find((candidato) => candidato.id === entrada.medioId)
      if (!medio) throw new Error('No encontramos ese medio de pago.')
      medio.nombre = entrada.nombre.trim()
      if (entrada.esDebito !== undefined) medio.esDebito = entrada.esDebito
      medio.ownerTipo = entrada.ownerTipo
      medio.ownerMiembroId = entrada.ownerTipo === 'miembro' ? entrada.ownerMiembroId ?? null : null
      return { ...medio }
    },
    async cambiarActivo(medioId: string, activo: boolean) {
      const medio = datos.medios.find((candidato) => candidato.id === medioId)
      if (medio) medio.activo = activo
      return { id: medioId, activo }
    },
    async eliminar(medioId) {
      const medio = datos.medios.find((candidato) => candidato.id === medioId)
      if (medio) medio.activo = false
      retirados.add(medioId)
    },
    async reordenar(ids: string[]) {
      ids.forEach((id, indice) => {
        const medio = datos.medios.find((candidato) => candidato.id === id)
        if (medio) medio.orden = indice
      })
    },
    async elegirMarca(id, marca) {
      const medio = datos.medios.find((candidato) => candidato.id === id)
      if (!medio) throw new Error('No encontramos ese medio de pago.')
      medio.marca = marca
      return { id, marca }
    },
    async listarObligaciones() {
      return obligacionesDemo(datos).map((opcion) => ({ ...opcion }))
    },
    async reordenarConObligaciones(ids: string[]) {
      ids.forEach((id, indice) => {
        const destino =
          datos.medios.find((candidato) => candidato.id === id) ??
          obligacionesDemo(datos).find((candidata) => candidata.id === id)
        if (destino) destino.orden = indice
      })
    },
  }
}

export function crearPuertoComerciosDemo(datos: DatosDemo): ComerciosPort {
  const catalogoComercios = datos.catalogo.comercios ?? (datos.catalogo.comercios = [])
  const listar = async (): Promise<DatosComercios> => ({
    comercios: datos.comercios
      .map((comercio) => ({ ...comercio }))
      .sort((a, b) => a.orden - b.orden),
    categorias: datos.categorias
      .filter((categoria) => categoria.activa)
      .map((categoria) => ({
        id: categoria.id,
        nombre: categoria.nombre,
        icono: categoria.icono,
        orden: categoria.orden,
      })),
  })

  return {
    listar,
    async crear(entrada) {
      const comercio = {
        id: datos.nuevoId(),
        nombre: entrada.nombre.trim(),
        categoriaSugeridaId: entrada.categoriaSugeridaId,
        activo: true,
        orden: datos.comercios.length,
      }
      datos.comercios.push(comercio)
      catalogoComercios.push({
        id: comercio.id,
        nombre: comercio.nombre,
        categoriaSugeridaId: comercio.categoriaSugeridaId,
      })
      return { ...comercio }
    },
    async editar(entrada) {
      const comercio = datos.comercios.find((candidato) => candidato.id === entrada.comercioId)
      if (!comercio) throw new Error('No encontramos ese comercio.')
      comercio.nombre = entrada.nombre.trim()
      comercio.categoriaSugeridaId = entrada.categoriaSugeridaId
      const enCatalogo = catalogoComercios.find((candidato) => candidato.id === comercio.id)
      if (enCatalogo) {
        enCatalogo.nombre = comercio.nombre
        enCatalogo.categoriaSugeridaId = comercio.categoriaSugeridaId
      }
      return { ...comercio }
    },
    async elegirMarca(id, marca) {
      const comercio = datos.comercios.find((candidato) => candidato.id === id)
      if (!comercio) throw new Error('No encontramos ese comercio.')
      comercio.marca = marca
      const enCatalogo = catalogoComercios.find((candidato) => candidato.id === id)
      if (enCatalogo) enCatalogo.marca = marca
      return { id, marca }
    },
    async cambiarActivo(comercioId: string, activo: boolean) {
      const comercio = datos.comercios.find((candidato) => candidato.id === comercioId)
      if (comercio) comercio.activo = activo
      return { id: comercioId, activo }
    },
    async eliminar(comercioId: string) {
      datos.comercios.splice(
        0,
        datos.comercios.length,
        ...datos.comercios.filter((comercio) => comercio.id !== comercioId),
      )
      catalogoComercios.splice(
        0,
        catalogoComercios.length,
        ...catalogoComercios.filter((comercio) => comercio.id !== comercioId),
      )
    },
    async reordenar(ids: string[]) {
      ids.forEach((id, indice) => {
        const comercio = datos.comercios.find((candidato) => candidato.id === id)
        if (comercio) comercio.orden = indice
      })
    },
  }
}

export function crearPuertoCategoriasDemo(datos: DatosDemo): CategoriasPort {
  const retiradas = new Set<string>()
  const ordenados = () =>
    datos.categorias.slice().sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))

  return {
    async listar() {
      return ordenados().filter((categoria) => !retiradas.has(categoria.id)).map((categoria) => ({
        id: categoria.id,
        nombre: categoria.nombre,
        icono: categoria.icono,
        activo: categoria.activa,
        orden: categoria.orden,
      }))
    },
    async crear(entrada) {
      const nombre = entrada.nombre.trim()
      if (!nombre) throw new ErrorCategoria('Ingresa un nombre de categoría.')
      if (datos.categorias.some((c) => c.activa && c.nombre.toLowerCase() === nombre.toLowerCase())) {
        throw new ErrorCategoria('Ya existe una categoría activa con ese nombre.')
      }
      const categoria = {
        id: datos.nuevoId(),
        nombre,
        icono: entrada.icono,
        orden: Math.max(0, ...datos.categorias.map((c) => c.orden)) + 1,
        activa: true,
      }
      datos.categorias.push(categoria)
      datos.catalogo.categorias.push({
        id: categoria.id,
        nombre: categoria.nombre,
        icono: categoria.icono,
        orden: categoria.orden,
      })
      return { ...categoria, activo: true }
    },
    async editar(entrada) {
      const categoria = datos.categorias.find((c) => c.id === entrada.categoriaId)
      if (!categoria) throw new ErrorCategoria('No encontramos esa categoría.')
      const nombre = entrada.nombre.trim()
      if (!nombre) throw new ErrorCategoria('Ingresa un nombre de categoría.')
      if (
        datos.categorias.some(
          (c) => c.id !== categoria.id && c.activa && c.nombre.toLowerCase() === nombre.toLowerCase(),
        )
      ) {
        throw new ErrorCategoria('Ya existe una categoría activa con ese nombre.')
      }
      categoria.nombre = nombre
      categoria.icono = entrada.icono
      const enCatalogo = datos.catalogo.categorias.find((c) => c.id === categoria.id)
      if (enCatalogo) {
        enCatalogo.nombre = nombre
        enCatalogo.icono = entrada.icono
      }
      return { ...categoria, activo: categoria.activa }
    },
    async eliminar(categoriaId) {
      const categoria = datos.categorias.find((c) => c.id === categoriaId)
      if (!categoria) throw new ErrorCategoria('No encontramos esa categoría.')
      if (datos.categorias.filter((c) => c.activa).length <= 1) {
        throw new ErrorCategoria('El hogar necesita al menos una categoría activa.')
      }
      categoria.activa = false
      datos.catalogo.categorias.splice(
        0,
        datos.catalogo.categorias.length,
        ...datos.catalogo.categorias.filter((c) => c.id !== categoriaId),
      )
      for (const comercio of datos.comercios) {
        if (comercio.categoriaSugeridaId === categoriaId) comercio.categoriaSugeridaId = null
      }
      for (const comercio of datos.catalogo.comercios ?? []) {
        if (comercio.categoriaSugeridaId === categoriaId) comercio.categoriaSugeridaId = null
      }
    },
    async reactivar(categoriaId) {
      const categoria = datos.categorias.find((c) => c.id === categoriaId)
      if (!categoria) throw new ErrorCategoria('No encontramos esa categoría.')
      if (
        datos.categorias.some(
          (c) =>
            c.id !== categoria.id &&
            c.activa &&
            c.nombre.toLowerCase() === categoria.nombre.toLowerCase(),
        )
      ) {
        throw new ErrorCategoria('Ya existe una categoría activa con ese nombre.')
      }
      categoria.activa = true
      if (!datos.catalogo.categorias.some((c) => c.id === categoria.id)) {
        datos.catalogo.categorias.push({
          id: categoria.id,
          nombre: categoria.nombre,
          icono: categoria.icono,
          orden: categoria.orden,
        })
      }
      return { ...categoria, activo: true }
    },
    async reordenar(ids) {
      ids.forEach((id, indice) => {
        const categoria = datos.categorias.find((c) => c.id === id)
        const opcion = datos.catalogo.categorias.find((c) => c.id === id)
        if (categoria) categoria.orden = indice + 1
        if (opcion) opcion.orden = indice + 1
      })
    },
    async retirar(id) {
      if (retiradas.has(id)) return
      await this.eliminar(id)
      retiradas.add(id)
    },
  }
}

export function crearPuertoComentariosDemo(datos: DatosDemo): ComentariosRapidosPort {
  const listar = async (): Promise<DatosComentariosRapidos> => ({
    comentarios: datos.comentarios
      .map((comentario) => ({ ...comentario }))
      .sort((a, b) => a.orden - b.orden),
    categorias: datos.categorias
      .filter((categoria) => categoria.activa)
      .map((categoria) => ({
        id: categoria.id,
        nombre: categoria.nombre,
        icono: categoria.icono,
        orden: categoria.orden,
      })),
  })

  return {
    listar,
    async crear(entrada) {
      const comentario = {
        id: datos.nuevoId(),
        categoriaId: entrada.categoriaId,
        texto: entrada.texto.trim(),
        activo: true,
        orden: datos.comentarios.length,
      }
      datos.comentarios.push(comentario)
      return { ...comentario }
    },
    async eliminar(comentarioId: string) {
      datos.comentarios.splice(
        0,
        datos.comentarios.length,
        ...datos.comentarios.filter((comentario) => comentario.id !== comentarioId),
      )
    },
  }
}

export function crearPuertoInvitacionesDemo(datos: DatosDemo): InvitacionesPort {
  const activas: InvitacionActiva[] = [
    {
      id: 'invitacion-demo-1',
      nota: 'Para compartir el mercado del mes',
      miembroObjetivoId: null,
      miembroObjetivoNombre: null,
      creadaEn: `${datos.periodo}-01T15:00:00.000Z`,
      expiraEn: `${datos.periodo}-30T15:00:00.000Z`,
    },
  ]

  return {
    async crear(entrada) {
      const invitacion: InvitacionActiva = {
        id: datos.nuevoId(),
        nota: entrada?.nota ?? null,
        miembroObjetivoId: entrada?.miembroObjetivoId ?? null,
        miembroObjetivoNombre: null,
        creadaEn: new Date().toISOString(),
        expiraEn: `${datos.periodo}-30T15:00:00.000Z`,
      }
      activas.push(invitacion)
      return {
        invitacionId: invitacion.id,
        token: 'demo-token-casa-villa',
        expiraEn: invitacion.expiraEn,
        hogarNombre: datos.hogar.nombre,
        miembroObjetivoId: invitacion.miembroObjetivoId,
        nota: invitacion.nota,
      }
    },
    async listar() {
      return activas.map((invitacion) => ({ ...invitacion }))
    },
    async revocar(invitacionId: string) {
      const indice = activas.findIndex((invitacion) => invitacion.id === invitacionId)
      if (indice === -1) return { revocada: false }
      activas.splice(indice, 1)
      return { revocada: true }
    },
    async canjear(): Promise<ResultadoCanjeInvitacion> {
      return {
        hogarId: datos.hogar.id,
        miembroId: alcanceSantiago(datos),
        hogarNombre: datos.hogar.nombre,
      }
    },
  }
}

function alcanceSantiago(datos: DatosDemo): string {
  return datos.hogar.miembros[0]?.id ?? ''
}
