// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sesion } from './fundacion'
import { serviciosDemo, conRetardo } from './serviciosDemo'
import { RutasFundacion } from '../ui/RutasFundacion'

const raices: Root[] = []

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(async () => {
  await act(async () => {
    for (const raiz of raices.splice(0)) raiz.unmount()
  })
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

async function montar(rutaInicial: string) {
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => {
    raiz.render(
      <MemoryRouter initialEntries={[rutaInicial]}>
        <RutasFundacion servicios={serviciosDemo()} />
      </MemoryRouter>,
    )
  })
  for (let vuelta = 0; vuelta < 4; vuelta += 1) {
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 0))
    })
  }
  return { contenedor }
}

const RUTAS: ReadonlyArray<readonly [string, string]> = [
  ['/compra', 'Compra rápida'],
  ['/gastos', 'Gastos'],
  ['/obligaciones', 'Obligaciones'],
  ['/balance', 'Balance'],
  ['/mascotas', 'Mascotas'],
  ['/hogar', 'Casa Villa'],
  ['/ajustes', 'Ajustes y exportación'],
]

describe('serviciosDemo', () => {
  for (const [ruta, titulo] of RUTAS) {
    it(`monta ${ruta} con su pantalla real y sin la pantalla "Vacía"`, async () => {
      const { contenedor } = await montar(ruta)
      expect(contenedor.querySelector('h1')?.textContent).toBe(titulo)
      expect(contenedor.textContent).not.toContain('Sin pasivos ni cuotas aún')
      expect(contenedor.querySelector('form#ingreso-correo')).toBeNull()
    })
  }

  it('expone el hogar, los dos miembros y datos en COP con montos enteros', async () => {
    const { contenedor } = await montar('/hogar')
    expect(contenedor.textContent).toContain('Casa Villa')
    expect(contenedor.textContent).toContain('Santiago')
    expect(contenedor.textContent).toContain('Administrador')
    expect(contenedor.textContent).toContain('Tu sesión')
    expect(contenedor.textContent).toContain('Camila')
    expect(contenedor.textContent).toContain('Miembro')
  })

  it('muestra los catálogos plegados en Hogar y no dentro de Ajustes', async () => {
    const { contenedor } = await montar('/hogar')
    const resumen = [...contenedor.querySelectorAll('summary')].filter(
      (item) => ['Categorías', 'Medios de pago', 'Comercios'].includes(item.textContent ?? ''),
    )
    expect(resumen).toHaveLength(3)
    expect(resumen.every((item) => !item.closest('details')?.open)).toBe(true)
    expect(contenedor.querySelector('#medios-de-pago li[data-medio-id="pas-visa"]')).not.toBeNull()
    expect(contenedor.textContent).toContain('Bancolombia · Santiago')
    expect(contenedor.textContent).toContain('Comercios frecuentes')
    expect(contenedor.textContent).toContain('Mercado Central Villa')

    const ajustes = await montar('/ajustes')
    expect(ajustes.contenedor.textContent).not.toContain('Comercios frecuentes')
    expect(ajustes.contenedor.textContent).not.toContain('Visa ••4521')
  })

  it('abre el catálogo de Hogar que llega en el ancla y lo deja bajo el encabezado', async () => {
    const { contenedor } = await montar('/hogar#medios-de-pago')
    const seccion = (titulo: string) =>
      [...contenedor.querySelectorAll('details')].find(
        (item) => item.querySelector('summary')?.textContent === titulo,
      )
    expect(seccion('Medios de pago')?.hasAttribute('open')).toBe(true)
    expect(seccion('Categorías')?.hasAttribute('open')).toBe(false)
    expect(seccion('Comercios')?.hasAttribute('open')).toBe(false)
    expect(contenedor.querySelector('a[href="/obligaciones/nuevo-pasivo"]')?.textContent)
      .toBe('Registrar tarjeta de crédito')
  })

  it('entrega todos los núcleos y datos derivados en Balance', async () => {
    const { contenedor } = await montar('/balance')
    expect(contenedor.querySelector('h1')?.textContent).toBe('Balance')
    expect(contenedor.textContent).toContain('Santiago')
    expect(contenedor.textContent).toContain('Camila')
    expect(contenedor.textContent).toMatch(/\$\d{1,3}(\.\d{3})+/)
    expect(contenedor.textContent).toContain('Salario')
  })

  it('guarda la contraseña de demo y solo deja entrar con esa contraseña', async () => {
    const servicios = serviciosDemo({ retardoMs: 0 })
    const contrasenas = servicios.contrasenas!
    const sesiones: (Sesion | null)[] = []
    const dejar = servicios.auth.observarSesion((sesion) => sesiones.push(sesion))
    await servicios.auth.salir()

    const incorrectas = 'Correo o contraseña incorrectos. Si aún no tienes contraseña, entra con código.'
    await expect(contrasenas.ingresar('santiago@demo.test', 'clave-larga')).rejects.toThrow(incorrectas)
    await contrasenas.definir('clave-larga')
    await expect(contrasenas.ingresar('santiago@demo.test', 'otra-clave')).rejects.toThrow(incorrectas)
    expect(sesiones.at(-1)).toBeNull()

    await contrasenas.ingresar('santiago@demo.test', 'clave-larga')
    expect(sesiones.at(-1)).not.toBeNull()
    dejar()
  })

  it('conRetardo difiere los métodos asíncronos y deja síncronos los puros', async () => {
    const objeto = {
      async cargar() {
        return 1
      },
      borradorInicial() {
        return 2
      },
    }
    const demorado = conRetardo(objeto, 30)
    let resuelto = false
    const promesa = demorado.cargar().then(() => {
      resuelto = true
    })
    expect(resuelto).toBe(false)
    expect(demorado.borradorInicial()).toBe(2)
    expect(resuelto).toBe(false)
    await promesa
    expect(resuelto).toBe(true)
  })

  it('una compra de compra rápida queda visible en gastos y sus cuotas en obligaciones', async () => {
    const servicios = serviciosDemo()
    const alcance = { hogarId: 'hogar-demo', miembroId: 'miembro-santiago' }
    const compras = servicios.compras!(alcance)
    const { catalogo } = await compras.cargar()
    const categoria = catalogo.categorias[0]!
    const tarjeta = catalogo.medios.find(
      (medio) => medio.tipo === 'tarjeta' && medio.ambito === 'hogar',
    )
    expect(tarjeta).toBeTruthy()
    const borrador = {
      ...compras.borradorInicial(null),
      monto: 120000,
      categoriaId: categoria.id,
      descripcion: 'Compra demo verificable',
      medioId: tarjeta!.id,
      cuotas: 3,
    }
    await compras.guardar(borrador, catalogo)
    const periodo = borrador.fecha.slice(0, 7)

    const gastos = await servicios.gastos!(alcance).cargarMes(periodo, 'todos')
    expect(
      gastos.movimientos.some(
        (movimiento) =>
          movimiento.descripcion === 'Compra demo verificable' &&
          movimiento.montoTotal === 120000,
      ),
    ).toBe(true)

    const desglose = compras.desglose(borrador, catalogo)
    expect(desglose?.cuotas.length).toBe(3)
    const periodoCuota = desglose!.cuotas[0]!.fechaVencimiento.slice(0, 7)
    const agenda = await servicios.obligaciones!(alcance).cargarMes(periodoCuota)
    expect(
      [...agenda.vencidas, ...agenda.pendientes, ...agenda.pagadas].some(
        (item) => item.tipo === 'cuota' && item.descripcion === 'Compra demo verificable',
      ),
    ).toBe(true)
  })

  it('expone la lista de mercado de la demo con vínculos, carrito y compra prellenada', async () => {
    const servicios = serviciosDemo()
    const alcance = { hogarId: 'hogar-demo', miembroId: 'miembro-santiago' }
    const lista = servicios.lista!(alcance)

    const inicial = await lista.cargar()
    expect(inicial.pendientes.map((item) => item.item.nombre)).toContain('Leche')
    expect(inicial.comprados.map((item) => item.item.nombre)).toContain('Detergente')
    expect(inicial.sugerencias.map((sugerencia) => sugerencia.item.id)).toContain('item-arena')

    const agregado = await lista.agregarItem({ nombre: 'Café', cantidad: '500 g' })
    await lista.marcarEnCarrito(agregado.itemListaId, 12_500)
    expect((await lista.cargar()).carrito[0]?.nombre).toBe('Café')

    await expect(lista.eliminarItem('lista-pan')).resolves.toEqual({
      estado: 'eliminado',
      sinConexion: false,
    })

    const compras = servicios.compras!(alcance)
    const { catalogo } = await compras.cargar()
    const categoria = catalogo.categorias[0]!
    const borrador = compras.prellenarDesdeLista(
      {
        ...compras.borradorInicial(null),
        monto: 20_000,
        categoriaId: categoria.id,
        medioId: 'mp-efectivo',
      },
      [{ nombre: 'Café' }],
    )
    expect(borrador).toMatchObject({ ambito: 'hogar', descripcion: 'Café' })

    const guardada = await compras.guardar(borrador, catalogo, {
      vinculosLista: [{ itemListaId: agregado.itemListaId, precioReferencia: 12_500 }],
    })
    expect(guardada.vinculosDescartados).toBeUndefined()

    const despues = await lista.cargar()
    expect(despues.comprados.map((item) => item.item.nombre)).toContain('Café')
  })

  const RUTAS_CON_SECCIONES = [
    '/compra',
    '/compra/cuotas',
    '/gastos',
    '/obligaciones',
    '/balance',
    '/mascotas',
    '/hogar',
    '/ajustes',
  ] as const

  for (const ruta of RUTAS_CON_SECCIONES) {
    it(`resuelve cada etiqueta de sección en ${ruta}`, async () => {
      const { contenedor } = await montar(ruta)
      const faltantes = [...contenedor.querySelectorAll('[aria-labelledby]')].flatMap((el) =>
        (el.getAttribute('aria-labelledby') ?? '')
          .split(/\s+/)
          .filter(Boolean)
          .filter((id) => document.getElementById(id) === null)
          .map((id) => `${el.tagName.toLowerCase()}[aria-labelledby="${id}"]`),
      )
      expect(faltantes).toEqual([])
    })
  }
})
