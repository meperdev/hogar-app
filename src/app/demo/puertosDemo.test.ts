import { expect, it } from 'vitest'
import { construirLoteItemListaSeccion } from '../../domain/loteLista'
import { crearDatosDemo } from './datosDemo'
import { crearPuertoListaDemo, crearPuertoMascotasDemo } from './puertosDemo'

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
          activa: true,
        },
      ],
    },
  })

  const vista = await port.leer()
  expect(vista.mascotas.find((m) => m.nombre === 'Nieve')?.color).toBe('blanco')
})
