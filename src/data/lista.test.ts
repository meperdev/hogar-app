import 'fake-indexeddb/auto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  combinarPendientesLista,
  crearPuertoLista,
  crearRemotoLista,
  type RemotoLista,
} from './lista'
import { crearControladorLista, type DatosLista } from '../app/controladorLista'
import type { MascotasPort } from '../app/controladorMascotas'
import { derivarEstadoLista, type ItemLista } from '../domain/lista'
import {
  construirLoteCompraLista,
  construirLoteItemListaAlta,
  construirLoteItemListaEliminar,
  construirLoteItemListaSeccion,
} from '../domain/loteLista'
import { crearBaseActor, type AlcanceActor, type BaseActorDexie, type EntradaOutboxLista } from './db'

const bases: BaseActorDexie[] = []

afterEach(async () => {
  for (const base of bases.splice(0)) {
    base.close()
    await base.delete()
  }
})

function nuevoAlcance(): AlcanceActor {
  return { hogarId: crypto.randomUUID(), miembroId: crypto.randomUUID() }
}

async function abrirBase(alcance: AlcanceActor): Promise<BaseActorDexie> {
  const base = crearBaseActor(alcance)
  await base.open()
  bases.push(base)
  return base
}

function generadorIds() {
  let n = 0
  return () => `01950000-0000-7000-8000-${String(++n).padStart(12, '0')}`
}

function datosVacios(): DatosLista {
  return {
    items: [],
    vinculos: [],
    comprasVigentesIds: [],
    insumos: [],
    observaciones: [],
  }
}

describe('crearRemotoLista', () => {
  it('lee filas vivas, resuelve el ámbito de las observaciones y llama sync_push_lista con el sobre exacto', async () => {
    const idHogar = '01950000-0000-7000-8000-000000000001'
    const idItem = '01950000-0000-7000-8000-000000000601'
    const idCompraHogar = '01950000-0000-7000-8000-000000000801'
    const idCompraPersonal = '01950000-0000-7000-8000-000000000802'
    const idInsumo = '01950000-0000-7000-8000-000000000901'
    const idCategoria = '01950000-0000-7000-8000-000000000201'

    const tablas: Record<string, unknown[]> = {
      item_lista: [
        {
          id: idItem,
          hogar_id: idHogar,
          nombre: 'Leche',
          cantidad: '2 L',
          item_despensa_id: null,
          seccion: 'lacteos',
          eliminado_en: null,
          seq: 7,
        },
      ],
      compra_item_lista: [
        {
          id: '01950000-0000-7000-8000-000000000701',
          hogar_id: idHogar,
          compra_id: idCompraHogar,
          item_lista_id: idItem,
          precio_referencia: 15_000,
          eliminado_en: null,
        },
      ],
      compra: [
        { id: idCompraHogar, ambito: 'hogar' },
        { id: idCompraPersonal, ambito: 'personal' },
      ],
      item_despensa: [
        {
          id: idInsumo,
          mascota_id: null,
          nombre: 'Concentrado',
          tipo: 'comida',
          categoria_id: idCategoria,
          frecuencia_dias: 30,
          umbral_alerta_pct: 20,
          monto_habitual: 90_000,
          activo: true,
        },
      ],
      nivel_despensa: [
        {
          id: '01950000-0000-7000-8000-000000000a01',
          item_despensa_id: idInsumo,
          compra_id: null,
          fecha: '2026-11-20',
          nivel_pct: 30,
          origen: 'ajuste',
        },
        {
          id: '01950000-0000-7000-8000-000000000a02',
          item_despensa_id: idInsumo,
          compra_id: idCompraPersonal,
          fecha: '2026-11-21',
          nivel_pct: 100,
          origen: 'compra',
        },
      ],
    }

    const filtros: string[] = []
    const cliente = {
      from: vi.fn((tabla: string) => {
        const consulta = {
          select: () => consulta,
          eq: (col: string, valor: unknown) => {
            filtros.push(`${tabla}.${col}=${String(valor)}`)
            return consulta
          },
          is: (col: string, valor: unknown) => {
            filtros.push(`${tabla}.${col} is ${String(valor)}`)
            return Promise.resolve({ data: tablas[tabla] ?? [], error: null })
          },
        }
        return consulta
      }),
      rpc: vi.fn(async () => ({ data: { estado: 'aplicado', filas: [] }, error: null })),
    } as unknown as SupabaseClient

    const remoto = crearRemotoLista(cliente)
    const leido = await remoto.leer(idHogar)

    expect(leido.items).toEqual([
      {
        id: idItem,
        hogarId: idHogar,
        nombre: 'Leche',
        cantidad: '2 L',
        itemDespensaId: null,
        seccion: 'lacteos',
        eliminadoEn: null,
        seq: 7,
      },
    ])
    expect(leido.vinculos[0]?.precioReferencia).toBe(15_000)
    expect(leido.comprasVigentesIds).toEqual([idCompraHogar, idCompraPersonal])
    expect(leido.observaciones.map((observacion) => observacion.ambito)).toEqual([
      'hogar',
      'personal',
    ])
    expect(filtros).toContain('item_lista.hogar_id=' + idHogar)
    expect(filtros).toContain('compra_item_lista.eliminado_en is null')

    const lote = construirLoteItemListaAlta(
      { hogarId: idHogar, items: [{ nombre: 'Pan' }] },
      generadorIds(),
    )
    await remoto.enviarLote(lote)
    expect(cliente.rpc).toHaveBeenCalledWith('sync_push_lista', { p_lote: lote })
  })

  it('traduce el rechazo de conflicto del servidor sin versión adjunta', async () => {
    const cliente = {
      rpc: vi.fn(async () => ({
        data: {
          estado: 'rechazado',
          motivo: 'conflicto',
          detalle: 'el ítem de la lista cambió en el servidor',
        },
        error: null,
      })),
    } as unknown as SupabaseClient

    const lote = construirLoteItemListaEliminar(
      { hogarId: '01950000-0000-7000-8000-000000000001', items: [{ id: 'a', seq: 3 }] },
      generadorIds(),
    )
    await expect(crearRemotoLista(cliente).enviarLote(lote)).resolves.toEqual({
      estado: 'rechazado',
      motivo: 'conflicto',
      detalle: 'el ítem de la lista cambió en el servidor',
    })
  })
})

describe('crearPuertoLista', () => {
  it('guarda la copia local y la devuelve cuando no hay red', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const datos = datosVacios()
    datos.items = [{
      id: '01950000-0000-7000-8000-000000000601',
      hogarId: alcance.hogarId,
      nombre: 'Leche',
      cantidad: null,
      itemDespensaId: null,
      seccion: null,
      eliminadoEn: null,
      seq: 3,
    }]
    const remoto: RemotoLista = {
      leer: vi.fn(async () => {
        throw new Error('sin red')
      }),
      enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
    }
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto,
      hogarId: alcance.hogarId,
      ahora: () => new Date('2026-11-22T12:00:00.000Z'),
    })

    await expect(puerto.leer()).rejects.toThrow('sin red')
    await puerto.guardarInstantanea(datos)
    await expect(puerto.leerInstantanea()).resolves.toEqual(datos)
  })

  it('encolar guarda el lote en el outbox sin llamar al servidor y la copia local lo muestra', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto: RemotoLista = {
      leer: vi.fn(async () => datosVacios()),
      enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
    }
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto,
      hogarId: alcance.hogarId,
      ahora: () => new Date('2026-11-22T12:00:00.000Z'),
    })
    await puerto.guardarInstantanea(datosVacios())

    const lote = construirLoteItemListaAlta(
      { hogarId: alcance.hogarId, items: [{ nombre: 'Café' }] },
      generadorIds(),
    )
    await puerto.encolarLote(lote)

    expect(remoto.enviarLote).not.toHaveBeenCalled()
    expect(await base.outboxLista.get(lote.lote_id)).toMatchObject({ estado: 'pendiente' })
    const local = await puerto.leerInstantanea()
    expect(local?.items.map((item) => item.nombre)).toEqual(['Café'])

    await puerto.enviarPendientes('2026-11-22T12:00:00.001Z')
    expect(remoto.enviarLote).toHaveBeenCalledWith(lote)
    expect(await base.outboxLista.get(lote.lote_id)).toBeUndefined()
  })

  it('explica el rechazo por un lote_id usado en otra operación', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto: RemotoLista = {
      leer: vi.fn(async () => datosVacios()),
      enviarLote: vi.fn(async () => ({
        estado: 'rechazado' as const,
        motivo: 'duplicado' as const,
        detalle: 'lote_id usado por otra operación',
      })),
    }
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto,
      hogarId: alcance.hogarId,
      ahora: () => new Date('2026-11-22T12:00:00.000Z'),
    })

    const lote = construirLoteItemListaAlta(
      { hogarId: alcance.hogarId, items: [{ nombre: 'Pan' }] },
      generadorIds(),
    )
    await puerto.enviarLote(lote)

    const estado = await puerto.estadoSincronizacion()
    expect(estado.rechazados).toEqual([
      expect.objectContaining({
        loteId: lote.lote_id,
        motivo: 'Ese envío ya se usó en otra operación. Intenta de nuevo.',
      }),
    ])
  })

  it('muestra al instante un alta pendiente del outbox y la cancela si se elimina', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto: RemotoLista = {
      leer: vi.fn(async () => datosVacios()),
      enviarLote: vi.fn(async () => {
        throw new Error('sin red')
      }),
    }
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto,
      hogarId: alcance.hogarId,
      ahora: () => new Date('2026-11-22T12:00:00.000Z'),
    })

    const lote = construirLoteItemListaAlta(
      { hogarId: alcance.hogarId, items: [{ nombre: 'Leche', cantidad: '2 L' }] },
      generadorIds(),
    )
    await expect(puerto.enviarLote(lote)).resolves.toEqual({ estado: 'pendiente' })

    const itemId = lote.filas.item_lista[0]?.id ?? ''
    const leido = await puerto.leer()
    expect(leido.items).toEqual([
      {
        id: itemId,
        hogarId: alcance.hogarId,
        nombre: 'Leche',
        cantidad: '2 L',
        itemDespensaId: null,
        seccion: null,
        eliminadoEn: null,
        seq: 0,
      },
    ])

    await expect(puerto.descartarAltaPendiente(itemId)).resolves.toBe(true)
    await expect(puerto.leer()).resolves.toEqual(datosVacios())
  })

  it('oculta un ítem con tombstone pendiente en el outbox', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const item: ItemLista = {
      id: '01950000-0000-7000-8000-000000000601',
      hogarId: alcance.hogarId,
      nombre: 'Pan',
      cantidad: null,
      itemDespensaId: null,
      seccion: null,
      eliminadoEn: null,
    }
    const remoto: RemotoLista = {
      leer: vi.fn(async () => ({ ...datosVacios(), items: [{ ...item, seq: 5 }] })),
      enviarLote: vi.fn(async () => {
        throw new Error('sin red')
      }),
    }
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto,
      hogarId: alcance.hogarId,
    })

    const lote = construirLoteItemListaEliminar(
      { hogarId: alcance.hogarId, items: [{ id: item.id, seq: 5 }] },
      generadorIds(),
    )
    await expect(puerto.enviarLote(lote)).resolves.toEqual({ estado: 'pendiente' })

    await expect(puerto.leer()).resolves.toEqual(datosVacios())
  })

  it('un lote de compra pendiente con vínculos marca sus ítems como comprados', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const item: ItemLista = {
      id: '01950000-0000-7000-8000-000000000601',
      hogarId: alcance.hogarId,
      nombre: 'Detergente',
      cantidad: null,
      itemDespensaId: null,
      seccion: null,
      eliminadoEn: null,
    }
    const datos: DatosLista = {
      ...datosVacios(),
      items: [{ ...item, seq: 2 }],
    }
    const remoto: RemotoLista = {
      leer: vi.fn(async () => datos),
      enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
    }
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto,
      hogarId: alcance.hogarId,
    })

    const lote = construirLoteCompraLista(
      {
        hogarId: alcance.hogarId,
        actorId: alcance.miembroId,
        fecha: '2026-11-22',
        descripcion: 'Mercado',
        monto: 50_000,
        categoriaId: '01950000-0000-7000-8000-000000000201',
        ambito: 'hogar',
        pago: { tipo: 'medio', medioDePagoId: '01950000-0000-7000-8000-000000000011' },
        factura: null,
        alias: null,
      },
      [{ itemListaId: item.id, precioReferencia: 18_500 }],
      generadorIds(),
    )
    await base.outbox.put({
      loteId: lote.lote_id,
      creadoEn: '2026-11-22T12:00:00.000Z',
      lote,
      estado: 'pendiente',
      motivo: null,
    })

    const leido = await puerto.leer()
    expect(leido.vinculos).toHaveLength(1)
    expect(leido.vinculos[0]?.precioReferencia).toBe(18_500)
    expect(derivarEstadoLista(leido)[0]?.estado).toBe('comprado')
  })

  it('persiste el carrito en preferencias y lo deja vacío al limpiarlo', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto: RemotoLista = {
      leer: vi.fn(async () => datosVacios()),
      enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
    }
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto,
      hogarId: alcance.hogarId,
    })

    await puerto.guardarCarrito([{ itemListaId: 'item-1', precioReferencia: 9_900 }])
    base.close()

    // Otra apertura del mismo actor (reinicio de la app) conserva el carrito.
    const reabierta = await abrirBase(alcance)
    bases.push(reabierta)
    const otro = crearPuertoLista({
      base: async () => reabierta,
      remoto,
      hogarId: alcance.hogarId,
    })
    await expect(otro.leerCarrito()).resolves.toEqual([
      { itemListaId: 'item-1', precioReferencia: 9_900 },
    ])

    await otro.guardarCarrito([])
    await expect(otro.leerCarrito()).resolves.toEqual([])
  })
})

describe('secciones de la lista', () => {
  it('fusiona la sección de un alta pendiente y de un movimiento pendiente', () => {
    const alcance = nuevoAlcance()
    const alta = construirLoteItemListaAlta(
      { hogarId: alcance.hogarId, items: [{ nombre: 'Leche', seccion: 'lacteos' }] },
      generadorIds(),
    )
    const itemNuevoId = alta.filas.item_lista[0]?.id ?? ''
    const movimiento = construirLoteItemListaSeccion(
      {
        hogarId: alcance.hogarId,
        items: [{ id: 'item-1', seq: 5, seccion: 'bebidas' }],
      },
      generadorIds(),
    )
    const datos: DatosLista = {
      ...datosVacios(),
      items: [{
        id: 'item-1',
        hogarId: alcance.hogarId,
        nombre: 'Agua',
        cantidad: null,
        itemDespensaId: null,
        seccion: 'otros',
        eliminadoEn: null,
        seq: 5,
      }],
    }
    const pendientes: EntradaOutboxLista[] = [
      {
        loteId: alta.lote_id,
        creadoEn: '2026-11-22T12:00:00.000Z',
        lote: alta,
        estado: 'pendiente',
        motivo: null,
      },
      {
        loteId: movimiento.lote_id,
        creadoEn: '2026-11-22T12:00:01.000Z',
        lote: movimiento,
        estado: 'pendiente',
        motivo: null,
      },
    ]

    const fusionado = combinarPendientesLista(datos, pendientes, [], alcance.hogarId)

    expect(fusionado.items.find((item) => item.id === itemNuevoId)?.seccion).toBe('lacteos')
    expect(fusionado.items.find((item) => item.id === 'item-1')?.seccion).toBe('bebidas')
  })

  it('reescribe la sección de un alta todavía pendiente en el outbox', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto: {
        leer: vi.fn(async () => datosVacios()),
        enviarLote: vi.fn(async () => {
          throw new Error('sin red')
        }),
      },
      hogarId: alcance.hogarId,
    })
    await puerto.guardarInstantanea(datosVacios())

    const lote = construirLoteItemListaAlta(
      { hogarId: alcance.hogarId, items: [{ nombre: 'Leche', seccion: 'lacteos' }] },
      generadorIds(),
    )
    // Encolada y nunca intentada: se puede reescribir sin riesgo de recibo.
    await puerto.encolarLote(lote)
    const itemId = lote.filas.item_lista[0]?.id ?? ''

    await expect(puerto.moverAltaPendiente(itemId, 'bebidas')).resolves.toBe(true)
    const local = await puerto.leerInstantanea()
    expect(local?.items.find((item) => item.id === itemId)?.seccion).toBe('bebidas')
  })

  it('un movimiento rechazado no oculta el ítem de la copia local', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const puerto = crearPuertoLista({
      base: async () => base,
      remoto: {
        leer: vi.fn(async () => datosVacios()),
        enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
      },
      hogarId: alcance.hogarId,
    })
    await puerto.guardarInstantanea({
      ...datosVacios(),
      items: [{
        id: 'item-1',
        hogarId: alcance.hogarId,
        nombre: 'Leche',
        cantidad: null,
        itemDespensaId: null,
        seccion: 'lacteos',
        eliminadoEn: null,
        seq: 5,
      }],
    })
    const movimiento = construirLoteItemListaSeccion(
      { hogarId: alcance.hogarId, items: [{ id: 'item-1', seq: 5, seccion: 'bebidas' }] },
      generadorIds(),
    )
    await base.outboxLista.put({
      loteId: movimiento.lote_id,
      creadoEn: '2026-11-22T12:00:00.000Z',
      lote: movimiento,
      estado: 'rechazado',
      motivo: 'El ítem cambió en otro dispositivo',
    })

    const local = await puerto.leerInstantanea()
    expect(local?.items.map((item) => item.id)).toEqual(['item-1'])
    expect(local?.items[0]?.seccion).toBe('lacteos')
  })
})

it('S1/S5/S7: un alta sin red se ve en la misma sesión y tras reiniciar', async () => {
  const alcance = nuevoAlcance()
  const base = await abrirBase(alcance)
  let online = true
  const port = crearPuertoLista({ base: async () => base, hogarId: alcance.hogarId,
    remoto: {
      leer: async () => { if (!online) throw Error('offline'); return datosVacios() },
      enviarLote: async () => { throw Error('offline') },
    },
  })
  const crear = () => crearControladorLista({ port, alcance, ahora: () => new Date(),
    nuevoId: generadorIds(), mascotas: {} as MascotasPort })
  const lista = crear()
  await lista.cargar()
  online = false
  await lista.agregarItem({ nombre: 'Leche', cantidad: '2 L' })
  // Agregar no toca la red: la falta de conexión la detecta la revalidación.
  expect((await lista.vistaLocal())?.pendientes.map(x => x.item.nombre)).toEqual(['Leche'])
  expect((await crear().cargar()).pendientes.map(x => x.item.nombre)).toEqual(['Leche'])
  const enLaSesion = await lista.cargar()
  expect(enLaSesion.sinConexion).toBe(true)
  expect(enLaSesion.pendientes.map(x => x.item.nombre)).toEqual(['Leche'])
})

function diferido<T = void>() {
  let resolver!: (valor: T) => void
  const promesa = new Promise<T>((r) => {
    resolver = r
  })
  return { promesa, resolver }
}

describe('lista local primero: carreras con el servidor', () => {
  it.each([
    ['eliminar mientras el alta se está enviando', 'borrar-durante-envio'],
    ['un alta rechazada no queda visible si la lectura siguiente falla', 'rechazo-y-lectura-fallida'],
  ] as const)('%s', async (_nombre, escenario) => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    let modo: 'sin-red' | 'en-linea' | 'lectura-rota' = 'sin-red'
    const empezo = diferido()
    const respuesta = diferido()
    const remoto = datosVacios()
    const port = crearPuertoLista({
      base: async () => base,
      hogarId: alcance.hogarId,
      remoto: {
        async leer() {
          if (modo === 'lectura-rota') throw Error('GET falló')
          return { ...remoto, items: [...remoto.items] }
        },
        async enviarLote(lote) {
          if (modo === 'sin-red') throw Error('sin red')
          if (escenario === 'rechazo-y-lectura-fallida') {
            modo = 'lectura-rota'
            return { estado: 'rechazado' as const, motivo: 'no_autorizado' as const }
          }
          if (lote.tipo === 'item_lista_alta') {
            empezo.resolver()
            await respuesta.promesa
            const fila = lote.filas.item_lista[0]!
            remoto.items = [{
              id: fila.id, hogarId: alcance.hogarId, nombre: fila.nombre, cantidad: fila.cantidad,
              itemDespensaId: fila.item_despensa_id, seccion: fila.seccion,
              eliminadoEn: null, seq: 1,
            }]
          } else remoto.items = []
          return { estado: 'aplicado' as const }
        },
      },
    })
    const lista = crearControladorLista({ port, alcance, ahora: () => new Date(),
      nuevoId: generadorIds(), mascotas: {} as MascotasPort })
    await lista.cargar()
    const { itemListaId } = await lista.agregarItem({ nombre: 'Leche' })
    modo = 'en-linea'
    if (escenario === 'borrar-durante-envio') {
      const carga = lista.cargar()
      await empezo.promesa
      // El borrado intenta cancelar el alta mientras su RPC sigue en vuelo.
      const intento = diferido()
      const descartar = port.descartarAltaPendiente.bind(port)
      port.descartarAltaPendiente = (id) => {
        const resultado = descartar(id)
        intento.resolver()
        return resultado
      }
      const borrar = lista.eliminarItem(itemListaId)
      await intento.promesa
      respuesta.resolver()
      await carga
      expect(await borrar).toMatchObject({ estado: 'eliminado' })
    }
    const vista = await lista.cargar()
    expect(vista.sincronizacion.pendientes).toBe(0)
    expect(vista.pendientes.map((x) => x.item.nombre)).toEqual([])
  })
})

// S5: real Dexie; only network timing and responses are controlled.
function prepararCarrerasSeccion() {
  return (async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const datos = datosVacios()
    const item: DatosLista['items'][number] = {
      id: generadorIds()(), hogarId: alcance.hogarId, nombre: 'Leche',
      cantidad: null, itemDespensaId: null, eliminadoEn: null, seccion: 'lacteos', seq: 1,
    }
    const remoto: RemotoLista = {
      leer: async () => structuredClone(datos),
      async enviarLote(lote) {
        if (lote.tipo === 'item_lista_alta') {
          datos.items = [{ ...item, id: lote.filas.item_lista[0]!.id }]
        } else if (lote.tipo === 'item_lista_seccion') {
          const fila = lote.filas.item_lista[0]!
          if (fila.base_seq !== datos.items[0]?.seq) {
            return { estado: 'rechazado', motivo: 'conflicto' }
          }
          datos.items = [{ ...datos.items[0], seccion: fila.seccion, seq: fila.base_seq + 1 }]
        }
        return { estado: 'aplicado' }
      },
    }
    const ahora = () => new Date('2026-11-29T12:00:00Z')
    const port = crearPuertoLista({ base: async () => base, hogarId: alcance.hogarId, remoto, ahora })
    const lista = crearControladorLista({ port, alcance, ahora, nuevoId: generadorIds(), mascotas: {} as MascotasPort })
    return { base, datos, item, lista, port, remoto }
  })()
}

it('S5 verifier: two offline moves do not conflict with each other', async () => {
  const { datos, item, lista } = await prepararCarrerasSeccion()
  datos.items = [item]
  await lista.cargar()
  await lista.moverSeccion(item.id, 'despensa')
  await lista.moverSeccion(item.id, 'bebidas')
  expect((await lista.vistaLocal())?.pendientes[0]?.item.seccion).toBe('bebidas')
  const vista = await lista.cargar()
  expect({ seccion: vista.pendientes[0]?.item.seccion, rechazos: vista.sincronizacion.rechazados.length })
    .toEqual({ seccion: 'bebidas', rechazos: 0 })
})

it('S5 verifier: send in flight does not block the local move', async () => {
  const { lista, port, remoto } = await prepararCarrerasSeccion()
  await lista.cargar()
  const { itemListaId } = await lista.agregarItem({ nombre: 'Leche' })
  const envio = diferido()
  const empezo = diferido()
  const enviar = remoto.enviarLote
  remoto.enviarLote = async (lote) => { empezo.resolver(); await envio.promesa; return enviar(lote) }
  const drenaje = port.enviarPendientes('2026-11-30')
  await empezo.promesa
  const mover = lista.moverSeccion(itemListaId, 'bebidas')
  let sinEsperar
  try {
    sinEsperar = await Promise.race([mover.then(() => true), new Promise<boolean>(r => setTimeout(() => r(false), 150))])
  } finally {
    envio.resolver()
    await drenaje
  }
  expect(await mover).toMatchObject({ estado: 'movido' })
  expect((await lista.cargar()).pendientes[0]?.item.seccion).toBe('bebidas')
  expect(sinEsperar).toBe(true)
})

it.each(['drenado', 'cancelado'])('S5 verifier: rewrite cannot report success for an alta concurrently %s', async (escenario) => {
  const { base, lista, port } = await prepararCarrerasSeccion()
  await lista.cargar()
  const { itemListaId } = await lista.agregarItem({ nombre: 'Leche' })
  const empezo = diferido()
  const continuar = diferido()
  const update = base.outboxLista.update.bind(base.outboxLista)
  base.outboxLista.update = (async (...args: Parameters<typeof update>) => {
    empezo.resolver()
    await continuar.promesa
    return update(...args)
  }) as typeof base.outboxLista.update
  const reescribir = port.moverAltaPendiente(itemListaId, 'bebidas')
  await empezo.promesa
  try {
    if (escenario === 'drenado') await port.enviarPendientes('2026-11-30')
    else expect(await port.descartarAltaPendiente(itemListaId)).toBe(true)
  } finally { continuar.resolver() }
  expect(await reescribir).toBe(false)
})

it('S5 verifier: a stale in-flight read does not undo a queued move', async () => {
  const { datos, item, lista, remoto } = await prepararCarrerasSeccion()
  datos.items = [item]
  await lista.cargar()
  const continuar = diferido()
  const empezo = diferido()
  remoto.leer = async () => { const copia = structuredClone(datos); empezo.resolver(); await continuar.promesa; return copia }
  const carga = lista.cargar()
  await empezo.promesa
  await lista.moverSeccion(item.id, 'bebidas')
  continuar.resolver()
  expect((await carga).pendientes[0]?.item.seccion).toBe('bebidas')
})

it('S5 verifier: rejected move leaves the item visible and restores server section on revalidation', async () => {
  const { datos, item, lista, remoto } = await prepararCarrerasSeccion()
  datos.items = [item]
  await lista.cargar()
  await lista.moverSeccion(item.id, 'bebidas')
  datos.items = [{ ...item, seq: 2 }]
  const leer = remoto.leer
  remoto.leer = async () => { throw Error('GET failed') }
  const offline = await lista.cargar()
  expect(offline.pendientes.map(x => x.item.id)).toEqual([item.id])
  expect(offline.sincronizacion.rechazados).toHaveLength(1)
  remoto.leer = leer
  expect((await lista.cargar()).pendientes[0]?.item.seccion).toBe('lacteos')
})

it('S5 verifier: move after the alta left its outbox but before caching the seq', async () => {
  const { lista, port } = await prepararCarrerasSeccion()
  await lista.cargar()
  const { itemListaId } = await lista.agregarItem({ nombre: 'Leche' })
  await port.enviarPendientes('2026-11-30')
  expect((await lista.vistaLocal())?.pendientes[0]?.seq).toBeNull()
  expect(await lista.moverSeccion(itemListaId, 'bebidas')).toMatchObject({ estado: 'movido' })
  expect((await lista.cargar()).pendientes[0]?.item.seccion).toBe('bebidas')
})

it('S5 verifier: lost alta response cannot lose a subsequent move on receipt replay', async () => {
  const { lista, port, remoto } = await prepararCarrerasSeccion()
  const enviar = remoto.enviarLote
  const recibos = new Set<string>()
  remoto.enviarLote = async (lote) => {
    if (recibos.has(lote.lote_id)) return { estado: 'aplicado' }
    const resultado = await enviar(lote)
    if (lote.tipo === 'item_lista_alta') {
      recibos.add(lote.lote_id)
      throw Error('response lost after commit')
    }
    return resultado
  }
  await lista.cargar()
  const { itemListaId } = await lista.agregarItem({ nombre: 'Leche' })
  await port.enviarPendientes('2026-11-30')
  expect(await lista.moverSeccion(itemListaId, 'bebidas')).toMatchObject({ estado: 'movido' })
  expect((await lista.cargar()).pendientes[0]?.item.seccion).toBe('bebidas')
})

