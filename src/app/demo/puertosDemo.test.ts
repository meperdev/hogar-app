import { expect, it } from 'vitest'
import { construirLoteItemListaSeccion } from '../../domain/loteLista'
import { crearDatosDemo } from './datosDemo'
import { crearPuertoListaDemo } from './puertosDemo'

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
