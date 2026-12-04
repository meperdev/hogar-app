import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { ErrorMedioDePago } from '../app/mediosDePago'
import { crearMediosDePagoSupabase } from './mediosDePago'

const HOGAR_ID = '018f4a1e-0000-7000-8000-000000000001'
const MIEMBRO_ID = '018f4a1e-0000-7000-8000-0000000000a1'
const MEDIO_ID = '018f4a1e-0000-7000-8000-000000000301'

describe('crearMediosDePagoSupabase', () => {
  it('lista, crea, archiva y reordena medios de pago mediante Supabase', async () => {
    const orderPorNombre = vi.fn(async () => ({
      data: [
        {
          id: MEDIO_ID,
          nombre: 'Nequi',
          tipo: 'cuenta',
          owner_tipo: 'miembro',
          owner_miembro_id: MIEMBRO_ID,
          activo: true,
          orden: 0,
        },
      ],
      error: null,
    }))
    const order = vi.fn(() => ({ order: orderPorNombre }))
    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'crear_medio_de_pago') {
        return {
          data: {
            id: MEDIO_ID,
            nombre: 'Nequi',
            tipo: 'cuenta',
            owner_tipo: 'miembro',
            owner_miembro_id: MIEMBRO_ID,
            activo: true,
            orden: 1,
          },
          error: null,
        }
      }
      if (fn === 'reordenar_medios_de_pago') {
        return { data: { orden: [MEDIO_ID] }, error: null }
      }
      return { data: { id: MEDIO_ID, activo: false }, error: null }
    })

    const cliente = {
      from: () => ({
        select: () => ({
          eq: () => ({
            is: () => ({ eq: () => ({ order }) }),
          }),
        }),
      }),
      rpc,
    } as unknown as SupabaseClient

    const puerto = crearMediosDePagoSupabase(cliente)
    const lista = await puerto.listar(HOGAR_ID)
    expect(lista).toHaveLength(1)
    expect(lista[0]?.ownerTipo).toBe('miembro')
    expect(lista[0]?.orden).toBe(0)

    const creado = await puerto.crear({ nombre: '  Nequi ', tipo: 'cuenta', ownerTipo: 'miembro' })
    expect(creado.nombre).toBe('Nequi')
    expect(creado.orden).toBe(1)
    expect(rpc).toHaveBeenCalledWith('crear_medio_de_pago', {
      p_nombre: 'Nequi',
      p_tipo: 'cuenta',
      p_owner_tipo: 'miembro',
    })

    const archivado = await puerto.cambiarActivo(MEDIO_ID, false)
    expect(archivado).toEqual({ id: MEDIO_ID, activo: false })

    await puerto.reordenar([MEDIO_ID])
    expect(rpc).toHaveBeenCalledWith('reordenar_medios_de_pago', { p_ids: [MEDIO_ID] })
  })

  it('lista las obligaciones que Compra ofrece, sin medios de contado, y ordena ambos con una sola RPC', async () => {
    const pasivo = {
      id: '018f4a1e-0000-7000-8000-000000000401', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar',
      owner_miembro_id: null, tasa_tipo: null, tasa_ppm: null, activo: true, orden: 2,
    }
    const tablas: Record<string, unknown[]> = {
      medio_de_pago: [{ id: MEDIO_ID, nombre: 'Nequi', tipo: 'cuenta', activo: true, orden: 0 }],
      pasivo: [pasivo, { ...pasivo, id: '018f4a1e-0000-7000-8000-000000000402', activo: false }],
      tarjeta: [{ pasivo_id: pasivo.id, ultimos_4: '4521', dia_corte: 15, dia_pago: 25, pago_libre_desde: null }],
    }
    const consulta = (tabla: string) => {
      const filtro: Record<string, unknown> = {}
      for (const metodo of ['select', 'eq', 'is', 'not']) filtro[metodo] = () => filtro
      filtro.then = (listo: (r: unknown) => unknown) => listo({ data: tablas[tabla] ?? [], error: null })
      return filtro
    }
    const rpc = vi.fn(async () => ({ data: null, error: null }))
    const puerto = crearMediosDePagoSupabase({ from: consulta, rpc } as unknown as SupabaseClient)

    const obligaciones = await puerto.listarObligaciones!(HOGAR_ID)
    expect(obligaciones).toHaveLength(1)
    expect(obligaciones[0]).toMatchObject({ tipo: 'tarjeta', id: pasivo.id, nombre: 'Visa ••4521', orden: 2 })

    await puerto.reordenarConObligaciones!([pasivo.id, MEDIO_ID])
    expect(rpc).toHaveBeenCalledWith('reordenar_medios_de_compra', { p_ids: [pasivo.id, MEDIO_ID] })
  })

  it('registra débito como cuenta y retira el medio por su RPC de catálogo', async () => {
    const rpc = vi.fn(async () => ({
      data: { id: MEDIO_ID, nombre: 'Débito Ana', tipo: 'cuenta', es_debito: true,
        owner_tipo: 'miembro', owner_miembro_id: MIEMBRO_ID, activo: true, orden: 3 },
      error: null,
    }))
    const puerto = crearMediosDePagoSupabase({ rpc } as unknown as SupabaseClient)
    await expect(puerto.crear({ nombre: 'Débito Ana', tipo: 'cuenta', esDebito: true, ownerTipo: 'miembro' }))
      .resolves.toMatchObject({ tipo: 'cuenta', esDebito: true })
    expect(rpc).toHaveBeenCalledWith('crear_medio_debito', {
      p_nombre: 'Débito Ana', p_owner_tipo: 'miembro', p_owner_miembro_id: null,
    })
    await puerto.eliminar!(MEDIO_ID)
    expect(rpc).toHaveBeenLastCalledWith('retirar_medio_de_pago', { p_medio_id: MEDIO_ID })
  })

  it('guarda la marca elegida y sigue listando en una base sin esa columna', async () => {
    const fila = { id: MEDIO_ID, nombre: 'Ahorros', tipo: 'cuenta', owner_tipo: 'hogar',
      owner_miembro_id: null, activo: true, orden: 0 }
    const rpc = vi.fn(async () => ({ data: { id: MEDIO_ID, marca: 'nequi' }, error: null }))
    const cliente = (conColumna: boolean) => ({
      rpc,
      from: () => {
        let columnas = ''
        const filtro: Record<string, unknown> = {}
        filtro.select = (texto: string) => { columnas = texto; return filtro }
        for (const metodo of ['eq', 'is', 'order']) filtro[metodo] = () => filtro
        filtro.then = (listo: (r: unknown) => unknown) => listo(
          !columnas.includes('marca') ? { data: [fila], error: null }
            : conColumna ? { data: [{ ...fila, marca: 'nequi' }], error: null }
              : { data: null, error: { code: '42703' } })
        return filtro
      },
    }) as unknown as SupabaseClient

    const puerto = crearMediosDePagoSupabase(cliente(true))
    expect((await puerto.listar(HOGAR_ID))[0]?.marca).toBe('nequi')
    const vieja = await crearMediosDePagoSupabase(cliente(false)).listar(HOGAR_ID)
    expect(vieja).toHaveLength(1)
    expect(vieja[0]?.marca).toBeUndefined()
    await expect(puerto.elegirMarca!(MEDIO_ID, 'nequi')).resolves.toEqual({ id: MEDIO_ID, marca: 'nequi' })
    expect(rpc).toHaveBeenCalledWith('elegir_marca_medio', { p_medio_id: MEDIO_ID, p_marca: 'nequi' })
  })

  it('mapea duplicado 23505 y permiso 42501 a ErrorMedioDePago', async () => {
    const cliente = {
      rpc: vi
        .fn()
        .mockResolvedValueOnce({ data: null, error: { code: '23505' } })
        .mockResolvedValueOnce({ data: null, error: { code: '42501' } }),
    } as unknown as SupabaseClient

    const puerto = crearMediosDePagoSupabase(cliente)
    await expect(
      puerto.crear({ nombre: 'Nequi', tipo: 'cuenta', ownerTipo: 'miembro' }),
    ).rejects.toThrow(ErrorMedioDePago)
    await expect(puerto.cambiarActivo(MEDIO_ID, false)).rejects.toThrow(ErrorMedioDePago)
  })

  it('permite crear un medio para otro miembro y editar nombre y dueño', async () => {
    const SOFIA_ID = '01950000-0000-7000-8000-0000000000aa'
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          id: MEDIO_ID,
          nombre: 'Efectivo Sofía',
          tipo: 'efectivo',
          owner_tipo: 'miembro',
          owner_miembro_id: SOFIA_ID,
          activo: true,
          orden: 2,
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: MEDIO_ID,
          nombre: 'Nequi Sofía',
          tipo: 'efectivo',
          owner_tipo: 'miembro',
          owner_miembro_id: SOFIA_ID,
          activo: true,
          orden: 2,
        },
        error: null,
      })

    const puerto = crearMediosDePagoSupabase({ rpc } as unknown as SupabaseClient)
    const creado = await puerto.crear({
      nombre: 'Efectivo Sofía',
      tipo: 'efectivo',
      ownerTipo: 'miembro',
      ownerMiembroId: SOFIA_ID,
    })

    expect(rpc).toHaveBeenCalledWith('crear_medio_de_pago', {
      p_nombre: 'Efectivo Sofía',
      p_tipo: 'efectivo',
      p_owner_tipo: 'miembro',
      p_owner_miembro_id: SOFIA_ID,
    })
    expect(creado.ownerMiembroId).toBe(SOFIA_ID)

    const editado = await puerto.editar!({
      medioId: MEDIO_ID,
      nombre: '  Nequi Sofía  ',
      ownerTipo: 'miembro',
      ownerMiembroId: SOFIA_ID,
    })
    expect(rpc).toHaveBeenCalledWith('editar_medio_de_pago', {
      p_medio_id: MEDIO_ID,
      p_nombre: 'Nequi Sofía',
      p_owner_tipo: 'miembro',
      p_owner_miembro_id: SOFIA_ID,
    })
    expect(editado.nombre).toBe('Nequi Sofía')
  })
})
