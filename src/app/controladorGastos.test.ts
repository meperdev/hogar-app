import { describe, expect, it, vi } from 'vitest'
import { crearControladorGastos, type DatosGastos } from './controladorGastos'
import type { GastosPort } from './controladorGastos'
import { clavePreferenciaIncluirPersonales } from './controladorObligaciones'

const HOGAR = '01950000-0000-7000-8000-000000000010'
const ANA = '01950000-0000-7000-8000-000000000001'
const CAT_MERCADO = '01950000-0000-7000-8000-000000000101'
const CAT_CAFE = '01950000-0000-7000-8000-000000000102'
const CUENTA = '01950000-0000-7000-8000-000000000201'

function datosGastos(): DatosGastos {
  return {
    compras: [
      {
        id: '01950000-0000-7000-8000-000000000301',
        fecha: '2026-11-08',
        descripcion: 'Mercado de la semana',
        monto_total: 320_000,
        categoria_id: CAT_MERCADO,
        ambito: 'hogar',
        miembro_id: null,
        pago_tipo: 'contado',
        medio_de_pago_id: CUENTA,
        financiada_por_pasivo_id: null,
        obligacion_id: null,
        registrado_por: ANA,
        origen: 'manual',
      },
      {
        id: '01950000-0000-7000-8000-000000000302',
        fecha: '2026-11-20',
        descripcion: 'Juan Valdez',
        monto_total: 18_000,
        categoria_id: CAT_CAFE,
        ambito: 'personal',
        miembro_id: ANA,
        pago_tipo: 'contado',
        medio_de_pago_id: CUENTA,
        financiada_por_pasivo_id: null,
        obligacion_id: null,
        registrado_por: ANA,
        origen: 'manual',
      },
    ],
    categorias: [
      { id: CAT_MERCADO, nombre: 'Mercado', icono: 'mercado', orden: 1, activa: true },
      { id: CAT_CAFE, nombre: 'Entretenimiento', icono: 'entretenimiento', orden: 2, activa: true },
    ],
    medios: [{ id: CUENTA, nombre: 'Cuenta común', tipo: 'cuenta', activo: true }],
    pasivos: [],
    planes: [],
    miembros: [{ id: ANA, nombre: 'Ana' }],
  }
}

function crearPuerto(): GastosPort & {
  cargar: ReturnType<typeof vi.fn>
  preferencias: Map<string, string>
} {
  const preferencias = new Map<string, string>()
  return {
    cargar: vi.fn(async () => ({ datos: datosGastos(), sinConexion: false })),
    editarCompra: vi.fn(async () => {}),
    anularCompra: vi.fn(async () => {}),
    leerPreferencia: vi.fn(async (clave: string) => preferencias.get(clave) ?? null),
    guardarPreferencia: vi.fn(async (clave: string, valor: string) => {
      preferencias.set(clave, valor)
    }),
    preferencias,
  } as unknown as GastosPort & {
    cargar: ReturnType<typeof vi.fn>
    preferencias: Map<string, string>
  }
}

function crearControlador(port: GastosPort) {
  return crearControladorGastos({ port, alcance: { hogarId: HOGAR, miembroId: ANA } })
}

describe('controladorGastos · vista en caché (S11)', () => {
  it('deriva cualquier periodo y ámbito del último snapshot sin volver al puerto', async () => {
    const port = crearPuerto()
    const controlador = crearControlador(port)

    const hogar = await controlador.cargarMes('2026-11', 'hogar')
    expect(hogar.total).toBe(320_000)
    expect(port.cargar).toHaveBeenCalledTimes(1)

    // Another scope and another month come from the same raw snapshot.
    const personal = controlador.vistaEnCache!('2026-11', 'personal')
    expect(personal?.total).toBe(18_000)
    expect(personal?.ambito).toBe('personal')

    const octubre = controlador.vistaEnCache!('2026-10', 'todos')
    expect(octubre?.total).toBe(0)
    expect(octubre?.periodo).toBe('2026-10')

    const todos = controlador.vistaEnCache!('2026-11', 'todos')
    expect(todos?.total).toBe(338_000)
    expect(port.cargar).toHaveBeenCalledTimes(1)
  })

  it('no tiene vista antes de la primera carga', () => {
    const controlador = crearControlador(crearPuerto())
    expect(controlador.vistaEnCache!('2026-11', 'hogar')).toBeNull()
  })

  it('reemplaza el snapshot cuando el puerto devuelve datos nuevos', async () => {
    const port = crearPuerto()
    const controlador = crearControlador(port)
    await controlador.cargarMes('2026-11', 'hogar')

    const datos = datosGastos()
    datos.compras[0]!.monto_total = 400_000
    port.cargar.mockResolvedValueOnce({ datos, sinConexion: false })

    await controlador.cargarMes('2026-11', 'hogar')
    expect(controlador.vistaEnCache!('2026-11', 'hogar')?.total).toBe(400_000)
    expect(port.cargar).toHaveBeenCalledTimes(2)
  })
})

describe('controladorGastos · preferencia compartida de personales (S10)', () => {
  it('lee y guarda la preferencia con la misma clave que Balance y Obligaciones', async () => {
    const port = crearPuerto()
    const controlador = crearControlador(port)

    expect(await controlador.leerIncluirPersonales()).toBe(false)

    await controlador.guardarIncluirPersonales(true)
    expect(port.preferencias.get(clavePreferenciaIncluirPersonales(ANA))).toBe('true')
    expect(await controlador.leerIncluirPersonales()).toBe(true)

    await controlador.guardarIncluirPersonales(false)
    expect(port.preferencias.get(clavePreferenciaIncluirPersonales(ANA))).toBe('false')
    expect(await controlador.leerIncluirPersonales()).toBe(false)
  })

  it('recuerda el último valor leído o guardado para pintar sin esperar (sin micro corte)', async () => {
    const port = crearPuerto()
    port.preferencias.set(clavePreferenciaIncluirPersonales(ANA), 'true')
    const controlador = crearControlador(port)

    expect(controlador.incluirPersonalesConocido!()).toBeNull()
    await controlador.leerIncluirPersonales()
    expect(controlador.incluirPersonalesConocido!()).toBe(true)
    await controlador.guardarIncluirPersonales(false)
    expect(controlador.incluirPersonalesConocido!()).toBe(false)
  })
})

describe('logos elegidos', () => {
  it('lleva el logo del comercio y del medio a la vista', async () => {
    const puerto = crearPuerto()
    const datos = datosGastos()
    datos.medios[0]!.marca = 'nequi'
    datos.comercios = [
      { nombre: 'JUAN VALDEZ', activo: false, marca: 'd1' },
      { nombre: 'juan valdez', activo: true, marca: 'sin-logo' },
    ]
    datos.pasivos = [{ id: 'p-1', nombre: 'Préstamo', tipo: 'deuda' }]
    datos.pagosDeuda = [{ id: 'pg-1', pasivo_id: 'p-1', tipo: 'abono', monto: 1000, fecha: '2026-11-10',
      medio_de_pago_id: CUENTA, registrado_por: ANA, nota: null }]
    puerto.cargar.mockResolvedValue({ datos, sinConexion: false })
    const vista = await crearControladorGastos({
      port: puerto,
      alcance: { hogarId: HOGAR, miembroId: ANA },
    }).cargarMes('2026-11', 'todos')

    const marcas = Object.fromEntries(vista.movimientos.map((m) => [m.descripcion, m.marcaComercio]))
    expect(marcas['Juan Valdez']).toBe('sin-logo')
    expect(marcas['Mercado de la semana']).toBeUndefined()
    expect(vista.abonosDeuda?.[0]?.medioMarca).toBe('nequi')
  })

  async function marcaDeCompra(descripcion: string, comercios: NonNullable<DatosGastos['comercios']>) {
    const puerto = crearPuerto()
    const datos = datosGastos()
    datos.compras = [{ ...datos.compras[0]!, descripcion }]
    datos.comercios = comercios
    puerto.cargar.mockResolvedValue({ datos, sinConexion: false })
    const vista = await crearControladorGastos({
      port: puerto,
      alcance: { hogarId: HOGAR, miembroId: ANA },
    }).cargarMes('2026-11', 'todos')
    return vista.movimientos[0]?.marcaComercio
  }

  it('reconoce el comercio aunque la compra lleve una nota', async () => {
    const uber = [{ nombre: 'Uber', activo: true, marca: 'sin-logo' }]
    for (const descripcion of ['Uber', 'uber · Aeropuerto', 'Uber aeropuerto', 'UBER: regreso']) {
      expect(await marcaDeCompra(descripcion, uber)).toBe('sin-logo')
    }
    for (const descripcion of ['Uberlandia', 'Viaje en Uber', '']) {
      expect(await marcaDeCompra(descripcion, uber)).toBeUndefined()
    }
  })

  it('elige el nombre más largo, y una letra con tilde no corta la palabra', async () => {
    const lista = [
      { nombre: 'Uber', activo: true, marca: 'uber' },
      { nombre: 'Uber Eats', activo: true, marca: 'rappi' },
      { nombre: 'Caf', activo: true, marca: 'd1' },
    ]
    expect(await marcaDeCompra('Uber Eats · cena', lista)).toBe('rappi')
    expect(await marcaDeCompra('Café', lista)).toBeUndefined()
  })

  it('un comercio activo en automático manda sobre uno archivado con logo', async () => {
    expect(await marcaDeCompra('Uber', [
      { nombre: 'Uber', activo: true, marca: null },
      { nombre: 'Uber', activo: false, marca: 'sin-logo' },
    ])).toBeUndefined()
  })
})
