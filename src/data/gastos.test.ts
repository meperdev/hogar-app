import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DatosGastos } from '../app/controladorGastos'
import { clavePreferenciaIncluirPersonales } from '../app/controladorObligaciones'
import { construirLoteCompra } from '../domain/loteCompra'
import { calcularResumenGastos } from '../domain/gastos'
import { crearBaseActor, type BaseActorDexie, type EntradaOutbox } from './db'
import {
  combinarPendientesGastos,
  crearPuertoGastos,
  crearRemotoGastos,
  type RemotoGastos,
} from './gastos'

const HOGAR_ID = '018f4a1e-0000-7000-8000-000000000001'
const MIEMBRO_ID = '018f4a1e-0000-7000-8000-0000000000a1'
const CAT_ID = '018f4a1e-0000-7000-8000-0000000000c1'
const MEDIO_ID = '018f4a1e-0000-7000-8000-000000000301'

const bases: BaseActorDexie[] = []

afterEach(async () => {
  for (const base of bases.splice(0)) {
    base.close()
    await base.delete()
  }
})

function datosVacios(): DatosGastos {
  return {
    compras: [],
    categorias: [{ id: CAT_ID, nombre: 'Mercado', icono: 'mercado', orden: 1, activa: true }],
    medios: [{ id: MEDIO_ID, nombre: 'Nequi', tipo: 'cuenta', activo: true, orden: 0 }],
    pasivos: [],
    planes: [],
    miembros: [{ id: MIEMBRO_ID, nombre: 'Santiago' }],
  }
}

describe('combinarPendientesGastos y crearPuertoGastos', () => {
  it('incluye compras pendientes del outbox sin esperar sync_push y evita duplicados', () => {
    const lote = construirLoteCompra(
      {
        hogarId: HOGAR_ID,
        actorId: MIEMBRO_ID,
        fecha: '2026-11-27',
        descripcion: 'D1',
        monto: 85_000,
        categoriaId: CAT_ID,
        ambito: 'hogar',
        pago: { tipo: 'medio', medioDePagoId: MEDIO_ID },
        factura: null,
        alias: null,
      },
      () => crypto.randomUUID(),
    )
    if (!('filas' in lote)) throw new Error('Lote inválido')

    const entradaPendiente: EntradaOutbox = {
      loteId: lote.lote_id,
      creadoEn: '2026-11-27T13:00:00.000Z',
      lote,
      estado: 'pendiente',
      motivo: null,
    }
    const entradaRechazada: EntradaOutbox = {
      ...entradaPendiente,
      loteId: crypto.randomUUID(),
      estado: 'rechazado',
      motivo: 'invalido',
    }

    const fusionado = combinarPendientesGastos(
      datosVacios(),
      [entradaPendiente, entradaRechazada],
      HOGAR_ID,
    )
    expect(fusionado.compras).toHaveLength(1)
    expect(fusionado.compras[0]?.monto_total).toBe(85_000)

    const yaSincronizado: DatosGastos = {
      ...datosVacios(),
      compras: fusionado.compras,
    }
    const sinDuplicar = combinarPendientesGastos(yaSincronizado, [entradaPendiente], HOGAR_ID)
    expect(sinDuplicar.compras).toHaveLength(1)
  })

  it('crearPuertoGastos.cargar combina el outbox local encima de lo recibido del remoto', async () => {
    const alcance = { hogarId: HOGAR_ID, miembroId: MIEMBRO_ID }
    const base = crearBaseActor(alcance)
    await base.open()
    bases.push(base)

    const lote = construirLoteCompra(
      {
        hogarId: HOGAR_ID,
        actorId: MIEMBRO_ID,
        fecha: '2026-11-27',
        descripcion: 'Café',
        monto: 18_000,
        categoriaId: CAT_ID,
        ambito: 'hogar',
        pago: { tipo: 'medio', medioDePagoId: MEDIO_ID },
        factura: null,
        alias: null,
      },
      () => crypto.randomUUID(),
    )
    if (!('filas' in lote)) throw new Error('Lote inválido')

    await base.outbox.put({
      loteId: lote.lote_id,
      creadoEn: '2026-11-27T13:10:00.000Z',
      lote,
      estado: 'pendiente',
      motivo: null,
    })

    const remoto: RemotoGastos = {
      leer: vi.fn(async () => datosVacios()),
      editarCompra: vi.fn(async () => {}),
      anularCompra: vi.fn(async () => {}),
    }

    const puerto = crearPuertoGastos({ base: async () => base, remoto, alcance })
    const resultado = await puerto.cargar()

    expect(resultado.sinConexion).toBe(false)
    expect(resultado.datos.compras).toHaveLength(1)
    expect(resultado.datos.compras[0]?.descripcion).toBe('Café')
  })

  it('guarda la preferencia de incluir personales en la tabla local compartida', async () => {
    const alcance = { hogarId: HOGAR_ID, miembroId: MIEMBRO_ID }
    const base = crearBaseActor(alcance)
    await base.open()
    bases.push(base)

    const remoto: RemotoGastos = {
      leer: vi.fn(async () => datosVacios()),
      editarCompra: vi.fn(async () => {}),
      anularCompra: vi.fn(async () => {}),
    }

    const puerto = crearPuertoGastos({ base: async () => base, remoto, alcance })
    const clave = clavePreferenciaIncluirPersonales(MIEMBRO_ID)

    await expect(puerto.leerPreferencia(clave)).resolves.toBeNull()
    await puerto.guardarPreferencia(clave, 'true')
    await expect(puerto.leerPreferencia(clave)).resolves.toBe('true')
  })

  it('una compra con tarjeta libre (plan n_cuotas null) carga y suma una vez, sin cuotas', () => {
    const lote = construirLoteCompra(
      {
        hogarId: HOGAR_ID,
        actorId: MIEMBRO_ID,
        fecha: '2026-11-27',
        descripcion: 'Mercado tarjeta libre',
        monto: 120_000,
        categoriaId: CAT_ID,
        ambito: 'hogar',
        pago: {
          tipo: 'tarjeta',
          pasivoId: '018f4a1e-0000-7000-8000-000000000401',
          ambito: 'hogar',
          nCuotas: 1,
          diaCorte: 15,
          diaPago: 25,
          tasa: null,
          pagoLibre: true,
        },
        factura: null,
        alias: null,
      },
      () => crypto.randomUUID(),
    )
    const entrada: EntradaOutbox = {
      loteId: lote.lote_id,
      creadoEn: '2026-11-27T13:00:00.000Z',
      lote,
      estado: 'pendiente',
      motivo: null,
    }
    const datos = combinarPendientesGastos(datosVacios(), [entrada], HOGAR_ID)

    expect(datos.compras).toHaveLength(1)
    expect(datos.planes).toEqual([
      expect.objectContaining({ compra_id: datos.compras[0]?.id, n_cuotas: null }),
    ])

    const resumen = calcularResumenGastos({
      periodo: '2026-11',
      actorId: MIEMBRO_ID,
      ambito: 'hogar',
      compras: datos.compras.map((c) => ({
        id: c.id,
        fecha: c.fecha,
        descripcion: c.descripcion,
        montoTotal: c.monto_total,
        categoriaId: c.categoria_id,
        ambito: c.ambito,
        miembroId: c.miembro_id,
        pagoTipo: c.pago_tipo,
        medioDePagoId: c.medio_de_pago_id,
        financiadaPorPasivoId: c.financiada_por_pasivo_id,
        obligacionId: c.obligacion_id,
        registradoPor: c.registrado_por,
        origen: c.origen,
      })),
      categorias: datos.categorias,
      medios: datos.medios,
      pasivos: [{ id: '018f4a1e-0000-7000-8000-000000000401', nombre: 'Visa libre', tipo: 'tarjeta' }],
      planes: datos.planes.flatMap((plan) =>
        plan.compra_id === null
          ? []
          : [{ compraId: plan.compra_id, pasivoId: plan.pasivo_id, nCuotas: plan.n_cuotas }],
      ),
      miembros: datos.miembros,
    })
    expect(resumen.total).toBe(120_000)
    expect(resumen.movimientos).toHaveLength(1)
    expect(resumen.movimientos[0]).toMatchObject({ medioTipo: 'tarjeta', cuotas: null })
  })

  it('anular distingue los 23514 de verificar_libro de la compra a cuotas con pagos', async () => {
    const casos: Array<{ mensaje: string; esperado: string }> = [
      {
        mensaje: 'el abono supera el saldo causado a su fecha',
        esperado: 'Ya pagaste parte de esta deuda. Corrige el pago antes de eliminar la compra.',
      },
      {
        mensaje: 'un saldo a favor solo cubre el excedente',
        esperado: 'Ya pagaste parte de esta deuda. Corrige el pago antes de eliminar la compra.',
      },
      {
        mensaje: 'la compra a cuotas ya tiene pagos registrados',
        esperado: 'No puedes anular esta compra a cuotas porque ya tiene pagos registrados.',
      },
    ]
    for (const caso of casos) {
      const rpc = vi.fn(async () => ({
        data: null,
        error: { code: '23514', message: caso.mensaje },
      }))
      const cliente = { rpc } as unknown as Parameters<typeof crearRemotoGastos>[0]
      await expect(
        crearRemotoGastos(cliente).anularCompra('018f4a1e-0000-7000-8000-000000000901'),
      ).rejects.toThrow(caso.esperado)
    }
  })
})

describe('logos elegidos en Gastos', () => {
  function cliente(conColumna: boolean) {
    return {
      from: (tabla: string) => {
        let columnas = ''
        const filtro: Record<string, unknown> = {}
        filtro.select = (texto: string) => { columnas = texto; return filtro }
        for (const metodo of ['eq', 'is', 'not']) filtro[metodo] = () => filtro
        filtro.then = (listo: (r: unknown) => unknown) => {
          if (columnas.includes('marca') && !conColumna) return listo({ data: null, error: { code: '42703' } })
          if (tabla === 'medio_de_pago') {
            return listo({ data: [{ id: MEDIO_ID, nombre: 'Ahorros', tipo: 'cuenta', activo: true, orden: 0,
              ...(columnas.includes('marca') ? { marca: 'nequi' } : {}) }], error: null })
          }
          return listo({ data: tabla === 'comercio_frecuente' ? [{ nombre: 'Uber', activo: true, marca: 'sin-logo' }, { nombre: 'Ara', activo: true, marca: null }] : [], error: null })
        }
        return filtro
      },
    } as never
  }

  it('lee los logos elegidos', async () => {
    const datos = await crearRemotoGastos(cliente(true)).leer(HOGAR_ID)
    expect(datos.medios[0]?.marca).toBe('nequi')
    expect(datos.comercios).toEqual([
      { nombre: 'Uber', activo: true, marca: 'sin-logo' },
      { nombre: 'Ara', activo: true, marca: null },
    ])
  })

  it('una base sin la columna sigue mostrando los gastos', async () => {
    const datos = await crearRemotoGastos(cliente(false)).leer(HOGAR_ID)
    expect(datos.medios).toHaveLength(1)
    expect(datos.comercios).toEqual([])
  })
})
