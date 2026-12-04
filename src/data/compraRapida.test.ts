import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DatosLista } from '../app/controladorLista'
import type { RegistroLocal } from '../app/controladorCompraRapida'
import { construirLoteCompra, type LoteCompra } from '../domain/loteCompra'
import {
  construirLoteCompraLista,
  construirLoteItemListaEliminar,
  type LoteItemListaAlta,
} from '../domain/loteLista'
import {
  armarCatalogo,
  crearPuertoCompraRapida,
  type FilasCatalogo,
  type OrdenListaCompra,
  type RemotoCompraRapida,
  type ResultadoPush,
} from './compraRapida'
import { crearBaseActor, type AlcanceActor, type BaseActorDexie, type LoteCompraEnOutbox } from './db'
import { crearOrdenListaCompra, crearPuertoLista, type RemotoLista } from './lista'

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

function filasVacias(): FilasCatalogo {
  return {
    categorias: [],
    medios: [],
    pasivos: [],
    tarjetas: [],
    desembolsos: [],
    comprasVinculadas: [],
  }
}

function crearLote(monto = 85_000): LoteCompra {
  return construirLoteCompra(
    {
      hogarId: crypto.randomUUID(),
      actorId: crypto.randomUUID(),
      fecha: '2026-11-20',
      descripcion: 'Mercado',
      monto,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      pago: { tipo: 'medio', medioDePagoId: 'efectivo' },
      factura: null,
      alias: null,
    },
    () => crypto.randomUUID(),
  )
}

function registroDe(lote: LoteCompra, creadoEn: string): RegistroLocal {
  const compra = lote.filas.compra[0]
  if (!compra) throw new Error('el lote de prueba necesita una compra')
  return {
    loteId: lote.lote_id,
    compraId: compra.id,
    cufe: compra.cufe,
    fecha: compra.fecha,
    montoTotal: compra.monto_total,
    descripcion: compra.descripcion,
    categoriaId: compra.categoria_id,
    medioId: 'efectivo',
    creadoEn,
  }
}

function remotoFalso(cambios: Partial<RemotoCompraRapida> = {}): RemotoCompraRapida {
  return {
    leerCatalogo: vi.fn(async () => filasVacias()),
    buscarAlias: vi.fn(async () => null),
    buscarPorCufe: vi.fn(async () => null),
    syncPush: vi.fn(async (): Promise<ResultadoPush> => ({ estado: 'aplicado', filas: [] })),
    ...cambios,
  }
}

function rechazo(
  motivo: 'duplicado' | 'invalido' | 'no_autorizado' | 'actualizar_app',
  detalle?: string,
): ResultadoPush {
  return detalle === undefined
    ? { estado: 'rechazado', motivo }
    : { estado: 'rechazado', motivo, detalle }
}

function puertoPara(
  base: BaseActorDexie,
  remoto: RemotoCompraRapida,
  alcance: AlcanceActor,
) {
  return crearPuertoCompraRapida({
    base: async () => base,
    remoto,
    alcance,
    ahora: () => new Date('2026-11-24T12:00:00.000Z'),
  })
}

describe('armarCatalogo', () => {
  it('solo ofrece categorías activas, ordenadas por orden', () => {
    const catalogo = armarCatalogo({
      ...filasVacias(),
      categorias: [
        { id: 'otros', nombre: 'Otros', icono: null, orden: 9, activa: true },
        { id: 'mercado', nombre: 'Mercado', icono: 'carrito', orden: 1, activa: true },
        { id: 'archivada', nombre: 'Archivada', icono: null, orden: 2, activa: false },
      ],
    })

    expect(catalogo.categorias).toEqual([
      { id: 'mercado', nombre: 'Mercado', icono: 'carrito', orden: 1 },
      { id: 'otros', nombre: 'Otros', icono: null, orden: 9 },
    ])
  })

  it('lleva la marca elegida al catálogo que se guarda sin conexión', () => {
    const catalogo = armarCatalogo({
      ...filasVacias(),
      medios: [{ id: 'ahorros', nombre: 'Ahorros', tipo: 'cuenta', activo: true, marca: 'nequi' }],
      comercios: [
        { id: 'tienda', nombre: 'La tienda', categoria_sugerida_id: null, activo: true, marca: 'd1' },
        { id: 'otra', nombre: 'Otra', categoria_sugerida_id: null, activo: true, marca: null },
      ],
    })
    expect(catalogo.medios[0]).toMatchObject({ id: 'ahorros', marca: 'nequi' })
    expect(catalogo.comercios?.map((comercio) => comercio.marca)).toEqual(['d1', undefined])
  })

  it('nombra la tarjeta con los últimos 4 y deja la tasa en null sin tasa', () => {
    const catalogo = armarCatalogo({
      ...filasVacias(),
      medios: [
        { id: 'efectivo', nombre: 'Efectivo', tipo: 'efectivo', activo: true },
        { id: 'cerrada', nombre: 'Cuenta vieja', tipo: 'cuenta', activo: false },
      ],
      pasivos: [
        { id: 'visa', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', tasa_tipo: 'EA', tasa_ppm: 283_200, activo: true },
        { id: 'mc', tipo: 'tarjeta', nombre: 'Mastercard', ambito: 'personal', tasa_tipo: null, tasa_ppm: null, activo: true },
        { id: 'fantasma', tipo: 'tarjeta', nombre: 'Sin tarjeta', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true },
        { id: 'vieja', tipo: 'tarjeta', nombre: 'Vieja', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: false },
      ],
      tarjetas: [
        { pasivo_id: 'visa', ultimos_4: '4521', dia_corte: 15, dia_pago: 25 },
        { pasivo_id: 'mc', ultimos_4: null, dia_corte: 5, dia_pago: 10 },
        { pasivo_id: 'vieja', ultimos_4: '0001', dia_corte: 1, dia_pago: 2 },
      ],
    })

    expect(catalogo.medios).toEqual([
      { tipo: 'medio', id: 'efectivo', nombre: 'Efectivo', ambito: null, ownerMiembroId: null },
      {
        tipo: 'tarjeta',
        id: 'mc',
        nombre: 'Mastercard',
        ambito: 'personal',
        ownerMiembroId: null,
        ultimos4: null,
        diaCorte: 5,
        diaPago: 10,
        tasa: null,
        pagoLibre: false,
        dolares: false,
      },
      {
        tipo: 'tarjeta',
        id: 'visa',
        nombre: 'Visa ••4521',
        ambito: 'hogar',
        ownerMiembroId: null,
        ultimos4: '4521',
        diaCorte: 15,
        diaPago: 25,
        tasa: { tipo: 'EA', ppm: 283_200 },
        pagoLibre: false,
        dolares: false,
      },
    ])
  })

  it('marca pagoLibre cuando la tarjeta ya está en modo mensual libre', () => {
    const catalogo = armarCatalogo({
      ...filasVacias(),
      pasivos: [
        { id: 'visa', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true },
      ],
      tarjetas: [
        { pasivo_id: 'visa', ultimos_4: '4521', dia_corte: 15, dia_pago: 25, pago_libre_desde: '2026-11-01' },
      ],
    })
    expect(catalogo.medios[0]).toMatchObject({ tipo: 'tarjeta', pagoLibre: true })
  })

  it('calcula el disponible del préstamo y omite créditos sin desembolso', () => {
    const catalogo = armarCatalogo({
      ...filasVacias(),
      pasivos: [
        { id: 'deuda', tipo: 'deuda', nombre: 'Deuda mamá', ambito: 'personal', tasa_tipo: null, tasa_ppm: null, activo: true },
        { id: 'credito', tipo: 'credito', nombre: 'Crédito cocina', ambito: 'hogar', tasa_tipo: 'EA', tasa_ppm: 240_000, activo: true },
        { id: 'sin-giro', tipo: 'credito', nombre: 'Sin desembolso', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true },
      ],
      desembolsos: [
        { pasivo_id: 'deuda', capital: 50_000, fecha_inicio: '2026-11-10' },
        { pasivo_id: 'deuda', capital: 50_000, fecha_inicio: '2026-11-05' },
        { pasivo_id: 'credito', capital: 300_000, fecha_inicio: '2026-10-01' },
      ],
      comprasVinculadas: [
        { financiada_por_pasivo_id: 'deuda', monto_total: 60_000 },
        { financiada_por_pasivo_id: 'credito', monto_total: 100_000 },
      ],
    })

    expect(catalogo.medios).toEqual([
      {
        tipo: 'prestamo',
        id: 'credito',
        nombre: 'Crédito cocina',
        ambito: 'hogar',
        ownerMiembroId: null,
        disponible: 200_000,
        fechaGiro: '2026-10-01',
      },
      {
        tipo: 'prestamo',
        id: 'deuda',
        nombre: 'Deuda mamá',
        ambito: 'personal',
        ownerMiembroId: null,
        disponible: 40_000,
        fechaGiro: '2026-11-05',
      },
    ])
  })

  it('agrupa medios, tarjetas y préstamos en ese orden, cada grupo por nombre', () => {
    const catalogo = armarCatalogo({
      ...filasVacias(),
      medios: [
        { id: 'zeta', nombre: 'Zeta', tipo: 'cuenta', activo: true },
        { id: 'alfa', nombre: 'Alfa', tipo: 'efectivo', activo: true },
      ],
      pasivos: [
        { id: 't-visa', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true },
        { id: 't-amex', tipo: 'tarjeta', nombre: 'Amex', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true },
        { id: 'p-mango', tipo: 'deuda', nombre: 'Mango', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true },
      ],
      tarjetas: [
        { pasivo_id: 't-visa', ultimos_4: '4521', dia_corte: 15, dia_pago: 25 },
        { pasivo_id: 't-amex', ultimos_4: null, dia_corte: 8, dia_pago: 18 },
      ],
      desembolsos: [{ pasivo_id: 'p-mango', capital: 10_000, fecha_inicio: '2026-11-01' }],
    })

    expect(catalogo.medios.map((medio) => `${medio.tipo}:${medio.nombre}`)).toEqual([
      'medio:Alfa',
      'medio:Zeta',
      'tarjeta:Amex',
      'tarjeta:Visa ••4521',
      'prestamo:Mango',
    ])
  })

  it('mezcla medios y obligaciones según el orden guardado, y deja al final las que no lo tienen', () => {
    const catalogo = armarCatalogo({
      ...filasVacias(),
      medios: [{ id: 'nequi', nombre: 'Nequi', tipo: 'cuenta', activo: true, orden: 1 }],
      pasivos: [
        { id: 't-amex', tipo: 'tarjeta', nombre: 'Amex', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true, orden: null },
        { id: 't-visa', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', tasa_tipo: null, tasa_ppm: null, activo: true, orden: 0 },
      ],
      tarjetas: [
        { pasivo_id: 't-visa', ultimos_4: null, dia_corte: 15, dia_pago: 25 },
        { pasivo_id: 't-amex', ultimos_4: null, dia_corte: 8, dia_pago: 18 },
      ],
    })

    expect(catalogo.medios.map((medio) => medio.id)).toEqual(['t-visa', 'nequi', 't-amex'])
    expect(catalogo.medios[0]).toMatchObject({ tipo: 'tarjeta', diaCorte: 15, pagoLibre: false, orden: 0 })
  })
})

describe('crearPuertoCompraRapida · catálogo', () => {
  it('guarda la copia local y la usa cuando el remoto falla', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const filas: FilasCatalogo = {
      ...filasVacias(),
      categorias: [{ id: 'cat-mercado', nombre: 'Mercado', icono: null, orden: 1, activa: true }],
    }
    const enLinea = remotoFalso({ leerCatalogo: vi.fn(async () => filas) })

    const catalogo = await puertoPara(base, enLinea, alcance).cargarCatalogo()

    expect(catalogo.categorias.map((categoria) => categoria.nombre)).toEqual(['Mercado'])
    expect(await base.catalogo.count()).toBe(1)

    const sinRed = remotoFalso({
      leerCatalogo: vi.fn(async () => {
        throw new Error('sin red')
      }),
    })
    await expect(puertoPara(base, sinRed, alcance).cargarCatalogo()).resolves.toEqual(catalogo)
  })

  it('sin red y sin copia local explica en español que no hay catálogo', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const sinRed = remotoFalso({
      leerCatalogo: vi.fn(async () => {
        throw new Error('sin red')
      }),
    })

    await expect(puertoPara(base, sinRed, alcance).cargarCatalogo()).rejects.toThrow(
      'Sin conexión y sin copia local del catálogo',
    )
  })
})

describe('crearPuertoCompraRapida · outbox y registros', () => {
  it('guarda el lote pendiente y su registro, y busca por CUFE sin tocar el remoto', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso({
      buscarPorCufe: vi.fn(async () => {
        throw new Error('no debía consultar el remoto')
      }),
    })
    const puerto = puertoPara(base, remoto, alcance)
    const lote = crearLote()
    const registro: RegistroLocal = {
      ...registroDe(lote, '2026-11-24T10:00:00.000Z'),
      cufe: 'a'.repeat(96),
    }

    await puerto.guardarLote(lote, registro)

    expect(await base.outbox.get(lote.lote_id)).toEqual({
      loteId: lote.lote_id,
      creadoEn: '2026-11-24T10:00:00.000Z',
      lote,
      estado: 'pendiente',
      motivo: null,
    })
    await expect(puerto.buscarPorCufe('a'.repeat(96))).resolves.toEqual({
      fecha: registro.fecha,
      montoTotal: registro.montoTotal,
      descripcion: registro.descripcion,
    })
    expect(remoto.buscarPorCufe).not.toHaveBeenCalled()
  })

  it('registrosDesde devuelve solo los registros creados desde la marca', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const puerto = puertoPara(base, remotoFalso(), alcance)
    const viejo = crearLote(10_000)
    const nuevo = crearLote(20_000)

    await puerto.guardarLote(viejo, registroDe(viejo, '2026-11-24T09:00:00.000Z'))
    await puerto.guardarLote(nuevo, registroDe(nuevo, '2026-11-24T11:00:00.000Z'))

    const desde = await puerto.registrosDesde('2026-11-24T10:00:00.000Z')

    expect(desde.map((registro) => registro.loteId)).toEqual([nuevo.lote_id])
  })

  it('descartarLote borra el pendiente y su registro una sola vez', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const puerto = puertoPara(base, remotoFalso(), alcance)
    const lote = crearLote()

    await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))

    await expect(puerto.descartarLote(lote.lote_id)).resolves.toBe(true)
    expect(await base.outbox.count()).toBe(0)
    expect(await base.registros.count()).toBe(0)
    await expect(puerto.descartarLote(lote.lote_id)).resolves.toBe(false)
  })
})

describe('crearPuertoCompraRapida · enviarPendientes', () => {
  it('envía solo los lotes anteriores a la marca, en orden de creadoEn', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const enviados: string[] = []
    const remoto = remotoFalso({
      syncPush: vi.fn(async (lote: LoteCompra): Promise<ResultadoPush> => {
        enviados.push(lote.lote_id)
        return { estado: 'aplicado', filas: [] }
      }),
    })
    const puerto = puertoPara(base, remoto, alcance)
    const primero = crearLote(10_000)
    const segundo = crearLote(20_000)
    const reciente = crearLote(30_000)

    await puerto.guardarLote(segundo, registroDe(segundo, '2026-11-24T10:05:00.000Z'))
    await puerto.guardarLote(primero, registroDe(primero, '2026-11-24T10:00:00.000Z'))
    await puerto.guardarLote(reciente, registroDe(reciente, '2026-11-24T11:00:00.000Z'))

    await puerto.enviarPendientes('2026-11-24T11:00:00.000Z')

    expect(enviados).toEqual([primero.lote_id, segundo.lote_id])
    expect((await base.outbox.get(reciente.lote_id))?.estado).toBe('pendiente')
    await expect(puerto.estadoSincronizacion()).resolves.toEqual({
      pendientes: 1,
      rechazados: [],
    })
  })

  it('un lote aplicado sale del outbox y conserva su registro', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const puerto = puertoPara(base, remotoFalso(), alcance)
    const lote = crearLote()

    await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))
    await puerto.enviarPendientes('2026-11-24T12:00:00.000Z')

    expect(await base.outbox.get(lote.lote_id)).toBeUndefined()
    expect(await base.registros.count()).toBe(1)
    await expect(puerto.descartarLote(lote.lote_id)).resolves.toBe(false)
  })

  it('un rechazo por CUFE duplicado muestra el motivo y borra el registro', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso({
      syncPush: vi.fn(async () => rechazo('duplicado', 'compra_cufe_hogar_key')),
    })
    const puerto = puertoPara(base, remoto, alcance)
    const lote = crearLote()

    await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))
    await puerto.enviarPendientes('2026-11-24T12:00:00.000Z')

    await expect(puerto.estadoSincronizacion()).resolves.toEqual({
      pendientes: 0,
      rechazados: [{ loteId: lote.lote_id, motivo: 'Esta factura ya está registrada' }],
    })
    expect((await base.outbox.get(lote.lote_id))?.estado).toBe('rechazado')
    expect(await base.registros.count()).toBe(0)
  })

  it.each([
    ['duplicado', 'otra_restriccion', 'Ya estaba registrada'],
    ['no_autorizado', undefined, 'No tienes permiso para registrar esta compra'],
    ['actualizar_app', undefined, 'Actualiza la app para sincronizar'],
    ['invalido', undefined, 'El servidor rechazó la compra'],
  ] as const)('traduce el rechazo %s en un mensaje en español', async (motivo, detalle, esperado) => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso({
      syncPush: vi.fn(async () => rechazo(motivo, detalle)),
    })
    const puerto = puertoPara(base, remoto, alcance)
    const lote = crearLote()

    await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))
    await puerto.enviarPendientes('2026-11-24T12:00:00.000Z')

    await expect(puerto.estadoSincronizacion()).resolves.toEqual({
      pendientes: 0,
      rechazados: [{ loteId: lote.lote_id, motivo: esperado }],
    })
    expect(await base.registros.count()).toBe(0)
  })

  it('un vínculo a un ítem de lista eliminado se expone con un código tipado (S8)', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso({
      syncPush: vi.fn(async () => rechazo('invalido', 'ítem de lista inexistente')),
    })
    const puerto = puertoPara(base, remoto, alcance)
    const lote = crearLote()

    await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))
    await puerto.enviarPendientes('2026-11-24T12:00:00.000Z')

    await expect(puerto.estadoSincronizacion()).resolves.toEqual({
      pendientes: 0,
      rechazados: [{
        loteId: lote.lote_id,
        motivo: 'Un ítem de la lista se eliminó en otro dispositivo. Vuelve a intentar.',
        codigo: 'item_lista_inexistente',
      }],
    })
  })

  it('si el envío falla, deja pendientes los lotes restantes y rechaza', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const llamadas: string[] = []
    const remoto = remotoFalso({
      syncPush: vi.fn(async (lote: LoteCompra): Promise<ResultadoPush> => {
        llamadas.push(lote.lote_id)
        if (llamadas.length === 2) throw new Error('sin red')
        return { estado: 'aplicado', filas: [] }
      }),
    })
    const puerto = puertoPara(base, remoto, alcance)
    const primero = crearLote(10_000)
    const segundo = crearLote(20_000)
    const tercero = crearLote(30_000)

    await puerto.guardarLote(primero, registroDe(primero, '2026-11-24T10:00:00.000Z'))
    await puerto.guardarLote(segundo, registroDe(segundo, '2026-11-24T10:01:00.000Z'))
    await puerto.guardarLote(tercero, registroDe(tercero, '2026-11-24T10:02:00.000Z'))

    await expect(puerto.enviarPendientes('2026-11-24T12:00:00.000Z')).rejects.toThrow('sin red')

    expect(llamadas).toEqual([primero.lote_id, segundo.lote_id])
    await expect(puerto.estadoSincronizacion()).resolves.toEqual({
      pendientes: 2,
      rechazados: [],
    })
    expect(await base.outbox.get(primero.lote_id)).toBeUndefined()
  })

  it('dos envíos concurrentes empujan cada lote una sola vez', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    let liberar: () => void = () => undefined
    const bloqueo = new Promise<void>((resolver) => {
      liberar = resolver
    })
    const enviados: string[] = []
    const remoto = remotoFalso({
      syncPush: vi.fn(async (lote: LoteCompra): Promise<ResultadoPush> => {
        await bloqueo
        enviados.push(lote.lote_id)
        return { estado: 'aplicado', filas: [] }
      }),
    })
    const puerto = puertoPara(base, remoto, alcance)
    const lote = crearLote()

    await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))

    const primera = puerto.enviarPendientes('2026-11-24T12:00:00.000Z')
    const segunda = puerto.enviarPendientes('2026-11-24T12:00:00.000Z')
    liberar()
    await Promise.all([primera, segunda])

    expect(enviados).toEqual([lote.lote_id])
    expect(remoto.syncPush).toHaveBeenCalledTimes(1)
  })
})

describe('crearPuertoCompraRapida · alias, CUFE remoto y preferencias', () => {
  it('mapea el alias del comercio y devuelve null sin red', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso({
      buscarAlias: vi.fn(async () => ({
        nombre: 'Tienda del barrio',
        categoria_sugerida_id: 'cat-mercado',
      })),
    })

    await expect(puertoPara(base, remoto, alcance).buscarAlias('890900608')).resolves.toEqual({
      nombreComercio: 'Tienda del barrio',
      categoriaId: 'cat-mercado',
    })

    const sinRed = remotoFalso({
      buscarAlias: vi.fn(async () => {
        throw new Error('sin red')
      }),
    })
    await expect(puertoPara(base, sinRed, alcance).buscarAlias('890900608')).resolves.toBeNull()
  })

  it('busca el CUFE en el remoto cuando no está en el dispositivo y devuelve null sin red', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso({
      buscarPorCufe: vi.fn(async () => ({
        fecha: '2026-11-10',
        monto_total: 120_000,
        descripcion: 'Supermercado',
      })),
    })

    await expect(puertoPara(base, remoto, alcance).buscarPorCufe('b'.repeat(96))).resolves.toEqual({
      fecha: '2026-11-10',
      montoTotal: 120_000,
      descripcion: 'Supermercado',
    })

    const sinRed = remotoFalso({
      buscarPorCufe: vi.fn(async () => {
        throw new Error('sin red')
      }),
    })
    await expect(puertoPara(base, sinRed, alcance).buscarPorCufe('b'.repeat(96))).resolves.toBeNull()
  })

  it('guarda y lee la preferencia local con la marca de actualización', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const puerto = puertoPara(base, remotoFalso(), alcance)

    await expect(puerto.leerPreferencia('ultimo_medio_de_pago_id:x')).resolves.toBeNull()
    await puerto.guardarPreferencia('ultimo_medio_de_pago_id:x', 'visa')

    await expect(puerto.leerPreferencia('ultimo_medio_de_pago_id:x')).resolves.toBe('visa')
    await expect(base.preferencias.get('ultimo_medio_de_pago_id:x')).resolves.toEqual({
      clave: 'ultimo_medio_de_pago_id:x',
      valor: 'visa',
      actualizadoEn: '2026-11-24T12:00:00.000Z',
    })
  })
})

// ---------------------------------------------------------------------------
// Orden entre el outbox de la lista y el de la compra (S8)
// ---------------------------------------------------------------------------

const MARCA = '2026-11-24T12:00:00.000Z'

function datosListaVacios(): DatosLista {
  return { items: [], vinculos: [], comprasVigentesIds: [], insumos: [], observaciones: [] }
}

function crearLoteListaConItem(hogarId: string, itemId: string): LoteItemListaAlta {
  return {
    lote_id: crypto.randomUUID(),
    hogar_id: hogarId,
    schema_version: 1,
    tipo: 'item_lista_alta',
    filas: {
      item_lista: [{ id: itemId, nombre: 'Leche', cantidad: null, item_despensa_id: null, seccion: null, base_seq: null }],
    },
  }
}

function crearLoteConVinculos(hogarId: string, itemListaIds: readonly string[]): LoteCompra {
  return construirLoteCompraLista(
    {
      hogarId,
      actorId: crypto.randomUUID(),
      fecha: '2026-11-22',
      descripcion: 'Mercado de la lista',
      monto: 85_000,
      categoriaId: 'cat-mercado',
      ambito: 'hogar',
      pago: { tipo: 'medio', medioDePagoId: 'efectivo' },
      factura: null,
      alias: null,
    },
    itemListaIds.map((itemListaId) => ({ itemListaId })),
    () => crypto.randomUUID(),
  )
}

function puertoConLista(
  base: BaseActorDexie,
  alcance: AlcanceActor,
  remoto: RemotoCompraRapida,
  remotoLista: RemotoLista,
) {
  const listaPort = crearPuertoLista({
    base: async () => base,
    remoto: remotoLista,
    hogarId: alcance.hogarId,
    ahora: () => new Date(MARCA),
  })
  return crearPuertoCompraRapida({
    base: async () => base,
    remoto,
    alcance,
    ahora: () => new Date(MARCA),
    lista: crearOrdenListaCompra(listaPort, async () => base),
  })
}

describe('crearPuertoCompraRapida · orden con el outbox de la lista', () => {
  it('envía el alta pendiente de la lista antes que la compra que la vincula', async () => {
    const orden: string[] = []
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const itemId = crypto.randomUUID()

    const loteLista = crearLoteListaConItem(alcance.hogarId, itemId)
    await base.outboxLista.put({
      loteId: loteLista.lote_id,
      creadoEn: '2026-11-24T10:00:00.000Z',
      lote: loteLista,
      estado: 'pendiente',
      motivo: null,
    })
    const compra = crearLoteConVinculos(alcance.hogarId, [itemId])
    await base.outbox.put({
      loteId: compra.lote_id,
      creadoEn: '2026-11-24T11:00:00.000Z',
      lote: compra,
      estado: 'pendiente',
      motivo: null,
    })

    const remotoLista: RemotoLista = {
      leer: vi.fn(async () => datosListaVacios()),
      enviarLote: vi.fn(async () => {
        orden.push('lista')
        return { estado: 'aplicado' as const }
      }),
    }
    const remotoCompra = remotoFalso({
      syncPush: vi.fn(async (): Promise<ResultadoPush> => {
        orden.push('compra')
        return { estado: 'aplicado', filas: [] }
      }),
    })
    const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)

    await puerto.enviarPendientes(MARCA)

    expect(orden).toEqual(['lista', 'compra'])
    expect(await base.outbox.count()).toBe(0)
    expect(await base.outboxLista.count()).toBe(0)
  })

  it('si el alta no puede salir, la compra queda pendiente y no se rechaza', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const itemId = crypto.randomUUID()

    const loteLista = crearLoteListaConItem(alcance.hogarId, itemId)
    await base.outboxLista.put({
      loteId: loteLista.lote_id,
      creadoEn: '2026-11-24T10:00:00.000Z',
      lote: loteLista,
      estado: 'pendiente',
      motivo: null,
    })
    const compra = crearLoteConVinculos(alcance.hogarId, [itemId])
    await base.outbox.put({
      loteId: compra.lote_id,
      creadoEn: '2026-11-24T11:00:00.000Z',
      lote: compra,
      estado: 'pendiente',
      motivo: null,
    })

    const remotoLista: RemotoLista = {
      leer: vi.fn(async () => datosListaVacios()),
      enviarLote: vi.fn(async () => {
        throw new Error('sin red')
      }),
    }
    const remotoCompra = remotoFalso()
    const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)

    await puerto.enviarPendientes(MARCA)

    expect(remotoCompra.syncPush).not.toHaveBeenCalled()
    expect((await base.outbox.get(compra.lote_id))?.estado).toBe('pendiente')
    expect((await base.outboxLista.get(loteLista.lote_id))?.estado).toBe('pendiente')
    await expect(puerto.estadoSincronizacion()).resolves.toEqual({
      pendientes: 1,
      rechazados: [],
    })
  })

  it('si el alta quedó rechazada envía la compra sin ese vínculo y deja el aviso', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const itemId = crypto.randomUUID()

    const loteLista = crearLoteListaConItem(alcance.hogarId, itemId)
    await base.outboxLista.put({
      loteId: loteLista.lote_id,
      creadoEn: '2026-11-24T10:00:00.000Z',
      lote: loteLista,
      estado: 'pendiente',
      motivo: null,
    })
    const compra = crearLoteConVinculos(alcance.hogarId, [itemId])
    await base.outbox.put({
      loteId: compra.lote_id,
      creadoEn: '2026-11-24T11:00:00.000Z',
      lote: compra,
      estado: 'pendiente',
      motivo: null,
    })

    const remotoLista: RemotoLista = {
      leer: vi.fn(async () => datosListaVacios()),
      enviarLote: vi.fn(async () => ({ estado: 'rechazado' as const, motivo: 'invalido' as const })),
    }
    let loteEnviado: LoteCompraEnOutbox | undefined
    const remotoCompra = remotoFalso({
      syncPush: vi.fn(async (lote: LoteCompra): Promise<ResultadoPush> => {
        loteEnviado = lote as LoteCompraEnOutbox
        return { estado: 'aplicado', filas: [] }
      }),
    })
    const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)

    await puerto.enviarPendientes(MARCA)

    expect(loteEnviado?.filas.compra_item_lista).toBeUndefined()
    expect(await base.outbox.get(compra.lote_id)).toBeUndefined()
    const sincronizacion = await puerto.estadoSincronizacion()
    expect(sincronizacion.pendientes).toBe(0)
    expect(sincronizacion.rechazados).toEqual([{
      loteId: `${compra.lote_id}:aviso-lista`,
      motivo: 'La compra se guardó, pero 1 ítem de la lista ya no existía y no se vinculó.',
      codigo: 'vinculos_lista_descartados',
      itemListaIds: [itemId],
    }])
  })

  it('quita solo el vínculo del alta rechazada y conserva los demás', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const rechazadoId = crypto.randomUUID()
    const vigenteId = crypto.randomUUID()

    const loteLista = crearLoteListaConItem(alcance.hogarId, rechazadoId)
    await base.outboxLista.put({
      loteId: loteLista.lote_id,
      creadoEn: '2026-11-24T10:00:00.000Z',
      lote: loteLista,
      estado: 'rechazado',
      motivo: 'El servidor rechazó el alta',
    })
    const compra = crearLoteConVinculos(alcance.hogarId, [rechazadoId, vigenteId])
    await base.outbox.put({
      loteId: compra.lote_id,
      creadoEn: '2026-11-24T11:00:00.000Z',
      lote: compra,
      estado: 'pendiente',
      motivo: null,
    })

    const remotoLista: RemotoLista = {
      leer: vi.fn(async () => datosListaVacios()),
      enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
    }
    let loteEnviado: LoteCompraEnOutbox | undefined
    const remotoCompra = remotoFalso({
      syncPush: vi.fn(async (lote: LoteCompra): Promise<ResultadoPush> => {
        loteEnviado = lote as LoteCompraEnOutbox
        return { estado: 'aplicado', filas: [] }
      }),
    })
    const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)

    await puerto.enviarPendientes(MARCA)

    expect(loteEnviado?.filas.compra_item_lista?.map((vinculo) => vinculo.item_lista_id))
      .toEqual([vigenteId])
    const sincronizacion = await puerto.estadoSincronizacion()
    expect(sincronizacion.rechazados[0]?.itemListaIds).toEqual([rechazadoId])
  })

  it('un reintento tras fallo de red conserva el aviso de los vínculos descartados', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const itemId = crypto.randomUUID()

    const loteLista = crearLoteListaConItem(alcance.hogarId, itemId)
    await base.outboxLista.put({
      loteId: loteLista.lote_id,
      creadoEn: '2026-11-24T10:00:00.000Z',
      lote: loteLista,
      estado: 'rechazado',
      motivo: 'El servidor rechazó el alta',
    })
    const compra = crearLoteConVinculos(alcance.hogarId, [itemId])
    await base.outbox.put({
      loteId: compra.lote_id,
      creadoEn: '2026-11-24T11:00:00.000Z',
      lote: compra,
      estado: 'pendiente',
      motivo: null,
    })

    const remotoLista: RemotoLista = {
      leer: vi.fn(async () => datosListaVacios()),
      enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
    }
    let llamadas = 0
    const remotoCompra = remotoFalso({
      syncPush: vi.fn(async (): Promise<ResultadoPush> => {
        llamadas += 1
        if (llamadas === 1) throw new Error('sin red')
        return { estado: 'aplicado', filas: [] }
      }),
    })
    const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)

    await expect(puerto.enviarPendientes(MARCA)).rejects.toThrow('sin red')
    const trasFallo = await base.outbox.get(compra.lote_id)
    expect(trasFallo?.estado).toBe('pendiente')
    expect(trasFallo?.lote.filas.compra_item_lista).toBeUndefined()
    expect(trasFallo?.itemListaIds).toEqual([itemId])

    await puerto.enviarPendientes(MARCA)

    const sincronizacion = await puerto.estadoSincronizacion()
    expect(sincronizacion.pendientes).toBe(0)
    expect(sincronizacion.rechazados[0]).toMatchObject({
      codigo: 'vinculos_lista_descartados',
      itemListaIds: [itemId],
    })
  })

  it('una compra sin vínculos no consulta la lista ni cambia el enviador', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const lista: OrdenListaCompra = {
      enviarPendientes: vi.fn(async () => {}),
      altasDe: vi.fn(async () => ({ pendientes: [], rechazados: [] })),
    }
    const remoto = remotoFalso()
    const puerto = crearPuertoCompraRapida({
      base: async () => base,
      remoto,
      alcance,
      ahora: () => new Date(MARCA),
      lista,
    })
    const lote = crearLote()
    await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))

    await puerto.enviarPendientes(MARCA)

    expect(lista.enviarPendientes).not.toHaveBeenCalled()
    expect(lista.altasDe).not.toHaveBeenCalled()
    expect(await base.outbox.count()).toBe(0)
  })
})

it('S8: una eliminación pendiente no tumba la compra anterior', async () => {
  const alcance = nuevoAlcance()
  const base = await abrirBase(alcance)
  const id = crypto.randomUUID()
  const compra = crearLoteConVinculos(alcance.hogarId, [id])
  const eliminado = construirLoteItemListaEliminar({ hogarId: alcance.hogarId,
    items: [{ id, seq: 1 }] }, () => crypto.randomUUID())
  let vigente = true
  const remotoLista: RemotoLista = { leer: async () => datosListaVacios(),
    enviarLote: async () => { vigente = false; return { estado: 'aplicado' } },
  }
  const remotoCompra = remotoFalso({ syncPush: async (lote) =>
    !vigente && (lote as LoteCompraEnOutbox).filas.compra_item_lista?.length
      ? rechazo('invalido', 'ítem de lista inexistente')
      : { estado: 'aplicado', filas: [] },
  })
  const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)
  await puerto.guardarLote(compra, registroDe(compra, '2026-11-24T10:00:00.000Z'))
  await base.outboxLista.put({ loteId: eliminado.lote_id, lote: eliminado,
    creadoEn: '2026-11-24T11:00:00.000Z', estado: 'pendiente', motivo: null })
  await puerto.enviarPendientes(MARCA)
  expect(await base.outbox.get(compra.lote_id)).toBeUndefined()
})

function barreraLista() {
  let resolve!: () => void
  const promise = new Promise<void>((hecho) => { resolve = hecho })
  return { promise, resolve }
}

it('S5/S8: deshacer durante la preparación no vuelve a enviar la compra', async () => {
  const alcance = nuevoAlcance()
  const base = await abrirBase(alcance)
  const compra = crearLoteConVinculos(alcance.hogarId, [crypto.randomUUID()])
  const inicio = barreraLista()
  const fin = barreraLista()
  const remoto = remotoFalso()
  const puerto = crearPuertoCompraRapida({ base: async () => base, alcance, remoto,
    lista: { enviarPendientes: async () => { inicio.resolve(); await fin.promise },
      altasDe: async () => ({ pendientes: [], rechazados: [] }) },
  })
  await puerto.guardarLote(compra, registroDe(compra, '2026-11-24T10:00:00.000Z'))
  const envio = puerto.enviarPendientes(MARCA)
  await inicio.promise
  expect(await puerto.descartarLote(compra.lote_id)).toBe(true)
  fin.resolve()
  await envio
  expect(remoto.syncPush).not.toHaveBeenCalled()
})

it('S8: dos drenajes de lista concurrentes no ponen el mismo lote en vuelo dos veces', async () => {
  const alcance = nuevoAlcance()
  const base = await abrirBase(alcance)
  const itemId = crypto.randomUUID()
  const lote = crearLoteListaConItem(alcance.hogarId, itemId)
  const compra = crearLoteConVinculos(alcance.hogarId, [itemId])
  const inicio = barreraLista()
  const fin = barreraLista()
  const remoto: RemotoLista = { leer: async () => datosListaVacios(),
    enviarLote: vi.fn(async () => { inicio.resolve(); await fin.promise; return { estado: 'aplicado' as const } }),
  }
  const lista = crearPuertoLista({ base: async () => base, remoto, hogarId: alcance.hogarId })
  const puerto = puertoConLista(base, alcance, remotoFalso(), remoto)
  await base.outboxLista.put({ loteId: lote.lote_id, lote, creadoEn: '2026-11-24T10:00:00.000Z',
    estado: 'pendiente', motivo: null })
  await puerto.guardarLote(compra, registroDe(compra, '2026-11-24T11:00:00.000Z'))
  const drenaje = lista.enviarPendientes(MARCA)
  await inicio.promise
  const envio = puerto.enviarPendientes(MARCA)
  await base.outbox.toArray()
  await base.outboxLista.toArray()
  fin.resolve()
  await Promise.all([drenaje, envio])
  expect(remoto.enviarLote).toHaveBeenCalledTimes(1)
})

it('S8: un rechazo por vínculo inexistente quita el vínculo y reenvía la compra', async () => {
  const alcance = nuevoAlcance()
  const base = await abrirBase(alcance)
  const itemId = crypto.randomUUID()
  const compra = crearLoteConVinculos(alcance.hogarId, [itemId])
  const lotes: LoteCompraEnOutbox[] = []
  const remotoCompra = remotoFalso({
    syncPush: vi.fn(async (lote: LoteCompra): Promise<ResultadoPush> => {
      const enviado = lote as LoteCompraEnOutbox
      lotes.push(enviado)
      return enviado.filas.compra_item_lista?.length
        ? rechazo('invalido', 'ítem de lista inexistente')
        : { estado: 'aplicado', filas: [] }
    }),
  })
  const remotoLista: RemotoLista = {
    leer: async () => datosListaVacios(),
    enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
  }
  const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)
  await puerto.guardarLote(compra, registroDe(compra, '2026-11-24T10:00:00.000Z'))

  await puerto.enviarPendientes(MARCA)

  expect(lotes).toHaveLength(2)
  expect(lotes[0]?.filas.compra_item_lista).toHaveLength(1)
  expect(lotes[1]?.filas.compra_item_lista).toBeUndefined()
  expect(await base.outbox.get(compra.lote_id)).toBeUndefined()
  const sincronizacion = await puerto.estadoSincronizacion()
  expect(sincronizacion.rechazados[0]).toMatchObject({
    codigo: 'vinculos_lista_descartados',
    itemListaIds: [itemId],
  })
})

it('S8: si el reintento sin vínculos también se rechaza, la compra queda rechazada', async () => {
  const alcance = nuevoAlcance()
  const base = await abrirBase(alcance)
  const itemId = crypto.randomUUID()
  const compra = crearLoteConVinculos(alcance.hogarId, [itemId])
  const remotoCompra = remotoFalso({
    syncPush: vi.fn(async (): Promise<ResultadoPush> =>
      rechazo('invalido', 'ítem de lista inexistente')),
  })
  const remotoLista: RemotoLista = {
    leer: async () => datosListaVacios(),
    enviarLote: vi.fn(async () => ({ estado: 'aplicado' as const })),
  }
  const puerto = puertoConLista(base, alcance, remotoCompra, remotoLista)
  await puerto.guardarLote(compra, registroDe(compra, '2026-11-24T10:00:00.000Z'))

  await puerto.enviarPendientes(MARCA)

  expect(remotoCompra.syncPush).toHaveBeenCalledTimes(2)
  const entrada = await base.outbox.get(compra.lote_id)
  expect(entrada?.estado).toBe('rechazado')
  expect(entrada?.codigo).toBe('item_lista_inexistente')
})

it('traduce el duplicado de lote_id a un mensaje propio', async () => {
  const alcance = nuevoAlcance()
  const base = await abrirBase(alcance)
  const remoto = remotoFalso({
    syncPush: vi.fn(async () => rechazo('duplicado', 'lote_id usado por otra operación')),
  })
  const puerto = puertoPara(base, remoto, alcance)
  const lote = crearLote()
  await puerto.guardarLote(lote, registroDe(lote, '2026-11-24T10:00:00.000Z'))

  await puerto.enviarPendientes(MARCA)

  await expect(puerto.estadoSincronizacion()).resolves.toMatchObject({
    rechazados: [{
      loteId: lote.lote_id,
      motivo: 'Ese envío ya se usó en otra operación. Intenta de nuevo.',
    }],
  })
})
