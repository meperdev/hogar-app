import 'fake-indexeddb/auto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DatosObligaciones, ResultadoEnvio } from '../app/controladorObligaciones'
import type { LoteObligaciones } from '../domain/loteObligaciones'
import { crearBaseActor, type AlcanceActor, type BaseActorDexie } from './db'
import {
  crearPuertoObligaciones,
  crearRemotoObligaciones,
  type RemotoObligaciones,
} from './obligaciones'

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

function datosBase(): DatosObligaciones {
  return {
    miembros: [{ id: 'miembro-1', nombre: 'Camila' }],
    categorias: [],
    medios: [],
    pasivos: [],
    planes: [],
    cuotas: [],
    costos: [],
    pagos: [],
    obligaciones: [],
    compras: [],
  }
}

function loteBase(): LoteObligaciones {
  return {
    lote_id: crypto.randomUUID(),
    hogar_id: crypto.randomUUID(),
    schema_version: 1,
    tipo: 'pago',
    filas: { pago_de_deuda: [{ id: crypto.randomUUID(), pasivo_id: crypto.randomUUID(), monto: 100_000 }] },
  }
}

function remotoFalso(cambios: Partial<RemotoObligaciones> = {}): RemotoObligaciones {
  return {
    leer: vi.fn(async () => datosBase()),
    enviar: vi.fn(async (): Promise<ResultadoEnvio> => ({ estado: 'aplicado' })),
    eliminarPasivo: vi.fn(async () => ({ accion: 'eliminado' as const })),
    ...cambios,
  }
}

function puertoPara(
  base: BaseActorDexie,
  remoto: RemotoObligaciones,
  alcance: AlcanceActor,
) {
  return crearPuertoObligaciones({
    base: async () => base,
    remoto,
    hogarId: alcance.hogarId,
    ahora: () => new Date('2026-11-24T12:00:00.000Z'),
  })
}

describe('crearPuertoObligaciones · cargar', () => {
  it('guarda la copia local y la usa cuando el remoto falla', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const datos = datosBase()
    const enLinea = remotoFalso({ leer: vi.fn(async () => datos) })

    await expect(puertoPara(base, enLinea, alcance).cargar()).resolves.toEqual(datos)
    await expect(base.instantaneas.get('obligaciones')).resolves.toEqual({
      clave: 'obligaciones',
      valor: datos,
      actualizadoEn: '2026-11-24T12:00:00.000Z',
    })

    const sinRed = remotoFalso({
      leer: vi.fn(async () => {
        throw new Error('sin red')
      }),
    })
    await expect(puertoPara(base, sinRed, alcance).cargar()).resolves.toEqual(datos)
  })

  it('sin red y sin copia local explica en español que no hay datos', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const sinRed = remotoFalso({
      leer: vi.fn(async () => {
        throw new Error('sin red')
      }),
    })

    await expect(puertoPara(base, sinRed, alcance).cargar()).rejects.toThrow(
      'Sin conexión y sin copia local de obligaciones',
    )
  })
})

describe('crearPuertoObligaciones · enviar', () => {
  it('pasa el lote al remoto y devuelve su resultado', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso()
    const lote = loteBase()

    await expect(puertoPara(base, remoto, alcance).enviar(lote)).resolves.toEqual({ estado: 'aplicado' })
    expect(remoto.enviar).toHaveBeenCalledWith(lote)
  })

  it('propaga el error del remoto: el pago no tiene outbox', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const remoto = remotoFalso({
      enviar: vi.fn(async () => {
        throw new Error('sin red')
      }),
    })

    await expect(puertoPara(base, remoto, alcance).enviar(loteBase())).rejects.toThrow('sin red')
  })
})

describe('crearPuertoObligaciones · preferencias', () => {
  it('guarda y lee la preferencia local con la marca de actualización', async () => {
    const alcance = nuevoAlcance()
    const base = await abrirBase(alcance)
    const puerto = puertoPara(base, remotoFalso(), alcance)

    await expect(puerto.leerPreferencia('incluir_personales:camila')).resolves.toBeNull()
    await puerto.guardarPreferencia('incluir_personales:camila', 'true')

    await expect(puerto.leerPreferencia('incluir_personales:camila')).resolves.toBe('true')
    await expect(base.preferencias.get('incluir_personales:camila')).resolves.toEqual({
      clave: 'incluir_personales:camila',
      valor: 'true',
      actualizadoEn: '2026-11-24T12:00:00.000Z',
    })
  })
})

// ---------------------------------------------------------------------------
// Remoto Supabase con un cliente falso encadenable
// ---------------------------------------------------------------------------

type RespuestaFalsa = { data: unknown; error: unknown }

function clienteFalso(
  respuestas: Record<string, RespuestaFalsa>,
  rpc: RespuestaFalsa,
) {
  const rpcFalso = vi.fn(async () => rpc)
  const cliente = {
    from(tabla: string) {
      const respuesta = respuestas[tabla] ?? { data: [], error: null }
      const cadena = {
        select: () => cadena,
        eq: () => cadena,
        is: () => cadena,
        then: (resolver: (valor: RespuestaFalsa) => unknown) => Promise.resolve(resolver(respuesta)),
      }
      return cadena
    },
    rpc: rpcFalso,
  }
  return { cliente: cliente as unknown as SupabaseClient, rpc: rpcFalso }
}

const IDS = {
  miembro: crypto.randomUUID(),
  categoria: crypto.randomUUID(),
  medio: crypto.randomUUID(),
  pasivoConTarjeta: crypto.randomUUID(),
  pasivoSinTarjeta: crypto.randomUUID(),
  plan: crypto.randomUUID(),
  cuota: crypto.randomUUID(),
  costo: crypto.randomUUID(),
  pago: crypto.randomUUID(),
  obligacion: crypto.randomUUID(),
  compra: crypto.randomUUID(),
}

function filasRemotas(): Record<string, RespuestaFalsa> {
  return {
    miembro: {
      data: [{ id: IDS.miembro, nombre: 'Camila' }],
      error: null,
    },
    categoria: {
      data: [{ id: IDS.categoria, nombre: 'Mercado' }],
      error: null,
    },
    medio_de_pago: {
      data: [{ id: IDS.medio, nombre: 'Nequi · Camila', owner_miembro_id: IDS.miembro }],
      error: null,
    },
    pasivo: {
      data: [
        { id: IDS.pasivoConTarjeta, tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: null },
        { id: IDS.pasivoSinTarjeta, tipo: 'deuda', nombre: 'Deuda mamá', ambito: 'personal', owner_miembro_id: IDS.miembro },
      ],
      error: null,
    },
    tarjeta: {
      data: [{ pasivo_id: IDS.pasivoConTarjeta, ultimos_4: '4521' }],
      error: null,
    },
    plan_de_cuotas: {
      data: [{
        id: IDS.plan,
        pasivo_id: IDS.pasivoConTarjeta,
        compra_id: IDS.compra,
        fecha_inicio: '2026-11-10',
        capital: 300_000,
        sistema: 'capital_fijo',
        n_cuotas: 3,
      }],
      error: null,
    },
    cuota: {
      data: [{
        id: IDS.cuota,
        plan_id: IDS.plan,
        numero: 1,
        fecha_vencimiento: '2026-11-25',
        capital: 100_000,
      }],
      error: null,
    },
    costo_financiero: {
      data: [{
        id: IDS.costo,
        pasivo_id: IDS.pasivoConTarjeta,
        cuota_id: IDS.cuota,
        monto: 6_299,
        fecha_causacion: '2026-11-25',
        origen: 'calculado',
        seq: 41,
      }],
      error: null,
    },
    pago_de_deuda: {
      data: [{
        id: IDS.pago,
        pasivo_id: IDS.pasivoConTarjeta,
        tipo: 'abono',
        cuota_id: IDS.cuota,
        monto: 106_299,
        fecha: '2026-11-25',
        registrado_por: IDS.miembro,
      }],
      error: null,
    },
    obligacion: {
      data: [{
        id: IDS.obligacion,
        nombre: 'Arriendo apartamento',
        categoria_id: IDS.categoria,
        monto_estimado: 1_800_000,
        dia_vencimiento: 5,
        periodicidad: 'mensual',
        mes_inicio: '2026-01',
        activa: true,
      }],
      error: null,
    },
    compra: {
      data: [{
        id: IDS.compra,
        fecha: '2026-11-10',
        monto_total: 300_000,
        ambito: 'hogar',
        miembro_id: null,
        descripcion: 'Mercado Éxito',
        obligacion_id: null,
        periodo: null,
      }],
      error: null,
    },
  }
}

describe('crearRemotoObligaciones · leer', () => {
  it('mapea las filas visibles y une la tarjeta con su pasivo', async () => {
    const { cliente } = clienteFalso(filasRemotas(), { data: null, error: null })
    const remoto = crearRemotoObligaciones(cliente)

    const datos = await remoto.leer(crypto.randomUUID())

    expect(datos).toEqual({
      miembros: [{ id: IDS.miembro, nombre: 'Camila' }],
      categorias: [{ id: IDS.categoria, nombre: 'Mercado' }],
      medios: [{ id: IDS.medio, nombre: 'Nequi · Camila', owner_miembro_id: IDS.miembro }],
      pasivos: [
        {
          id: IDS.pasivoConTarjeta,
          tipo: 'tarjeta',
          nombre: 'Visa',
          ambito: 'hogar',
          owner_miembro_id: null,
          ultimos_4: '4521',
        },
        {
          id: IDS.pasivoSinTarjeta,
          tipo: 'deuda',
          nombre: 'Deuda mamá',
          ambito: 'personal',
          owner_miembro_id: IDS.miembro,
          ultimos_4: null,
        },
      ],
      planes: [{
        id: IDS.plan,
        pasivo_id: IDS.pasivoConTarjeta,
        compra_id: IDS.compra,
        fecha_inicio: '2026-11-10',
        capital: 300_000,
        sistema: 'capital_fijo',
        n_cuotas: 3,
      }],
      cuotas: [{
        id: IDS.cuota,
        plan_id: IDS.plan,
        numero: 1,
        fecha_vencimiento: '2026-11-25',
        capital: 100_000,
      }],
      costos: [{
        id: IDS.costo,
        pasivo_id: IDS.pasivoConTarjeta,
        cuota_id: IDS.cuota,
        monto: 6_299,
        fecha_causacion: '2026-11-25',
        origen: 'calculado',
        seq: 41,
      }],
      pagos: [{
        id: IDS.pago,
        pasivo_id: IDS.pasivoConTarjeta,
        tipo: 'abono',
        cuota_id: IDS.cuota,
        monto: 106_299,
        fecha: '2026-11-25',
        registrado_por: IDS.miembro,
      }],
      obligaciones: [{
        id: IDS.obligacion,
        nombre: 'Arriendo apartamento',
        categoria_id: IDS.categoria,
        monto_estimado: 1_800_000,
        dia_vencimiento: 5,
        periodicidad: 'mensual',
        mes_inicio: '2026-01',
        activa: true,
      }],
      movimientosDivisa: [],
      capacidades: { dolares: true },
      compras: [{
        id: IDS.compra,
        fecha: '2026-11-10',
        monto_total: 300_000,
        ambito: 'hogar',
        miembro_id: null,
        descripcion: 'Mercado Éxito',
        obligacion_id: null,
        periodo: null,
      }],
    })
  })

  it('un error de la base rechaza la lectura', async () => {
    const filas = filasRemotas()
    filas.pasivo = { data: null, error: new Error('sin permiso') }
    const { cliente } = clienteFalso(filas, { data: null, error: null })

    await expect(crearRemotoObligaciones(cliente).leer(crypto.randomUUID())).rejects.toThrow('sin permiso')
  })
})

describe('crearRemotoObligaciones · columnas nuevas y respaldo C10', () => {
  function clientePorSelect(
    responder: (tabla: string, select: string) => RespuestaFalsa,
    rpc: RespuestaFalsa = { data: null, error: null },
  ) {
    const rpcFalso = vi.fn(async () => rpc)
    const llamadas: { tabla: string; select: string }[] = []
    const cliente = {
      from(tabla: string) {
        let seleccion = ''
        const cadena = {
          select: (columnas: string) => {
            seleccion = columnas
            llamadas.push({ tabla, select: columnas })
            return cadena
          },
          eq: () => cadena,
          is: () => cadena,
          then: (resolver: (valor: RespuestaFalsa) => unknown) =>
            Promise.resolve(resolver(responder(tabla, seleccion))),
        }
        return cadena
      },
      rpc: rpcFalso,
    }
    return { cliente: cliente as unknown as SupabaseClient, rpc: rpcFalso, llamadas }
  }

  it('lee periodo_cubierto, seq, tasa, tarjeta, crédito y deuda', async () => {
    const filas = filasRemotas()
    filas.pasivo = {
      data: [
        {
          id: IDS.pasivoConTarjeta, tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: null,
          seq: 12, tasa_tipo: 'EA', tasa_ppm: 283_200,
        },
        {
          id: IDS.pasivoSinTarjeta, tipo: 'deuda', nombre: 'Deuda mamá', ambito: 'personal', owner_miembro_id: IDS.miembro,
          seq: 4, tasa_tipo: null, tasa_ppm: null,
        },
      ],
      error: null,
    }
    filas.tarjeta = {
      data: [{ pasivo_id: IDS.pasivoConTarjeta, ultimos_4: '4521', dia_corte: 20, dia_pago: 25, cupo: 2_000_000, pago_libre_desde: '2026-11-01' }],
      error: null,
    }
    filas.deuda = { data: [{ pasivo_id: IDS.pasivoSinTarjeta, acreedor: 'Mamá' }], error: null }
    filas.pago_de_deuda = {
      data: [{
        id: IDS.pago, pasivo_id: IDS.pasivoConTarjeta, tipo: 'abono', cuota_id: null,
        monto: 100_000, fecha: '2026-11-30', registrado_por: IDS.miembro, periodo_cubierto: '2026-12',
      }],
      error: null,
    }
    const { cliente } = clienteFalso(filas, { data: null, error: null })

    const datos = await crearRemotoObligaciones(cliente).leer(crypto.randomUUID())

    expect(datos.pasivos[0]).toMatchObject({
      id: IDS.pasivoConTarjeta, seq: 12, tasa_tipo: 'EA', tasa_ppm: 283_200,
      dia_corte: 20, dia_pago: 25, cupo: 2_000_000, pago_libre_desde: '2026-11-01',
    })
    expect(datos.pasivos[1]).toMatchObject({ acreedor: 'Mamá', seq: 4 })
    expect(datos.pagos[0]).toMatchObject({ periodo_cubierto: '2026-12' })
  })

  it('cae al select intermedio y conserva incluir_en_gastos y los campos de tarjeta (C10)', async () => {
    const { cliente, llamadas } = clientePorSelect((tabla, select) => {
      if (tabla === 'pago_de_deuda' && select.includes('periodo_cubierto')) {
        return { data: null, error: { code: '42703', message: 'column periodo_cubierto does not exist' } }
      }
      if (tabla === 'tarjeta' && select.includes('pago_libre_desde')) {
        return { data: null, error: { code: '42703', message: 'column pago_libre_desde does not exist' } }
      }
      if (tabla === 'pasivo' && select.includes('seq')) {
        return { data: null, error: { code: '42703', message: 'column seq does not exist' } }
      }
      if (tabla === 'pago_de_deuda') {
        return {
          data: [{
            id: IDS.pago, pasivo_id: IDS.pasivoConTarjeta, tipo: 'abono', cuota_id: IDS.cuota,
            monto: 106_299, fecha: '2026-11-25', registrado_por: IDS.miembro,
            incluir_en_gastos: true, categoria_gasto_id: IDS.categoria,
          }],
          error: null,
        }
      }
      if (tabla === 'tarjeta') {
        return {
          data: [{
            pasivo_id: IDS.pasivoConTarjeta, ultimos_4: '4521',
            dia_corte: 20, dia_pago: 25, cupo: 2_000_000,
          }],
          error: null,
        }
      }
      const viejo: Record<string, unknown> = {
        pasivo: [{ id: IDS.pasivoConTarjeta, tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: null }],
      }
      return { data: viejo[tabla] ?? [], error: null }
    })

    const datos = await crearRemotoObligaciones(cliente).leer(crypto.randomUUID())

    expect(datos.pagos[0]).toMatchObject({
      id: IDS.pago, monto: 106_299, incluir_en_gastos: true, categoria_gasto_id: IDS.categoria,
    })
    expect(datos.pagos[0]).not.toHaveProperty('periodo_cubierto')
    expect(datos.pasivos[0]).toMatchObject({ dia_corte: 20, dia_pago: 25, cupo: 2_000_000 })
    expect(datos.pasivos[0]).not.toHaveProperty('pago_libre_desde')
    expect(llamadas.filter((l) => l.tabla === 'pago_de_deuda')).toHaveLength(2)
    expect(llamadas.filter((l) => l.tabla === 'tarjeta')).toHaveLength(3)
  })

  it('si tampoco existe el select intermedio cae al más viejo', async () => {
    const { cliente, llamadas } = clientePorSelect((tabla, select) => {
      if (tabla === 'pago_de_deuda' && select.includes('incluir_en_gastos')) {
        return { data: null, error: { code: '42703', message: 'column incluir_en_gastos does not exist' } }
      }
      if (tabla === 'tarjeta' && select.includes('dia_corte')) {
        return { data: null, error: { code: '42703', message: 'column dia_corte does not exist' } }
      }
      if (tabla === 'pasivo' && select.includes('seq')) {
        return { data: null, error: { code: '42703', message: 'column seq does not exist' } }
      }
      if (tabla === 'pago_de_deuda') {
        return {
          data: [{
            id: IDS.pago, pasivo_id: IDS.pasivoConTarjeta, tipo: 'abono', cuota_id: IDS.cuota,
            monto: 106_299, fecha: '2026-11-25', registrado_por: IDS.miembro,
          }],
          error: null,
        }
      }
      if (tabla === 'tarjeta') {
        return { data: [{ pasivo_id: IDS.pasivoConTarjeta, ultimos_4: '4521' }], error: null }
      }
      const viejo: Record<string, unknown> = {
        pasivo: [{ id: IDS.pasivoConTarjeta, tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: null }],
      }
      return { data: viejo[tabla] ?? [], error: null }
    })

    const datos = await crearRemotoObligaciones(cliente).leer(crypto.randomUUID())

    expect(datos.pagos[0]).toMatchObject({ id: IDS.pago, monto: 106_299 })
    expect(datos.pagos[0]).not.toHaveProperty('incluir_en_gastos')
    expect(datos.pasivos[0]).toMatchObject({ ultimos_4: '4521' })
    expect(datos.pasivos[0]).not.toHaveProperty('dia_corte')
    expect(llamadas.filter((l) => l.tabla === 'pago_de_deuda')).toHaveLength(3)
    expect(llamadas.filter((l) => l.tabla === 'tarjeta')).toHaveLength(4)
  })

  it('editarPasivo manda base_seq y los datos en snake_case, y traduce PT409', async () => {
    const { cliente, rpc } = clienteFalso(filasRemotas(), {
      data: { id: IDS.pasivoConTarjeta, seq: 13 },
      error: null,
    })
    await crearRemotoObligaciones(cliente).editarPasivo!({
      pasivoId: IDS.pasivoConTarjeta,
      baseSeq: 12,
      nombre: 'Visa renombrada',
      tasa: { tipo: 'EA', porcentaje: 28.32 },
      tarjeta: { diaPago: 28, pagoLibre: true },
    })
    expect(rpc).toHaveBeenCalledWith('editar_pasivo', {
      p_pasivo_id: IDS.pasivoConTarjeta,
      p_base_seq: 12,
      p_datos: {
        nombre: 'Visa renombrada',
        tasa_tipo: 'EA',
        tasa_ppm: 283_200,
        dia_pago: 28,
        pago_libre: true,
      },
    })

    const conflicto = clienteFalso(filasRemotas(), {
      data: null,
      error: { code: 'PT409', message: 'la versión cambió' },
    })
    await expect(
      crearRemotoObligaciones(conflicto.cliente).editarPasivo!({ pasivoId: IDS.pasivoConTarjeta, baseSeq: 1 }),
    ).rejects.toThrow(/vuelve a abrir/i)
  })

  it('actualizarSaldo llama al RPC con el saldo visto, el nuevo, el plan y la fecha', async () => {
    const { cliente, rpc } = clienteFalso(filasRemotas(), {
      data: { id: IDS.pasivoConTarjeta, saldo: 150_000 },
      error: null,
    })
    await crearRemotoObligaciones(cliente).actualizarSaldo!({
      pasivoId: IDS.pasivoConTarjeta,
      saldoVisto: 100_000,
      saldoNuevo: 150_000,
      planId: crypto.randomUUID(),
      fecha: '2026-12-03',
    })
    expect(rpc).toHaveBeenCalledWith('actualizar_saldo_pasivo', expect.objectContaining({
      p_pasivo_id: IDS.pasivoConTarjeta,
      p_saldo_visto: 100_000,
      p_saldo_nuevo: 150_000,
      p_fecha: '2026-12-03',
    }))
  })

  it('traduce los errores de saldo sin mostrar el texto crudo de la base', async () => {
    const casos: Array<{ error: { code?: string; message?: string }; esperado: RegExp | string }> = [
      {
        error: { code: '22023', message: 'el saldo inicial no alcanza para bajar el saldo' },
        esperado: /No se puede bajar tanto: la deuda incluye compras registradas/,
      },
      {
        error: { code: '22023', message: 'el ajuste no alcanza el saldo objetivo' },
        esperado:
          'No pudimos dejar ese saldo porque hay un saldo a favor registrado el mismo día. Usa otra fecha.',
      },
      {
        error: { code: '23514', message: 'el abono supera el saldo causado a su fecha' },
        esperado: /Ese saldo dejaría un pago por encima de lo que se debía en su fecha/,
      },
      {
        error: { code: 'PGRST202', message: 'function public.actualizar_saldo_pasivo does not exist' },
        esperado: 'Esta función aún no está disponible. Intenta más tarde.',
      },
      {
        error: { code: 'XX000', message: 'detalle crudo de postgres' },
        esperado: 'No pudimos actualizar el saldo. Intenta de nuevo.',
      },
    ]
    for (const caso of casos) {
      const { cliente } = clienteFalso(filasRemotas(), { data: null, error: caso.error })
      await expect(
        crearRemotoObligaciones(cliente).actualizarSaldo!({
          pasivoId: IDS.pasivoConTarjeta,
          saldoVisto: 100_000,
          saldoNuevo: 150_000,
          planId: crypto.randomUUID(),
          fecha: '2026-12-03',
        }),
      ).rejects.toThrow(caso.esperado)
    }
  })
})

describe('crearRemotoObligaciones · enviar', () => {
  it('manda el lote a sync_push_obligaciones y traduce el resultado aplicado', async () => {
    const lote = loteBase()
    const { cliente, rpc } = clienteFalso(filasRemotas(), {
      data: {
        estado: 'aplicado',
        filas: [{ tabla: 'pago_de_deuda', id: crypto.randomUUID(), seq: 7 }],
      },
      error: null,
    })

    await expect(crearRemotoObligaciones(cliente).enviar(lote)).resolves.toEqual({ estado: 'aplicado' })
    expect(rpc).toHaveBeenCalledWith('sync_push_obligaciones', { p_lote: lote })
  })

  it('conserva el detalle de un rechazo y lo omite cuando no viene', async () => {
    const conDetalle = clienteFalso(filasRemotas(), {
      data: { estado: 'rechazado', motivo: 'duplicado', detalle: 'pago_de_deuda_cuota_key' },
      error: null,
    })
    await expect(crearRemotoObligaciones(conDetalle.cliente).enviar(loteBase())).resolves.toEqual({
      estado: 'rechazado',
      motivo: 'duplicado',
      detalle: 'pago_de_deuda_cuota_key',
    })

    const sinDetalle = clienteFalso(filasRemotas(), {
      data: { estado: 'rechazado', motivo: 'invalido' },
      error: null,
    })
    const resultado = await crearRemotoObligaciones(sinDetalle.cliente).enviar(loteBase())
    expect(resultado).toEqual({ estado: 'rechazado', motivo: 'invalido' })
    expect(resultado).not.toHaveProperty('detalle')
  })

  it('un error del RPC rechaza el envío', async () => {
    const { cliente } = clienteFalso(filasRemotas(), { data: null, error: new Error('sin red') })

    await expect(crearRemotoObligaciones(cliente).enviar(loteBase())).rejects.toThrow('sin red')
  })

  it('eliminarPasivo llama al RPC eliminar_pasivo y devuelve la acción', async () => {
    const pasivoId = crypto.randomUUID()
    const { cliente, rpc } = clienteFalso(filasRemotas(), {
      data: { id: pasivoId, accion: 'archivado' },
      error: null,
    })

    await expect(crearRemotoObligaciones(cliente).eliminarPasivo(pasivoId)).resolves.toEqual({
      accion: 'archivado',
    })
    expect(rpc).toHaveBeenCalledWith('eliminar_pasivo', { p_pasivo_id: pasivoId })

    const conErrorPlano = clienteFalso(filasRemotas(), {
      data: null,
      error: { message: 'pasivo no encontrado', code: '22023' },
    })
    await expect(crearRemotoObligaciones(conErrorPlano.cliente).eliminarPasivo(pasivoId)).rejects.toThrow(
      'pasivo no encontrado',
    )
  })
})
