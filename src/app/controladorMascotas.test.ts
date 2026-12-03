import { describe, expect, it, vi } from 'vitest'
import type { EntradaEditarMascota } from './mascotas'
import {
  crearControladorMascotas,
  ErrorMascotas,
  type DatosDespensa,
  type MascotasPort,
} from './controladorMascotas'

let seq = 0
const nuevoId = () => `01950000-0000-7000-8000-${String(++seq).padStart(12, '0')}`
const alcance = { hogarId: 'h-1', miembroId: 'm-santiago' }
const ahora = () => new Date('2026-11-22T15:00:00Z')

function datosBase(): DatosDespensa {
  return {
    mascotas: [
      { id: 'mas-luna', nombre: 'Luna', especie: 'perro', fechaNacimiento: null, colores: [], activa: true, seq: 5 },
      { id: 'mas-milo', nombre: 'Milo', especie: 'gato', fechaNacimiento: null, colores: [], activa: true, seq: 8 },
      { id: 'mas-toby', nombre: 'Toby', especie: 'perro', fechaNacimiento: null, colores: [], activa: false, seq: 9 },
    ],
    items: [
      {
        id: 'it-conc',
        mascotaId: 'mas-luna',
        nombre: 'Concentrado adulto 12 kg',
        tipo: 'comida',
        categoriaId: 'cat-mascotas',
        frecuenciaDias: 35,
        umbralAlertaPct: 20,
        montoHabitual: 165_000,
        activo: true,
      },
      {
        id: 'it-arena',
        mascotaId: 'mas-milo',
        nombre: 'Arena sanitaria 10 kg',
        tipo: 'higiene',
        categoriaId: 'cat-mascotas',
        frecuenciaDias: 25,
        umbralAlertaPct: 20,
        montoHabitual: 42_000,
        activo: true,
      },
      {
        id: 'it-viejo',
        mascotaId: 'mas-toby',
        nombre: 'Vitaminas',
        tipo: 'salud',
        categoriaId: 'cat-mascotas',
        frecuenciaDias: 30,
        umbralAlertaPct: 20,
        montoHabitual: 50_000,
        activo: false,
      },
    ],
    observaciones: [
      {
        id: 'obs-1',
        itemDespensaId: 'it-conc',
        compraId: null,
        fecha: '2026-11-22',
        nivelPct: 15,
        origen: 'ajuste',
        ambito: 'hogar',
      },
      {
        id: 'obs-2',
        itemDespensaId: 'it-arena',
        compraId: 'comp-arena',
        fecha: '2026-11-11',
        nivelPct: 100,
        origen: 'compra',
        ambito: 'hogar',
      },
    ],
    compras: [
      {
        id: 'comp-1',
        fecha: '2026-11-15',
        descripcion: 'Concentrado Milo',
        montoTotal: 68_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: 'mas-milo',
        itemDespensaId: null,
      },
      {
        id: 'comp-arena',
        fecha: '2026-11-11',
        descripcion: 'Arena sanitaria 10 kg',
        montoTotal: 42_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: 'mas-milo',
        itemDespensaId: 'it-arena',
      },
      {
        id: 'comp-vet',
        fecha: '2026-11-08',
        descripcion: 'Vacuna Luna',
        montoTotal: 115_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: 'mas-luna',
        itemDespensaId: null,
      },
      {
        id: 'comp-comp',
        fecha: '2026-11-14',
        descripcion: 'Shampoo y bolsas',
        montoTotal: 20_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: null,
        itemDespensaId: null,
      },
      // Excluidas
      {
        id: 'comp-taxi',
        fecha: '2026-11-08',
        descripcion: 'Taxi veterinaria',
        montoTotal: 18_000,
        categoriaId: 'cat-transporte',
        ambito: 'hogar',
        mascotaId: 'mas-luna',
        itemDespensaId: null,
      },
      {
        id: 'comp-pers',
        fecha: '2026-11-16',
        descripcion: 'Correa personal',
        montoTotal: 35_000,
        categoriaId: 'cat-mascotas',
        ambito: 'personal',
        mascotaId: 'mas-luna',
        itemDespensaId: null,
      },
      // Diciembre para probar mascota archivada
      {
        id: 'comp-toby',
        fecha: '2026-12-01',
        descripcion: 'Control Toby',
        montoTotal: 90_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: 'mas-toby',
        itemDespensaId: null,
      },
    ],
    categorias: [
      { id: 'cat-mascotas', nombre: 'Mascotas' },
      { id: 'cat-transporte', nombre: 'Transporte' },
    ],
    medios: [
      { id: 'med-comun', nombre: 'Cuenta común', tipo: 'medio', ambito: null },
      {
        id: 'tar-visa',
        nombre: 'Visa hogar',
        tipo: 'tarjeta',
        ambito: 'hogar',
        ultimos4: '4521',
        diaCorte: 25,
        diaPago: 10,
        tasa: null,
        pagoLibre: false,
      },
    ],
  }
}

function crearPuertoMock(datos = datosBase()): {
  port: MascotasPort
  enviarLote: ReturnType<typeof vi.fn>
} {
  let snapshot: DatosDespensa | null = null
  const enviarLote = vi.fn(async () => ({ estado: 'aplicado' as const }))
  const port: MascotasPort = {
    leer: vi.fn(async () => datos),
    leerInstantanea: vi.fn(async () => snapshot),
    guardarInstantanea: vi.fn(async (d) => {
      snapshot = d
    }),
    enviarLote,
  }
  return { port, enviarLote }
}

describe('controladorMascotas', () => {
  it('deriva otro mes del último snapshot sin volver al puerto (S11)', async () => {
    const { port } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    const leer = vi.spyOn(port, 'leer')

    await ctrl.cargar('2026-11')
    expect(leer).toHaveBeenCalledTimes(1)

    const diciembre = ctrl.vistaEnCache!('2026-12')
    expect(diciembre?.periodo).toBe('2026-12')
    expect(diciembre?.gastoMes.total).toBe(90_000)
    expect(diciembre?.sinConexion).toBe(false)
    expect(leer).toHaveBeenCalledTimes(1)
  })

  it('no tiene vista en caché antes de la primera carga', () => {
    const { port } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    expect(ctrl.vistaEnCache!('2026-11')).toBeNull()
  })

  it('carga vista online con alerta primero, gasto reconciliado $245.000 y conserva mascotas inactivas para histórico', async () => {
    const { port } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })

    const vista = await ctrl.cargar('2026-11')
    expect(vista.sinConexion).toBe(false)
    expect(vista.gastoMes.total).toBe(245_000)
    expect(vista.gastoMes.sinEtiqueta).toBe(20_000)
    expect(vista.mascotasActivas.map((m) => m.nombre)).toEqual(['Luna', 'Milo'])
    expect(vista.items.map((e) => e.item.id)).toEqual(['it-conc', 'it-arena'])
    expect(vista.items[0]).toMatchObject({ alerta: true, nivelActual: 15, diasRestantes: 5 })

    const dic = await ctrl.cargar('2026-12')
    expect(dic.gastoMes.porMascota).toEqual([{ mascotaId: 'mas-toby', nombre: 'Toby', monto: 90_000 }])
  })

  it('usa instantánea offline cuando falla la lectura remota', async () => {
    const datos = datosBase()
    const { port } = crearPuertoMock(datos)
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })

    await ctrl.cargar('2026-11')
    vi.mocked(port.leer).mockRejectedValueOnce(new Error('Sin red'))

    const offline = await ctrl.cargar('2026-11')
    expect(offline.sinConexion).toBe(true)
    expect(offline.gastoMes.total).toBe(245_000)
  })

  it('crea mascota, insumo y ajuste de nivel y mapea rechazos del servidor', async () => {
    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })

    await ctrl.crearMascota({ nombre: 'Nala', especie: 'gato', fechaNacimiento: null, colores: ['negro'] })
    expect(enviarLote).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tipo: 'mascota',
        filas: { mascota: [expect.objectContaining({ colores: ['negro'] })] },
      }),
    )

    await ctrl.crearInsumo({
      nombre: 'Antipulgas',
      mascotaId: null,
      tipo: 'salud',
      categoriaId: 'cat-mascotas',
      frecuenciaDias: 30,
      umbralAlertaPct: 20,
      montoHabitual: 95_000,
    })
    expect(enviarLote).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: 'item_despensa' }),
    )

    await ctrl.ajustarNivel({ itemDespensaId: 'it-conc', nivelPct: 0 })
    expect(enviarLote).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tipo: 'ajuste_nivel',
        filas: {
          nivel_despensa: [expect.objectContaining({ compra_id: null, nivel_pct: 0, origen: 'ajuste' })],
        },
      }),
    )

    enviarLote.mockResolvedValueOnce({
      estado: 'rechazado',
      motivo: 'invalido',
      detalle: 'una compra personal no actualiza el monto habitual compartido',
    })
    await expect(
      ctrl.recomprar({
        itemId: 'it-conc',
        mascotaId: 'mas-luna',
        fecha: '2026-11-22',
        descripcion: 'Concentrado adulto 12 kg · Luna',
        monto: 165_000,
        ambito: 'hogar',
        medioId: 'med-comun',
        cuotas: 1,
        actualizarMontoHabitual: false,
      }),
    ).rejects.toThrow(ErrorMascotas)

    enviarLote.mockResolvedValueOnce({
      estado: 'rechazado',
      motivo: 'duplicado',
      detalle: 'lote_id usado por otra operación',
    })
    await expect(
      ctrl.recomprar({
        itemId: 'it-conc',
        mascotaId: 'mas-luna',
        fecha: '2026-11-22',
        descripcion: 'Concentrado adulto 12 kg · Luna',
        monto: 165_000,
        ambito: 'hogar',
        medioId: 'med-comun',
        cuotas: 1,
        actualizarMontoHabitual: false,
      }),
    ).rejects.toThrow('Ese envío ya se usó en otra operación. Intenta de nuevo.')
  })

  it('envía recompra a cuotas sin doble conteo y bloquea actualizar monto_habitual en personal (I23)', async () => {    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })

    await ctrl.recomprar({
      itemId: 'it-conc',
      mascotaId: 'mas-luna',
      fecha: '2026-11-22',
      descripcion: 'Concentrado adulto 12 kg',
      monto: 180_000,
      ambito: 'hogar',
      medioId: 'tar-visa',
      cuotas: 3,
      actualizarMontoHabitual: true,
    })

    expect(enviarLote).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tipo: 'recompra',
        actualizar_monto_habitual: true,
        filas: expect.objectContaining({
          compra: [expect.objectContaining({ pago_tipo: 'financiado', monto_total: 180_000 })],
          cuota: expect.arrayContaining([
            expect.objectContaining({ numero: 1, capital: 60_000 }),
          ]),
          nivel_despensa: [expect.objectContaining({ nivel_pct: 100, origen: 'compra' })],
        }),
      }),
    )

    await expect(
      ctrl.recomprar({
        itemId: 'it-conc',
        mascotaId: 'mas-luna',
        fecha: '2026-11-22',
        descripcion: 'Concentrado personal',
        monto: 180_000,
        ambito: 'personal',
        medioId: 'med-comun',
        cuotas: 1,
        actualizarMontoHabitual: true,
      }),
    ).rejects.toThrow(ErrorMascotas)
  })
})

describe('controladorMascotas: editar una mascota (S13)', () => {
  const edicion: EntradaEditarMascota = {
    mascotaId: 'mas-luna',
    nombre: '  Luna María  ',
    especie: 'gato' as const,
    colores: ['gris'],
    baseSeq: 5,
  }

  it('aplica el cambio al instante y envía el lote con el base_seq que recibió', async () => {
    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    const resultado = await ctrl.editarMascota(edicion)

    expect(resultado).toEqual({ estado: 'guardado' })
    expect(enviarLote).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tipo: 'mascota_editar',
        filas: {
          mascota: [
            {
              id: 'mas-luna',
              nombre: 'Luna María',
              especie: 'gato',
              color: 'gris',
              colores: ['gris'],
              base_seq: 5,
            },
          ],
        },
      }),
    )
    // Local primero: la vista ya en caché muestra el nombre nuevo.
    expect(ctrl.vistaEnCache!('2026-11')?.mascotas.find((m) => m.id === 'mas-luna')).toMatchObject({
      nombre: 'Luna María',
      especie: 'gato',
      colores: ['gris'],
    })
    // La copia local quedó con el cambio antes de la confirmación del servidor.
    await expect(port.leerInstantanea()).resolves.toMatchObject({
      mascotas: expect.arrayContaining([
        expect.objectContaining({ id: 'mas-luna', nombre: 'Luna María' }),
      ]),
    })
  })

  it('adopta el seq del recibo para que la próxima apertura del formulario use la versión nueva', async () => {
    const { port, enviarLote } = crearPuertoMock()
    enviarLote.mockResolvedValueOnce({
      estado: 'aplicado',
      filas: [{ tabla: 'mascota', id: 'mas-luna', seq: 12 }],
    })
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    await ctrl.editarMascota(edicion)

    expect(ctrl.vistaEnCache!('2026-11')?.mascotasActivas[0]?.seq).toBe(12)
  })

  it('un conflicto refresca la copia local y avisa sin dejar el cambio local', async () => {
    const { port, enviarLote } = crearPuertoMock()
    enviarLote.mockResolvedValueOnce({
      estado: 'rechazado',
      motivo: 'conflicto',
      detalle: 'la mascota cambió en el servidor',
    })
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')
    const leer = vi.spyOn(port, 'leer')
    leer.mockClear()

    const resultado = await ctrl.editarMascota(edicion)

    expect(resultado).toMatchObject({
      estado: 'conflicto',
      mensaje: 'La mascota cambió en otro dispositivo. Recargamos sus datos.',
      // La fila recargada vuelve para que el formulario abierto se rellene.
      mascota: { id: 'mas-luna', nombre: 'Luna', especie: 'perro', colores: [], seq: 5 },
    })
    expect(leer).toHaveBeenCalledTimes(1)
    expect(ctrl.vistaEnCache!('2026-11')?.mascotas.find((m) => m.id === 'mas-luna')).toMatchObject({
      nombre: 'Luna',
      especie: 'perro',
      colores: [],
    })
  })

  it('un fallo de red revierte el cambio local y devuelve error', async () => {
    const { port, enviarLote } = crearPuertoMock()
    enviarLote.mockRejectedValueOnce(new Error('Sin red'))
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    const resultado = await ctrl.editarMascota(edicion)

    expect(resultado).toEqual({
      estado: 'error',
      mensaje: 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
    })
    expect(ctrl.vistaEnCache!('2026-11')?.mascotas.find((m) => m.id === 'mas-luna')).toMatchObject({
      nombre: 'Luna',
      especie: 'perro',
      colores: [],
    })
  })

  it('mapea un rechazo del servidor y revierte el cambio local', async () => {
    const { port, enviarLote } = crearPuertoMock()
    enviarLote.mockResolvedValueOnce({
      estado: 'rechazado',
      motivo: 'invalido',
      detalle: 'mascota_nombre_check',
    })
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    const resultado = await ctrl.editarMascota(edicion)

    expect(resultado).toEqual({
      estado: 'error',
      mensaje: 'No pudimos guardar: mascota_nombre_check.',
    })
    expect(ctrl.vistaEnCache!('2026-11')?.mascotas.find((m) => m.id === 'mas-luna')?.nombre).toBe(
      'Luna',
    )
  })

  it('valida los campos con las reglas del alta antes de tocar la copia local', async () => {
    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    await expect(ctrl.editarMascota({ ...edicion, nombre: '   ' })).rejects.toThrow(ErrorMascotas)
    expect(enviarLote).not.toHaveBeenCalled()
  })

  it('no edita una mascota que ya no está en el hogar', async () => {
    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    const resultado = await ctrl.editarMascota({ ...edicion, mascotaId: 'mas-fantasma' })

    expect(resultado).toEqual({
      estado: 'error',
      mensaje: 'Esa mascota ya no está en el hogar.',
    })
    expect(enviarLote).not.toHaveBeenCalled()
  })

  it('rechaza un base_seq inválido sin tocar la copia local ni la red', async () => {
    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')
    const leer = vi.spyOn(port, 'leer')
    leer.mockClear()

    const resultado = await ctrl.editarMascota({ ...edicion, baseSeq: 0 })

    expect(resultado).toEqual({
      estado: 'error',
      mensaje: 'La mascota aún no está sincronizada. Intenta de nuevo.',
    })
    expect(leer).not.toHaveBeenCalled()
    expect(enviarLote).not.toHaveBeenCalled()
  })
})

it('S13: un conflicto seguido de una lectura fallida no conserva el borrador', async () => {
  const { port } = crearPuertoMock()
  const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
  await ctrl.cargar('2026-11')
  const antes = JSON.stringify(await port.leerInstantanea())
  vi.spyOn(port, 'leer').mockRejectedValueOnce(new Error('Sin red'))
  vi.spyOn(port, 'enviarLote').mockResolvedValueOnce({ estado: 'rechazado', motivo: 'conflicto' })
  const resultado = await ctrl.editarMascota({
    mascotaId: 'mas-luna',
    nombre: 'Luna borrador',
    especie: 'gato',
    colores: ['gris'],
    baseSeq: 5,
  })
  expect(JSON.stringify(await port.leerInstantanea())).toBe(antes)
  expect(ctrl.vistaEnCache!('2026-11')?.mascotas[0]?.nombre).toBe('Luna')
  expect(resultado).toMatchObject({ estado: 'conflicto' })
  expect(resultado).not.toMatchObject({ mensaje: expect.stringContaining('Recargamos sus datos') })
  expect(resultado).toMatchObject({ mensaje: expect.stringContaining('conexión') })
})

describe('controladorMascotas: eliminar mascota (S5)', () => {
  it('envía el lote con base_seq, la oculta de los filtros y conserva la fila histórica', async () => {
    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    const resultado = await ctrl.eliminarMascota({ mascotaId: 'mas-luna', baseSeq: 5 })

    expect(resultado).toEqual({ estado: 'guardado' })
    expect(enviarLote).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tipo: 'mascota_eliminar',
        filas: { mascota: [{ id: 'mas-luna', base_seq: 5 }] },
      }),
    )
    expect(ctrl.vistaEnCache!('2026-11')?.mascotasActivas.map((m) => m.id)).not.toContain('mas-luna')
    expect(ctrl.vistaEnCache!('2026-11')?.mascotas.find((m) => m.id === 'mas-luna')).toMatchObject({
      activa: false,
    })
  })

  it('restaura la mascota si el servidor rechaza por conflicto', async () => {
    const { port, enviarLote } = crearPuertoMock()
    enviarLote.mockResolvedValueOnce({ estado: 'rechazado', motivo: 'conflicto' })
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    const resultado = await ctrl.eliminarMascota({ mascotaId: 'mas-luna', baseSeq: 5 })

    expect(resultado).toMatchObject({ estado: 'conflicto' })
    expect(ctrl.vistaEnCache!('2026-11')?.mascotasActivas.map((m) => m.id)).toContain('mas-luna')
  })

  it('no elimina una mascota inactiva ni una que ya no existe', async () => {
    const { port, enviarLote } = crearPuertoMock()
    const ctrl = crearControladorMascotas({ port, alcance, ahora, nuevoId })
    await ctrl.cargar('2026-11')

    const inactiva = await ctrl.eliminarMascota({ mascotaId: 'mas-toby', baseSeq: 9 })
    const fantasma = await ctrl.eliminarMascota({ mascotaId: 'mas-fantasma', baseSeq: 1 })

    expect(inactiva).toMatchObject({ estado: 'error', mensaje: 'Esa mascota ya no está en el hogar.' })
    expect(fantasma).toMatchObject({ estado: 'error', mensaje: 'Esa mascota ya no está en el hogar.' })
    expect(enviarLote).not.toHaveBeenCalled()
  })
})
