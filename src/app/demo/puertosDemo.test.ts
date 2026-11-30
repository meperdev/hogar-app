import { expect, it } from 'vitest'
import { clavePreferenciaIncluirPersonales } from '../controladorObligaciones'
import { construirLoteEditarMascota } from '../../domain/loteMascotas'
import { construirLoteItemListaSeccion } from '../../domain/loteLista'
import { crearDatosDemo } from './datosDemo'
import {
  crearPuertoBalanceDemo,
  crearPuertoGastosDemo,
  crearPuertoListaDemo,
  crearPuertoMascotasDemo,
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
