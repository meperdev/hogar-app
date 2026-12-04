import { expect, it } from 'vitest'
import { centavosUsd } from '../../domain/dolares'
import { clavePreferenciaIncluirPersonales, crearControladorObligaciones } from '../controladorObligaciones'
import { construirLoteEditarMascota } from '../../domain/loteMascotas'
import { construirLoteItemListaSeccion } from '../../domain/loteLista'
import { crearDatosDemo } from './datosDemo'
import {
  crearPuertoBalanceDemo,
  crearPuertoGastosDemo,
  crearPuertoListaDemo,
  crearPuertoMascotasDemo,
  crearPuertoObligacionesDemo,
} from './puertosDemo'

it('S3: demo advances version and rejects a stale move', async () => {
  const datos = crearDatosDemo()
  const port = crearPuertoListaDemo(datos)
  const item = (await port.leer()).items[0]!
  const mover = (seccion: 'bebidas' | 'despensa') =>
    construirLoteItemListaSeccion(
      { hogarId: datos.hogar.id, items: [{ id: item.id, seq: item.seq, seccion }] },
      () => crypto.randomUUID(),
    )
  expect(await port.enviarLote(mover('bebidas'))).toMatchObject({ estado: 'aplicado' })
  expect(await port.enviarLote(mover('despensa'))).toMatchObject({
    estado: 'rechazado',
    motivo: 'conflicto',
  })
})

it('S7: la demo conserva el color de una mascota creada por el puerto', async () => {
  const datos = crearDatosDemo()
  const port = crearPuertoMascotasDemo(datos)
  await port.enviarLote({
    lote_id: crypto.randomUUID(),
    hogar_id: datos.hogar.id,
    schema_version: 1,
    tipo: 'mascota',
    filas: {
      mascota: [
        {
          id: crypto.randomUUID(),
          nombre: 'Nieve',
          especie: 'gato',
          fecha_nacimiento: null,
          color: 'blanco',
          colores: ['blanco'],
          activa: true,
        },
      ],
    },
  })

  const vista = await port.leer()
  expect(vista.mascotas.find((m) => m.nombre === 'Nieve')?.colores).toEqual(['blanco'])
})

it('S10: los puertos demo comparten la preferencia de gastos personales entre pantallas', async () => {
  const datos = crearDatosDemo()
  const miembroId = datos.hogar.miembros[0]!.id
  const clave = clavePreferenciaIncluirPersonales(miembroId)
  const gastos = crearPuertoGastosDemo(datos)
  const balance = crearPuertoBalanceDemo(datos, { miembroId })

  await gastos.guardarPreferencia(clave, 'true')

  await expect(balance.leerPreferencia(clave)).resolves.toBe('true')
  await expect(gastos.leerPreferencia(clave)).resolves.toBe('true')
})

it('S13: la demo edita una mascota y rechaza una versión vencida', async () => {
  const datos = crearDatosDemo()
  const port = crearPuertoMascotasDemo(datos)
  const luna = (await port.leer()).mascotas.find((m) => m.id === 'mascota-luna')!
  const baseSeq = luna.seq

  const editar = (nombre: string, baseSeq: number) =>
    construirLoteEditarMascota(
      {
        hogarId: datos.hogar.id,
        mascotaId: luna.id,
        nombre,
        especie: 'gato',
        colores: ['gris'],
        baseSeq,
      },
      () => crypto.randomUUID(),
    )

  expect(await port.enviarLote(editar('Luna María', baseSeq))).toMatchObject({
    estado: 'aplicado',
  })
  const editada = (await port.leer()).mascotas.find((m) => m.id === luna.id)!
  expect(editada).toMatchObject({ nombre: 'Luna María', especie: 'gato', colores: ['gris'] })
  expect(editada.seq).toBeGreaterThan(baseSeq)

  expect(await port.enviarLote(editar('Luna Sol', baseSeq))).toMatchObject({
    estado: 'rechazado',
    motivo: 'conflicto',
  })
  expect((await port.leer()).mascotas.find((m) => m.id === luna.id)?.nombre).toBe('Luna María')
})

it('demo T3: hay una tarjeta visible en cada estado de dólares', async () => {
  const ahora = () => new Date('2026-12-03T17:00:00Z')
  const datos = crearDatosDemo(ahora)
  const miembroId = datos.hogar.miembros[0]!.id
  const port = crearPuertoObligacionesDemo(datos, { miembroId })
  const controlador = crearControladorObligaciones({
    port,
    alcance: { hogarId: datos.hogar.id, miembroId },
    ahora,
    nuevoId: () => crypto.randomUUID(),
  })
  const agenda = await controlador.cargarMes(datos.periodo)
  const tarjeta = (pasivoId: string) =>
    [...agenda.vencidas, ...agenda.pendientes, ...agenda.pagadas].find(
      (item) => item.tipo === 'tarjeta' && item.pasivoId === pasivoId,
    ) as Extract<(typeof agenda.vencidas)[number], { tipo: 'tarjeta' }> | undefined
  const pasivo = (pasivoId: string) =>
    agenda.pasivos?.find((p) => p.pasivoId === pasivoId)

  // Ambas deudas abiertas, sin pagos del mes.
  expect(tarjeta('pas-krediya')?.estado).not.toBe('pagada')
  expect(tarjeta('pas-krediya')?.falta ?? null).toBeNull()
  expect(pasivo('pas-krediya')?.dolares?.saldoCentavos).not.toBeUndefined()

  // Solo pesos pagados: falta pagar dólares y el saldo largo se ve aparte.
  expect(tarjeta('pas-dollarcity')?.falta).toBe('dolares')
  expect(tarjeta('pas-dollarcity')?.pagosDolares).toHaveLength(0)
  expect(pasivo('pas-dollarcity')?.dolares?.saldoCentavos).toBe(centavosUsd(1_234_567))

  // Solo dólares pagados: falta pagar pesos.
  expect(tarjeta('pas-alkosto')?.falta).toBe('pesos')
  expect(tarjeta('pas-alkosto')?.pagosDolares?.length).toBeGreaterThan(0)

  // Ambas pagadas.
  expect(tarjeta('pas-dos-pagos')?.estado).toBe('pagada')

  // Deuda en dólares en cero.
  expect(pasivo('pas-usd-cero')?.dolares?.saldoCentavos).toBe(centavosUsd(0))

  // Ningún pago con fecha posterior a hoy (los saldos y estados salen de hoy).
  const pagos = [...datos.pagos, ...datos.movimientosDivisa.filter((m) => m.tipo === 'pago')]
  expect(pagos.filter((pago) => pago.fecha > datos.hoy)).toEqual([])
})
