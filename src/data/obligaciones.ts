import type { SupabaseClient } from '@supabase/supabase-js'
import { aNumeroParaEnvio, centavosUsd, type CentavosUsd } from '../domain/dolares'
import { z } from 'zod'
import type {
  DatosObligaciones,
  ObligacionesPort,
  ResultadoEnvio,
} from '../app/controladorObligaciones'
import type {
  EditarPagoDivisaEntrada,
  EditarPagoEntrada,
  EditarPasivoEntrada,
} from '../app/obligaciones'
import type { LoteObligaciones } from '../domain/loteObligaciones'
import type { BaseActorDexie } from './db'

/**
 * Adaptador de datos del núcleo 2 (Obligaciones del mes): Supabase como origen
 * remoto (lectura por RLS y `sync_push_obligaciones`) y Dexie como copia local
 * del actor para abrir la agenda sin red. Este módulo solo lee, mapea y
 * transporta: las reglas viven en `src/domain` y `src/app`.
 *
 * No hay outbox en esta versión: un pago necesita el bloqueo del servidor
 * (I20), así que el envío va directo y su error se propaga. Las instantáneas
 * son solo lecturas cacheadas; nunca se encolan escrituras.
 */

// ---------------------------------------------------------------------------
// Contrato del remoto
// ---------------------------------------------------------------------------

export interface RemotoObligaciones {
  leer(hogarId: string): Promise<DatosObligaciones>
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
}

// ---------------------------------------------------------------------------
// Esquemas: toda respuesta se valida antes de mapearse
// ---------------------------------------------------------------------------

const esquemaMiembro = z.object({
  id: z.uuid(),
  nombre: z.string(),
})

const esquemaCategoria = z.object({
  id: z.uuid(),
  nombre: z.string(),
})

const esquemaMedio = z.object({
  id: z.uuid(),
  nombre: z.string(),
  owner_miembro_id: z.uuid().nullable(),
  orden: z.number().int().optional(),
})

const esquemaPasivo = z.object({
  id: z.uuid(),
  tipo: z.enum(['tarjeta', 'credito', 'deuda']),
  nombre: z.string(),
  ambito: z.enum(['hogar', 'personal']),
  owner_miembro_id: z.uuid().nullable(),
  seq: z.number().int().nullable().optional(),
  tasa_tipo: z.enum(['EA', 'MV']).nullable().optional(),
  tasa_ppm: z.number().int().nullable().optional(),
})

const esquemaTarjeta = z.object({
  pasivo_id: z.uuid(),
  ultimos_4: z.string().regex(/^[0-9]{4}$/).nullable(),
  dia_corte: z.number().int().nullable().optional(),
  dia_pago: z.number().int().nullable().optional(),
  cupo: z.number().int().nullable().optional(),
  pago_libre_desde: z.string().nullable().optional(),
  dolares: z.boolean().optional(),
})

const esquemaCredito = z.object({
  pasivo_id: z.uuid(),
  entidad: z.string().nullable().optional(),
  referencia: z.string().nullable().optional(),
})

const esquemaDeuda = z.object({
  pasivo_id: z.uuid(),
  acreedor: z.string().nullable().optional(),
})

const esquemaMovimientoDivisa = z.object({
  id: z.uuid(),
  pasivo_id: z.uuid(),
  tipo: z.enum(['saldo', 'compra', 'pago']),
  fecha: z.string(),
  centavos: z.number().int().transform((n) => centavosUsd(n)),
  monto_cop: z.number().int().nullable(),
  compra_id: z.uuid().nullable().optional(),
  medio_de_pago_id: z.uuid().nullable().optional(),
  periodo_cubierto: z.string().nullable().optional(),
  nota: z.string().nullable().optional(),
  incluir_en_gastos: z.boolean().optional(),
  categoria_gasto_id: z.uuid().nullable().optional(),
  registrado_por: z.uuid(),
  seq: z.number().int().nullable().optional(),
})

const esquemaPlan = z.object({
  id: z.uuid(),
  pasivo_id: z.uuid(),
  compra_id: z.uuid().nullable(),
  fecha_inicio: z.string(),
  capital: z.number().int(),
  sistema: z.enum(['capital_fijo', 'cuota_fija', 'sin_calendario']),
  n_cuotas: z.number().int().nullable(),
})

const esquemaCuota = z.object({
  id: z.uuid(),
  plan_id: z.uuid(),
  numero: z.number().int(),
  fecha_vencimiento: z.string(),
  capital: z.number().int(),
})

const esquemaCosto = z.object({
  id: z.uuid(),
  pasivo_id: z.uuid().nullable(),
  cuota_id: z.uuid().nullable(),
  monto: z.number().int(),
  fecha_causacion: z.string(),
  origen: z.enum(['calculado', 'manual']),
  seq: z.number().int(),
})

const esquemaPago = z.object({
  id: z.uuid(),
  pasivo_id: z.uuid(),
  tipo: z.enum(['abono', 'saldo_a_favor']),
  cuota_id: z.uuid().nullable(),
  monto: z.number().int(),
  fecha: z.string(),
  medio_de_pago_id: z.uuid().nullable().optional(),
  registrado_por: z.uuid(),
  nota: z.string().nullable().optional(),
  incluir_en_gastos: z.boolean().optional(),
  categoria_gasto_id: z.uuid().nullable().optional(),
  periodo_cubierto: z.string().nullable().optional(),
})

const esquemaObligacion = z.object({
  id: z.uuid(),
  nombre: z.string(),
  categoria_id: z.uuid(),
  monto_estimado: z.number().int().nullable(),
  dia_vencimiento: z.number().int(),
  periodicidad: z.enum(['mensual', 'bimestral', 'trimestral', 'anual']),
  mes_inicio: z.string(),
  activa: z.boolean(),
})

const esquemaCompra = z.object({
  id: z.uuid(),
  fecha: z.string(),
  monto_total: z.number().int(),
  ambito: z.enum(['hogar', 'personal']),
  miembro_id: z.uuid().nullable(),
  descripcion: z.string(),
  obligacion_id: z.uuid().nullable(),
  periodo: z.string().nullable(),
})

const esquemaResultado = z.discriminatedUnion('estado', [
  z.object({
    estado: z.literal('aplicado'),
    filas: z.array(
      z.object({ tabla: z.string(), id: z.uuid(), seq: z.number().int() }),
    ),
  }),
  z.object({
    estado: z.literal('rechazado'),
    motivo: z.string(),
    detalle: z.string().optional(),
  }),
])

const esquemaEliminarPasivo = z.object({
  id: z.uuid(),
  accion: z.enum(['eliminado', 'archivado']),
})

function mapearErrorPasivoRpc(
  error: { code?: string; message?: string },
  porDefecto: string,
): Error {
  const mensaje = (error.message ?? '').toLowerCase()
  if (error.code === 'PGRST202') {
    return new Error('Esta función aún no está disponible. Intenta más tarde.')
  }
  if (mensaje.includes('la tarjeta no tiene deuda en dólares')) {
    return new Error('Esta tarjeta tiene los dólares apagados. Actívalos para hacer este cambio.')
  }
  if (error.code === '23514') {
    return new Error('Ese saldo dejaría un pago por encima de lo que se debía en su fecha.')
  }
  if (mensaje.includes('saldo inicial no alcanza')) {
    return new Error(
      'No se puede bajar tanto: la deuda incluye compras registradas. Corrige la compra o el pago.',
    )
  }
  if (mensaje.includes('ajuste no alcanza el saldo objetivo')) {
    return new Error(
      'No pudimos dejar ese saldo porque hay un saldo a favor registrado el mismo día. Usa otra fecha.',
    )
  }
  if (error.code === 'PT409') {
    return new Error('La obligación cambió en otro dispositivo: vuelve a abrirla.')
  }
  if (mensaje.includes('la deuda en dólares no está en cero')) {
    return new Error('No puedes quitar los dólares mientras la deuda en dólares no esté en cero.')
  }
  if (mensaje.includes('apaga primero la deuda en dólares')) {
    return new Error('Apaga primero la deuda en dólares.')
  }
  if (mensaje.includes('activa primero el pago libre')) {
    return new Error('Activa primero el pago libre cada mes.')
  }
  if (error.code === '22023') {
    return new Error('Revisa los datos de la obligación e intenta de nuevo.')
  }
  return new Error(porDefecto)
}

function mapearErrorDivisaRpc(
  error: { code?: string; message?: string },
  porDefecto: string,
): Error {
  const mensaje = (error.message ?? '').toLowerCase()
  if (error.code === 'PGRST202' || error.code === '42883') {
    return new Error('Esta función aún no está disponible. Intenta más tarde.')
  }
  if (error.code === 'PT409') {
    return new Error('El pago cambió en otro dispositivo: vuelve a abrirlo.')
  }
  if (error.code === '23514' || mensaje.includes('pago supera la deuda en dólares')) {
    return new Error('El pago en dólares supera la deuda en dólares a esa fecha.')
  }
  if (mensaje.includes('la tarjeta no tiene deuda en dólares')) {
    return new Error('Esta tarjeta tiene los dólares apagados. Actívalos para hacer este cambio.')
  }
  if (mensaje.includes('la deuda en dólares no está en cero')) {
    return new Error('No puedes quitar los dólares mientras la deuda en dólares no esté en cero.')
  }
  if (error.code === '22023') {
    return new Error('Revisa los datos del pago en dólares e intenta de nuevo.')
  }
  return new Error(porDefecto)
}

function mapearErrorPagoRpc(error: { code?: string; message?: string }, porDefecto: string): Error {
  const msg = (error.message ?? '').toLowerCase()
  if (msg.includes('saldo causado')) {
    return new Error('El abono supera el saldo de la obligación a esa fecha.')
  }
  if (msg.includes('saldo a favor')) {
    return new Error('No puedes editar o eliminar este abono porque afecta un saldo a favor posterior.')
  }
  if (msg.includes('no encontrado')) {
    return new Error('No encontramos ese abono o ya fue eliminado.')
  }
  if (error.code === '22023') {
    return new Error('Revisa los datos del abono e intenta de nuevo.')
  }
  return new Error(porDefecto)
}

type RespuestaTabla = { data: unknown; error: { code?: string; message?: string } | null }

/**
 * C10: un servidor sin las columnas nuevas responde 42703. Se reintenta una vez
 * con el select anterior para que la app siga cargando.
 */
async function conRespaldo(
  nueva: () => PromiseLike<RespuestaTabla>,
  vieja: () => PromiseLike<RespuestaTabla>,
): Promise<RespuestaTabla> {
  return conRespaldos([nueva, vieja])
}

/** C10: prueba selects de más nuevo a más viejo mientras falte una columna. */
async function conRespaldos(
  consultas: Array<() => PromiseLike<RespuestaTabla>>,
): Promise<RespuestaTabla> {
  let respuesta = await consultas[0]!()
  for (let i = 1; i < consultas.length && respuesta.error?.code === '42703'; i++) {
    respuesta = await consultas[i]!()
  }
  return respuesta
}

/** Tablas de subtipo que pueden no existir en una base vieja. */
async function opcional(
  consulta: () => PromiseLike<RespuestaTabla>,
): Promise<RespuestaTabla> {
  const respuesta = await consulta()
  if (
    respuesta.error?.code === '42703' ||
    respuesta.error?.code === '42P01' ||
    respuesta.error?.code === 'PGRST205'
  ) {
    return { data: [], error: null }
  }
  return respuesta
}

export function crearRemotoObligaciones(cliente: SupabaseClient): RemotoObligaciones {
  return {
    async leer(hogarId) {
      // RLS ya acota cada tabla a lo que el actor puede ver.
      let tieneColumnaDolares = false
      const [miembros, categorias, medios, pasivos, tarjetas, planes, cuotas, costos, pagosRes, obligaciones, compras, creditosRes, deudasRes, movimientosRes] =
        await Promise.all([
          cliente.from('miembro').select('id,nombre')
            .eq('hogar_id', hogarId).eq('activo', true).is('eliminado_en', null),
          cliente.from('categoria').select('id,nombre')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
          cliente.from('medio_de_pago').select('id,nombre,owner_miembro_id,orden')
            .eq('hogar_id', hogarId).eq('activo', true).is('eliminado_en', null),
          conRespaldo(
            () => cliente.from('pasivo')
              .select('id,tipo,nombre,ambito,owner_miembro_id,seq,tasa_tipo,tasa_ppm')
              .eq('hogar_id', hogarId).eq('activo', true).is('eliminado_en', null),
            () => cliente.from('pasivo')
              .select('id,tipo,nombre,ambito,owner_miembro_id')
              .eq('hogar_id', hogarId).eq('activo', true).is('eliminado_en', null),
          ),
          (async () => {
            const consultas = [
              () => cliente.from('tarjeta')
                .select('pasivo_id,ultimos_4,dia_corte,dia_pago,cupo,pago_libre_desde,dolares')
                .eq('hogar_id', hogarId).is('eliminado_en', null),
              () => cliente.from('tarjeta')
                .select('pasivo_id,ultimos_4,dia_corte,dia_pago,cupo,pago_libre_desde')
                .eq('hogar_id', hogarId).is('eliminado_en', null),
              () => cliente.from('tarjeta')
                .select('pasivo_id,ultimos_4,dia_corte,dia_pago,cupo')
                .eq('hogar_id', hogarId).is('eliminado_en', null),
              () => cliente.from('tarjeta')
                .select('pasivo_id,ultimos_4')
                .eq('hogar_id', hogarId).is('eliminado_en', null),
            ]
            let respuesta = await consultas[0]!()
            if (!respuesta.error) tieneColumnaDolares = true
            for (
              let i = 1;
              i < consultas.length &&
              (respuesta.error?.code === '42703' ||
                respuesta.error?.code === '42P01' ||
                respuesta.error?.code === 'PGRST205');
              i += 1
            ) {
              respuesta = await consultas[i]!()
            }
            return respuesta
          })(),
          cliente.from('plan_de_cuotas').select('id,pasivo_id,compra_id,fecha_inicio,capital,sistema,n_cuotas')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
          cliente.from('cuota').select('id,plan_id,numero,fecha_vencimiento,capital')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
          cliente.from('costo_financiero').select('id,pasivo_id,cuota_id,monto,fecha_causacion,origen,seq')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
          conRespaldos([
            () => cliente.from('pago_de_deuda').select('id,pasivo_id,tipo,cuota_id,monto,fecha,medio_de_pago_id,registrado_por,nota,incluir_en_gastos,categoria_gasto_id,periodo_cubierto')
              .eq('hogar_id', hogarId).is('eliminado_en', null),
            () => cliente.from('pago_de_deuda').select('id,pasivo_id,tipo,cuota_id,monto,fecha,medio_de_pago_id,registrado_por,nota,incluir_en_gastos,categoria_gasto_id')
              .eq('hogar_id', hogarId).is('eliminado_en', null),
            () => cliente.from('pago_de_deuda').select('id,pasivo_id,tipo,cuota_id,monto,fecha,medio_de_pago_id,registrado_por,nota')
              .eq('hogar_id', hogarId).is('eliminado_en', null),
          ]),
          cliente.from('obligacion').select('id,nombre,categoria_id,monto_estimado,dia_vencimiento,periodicidad,mes_inicio,activa')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
          cliente.from('compra').select('id,fecha,monto_total,ambito,miembro_id,descripcion,obligacion_id,periodo')
            .eq('hogar_id', hogarId).is('eliminado_en', null),
          opcional(() => cliente.from('credito').select('pasivo_id,entidad,referencia')
            .eq('hogar_id', hogarId).is('eliminado_en', null)),
          opcional(() => cliente.from('deuda').select('pasivo_id,acreedor')
            .eq('hogar_id', hogarId).is('eliminado_en', null)),
          // E12: una base sin la tabla de dólares no rompe la agenda.
          opcional(() => cliente.from('movimiento_divisa')
            .select('id,pasivo_id,tipo,fecha,centavos,monto_cop,compra_id,medio_de_pago_id,periodo_cubierto,nota,incluir_en_gastos,categoria_gasto_id,registrado_por,seq')
            .eq('hogar_id', hogarId).is('eliminado_en', null)),
        ])

      for (const respuesta of [miembros, categorias, medios, pasivos, tarjetas, planes, cuotas, costos, pagosRes, obligaciones, compras, creditosRes, deudasRes, movimientosRes]) {
        if (respuesta.error) throw respuesta.error
      }

      const filasTarjeta = z.array(esquemaTarjeta).parse(tarjetas.data)
      const filasCredito = z.array(esquemaCredito).parse(creditosRes.data)
      const filasDeuda = z.array(esquemaDeuda).parse(deudasRes.data)
      const filasPasivo = z.array(esquemaPasivo).parse(pasivos.data)
      return {
        miembros: z.array(esquemaMiembro).parse(miembros.data),
        categorias: z.array(esquemaCategoria).parse(categorias.data),
        medios: z.array(esquemaMedio)
          .parse(medios.data)
          .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, 'es')),
        pasivos: filasPasivo.map((pasivo) => {
          const tarjeta = filasTarjeta.find((fila) => fila.pasivo_id === pasivo.id)
          const credito = filasCredito.find((fila) => fila.pasivo_id === pasivo.id)
          const deuda = filasDeuda.find((fila) => fila.pasivo_id === pasivo.id)
          // Los campos nuevos se omiten cuando no vienen: una copia vieja no
          // cambia de forma (C10) y el controlador los trata como null.
          return {
            ...pasivo,
            ultimos_4: tarjeta?.ultimos_4 ?? null,
            ...(tarjeta?.dia_corte != null ? { dia_corte: tarjeta.dia_corte } : {}),
            ...(tarjeta?.dia_pago != null ? { dia_pago: tarjeta.dia_pago } : {}),
            ...(tarjeta?.cupo != null ? { cupo: tarjeta.cupo } : {}),
            ...(tarjeta?.pago_libre_desde != null ? { pago_libre_desde: tarjeta.pago_libre_desde } : {}),
            ...(tarjeta?.dolares !== undefined ? { dolares: tarjeta.dolares } : {}),
            ...(credito?.entidad != null ? { entidad: credito.entidad } : {}),
            ...(credito?.referencia != null ? { referencia: credito.referencia } : {}),
            ...(deuda?.acreedor != null ? { acreedor: deuda.acreedor } : {}),
          }
        }),
        planes: z.array(esquemaPlan).parse(planes.data),
        cuotas: z.array(esquemaCuota).parse(cuotas.data),
        costos: z.array(esquemaCosto).parse(costos.data),
        pagos: z.array(esquemaPago).parse(pagosRes.data),
        obligaciones: z.array(esquemaObligacion).parse(obligaciones.data),
        compras: z.array(esquemaCompra).parse(compras.data),
        movimientosDivisa: z.array(esquemaMovimientoDivisa).parse(movimientosRes.data),
        capacidades: { dolares: tieneColumnaDolares },
      }
    },

    async enviar(lote) {
      const { data, error } = await cliente.rpc('sync_push_obligaciones', { p_lote: lote })
      if (error) throw error
      const resultado = esquemaResultado.parse(data)
      if (resultado.estado === 'aplicado') return { estado: 'aplicado' }
      return resultado.detalle === undefined
        ? { estado: 'rechazado', motivo: resultado.motivo }
        : { estado: 'rechazado', motivo: resultado.motivo, detalle: resultado.detalle }
    },

    async editarPago(entrada) {
      const { error } = await cliente.rpc('editar_pago_de_deuda', {
        p_pago_id: entrada.pagoId,
        p_monto: entrada.monto,
        p_fecha: entrada.fecha,
        p_medio_de_pago_id: entrada.medioId,
        p_nota: entrada.nota.trim() || null,
        p_incluir_en_gastos: entrada.incluirEnGastos,
        p_categoria_gasto_id: entrada.incluirEnGastos ? entrada.categoriaGastoId : null,
      })
      if (error) throw mapearErrorPagoRpc(error, 'No pudimos actualizar el abono. Intenta de nuevo.')
    },

    async eliminarPago(pagoId) {
      const { error } = await cliente.rpc('eliminar_pago_de_deuda', { p_pago_id: pagoId })
      if (error) throw mapearErrorPagoRpc(error, 'No pudimos eliminar el abono. Intenta de nuevo.')
    },

    async editarPasivo(entrada) {
      const datos: Record<string, unknown> = {}
      if (entrada.nombre !== undefined) datos.nombre = entrada.nombre.trim()
      if (entrada.titularMiembroId !== undefined) datos.owner_miembro_id = entrada.titularMiembroId
      if (entrada.tasa !== undefined) {
        if (entrada.tasa === null) {
          datos.tasa_tipo = null
          datos.tasa_ppm = null
        } else {
          datos.tasa_tipo = entrada.tasa.tipo
          datos.tasa_ppm = Math.round(entrada.tasa.porcentaje * 10000)
        }
      }
      if (entrada.tarjeta !== undefined && entrada.tarjeta !== null) {
        if (entrada.tarjeta.diaCorte !== undefined) datos.dia_corte = entrada.tarjeta.diaCorte
        if (entrada.tarjeta.diaPago !== undefined) datos.dia_pago = entrada.tarjeta.diaPago
        if (entrada.tarjeta.ultimos4 !== undefined) datos.ultimos_4 = entrada.tarjeta.ultimos4
        if (entrada.tarjeta.cupo !== undefined) datos.cupo = entrada.tarjeta.cupo
        if (entrada.tarjeta.pagoLibre !== undefined) datos.pago_libre = entrada.tarjeta.pagoLibre
        if (entrada.tarjeta.dolares !== undefined) datos.dolares = entrada.tarjeta.dolares
      }
      if (entrada.credito !== undefined && entrada.credito !== null) {
        if (entrada.credito.entidad !== undefined) datos.entidad = entrada.credito.entidad.trim()
        if (entrada.credito.referencia !== undefined) datos.referencia = entrada.credito.referencia
      }
      if (entrada.deuda !== undefined && entrada.deuda !== null) {
        if (entrada.deuda.acreedor !== undefined) datos.acreedor = entrada.deuda.acreedor.trim()
      }
      const { error } = await cliente.rpc('editar_pasivo', {
        p_pasivo_id: entrada.pasivoId,
        p_base_seq: entrada.baseSeq,
        p_datos: datos,
      })
      if (error) throw mapearErrorPasivoRpc(error, 'No pudimos editar la obligación. Intenta de nuevo.')
    },

    async actualizarSaldo(entrada) {
      const { error } = await cliente.rpc('actualizar_saldo_pasivo', {
        p_pasivo_id: entrada.pasivoId,
        p_saldo_visto: entrada.saldoVisto,
        p_saldo_nuevo: entrada.saldoNuevo,
        p_plan_id: entrada.planId,
        p_fecha: entrada.fecha,
      })
      if (error) throw mapearErrorPasivoRpc(error, 'No pudimos actualizar el saldo. Intenta de nuevo.')
    },

    async actualizarSaldoDivisa(entrada) {
      const { error } = await cliente.rpc('actualizar_saldo_divisa', {
        p_pasivo_id: entrada.pasivoId,
        p_visto: aNumeroParaEnvio(entrada.saldoVisto),
        p_nuevo: aNumeroParaEnvio(entrada.saldoNuevo),
        p_id: entrada.id,
        p_fecha: entrada.fecha,
      })
      if (error) {
        throw mapearErrorDivisaRpc(error, 'No pudimos actualizar el saldo en dólares. Intenta de nuevo.')
      }
    },

    async editarPagoDivisa(entrada) {
      const { error } = await cliente.rpc('editar_pago_divisa', {
        p_id: entrada.pagoDivisaId,
        p_base_seq: entrada.baseSeq,
        p_datos: {
          centavos: aNumeroParaEnvio(entrada.centavos),
          monto_cop: entrada.montoCop,
          fecha: entrada.fecha,
          medio_de_pago_id: entrada.medioId,
          periodo_cubierto: entrada.periodoCubierto,
          nota: entrada.nota.trim() || null,
          incluir_en_gastos: entrada.incluirEnGastos,
          categoria_gasto_id: entrada.incluirEnGastos ? entrada.categoriaGastoId : null,
        },
      })
      if (error) {
        throw mapearErrorDivisaRpc(error, 'No pudimos actualizar el pago en dólares. Intenta de nuevo.')
      }
    },

    async eliminarPagoDivisa(pagoDivisaId) {
      const { error } = await cliente.rpc('eliminar_pago_divisa', { p_id: pagoDivisaId })
      if (error) {
        throw mapearErrorDivisaRpc(error, 'No pudimos eliminar el pago en dólares. Intenta de nuevo.')
      }
    },

    async eliminarPasivo(pasivoId) {
      const { data, error } = await cliente.rpc('eliminar_pasivo', { p_pasivo_id: pasivoId })
      if (error) {
        if (error instanceof Error) throw error
        throw new Error((error as { message?: string }).message || 'No pudimos eliminar la obligación. Intenta de nuevo.')
      }
      const resultado = esquemaEliminarPasivo.parse(data)
      return { accion: resultado.accion }
    },
  }
}

// ---------------------------------------------------------------------------
// Puerto local (Dexie) + remoto
// ---------------------------------------------------------------------------

const CLAVE_INSTANTANEA = 'obligaciones'
const SIN_INSTANTANEA = 'Sin conexión y sin copia local de obligaciones'

export type DependenciasPuertoObligaciones = {
  /** Abre (o reutiliza) la base del actor; se llama en cada operación. */
  base: () => Promise<BaseActorDexie>
  remoto: RemotoObligaciones
  hogarId: string
  ahora?: () => Date
}

export function crearPuertoObligaciones(d: DependenciasPuertoObligaciones): ObligacionesPort {
  const ahora = d.ahora ?? (() => new Date())

  return {
    async cargar() {
      const base = await d.base()
      try {
        const datos = await d.remoto.leer(d.hogarId)
        await base.instantaneas.put({
          clave: CLAVE_INSTANTANEA,
          valor: datos,
          actualizadoEn: ahora().toISOString(),
        })
        return datos
      } catch {
        const cache = await base.instantaneas.get(CLAVE_INSTANTANEA)
        if (!cache) throw new Error(SIN_INSTANTANEA)
        return cache.valor as DatosObligaciones
      }
    },

    enviar(lote) {
      // El pago necesita el bloqueo del servidor (I20): sin outbox, el error
      // del remoto se propaga tal cual.
      return d.remoto.enviar(lote)
    },

    editarPago(entrada) {
      if (!d.remoto.editarPago) {
        return Promise.reject(new Error('Edición de abonos no disponible.'))
      }
      return d.remoto.editarPago(entrada)
    },

    eliminarPago(pagoId) {
      if (!d.remoto.eliminarPago) {
        return Promise.reject(new Error('Eliminación de abonos no disponible.'))
      }
      return d.remoto.eliminarPago(pagoId)
    },

    editarPasivo(entrada) {
      if (!d.remoto.editarPasivo) {
        return Promise.reject(new Error('Edición de obligaciones no disponible.'))
      }
      return d.remoto.editarPasivo(entrada)
    },

    actualizarSaldo(entrada) {
      if (!d.remoto.actualizarSaldo) {
        return Promise.reject(new Error('Actualización de saldo no disponible.'))
      }
      return d.remoto.actualizarSaldo(entrada)
    },

    actualizarSaldoDivisa(entrada) {
      if (!d.remoto.actualizarSaldoDivisa) {
        return Promise.reject(new Error('Actualización del saldo en dólares no disponible.'))
      }
      return d.remoto.actualizarSaldoDivisa(entrada)
    },

    editarPagoDivisa(entrada) {
      if (!d.remoto.editarPagoDivisa) {
        return Promise.reject(new Error('Edición de pagos en dólares no disponible.'))
      }
      return d.remoto.editarPagoDivisa(entrada)
    },

    eliminarPagoDivisa(pagoDivisaId) {
      if (!d.remoto.eliminarPagoDivisa) {
        return Promise.reject(new Error('Eliminación de pagos en dólares no disponible.'))
      }
      return d.remoto.eliminarPagoDivisa(pagoDivisaId)
    },

    eliminarPasivo(pasivoId) {
      return d.remoto.eliminarPasivo(pasivoId)
    },

    async leerPreferencia(clave) {
      const base = await d.base()
      const preferencia = await base.preferencias.get(clave)
      return preferencia?.valor ?? null
    },

    async guardarPreferencia(clave, valor) {
      const base = await d.base()
      await base.preferencias.put({ clave, valor, actualizadoEn: ahora().toISOString() })
    },
  }
}
