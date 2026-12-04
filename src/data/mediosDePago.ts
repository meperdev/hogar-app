import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { ObligacionDeCompra } from '../app/compraRapida'
import {
  ErrorMedioDePago,
  validarNuevoMedio,
  type MedioDePagoItem,
  type MediosDePagoPort,
} from '../app/mediosDePago'
import { armarCatalogo, crearRemotoSupabase } from './compraRapida'

const esquemaMedio = z.object({
  id: z.uuid(),
  nombre: z.string(),
  tipo: z.enum(['efectivo', 'cuenta']),
  es_debito: z.boolean().optional(),
  owner_tipo: z.enum(['miembro', 'hogar']),
  owner_miembro_id: z.uuid().nullable(),
  activo: z.boolean(),
  orden: z.number().int().default(0),
  marca: z.string().nullable().optional(),
})

const esquemaMarcaElegida = z.object({ id: z.uuid(), marca: z.string().nullable() })

function mapearMedio(fila: z.infer<typeof esquemaMedio>): MedioDePagoItem {
  return {
    id: fila.id,
    nombre: fila.nombre,
    tipo: fila.tipo,
    ...(fila.es_debito ? { esDebito: true } : {}),
    ownerTipo: fila.owner_tipo,
    ownerMiembroId: fila.owner_miembro_id,
    activo: fila.activo,
    orden: fila.orden,
    ...(fila.marca ? { marca: fila.marca } : {}),
  }
}

function errorRpcMedio(error: { code?: string }, porDefecto: string): never {
  if (error.code === '42501') {
    throw new ErrorMedioDePago('Solo el dueño del medio o un administrador puede modificarlo.')
  }
  if (error.code === '23505') {
    throw new ErrorMedioDePago('Ya existe un medio de pago activo con ese nombre.')
  }
  if (error.code === '22023') {
    throw new ErrorMedioDePago('Revisa el nombre o los datos del medio de pago.')
  }
  throw new ErrorMedioDePago(porDefecto)
}

export function crearMediosDePagoSupabase(cliente: SupabaseClient): MediosDePagoPort {
  return {
    async listar(hogarId) {
      const leer = (columnas: string) =>
        cliente
          .from('medio_de_pago')
          .select(columnas)
          .eq('hogar_id', hogarId)
          .is('eliminado_en', null)
          .eq('retirado_del_catalogo', false)
          .order('orden', { ascending: true })
          .order('nombre', { ascending: true })
      const columnas = 'id,nombre,tipo,es_debito,owner_tipo,owner_miembro_id,activo,orden'
      const nueva = await leer(`${columnas},marca`)
      // Una base sin `marca` sigue listando los medios.
      const { data, error } = nueva.error?.code === '42703' ? await leer(columnas) : nueva
      if (error) throw new ErrorMedioDePago('No pudimos cargar los medios de pago. Intenta de nuevo.')
      return esquemaMedio.array().parse(data).map(mapearMedio)
    },

    async crear(entrada) {
      const validado = validarNuevoMedio(entrada)
      const params: Record<string, unknown> = {
        p_nombre: validado.nombre,
        p_tipo: validado.tipo,
        p_owner_tipo: validado.ownerTipo,
      }
      if (validado.ownerMiembroId !== undefined) {
        params.p_owner_miembro_id = validado.ownerTipo === 'hogar' ? null : validado.ownerMiembroId
      }
      if (validado.esDebito) {
        delete params.p_tipo
        params.p_owner_miembro_id ??= null
      }
      const { data, error } = await cliente.rpc(
        validado.esDebito ? 'crear_medio_debito' : 'crear_medio_de_pago',
        params,
      )
      if (error) errorRpcMedio(error, 'No pudimos guardar el medio de pago. Intenta de nuevo.')
      return mapearMedio(esquemaMedio.parse(data))
    },

    async editar(entrada) {
      const nombre = validarNuevoMedio({
        nombre: entrada.nombre,
        tipo: 'cuenta',
        ownerTipo: entrada.ownerTipo,
        ownerMiembroId: entrada.ownerMiembroId,
      }).nombre
      const { data, error } = await cliente.rpc(
        entrada.esDebito === undefined ? 'editar_medio_de_pago' : 'editar_medio_modalidad',
        {
        p_medio_id: entrada.medioId,
        p_nombre: nombre,
        p_owner_tipo: entrada.ownerTipo,
        p_owner_miembro_id: entrada.ownerTipo === 'hogar' ? null : (entrada.ownerMiembroId ?? null),
          ...(entrada.esDebito === undefined ? {} : { p_es_debito: entrada.esDebito }),
        },
      )
      if (error) errorRpcMedio(error, 'No pudimos actualizar el medio de pago. Intenta de nuevo.')
      return mapearMedio(esquemaMedio.parse(data))
    },

    async cambiarActivo(medioId, activo) {
      const { data, error } = await cliente.rpc('archivar_medio_de_pago', {
        p_medio_id: medioId,
        p_activo: activo,
      })
      if (error) errorRpcMedio(error, 'No pudimos actualizar el medio de pago. Intenta de nuevo.')
      return z.object({ id: z.uuid(), activo: z.boolean() }).parse(data)
    },

    async elegirMarca(id, marca) {
      const { data, error } = await cliente.rpc('elegir_marca_medio', {
        p_medio_id: id,
        p_marca: marca,
      })
      if (error?.code === '42501') errorRpcMedio(error, '')
      if (error) throw new ErrorMedioDePago('No pudimos guardar el logo. Intenta de nuevo.')
      return esquemaMarcaElegida.parse(data)
    },

    async reordenar(ids) {
      if (ids.length === 0) return
      const { error } = await cliente.rpc('reordenar_medios_de_pago', { p_ids: ids })
      if (error) errorRpcMedio(error, 'No pudimos guardar el orden de los medios. Intenta de nuevo.')
    },

    // Reuses the purchase catalog on purpose: what the household can manage is
    // exactly what Compra offers, so both lists cannot drift apart again.
    async listarObligaciones(hogarId) {
      try {
        const catalogo = armarCatalogo(await crearRemotoSupabase(cliente).leerCatalogo(hogarId))
        return catalogo.medios.filter(
          (opcion): opcion is ObligacionDeCompra => opcion.tipo !== 'medio',
        )
      } catch {
        throw new ErrorMedioDePago('No pudimos cargar tus tarjetas y préstamos. Intenta de nuevo.')
      }
    },

    async reordenarConObligaciones(ids) {
      if (ids.length === 0) return
      const { error } = await cliente.rpc('reordenar_medios_de_compra', { p_ids: ids })
      if (error) errorRpcMedio(error, 'No pudimos guardar el orden de los medios. Intenta de nuevo.')
    },

    async eliminar(medioId) {
      const { error } = await cliente.rpc('retirar_medio_de_pago', { p_medio_id: medioId })
      if (error) errorRpcMedio(error, 'No pudimos eliminar el medio de pago.')
    },
  }
}
