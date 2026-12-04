import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { centavosUsd } from '../domain/dolares'
import { construirLoteCompra, type EntradaLoteCompra } from '../domain/loteCompra'
import { crearControladorObligaciones, type DatosObligaciones } from '../app/controladorObligaciones'
import { combinarPendientesGastos } from './gastos'
import type { DatosGastos } from '../app/controladorGastos'
import { crearRemotoObligaciones } from './obligaciones'
import { crearRemotoBalance } from './balance'
import { crearRemotoSupabase } from './compraRapida'
import { crearRemotoGastos } from './gastos'
import type { EntradaOutbox } from './db'
import type { LoteCompraEnOutbox } from './db'

const UUID = '018f4a1e-0000-7000-8000-000000000001'

type Respuesta = { data: unknown; error: { code?: string; message?: string } | null }

function clienteConTablas(porTabla: (tabla: string, select: string) => Respuesta) {
  const llamadas: { tabla: string; select: string }[] = []
  const cliente = {
    from(tabla: string) {
      let select = ''
      const cadena = {
        select: (columnas: string) => {
          select = columnas
          llamadas.push({ tabla, select: columnas })
          return cadena
        },
        eq: () => cadena,
        is: () => cadena,
        order: () => cadena,
        not: () => cadena,
        single: () => cadena,
        then: (resolver: (valor: Respuesta) => unknown) =>
          Promise.resolve(resolver(porTabla(tabla, select))),
      }
      return cadena
    },
  }
  return { cliente: cliente as unknown as SupabaseClient, llamadas }
}

describe('lectura sin la tabla de dólares (E12)', () => {
  it('una base sin movimiento_divisa ni tarjeta.dolares carga como sin dólares', async () => {
    const { cliente } = clienteConTablas((tabla, select) => {
      if (tabla === 'movimiento_divisa') {
        return { data: null, error: { code: '42P01', message: 'relation does not exist' } }
      }
      if (tabla === 'tarjeta' && select.includes('dolares')) {
        return { data: null, error: { code: '42703', message: 'column dolares does not exist' } }
      }
      if (tabla === 'tarjeta') {
        return {
          data: [{ pasivo_id: UUID, ultimos_4: '4521', dia_corte: 5, dia_pago: 10 }],
          error: null,
        }
      }
      if (tabla === 'pasivo') {
        return {
          data: [{ id: UUID, tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: null, seq: 1 }],
          error: null,
        }
      }
      return { data: [], error: null }
    })

    const datos = await crearRemotoObligaciones(cliente).leer('hogar')
    expect(datos.movimientosDivisa).toEqual([])
    expect(datos.pasivos[0]).not.toHaveProperty('dolares')
  })

  it('una copia local vieja (sin movimientosDivisa) produce la agenda sin dólares', async () => {
    const datos: DatosObligaciones = {
      miembros: [{ id: 'camila', nombre: 'Camila' }],
      categorias: [],
      medios: [],
      pasivos: [{ id: 'visa', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: 'camila', ultimos_4: null }],
      planes: [],
      cuotas: [],
      costos: [],
      pagos: [],
      obligaciones: [],
      compras: [],
    }
    let n = 0
    const controlador = crearControladorObligaciones({
      port: {
        async cargar() {
          return structuredClone(datos)
        },
        async enviar() {
          return { estado: 'aplicado' as const }
        },
        async eliminarPasivo() {
          return { accion: 'eliminado' as const }
        },
        async leerPreferencia() {
          return null
        },
        async guardarPreferencia() {},
      },
      alcance: { hogarId: 'hogar', miembroId: 'camila' },
      ahora: () => new Date('2026-12-15T15:00:00Z'),
      nuevoId: () => `id-${++n}`,
    })
    const agenda = await controlador.cargarMes('2026-12')
    expect(agenda.totalDeudaDolares).toBeUndefined()
    expect(agenda.pasivos?.[0]).not.toHaveProperty('dolares')
  })
})

describe('compra en dólares en cola antes de sincronizar (E12, S4)', () => {
  const entrada: EntradaLoteCompra = {
    hogarId: 'hogar',
    actorId: 'santiago',
    fecha: '2026-12-05',
    descripcion: 'Compra en dólares',
    monto: 1_400_000,
    categoriaId: 'cat-hogar',
    ambito: 'hogar',
    pago: {
      tipo: 'tarjeta',
      pasivoId: 'visa',
      ambito: 'hogar',
      nCuotas: 1,
      diaCorte: 5,
      diaPago: 10,
      tasa: null,
      pagoLibre: false,
      dolares: true,
    },
    factura: null,
    alias: null,
    dolares: { centavos: centavosUsd(35_000) },
  }

  it('se muestra una vez con su COP y conserva los dos números antes del envío', () => {
    let n = 0
    const lote: LoteCompraEnOutbox = construirLoteCompra(entrada, () => `id-${++n}`)
    expect(lote.filas.movimiento_divisa?.[0]?.centavos).toBe(35_000)
    expect(lote.filas.compra[0].monto_total).toBe(1_400_000)

    const pendiente: EntradaOutbox = {
      loteId: lote.lote_id,
      creadoEn: '2026-12-05T15:00:00.000Z',
      lote,
      estado: 'pendiente',
      motivo: null,
    }
    const base: DatosGastos = {
      compras: [],
      categorias: [{ id: 'cat-hogar', nombre: 'Hogar', icono: null, orden: 1, activa: true }],
      medios: [],
      pasivos: [{ id: 'visa', nombre: 'Visa', tipo: 'tarjeta', ambito: 'hogar', owner_miembro_id: null }],
      planes: [],
      miembros: [{ id: 'santiago', nombre: 'Santiago' }],
      movimientosDivisa: [],
    }
    const combinado = combinarPendientesGastos(base, [pendiente], 'hogar', 'santiago')
    expect(combinado.compras.filter((compra) => compra.id === lote.filas.compra[0].id)).toHaveLength(1)
    expect(combinado.compras[0]?.monto_total).toBe(1_400_000)
    expect(combinado.movimientosDivisa?.[0]?.centavos).toBe(35_000)
  })
})

describe('editar_pasivo con la opción de dólares (E1)', () => {
  it('envía `dolares` dentro de tarjeta', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }))
    const cliente = { from: () => { throw new Error('no debe leer tablas') }, rpc }
    const remoto = crearRemotoObligaciones(cliente as unknown as SupabaseClient)
    await remoto.editarPasivo?.({
      pasivoId: UUID,
      baseSeq: 3,
      tarjeta: { dolares: false },
    })
    expect(rpc).toHaveBeenCalledWith(
      'editar_pasivo',
      expect.objectContaining({
        p_datos: expect.objectContaining({ dolares: false }),
      }),
    )
  })

  it('traduce los dos bloqueos nuevos de editar_pasivo', async () => {
    const cliente = (texto: string) => {
      const rpc = vi.fn(async () => ({
        data: null,
        error: { code: '22023', message: texto },
      }))
      return crearRemotoObligaciones(
        { from: () => { throw new Error('no debe leer tablas') }, rpc } as unknown as SupabaseClient,
      )
    }
    await expect(
      cliente('apaga primero la deuda en dólares').editarPasivo?.({
        pasivoId: UUID,
        baseSeq: 3,
        tarjeta: { dolares: false },
      }),
    ).rejects.toThrow('Apaga primero la deuda en dólares.')
    await expect(
      cliente('activa primero el pago libre').editarPasivo?.({
        pasivoId: UUID,
        baseSeq: 3,
        tarjeta: { pagoLibre: false },
      }),
    ).rejects.toThrow('Activa primero el pago libre cada mes.')
  })

  it('explica el rechazo de apagar los dólares con deuda, sin texto crudo', async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: '22023', message: 'la deuda en dólares no está en cero' },
    }))
    const cliente = { from: () => { throw new Error('no debe leer tablas') }, rpc }
    const remoto = crearRemotoObligaciones(cliente as unknown as SupabaseClient)
    await expect(
      remoto.editarPasivo?.({ pasivoId: UUID, baseSeq: 3, tarjeta: { dolares: false } }),
    ).rejects.toThrow('No puedes quitar los dólares mientras la deuda en dólares no esté en cero.')
  })
})

describe('tarjeta con los dólares apagados (E1, E7)', () => {
  const mensaje = 'Esta tarjeta tiene los dólares apagados. Actívalos para hacer este cambio.'

  it('al eliminar un pago en dólares', async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: '22023', message: 'la tarjeta no tiene deuda en dólares' },
    }))
    const remoto = crearRemotoObligaciones(
      { from: () => { throw new Error('no debe leer tablas') }, rpc } as unknown as SupabaseClient,
    )
    await expect(remoto.eliminarPagoDivisa?.(UUID)).rejects.toThrow(mensaje)
  })

  it('al ajustar el saldo en dólares', async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: '22023', message: 'la tarjeta no tiene deuda en dólares' },
    }))
    const remoto = crearRemotoObligaciones(
      { from: () => { throw new Error('no debe leer tablas') }, rpc } as unknown as SupabaseClient,
    )
    await expect(
      remoto.actualizarSaldoDivisa?.({
        pasivoId: UUID,
        saldoVisto: centavosUsd(0),
        saldoNuevo: centavosUsd(100),
        id: UUID,
        fecha: '2026-12-01',
      }),
    ).rejects.toThrow(mensaje)
  })

  it('al anular una compra en dólares', async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: '22023', message: 'la tarjeta no tiene deuda en dólares' },
    }))
    const remoto = crearRemotoGastos(
      { from: () => { throw new Error('no debe leer tablas') }, rpc } as unknown as SupabaseClient,
    )
    await expect(remoto.anularCompra(UUID)).rejects.toThrow(mensaje)
  })
})

describe('anular una compra en dólares ya pagada (E7)', () => {
  it('usa el mismo mensaje que una compra sin calendario', async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: '23514', message: 'el pago supera la deuda en dólares de su fecha' },
    }))
    const cliente = { from: () => { throw new Error('no debe leer tablas') }, rpc }
    const remoto = crearRemotoGastos(cliente as unknown as SupabaseClient)
    await expect(remoto.anularCompra(UUID)).rejects.toThrow(
      'Ya pagaste parte de esta deuda. Corrige el pago antes de eliminar la compra.',
    )
  })
})

describe('P6: el texto de la tarjeta manda en mapearErrorDivisaRpc', () => {
  const mensaje = 'Esta tarjeta tiene los dólares apagados. Actívalos para hacer este cambio.'
  function remoto(code: string) {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code, message: 'la tarjeta no tiene deuda en dólares' },
    }))
    return crearRemotoObligaciones(
      { from: () => { throw new Error('no debe leer tablas') }, rpc } as unknown as SupabaseClient,
    )
  }
  for (const code of ['23514', '22023']) {
    it(`editarPagoDivisa con ${code}`, async () => {
      await expect(
        remoto(code).editarPagoDivisa?.({
          pagoDivisaId: UUID,
          baseSeq: 1,
          centavos: centavosUsd(100),
          montoCop: 1,
          fecha: '2026-12-01',
          medioId: UUID,
          periodoCubierto: null,
          nota: '',
          incluirEnGastos: false,
          categoriaGastoId: null,
        }),
      ).rejects.toThrow(mensaje)
    })
    it(`eliminarPagoDivisa con ${code}`, async () => {
      await expect(remoto(code).eliminarPagoDivisa?.(UUID)).rejects.toThrow(mensaje)
    })
    it(`actualizarSaldoDivisa con ${code}`, async () => {
      await expect(
        remoto(code).actualizarSaldoDivisa?.({
          pasivoId: UUID,
          saldoVisto: centavosUsd(0),
          saldoNuevo: centavosUsd(100),
          id: UUID,
          fecha: '2026-12-01',
        }),
      ).rejects.toThrow(mensaje)
    })
  }
})

describe('errores de las RPC de dólares (E6)', () => {
  function remotoConCodigo(code: string, message = 'raw database text') {
    const cliente = {
      from: () => {
        throw new Error('no debe leer tablas')
      },
      rpc: vi.fn(async () => ({ data: null, error: { code, message } })),
    }
    return crearRemotoObligaciones(cliente as unknown as SupabaseClient)
  }

  it('un conflicto de versión pide volver a abrir el pago, sin texto crudo', async () => {
    const remoto = remotoConCodigo('PT409')
    await expect(
      remoto.eliminarPagoDivisa?.('pago'),
    ).rejects.toThrow('El pago cambió en otro dispositivo: vuelve a abrirlo.')
  })

  it('una función que aún no existe se explica en español', async () => {
    const remoto = remotoConCodigo('PGRST202')
    await expect(
      remoto.actualizarSaldoDivisa?.({ pasivoId: 'visa', saldoVisto: centavosUsd(0), saldoNuevo: centavosUsd(1), id: 'x', fecha: '2026-12-01' }),
    ).rejects.toThrow('Esta función aún no está disponible. Intenta más tarde.')
  })

  it('un pago que supera la deuda en dólares usa el mensaje del libro', async () => {
    const remoto = remotoConCodigo('23514', 'el pago supera la deuda en dólares de su fecha')
    await expect(remoto.eliminarPagoDivisa?.('pago')).rejects.toThrow(
      'El pago en dólares supera la deuda en dólares a esa fecha.',
    )
  })
})


describe('P1: códigos de tabla o columna ausente por puerto', () => {
  const codigos = ['42P01', 'PGRST205', '42703'] as const
  const mensaje = 'no existe'

  for (const codigo of codigos) {
    it(`Obligaciones carga con ${codigo}`, async () => {
      const { cliente } = clienteConTablas((tabla) =>
        tabla === 'movimiento_divisa'
          ? { data: null, error: { code: codigo, message: mensaje } }
          : { data: [], error: null },
      )
      const datos = await crearRemotoObligaciones(cliente).leer('hogar')
      expect(datos.movimientosDivisa).toEqual([])
    })

    it(`Gastos carga con ${codigo}`, async () => {
      const { cliente } = clienteConTablas((tabla) =>
        tabla === 'movimiento_divisa'
          ? { data: null, error: { code: codigo, message: mensaje } }
          : { data: [], error: null },
      )
      const datos = await crearRemotoGastos(cliente).leer('hogar')
      expect(datos.movimientosDivisa).toEqual([])
    })

    it(`Balance carga con ${codigo}`, async () => {
      const { cliente } = clienteConTablas((tabla) => {
        if (tabla === 'movimiento_divisa') {
          return { data: null, error: { code: codigo, message: mensaje } }
        }
        if (tabla === 'hogar') {
          return { data: { id: UUID, nombre: 'Casa', mostrar_pct_ingreso: false, seq: 1 }, error: null }
        }
        return { data: [], error: null }
      })
      const datos = await crearRemotoBalance(cliente).leer('hogar')
      expect(datos.movimientosDivisa).toEqual([])
    })
  }

  for (const codigo of ['42P01', '42703', 'PGRST205'] as const) {
    it(`el catálogo de compras cae al select sin dolares con ${codigo}`, async () => {
      const { cliente, llamadas } = clienteConTablas((tabla, select) => {
        if (tabla === 'tarjeta') {
          return select.includes('dolares')
            ? { data: null, error: { code: codigo, message: mensaje } }
            : { data: [{ pasivo_id: UUID, ultimos_4: '4521', dia_corte: 5, dia_pago: 10 }], error: null }
        }
        return { data: [], error: null }
      })
      await expect(crearRemotoSupabase(cliente).leerCatalogo('hogar')).resolves.toBeTruthy()
      expect(llamadas.filter((l) => l.tabla === 'tarjeta')).toHaveLength(2)
    })
  }
})

describe('P6: el texto manda sobre 23514', () => {
  it('la tarjeta sin dolares no se confunde con un sobrepago', async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: '23514', message: 'la tarjeta no tiene deuda en dólares' },
    }))
    const remoto = crearRemotoObligaciones(
      { from: () => { throw new Error('no debe leer tablas') }, rpc } as unknown as SupabaseClient,
    )
    await expect(
      remoto.editarPasivo?.({ pasivoId: UUID, baseSeq: 3, tarjeta: { dolares: false } }),
    ).rejects.toThrow('Esta tarjeta tiene los dólares apagados. Actívalos para hacer este cambio.')
  })
})

describe('N4: capacidad de dolares de la base', () => {
  const mensaje = 'no existe'
  it('marca la capacidad en falso cuando falta la columna', async () => {
    const { cliente } = clienteConTablas((tabla, select) =>
      tabla === 'tarjeta' && select.includes('dolares')
        ? { data: null, error: { code: '42703', message: mensaje } }
        : { data: [], error: null },
    )
    const datos = await crearRemotoObligaciones(cliente).leer('hogar')
    expect(datos.capacidades?.dolares).toBe(false)
  })

  it('marca la capacidad en verdadero cuando la columna existe', async () => {
    const { cliente } = clienteConTablas(() => ({ data: [], error: null }))
    const datos = await crearRemotoObligaciones(cliente).leer('hogar')
    expect(datos.capacidades?.dolares).toBe(true)
  })
})
