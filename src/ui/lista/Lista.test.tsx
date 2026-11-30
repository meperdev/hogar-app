// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CatalogoCompra, ControladorCompraRapida } from '../../app/compraRapida'
import { crearControladorCompraRapida } from '../../app/controladorCompraRapida'
import {
  crearControladorLista,
  type DatosLista,
  type ItemListaLeido,
  type LineaCarritoGuardada,
  type ListaPort,
  type MotivoRechazoLista,
} from '../../app/controladorLista'
import type { MascotasPort, ResultadoEnvioMascotas } from '../../app/controladorMascotas'
import type { Hogar, Servicios, Sesion } from '../../app/fundacion'
import type { LineaCarrito } from '../../app/lista'
import { PuertoEnMemoria } from '../../app/puertoEnMemoria'
import type { LoteCompraLista, LoteLista } from '../../domain/loteLista'
import type { LoteMascotas } from '../../domain/loteMascotas'
import type { ItemDespensa, ObservacionNivel } from '../../domain/mascotas'
import type { SeccionLista } from '../../domain/seccionesLista'
import { RutasFundacion } from '../RutasFundacion'

const raices: Root[] = []
const ALCANCE = { hogarId: 'casa', miembroId: 'ana' }
const AHORA = () => new Date('2026-11-22T15:00:00Z')
const CUFE_VALIDO = 'a8f39d2c'.repeat(12)

const CATALOGO: CatalogoCompra = {
  categorias: [{ id: 'cat-mercado', nombre: 'Mercado', icono: null, orden: 1 }],
  medios: [{ tipo: 'medio', id: 'efectivo', nombre: 'Efectivo', ambito: null }],
}

const CATALOGO_CON_TARJETA: CatalogoCompra = {
  ...CATALOGO,
  medios: [
    { tipo: 'medio', id: 'efectivo', nombre: 'Efectivo', ambito: null },
    {
      tipo: 'tarjeta',
      id: 'tarjeta-1',
      nombre: 'Visa ••4521',
      ambito: 'hogar',
      ultimos4: '4521',
      diaCorte: 15,
      diaPago: 25,
      tasa: { tipo: 'EA', ppm: 283200 },
    },
  ],
}

function hogarDePrueba(): Hogar {
  const ana = { id: 'ana', nombre: 'Ana', rol: 'admin' as const, activo: true }
  return { id: 'casa', nombre: 'Casa de Ana', miembroActual: ana, miembros: [ana] }
}

class PuertoListaFalso implements ListaPort {
  datos: DatosLista = {
    items: [],
    vinculos: [],
    comprasVigentesIds: [],
    insumos: [],
    observaciones: [],
  }
  instantanea: DatosLista | null = null
  carrito: LineaCarritoGuardada[] = []
  enviados: LoteLista[] = []
  pendientes: LoteLista[] = []
  rechazo: MotivoRechazoLista | null = null
  sinRed = false
  lecturas = 0
  colgarLecturas = false
  #seq = 0

  #aplicar(lote: LoteLista): void {
    if (lote.tipo === 'item_lista_alta') {
      for (const fila of lote.filas.item_lista) {
        this.#seq += 1
        this.datos.items.push({
          id: fila.id,
          hogarId: ALCANCE.hogarId,
          nombre: fila.nombre,
          cantidad: fila.cantidad,
          itemDespensaId: fila.item_despensa_id,
          seccion: fila.seccion,
          eliminadoEn: null,
          seq: this.#seq,
        })
      }
      return
    }
    if (lote.tipo === 'item_lista_seccion') {
      for (const fila of lote.filas.item_lista) {
        const item = this.datos.items.find((candidato) => candidato.id === fila.id)
        if (item) item.seccion = fila.seccion
      }
      return
    }
    for (const fila of lote.filas.item_lista) {
      this.datos.items = this.datos.items.filter((item) => item.id !== fila.id)
    }
  }

  async leer(): Promise<DatosLista> {
    this.lecturas += 1
    if (this.colgarLecturas) return new Promise<DatosLista>(() => {})
    if (this.sinRed) throw new Error('sin red')
    return this.#combinar(this.datos)
  }

  #combinar(base: DatosLista): DatosLista {
    const items = [...base.items]
    for (const lote of this.pendientes) {
      if (lote.tipo === 'item_lista_alta') {
        for (const fila of lote.filas.item_lista) {
          if (items.some((item) => item.id === fila.id)) continue
          items.push({
            id: fila.id,
            hogarId: ALCANCE.hogarId,
            nombre: fila.nombre,
            cantidad: fila.cantidad,
            itemDespensaId: fila.item_despensa_id,
            seccion: fila.seccion,
            eliminadoEn: null,
            seq: 0,
          })
        }
      } else if (lote.tipo === 'item_lista_seccion') {
        for (const fila of lote.filas.item_lista) {
          const indice = items.findIndex((item) => item.id === fila.id)
          const item = items[indice]
          if (item && indice >= 0) items[indice] = { ...item, seccion: fila.seccion }
        }
      } else {
        for (const fila of lote.filas.item_lista) {
          const indice = items.findIndex((item) => item.id === fila.id)
          if (indice >= 0) items.splice(indice, 1)
        }
      }
    }
    return { ...base, items }
  }

  async leerInstantanea(): Promise<DatosLista | null> {
    return this.instantanea ? this.#combinar(this.instantanea) : null
  }

  async encolarLote(lote: LoteLista): Promise<void> {
    this.pendientes.push(lote)
  }

  async guardarInstantanea(datos: DatosLista): Promise<void> {
    this.instantanea = datos
  }

  async enviarLote(lote: LoteLista) {
    this.enviados.push(lote)
    if (this.sinRed) {
      this.pendientes.push(lote)
      return { estado: 'pendiente' as const }
    }
    if (this.rechazo) {
      return { estado: 'rechazado' as const, motivo: this.rechazo, detalle: 'detalle' }
    }
    this.#aplicar(lote)
    return { estado: 'aplicado' as const }
  }

  async enviarPendientes(): Promise<void> {
    if (this.sinRed) return
    for (const lote of this.pendientes.splice(0)) {
      this.enviados.push(lote)
      this.#aplicar(lote)
    }
  }

  async moverAltaPendiente(itemListaId: string, seccion: SeccionLista): Promise<boolean> {
    const indice = this.pendientes.findIndex(
      (lote) =>
        lote.tipo === 'item_lista_alta' &&
        lote.filas.item_lista.some((fila) => fila.id === itemListaId),
    )
    const lote = this.pendientes[indice]
    if (!lote || lote.tipo !== 'item_lista_alta') return false
    this.pendientes[indice] = {
      ...lote,
      filas: {
        item_lista: lote.filas.item_lista.map((fila) =>
          fila.id === itemListaId ? { ...fila, seccion } : fila,
        ),
      },
    }
    return true
  }

  async reescribirMovimientoPendiente() {
    return 'ninguno' as const
  }

  async descartarAltaPendiente(itemListaId: string): Promise<boolean> {
    const indice = this.pendientes.findIndex(
      (lote) =>
        lote.tipo === 'item_lista_alta' &&
        lote.filas.item_lista.some((fila) => fila.id === itemListaId),
    )
    if (indice < 0) return false
    this.pendientes.splice(indice, 1)
    return true
  }

  async estadoSincronizacion() {
    return { pendientes: this.pendientes.length, rechazados: [] }
  }

  async leerCarrito(): Promise<LineaCarritoGuardada[]> {
    return [...this.carrito]
  }

  async guardarCarrito(lineas: readonly LineaCarritoGuardada[]): Promise<void> {
    this.carrito = [...lineas]
  }
}

class MascotasFalso implements MascotasPort {
  enviados: LoteMascotas[] = []
  fallidos = new Set<string>()

  async leer() {
    return {
      mascotas: [],
      items: [],
      observaciones: [],
      compras: [],
      categorias: [],
      medios: [],
    }
  }
  async leerInstantanea() {
    return null
  }
  async guardarInstantanea() {}
  async enviarLote(lote: LoteMascotas): Promise<ResultadoEnvioMascotas> {
    this.enviados.push(lote)
    if (lote.tipo === 'ajuste_nivel') {
      const fila = lote.filas.nivel_despensa[0]
      if (fila && this.fallidos.has(fila.item_despensa_id)) {
        return { estado: 'rechazado', motivo: 'no_autorizado' }
      }
    }
    return { estado: 'aplicado' }
  }
}

type Entorno = {
  listaPort: PuertoListaFalso
  mascotas: MascotasFalso
  compraPort: PuertoEnMemoria
  compras: ControladorCompraRapida
  lista: ReturnType<typeof crearControladorLista>
}

function crearEntorno(catalogo: CatalogoCompra = CATALOGO): Entorno {
  const listaPort = new PuertoListaFalso()
  const mascotas = new MascotasFalso()
  let seq = 0
  const nuevoId = () => `id-${++seq}`
  const lista = crearControladorLista({
    port: listaPort,
    mascotas,
    alcance: ALCANCE,
    ahora: AHORA,
    nuevoId,
  })
  const compraPort = new PuertoEnMemoria(catalogo)
  const compras = crearControladorCompraRapida({
    port: compraPort,
    alcance: ALCANCE,
    ahora: AHORA,
    nuevoId,
    programar: () => {},
    lista: {
      vigentes: async () => new Set(listaPort.datos.items.map((item) => item.id)),
    },
  })
  return { listaPort, mascotas, compraPort, compras, lista }
}

async function montarApp(entorno: Entorno, ruta = '/lista', estado?: unknown) {
  const hogar = hogarDePrueba()
  let notificar: (sesion: Sesion | null) => void = () => {}
  const servicios: Servicios = {
    auth: {
      observarSesion: (cb) => {
        notificar = cb
        return () => {}
      },
      pedirCodigo: vi.fn(async () => {}),
      verificarCodigo: vi.fn(async () => {}),
      salir: vi.fn(async () => notificar(null)),
    },
    hogares: {
      cargar: vi.fn(async () => hogar),
      crear: vi.fn(async () => ({ hogarId: hogar.id, miembroId: hogar.miembroActual.id })),
    },
    compras: () => entorno.compras,
    lista: () => entorno.lista,
  }
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => {
    raiz.render(
      <MemoryRouter initialEntries={[{ pathname: ruta, state: estado ?? null }]}>
        <RutasFundacion servicios={servicios} />
      </MemoryRouter>,
    )
  })
  await act(async () => notificar({ usuarioId: hogar.miembroActual.id }))
  await flush()
  return { contenedor }
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await Promise.resolve()
    await Promise.resolve()
  })
}

function escribir(input: HTMLInputElement | HTMLTextAreaElement, valor: string) {
  const proto =
    input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(input, valor)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

const boton = (c: HTMLElement, texto: string) =>
  [...c.querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === texto || b.textContent?.trim() === texto,
  )
const tecla = (c: HTMLElement, texto: string) =>
  [
    ...(c.querySelector('[aria-label="Teclado numérico COP"]')?.querySelectorAll('button') ?? []),
  ].find((b) => b.textContent?.trim() === texto)

function itemLista(id: string, nombre: string, extra: Partial<ItemListaLeido> = {}): ItemListaLeido {
  return {
    id,
    hogarId: ALCANCE.hogarId,
    nombre,
    cantidad: null,
    itemDespensaId: null,
    seccion: null,
    eliminadoEn: null,
    seq: 1,
    ...extra,
  }
}

function insumo(id: string, nombre: string): ItemDespensa {
  return {
    id,
    mascotaId: null,
    nombre,
    tipo: 'comida',
    categoriaId: 'cat-mascotas',
    frecuenciaDias: 30,
    umbralAlertaPct: 20,
    montoHabitual: 50_000,
    activo: true,
  }
}

function observacion(id: string, itemDespensaId: string, nivelPct: number): ObservacionNivel {
  return {
    id,
    itemDespensaId,
    compraId: null,
    fecha: '2026-11-20',
    nivelPct,
    origen: 'ajuste',
    ambito: 'hogar',
  }
}

function linea(
  itemListaId: string,
  nombre: string,
  extra: Partial<LineaCarrito> = {},
): LineaCarrito {
  return {
    itemListaId,
    nombre,
    cantidad: null,
    itemDespensaId: null,
    precioReferencia: null,
    ...extra,
  }
}

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await act(async () => {
    for (const raiz of raices.splice(0)) raiz.unmount()
  })
  document.body.innerHTML = ''
})

describe('Lista de mercado UI', () => {
  it('muestra pendientes y sugerencias de despensa en alerta', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [
      itemLista('item-1', 'Leche', { cantidad: '2 L' }),
      itemLista('item-2', 'Pan'),
    ]
    entorno.listaPort.datos.insumos = [insumo('insumo-1', 'Concentrado')]
    entorno.listaPort.datos.observaciones = [observacion('obs-1', 'insumo-1', 10)]

    const { contenedor } = await montarApp(entorno)

    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
    expect(contenedor.textContent).toContain('Leche')
    expect(contenedor.textContent).toContain('Pan')
    expect(contenedor.textContent).toContain('Sugerencias')
    expect(contenedor.textContent).toContain('Concentrado')
  })

  it('agrega un ítem con nombre y cantidad opcional', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno)

    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'Café'))
    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#lista-cantidad')!, '500 g'))
    await act(async () => {
      contenedor.querySelector<HTMLFormElement>('form')?.requestSubmit()
    })
    await flush()

    expect(contenedor.textContent).toContain('Café')
    const lote = entorno.listaPort.enviados.at(-1)
    expect(lote?.tipo).toBe('item_lista_alta')
    expect(lote?.filas.item_lista[0]).toMatchObject({ nombre: 'Café', cantidad: '500 g' })
  })

  it('muestra el ítem agregado antes de que responda el servidor', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno)
    entorno.listaPort.colgarLecturas = true

    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'Café'))
    await act(async () => {
      contenedor.querySelector<HTMLFormElement>('form')?.requestSubmit()
    })
    await flush()

    expect(contenedor.textContent).toContain('Café')
    expect(contenedor.querySelector<HTMLInputElement>('#lista-nombre')?.value).toBe('')
  })

  it('marcar en el carrito responde al instante sin volver a consultar el servidor', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [itemLista('item-1', 'Leche')]
    const { contenedor } = await montarApp(entorno)
    const lecturas = entorno.listaPort.lecturas

    await act(async () => boton(contenedor, 'Agregar Leche al carrito')?.click())
    await flush()

    expect(boton(contenedor, 'Quitar Leche del carrito')?.getAttribute('aria-pressed')).toBe('true')
    expect(entorno.listaPort.lecturas).toBe(lecturas)
  })

  it('en línea no anuncia cambios pendientes mientras salen en segundo plano', async () => {
    const entorno = crearEntorno()
    const estado = entorno.listaPort.estadoSincronizacion.bind(entorno.listaPort)
    entorno.listaPort.estadoSincronizacion = async () => ({ ...(await estado()), pendientes: 1 })
    const { contenedor } = await montarApp(entorno)

    expect(contenedor.textContent).not.toContain('cambio pendiente por sincronizar')
    expect(contenedor.textContent).not.toContain('cambios pendientes por sincronizar')
  })

  it('pinta la copia local al abrir mientras la carga remota tarda', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.instantanea = {
      ...entorno.listaPort.datos,
      items: [itemLista('item-1', 'Arroz')],
    }
    entorno.listaPort.colgarLecturas = true

    const { contenedor } = await montarApp(entorno)

    expect(contenedor.textContent).toContain('Arroz')
  })

  it('agrega una sugerencia con un toque, vinculada a su insumo', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.insumos = [insumo('insumo-1', 'Concentrado')]
    entorno.listaPort.datos.observaciones = [observacion('obs-1', 'insumo-1', 10)]
    const { contenedor } = await montarApp(entorno)

    await act(async () => boton(contenedor, 'Agregar Concentrado a la lista')?.click())
    await flush()

    const lote = entorno.listaPort.enviados.at(-1)
    expect(lote?.tipo).toBe('item_lista_alta')
    expect(lote?.filas.item_lista[0]).toMatchObject({
      nombre: 'Concentrado',
      item_despensa_id: 'insumo-1',
    })
  })

  it('marca y desmarca ítems en el carrito y cuenta los marcados en la acción principal', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [itemLista('item-1', 'Leche')]
    const { contenedor } = await montarApp(entorno)

    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.disabled).toBe(true)

    await act(async () => boton(contenedor, 'Agregar Leche al carrito')?.click())
    await flush()

    expect(entorno.listaPort.carrito).toEqual([{ itemListaId: 'item-1', precioReferencia: null }])
    expect(boton(contenedor, 'Quitar Leche del carrito')?.getAttribute('aria-pressed')).toBe('true')
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.textContent).toBe(
      'Registrar compra (1)',
    )

    await act(async () => boton(contenedor, 'Quitar Leche del carrito')?.click())
    await flush()

    expect(entorno.listaPort.carrito).toEqual([])
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.textContent).toBe(
      'Registrar compra',
    )
  })

  it('lleva el carrito a la compra rápida prellenada', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [itemLista('item-1', 'Leche')]
    entorno.listaPort.carrito = [{ itemListaId: 'item-1', precioReferencia: null }]
    const { contenedor } = await montarApp(entorno)

    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    await flush()

    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
    expect(contenedor.textContent).toContain('Ítems de la lista (1)')
    expect(contenedor.textContent).toContain('Leche')
    expect(boton(contenedor, 'Personal')).toBeUndefined()
  })

  it('avisa el conflicto al eliminar sin sobrescribir en silencio', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [itemLista('item-1', 'Leche')]
    const { contenedor } = await montarApp(entorno)
    entorno.listaPort.rechazo = 'conflicto'

    await act(async () => boton(contenedor, 'Eliminar Leche')?.click())
    await flush()
    const confirmar = [...document.body.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Eliminar',
    )
    await act(async () => confirmar?.click())
    await flush()

    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'El ítem cambió en otro dispositivo. Recarga la lista.',
    )
    expect(contenedor.textContent).toContain('Leche')
  })

  it('sugiere la sección mientras se escribe y el alta la envía', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno)
    const selector = () => contenedor.querySelector<HTMLButtonElement>('#lista-seccion')

    expect(selector()?.textContent).toContain('Otros')
    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'Leche'))
    expect(selector()?.textContent).toContain('Lácteos y huevos')

    await act(async () => {
      contenedor.querySelector<HTMLFormElement>('form')?.requestSubmit()
    })
    await flush()

    const lote = entorno.listaPort.enviados.at(-1)
    if (lote?.tipo !== 'item_lista_alta') throw new Error('falta el alta')
    expect(lote.filas.item_lista[0]?.seccion).toBe('lacteos')
    expect(selector()?.textContent).toContain('Otros')
  })

  it('una sección elegida a mano se mantiene y gana a la sugerencia', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno)
    const selector = () => contenedor.querySelector<HTMLButtonElement>('#lista-seccion')

    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'Leche'))
    await act(async () => selector()?.click())
    await flush()
    const bebidas = [...document.body.querySelectorAll('button')].find(
      (boton) => boton.textContent?.trim() === 'Bebidas',
    )
    await act(async () => bebidas?.click())
    await flush()
    expect(selector()?.textContent).toContain('Bebidas')

    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'Leche entera'))
    expect(selector()?.textContent).toContain('Bebidas')

    await act(async () => {
      contenedor.querySelector<HTMLFormElement>('form')?.requestSubmit()
    })
    await flush()

    const lote = entorno.listaPort.enviados.at(-1)
    if (lote?.tipo !== 'item_lista_alta') throw new Error('falta el alta')
    expect(lote.filas.item_lista[0]?.seccion).toBe('bebidas')
  })

  it('agrupa los pendientes por sección en el orden del catálogo y deja los antiguos en Otros', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [
      itemLista('item-1', 'Leche', { seccion: 'lacteos' }),
      itemLista('item-2', 'Manzana', { seccion: 'frutas_verduras' }),
      itemLista('item-3', 'Algo', { seccion: null }),
    ]

    const { contenedor } = await montarApp(entorno)

    expect([...contenedor.querySelectorAll('h3')].map((titulo) => titulo.textContent)).toEqual([
      'Frutas y verduras',
      'Lácteos y huevos',
      'Otros',
    ])
    expect(contenedor.textContent).toContain('Algo')
  })

  it('mueve un ítem de sección desde su fila y la lista se repinta sin esperar al servidor', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [itemLista('item-1', 'Leche', { seccion: 'lacteos' })]
    const { contenedor } = await montarApp(entorno)
    entorno.listaPort.colgarLecturas = true

    await act(async () => boton(contenedor, 'Mover Leche de sección')?.click())
    await flush()
    expect(document.body.textContent).toContain('Actual')
    const bebidas = [...document.body.querySelectorAll('button')].find(
      (opcion) => opcion.textContent?.trim() === 'Bebidas',
    )
    await act(async () => bebidas?.click())
    await flush()

    expect([...contenedor.querySelectorAll('h3')].map((titulo) => titulo.textContent)).toEqual([
      'Bebidas',
    ])
    expect(contenedor.textContent).toContain('Leche')
    const lote = entorno.listaPort.enviados.at(-1)
    expect(lote?.tipo).toBe('item_lista_seccion')
  })
})

describe('Lista de mercado compacta (S4)', () => {
  it('pone el compositor antes de Para comprar y su botón de icono agrega el ítem', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno)

    const formulario = contenedor.querySelector<HTMLFormElement>('form')
    const encabezadoPendientes = contenedor.querySelector('#lista-pendientes-heading')
    expect(formulario).not.toBeNull()
    expect(encabezadoPendientes).not.toBeNull()
    expect(
      formulario!.compareDocumentPosition(encabezadoPendientes!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    const nombre = contenedor.querySelector<HTMLInputElement>('#lista-nombre')!
    expect(nombre.getAttribute('aria-label')).toBe('Ítem')
    const cantidad = contenedor.querySelector<HTMLInputElement>('#lista-cantidad')!
    expect(cantidad.getAttribute('aria-label')).toBe('Cantidad (opcional)')

    await act(async () => escribir(nombre, 'Leche'))
    await act(async () => escribir(cantidad, '2 L'))
    const agregar = boton(contenedor, 'Agregar a la lista') as HTMLButtonElement | undefined
    expect(agregar?.getAttribute('type')).toBe('submit')
    await act(async () => agregar?.click())
    await flush()

    const lote = entorno.listaPort.enviados.at(-1)
    if (lote?.tipo !== 'item_lista_alta') throw new Error('falta el alta')
    expect(lote.filas.item_lista[0]).toMatchObject({
      nombre: 'Leche',
      cantidad: '2 L',
      seccion: 'lacteos',
    })
    expect(nombre.value).toBe('')
    expect(cantidad.value).toBe('')
  })

  it('sin pendientes deja una línea compacta en lugar de la tarjeta vacía', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno)

    const linea = [...contenedor.querySelectorAll('p')].find(
      (parrafo) => parrafo.textContent?.trim() === 'Nada pendiente por ahora.',
    )
    expect(linea).toBeDefined()
    expect(linea?.closest('[class*="radius-card"]')).toBeNull()
    expect(contenedor.textContent).not.toContain('La lista está vacía')
    expect(contenedor.textContent).not.toContain('Agrega lo que falta en casa')
    expect(contenedor.querySelector('#lista-pendientes-heading')).not.toBeNull()
    expect(contenedor.querySelector('form')).not.toBeNull()
  })

  it('la sección del compositor sigue al nombre y se fija al elegirla a mano', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno)
    const selector = () => contenedor.querySelector<HTMLButtonElement>('#lista-seccion')
    expect(selector()?.getAttribute('aria-label')).toBe('Sección')
    expect(selector()?.textContent).toContain('Otros')

    await act(async () =>
      escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'Leche'),
    )
    expect(selector()?.textContent).toContain('Lácteos y huevos')

    await act(async () => selector()?.click())
    await flush()
    const bebidas = [...document.body.querySelectorAll('button')].find(
      (opcion) => opcion.textContent?.trim() === 'Bebidas',
    )
    await act(async () => bebidas?.click())
    await flush()
    expect(selector()?.textContent).toContain('Bebidas')

    await act(async () =>
      escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'Leche entera'),
    )
    expect(selector()?.textContent).toContain('Bebidas')
  })
})

describe('Compra rápida con ítems de la lista', () => {
  const estadoLista = (...lineas: LineaCarrito[]) => ({ lista: { items: lineas } })

  function prepararConLinea(extra: Partial<LineaCarrito> = {}) {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [
      itemLista('item-1', 'Leche', {
        cantidad: '2 L',
        itemDespensaId: extra.itemDespensaId ?? null,
      }),
    ]
    entorno.listaPort.carrito = [{ itemListaId: 'item-1', precioReferencia: null }]
    return entorno
  }

  it('fija el ámbito en hogar y el precio de referencia estimado no cambia el total', async () => {
    const entorno = prepararConLinea()
    const { contenedor } = await montarApp(
      entorno,
      '/compra',
      estadoLista(linea('item-1', 'Leche', { cantidad: '2 L' })),
    )

    expect(boton(contenedor, 'Personal')).toBeUndefined()
    expect(contenedor.textContent).toContain('El ámbito queda fijo en Hogar')

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    expect(contenedor.querySelector<HTMLInputElement>('#monto-input')?.value).toBe('5.000')

    await act(async () => boton(contenedor, 'Mercado')?.click())
    const guardar = contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!
    expect(guardar.textContent).toBe('Guardar $5.000')

    await act(async () => {
      escribir(contenedor.querySelector<HTMLInputElement>('#precio-lista-item-1')!, '12000')
    })
    await flush()

    expect(contenedor.querySelector<HTMLInputElement>('#precio-lista-item-1')?.value).toBe('$12.000')
    expect(contenedor.textContent).toContain('Precio de referencia (estimado)')
    expect(guardar.textContent).toBe('Guardar $5.000')
    expect(contenedor.querySelector<HTMLInputElement>('#monto-input')?.value).toBe('5.000')

    await act(async () => guardar.click())
    await flush()

    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
    expect(contenedor.textContent).toContain('La compra aún se está sincronizando')
    expect(contenedor.textContent).not.toContain('Poner al 100 %')
    expect(entorno.listaPort.carrito).toHaveLength(1)

    const lote = [...entorno.compraPort.pendientes.values()][0]! as unknown as LoteCompraLista
    expect(lote.filas.compra[0]?.monto_total).toBe(5000)
    expect(lote.filas.compra[0]?.descripcion).toContain('Leche')
    expect(lote.filas.compra_item_lista).toHaveLength(1)
    expect(lote.filas.compra_item_lista[0]).toMatchObject({
      item_lista_id: 'item-1',
      precio_referencia: 12000,
    })
  })

  it('permite quitar los ítems de la lista y la compra sale sin vínculos', async () => {
    const entorno = prepararConLinea()
    const { contenedor } = await montarApp(
      entorno,
      '/compra',
      estadoLista(linea('item-1', 'Leche', { cantidad: '2 L' })),
    )

    await act(async () => boton(contenedor, 'Quitar de esta compra')?.click())
    await flush()

    expect(contenedor.textContent).not.toContain('Ítems de la lista')
    expect(boton(contenedor, 'Personal')).toBeDefined()

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.click())
    await flush()

    const lote = [...entorno.compraPort.pendientes.values()][0]! as unknown as LoteCompraLista
    expect(lote.filas.compra[0]?.monto_total).toBe(5000)
    expect(lote.filas.compra_item_lista).toBeUndefined()
  })

  it('avisa los vínculos descartados sin fallar la compra', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [itemLista('item-1', 'Leche'), itemLista('item-2', 'Pan')]
    entorno.listaPort.carrito = [
      { itemListaId: 'item-1', precioReferencia: null },
      { itemListaId: 'item-2', precioReferencia: null },
    ]
    entorno.compras = {
      ...entorno.compras,
      guardar: vi.fn(async () => ({
        loteId: 'lote-x',
        resumen: 'Guardado: Mercado $5.000 · Efectivo',
        vinculosDescartados: [{ itemListaId: 'item-2' }],
      })),
    }
    const { contenedor } = await montarApp(entorno, '/compra', {
      lista: { items: [linea('item-1', 'Leche'), linea('item-2', 'Pan')] },
    })

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    await flush()

    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
    expect(contenedor.textContent).toContain('La compra se guardó')
    expect(contenedor.textContent).toContain('ya no existía')
  })

  it('ofrece el ajuste al 100 % solo cuando hay insumos y lo envía', async () => {
    const entorno = crearEntorno()
    entorno.listaPort.datos.items = [
      itemLista('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' }),
    ]
    entorno.listaPort.datos.insumos = [insumo('insumo-1', 'Concentrado')]
    entorno.listaPort.carrito = [{ itemListaId: 'item-1', precioReferencia: null }]
    const { contenedor } = await montarApp(
      entorno,
      '/compra',
      estadoLista(linea('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' })),
    )

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    await flush()

    const dialogo = document.body.querySelector('[role="dialog"]')
    expect(dialogo?.textContent).toContain('Ajustar despensa')
    expect(dialogo?.textContent).toContain('Poner al 100 %')

    const poner = [...document.body.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Poner al 100 %',
    )
    await act(async () => poner?.click())
    await flush()

    expect(entorno.mascotas.enviados).toHaveLength(1)
    const loteAjuste = entorno.mascotas.enviados[0]
    expect(loteAjuste?.tipo).toBe('ajuste_nivel')
    if (loteAjuste?.tipo !== 'ajuste_nivel') throw new Error('Lote de ajuste esperado')
    expect(loteAjuste.filas.nivel_despensa[0]).toMatchObject({
      item_despensa_id: 'insumo-1',
      nivel_pct: 100,
    })
    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
  })

  it('informa el fallo del ajuste por insumo sin perder la compra', async () => {
    const entorno = crearEntorno()
    entorno.mascotas.fallidos.add('insumo-1')
    entorno.listaPort.datos.items = [
      itemLista('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' }),
    ]
    entorno.listaPort.datos.insumos = [insumo('insumo-1', 'Concentrado')]
    entorno.listaPort.carrito = [{ itemListaId: 'item-1', precioReferencia: null }]
    const { contenedor } = await montarApp(
      entorno,
      '/compra',
      estadoLista(linea('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' })),
    )

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    await flush()
    const poner = [...document.body.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Poner al 100 %',
    )
    await act(async () => poner?.click())
    await flush()

    expect(document.body.textContent).toContain('No tienes permiso para ajustar ese insumo.')
    const ir = [...document.body.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Ir a la lista',
    )
    await act(async () => ir?.click())
    await flush()
    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
  })

  it('conserva el carrito cuando la compra se rechaza por un ítem inexistente', async () => {
    const entorno = prepararConLinea()
    entorno.compras.sincronizacion = vi.fn(async () => ({
      pendientes: 0,
      rechazados: [
        {
          loteId: [...entorno.compraPort.pendientes.keys()][0] ?? 'lote-x',
          motivo: 'Un ítem de la lista se eliminó en otro dispositivo. Vuelve a intentar.',
          codigo: 'item_lista_inexistente' as const,
        },
      ],
    }))
    const { contenedor } = await montarApp(
      entorno,
      '/compra',
      estadoLista(linea('item-1', 'Leche')),
    )

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    await flush()

    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
    expect(contenedor.textContent).toContain(
      'Un ítem de la lista se eliminó en otro dispositivo. Vuelve a intentar.',
    )
    expect(entorno.listaPort.carrito).toHaveLength(1)
  })

  it('limpia el carrito solo cuando la compra ya no está pendiente', async () => {
    const entorno = prepararConLinea()
    entorno.listaPort.datos.vinculos = [
      {
        id: 'vinculo-1',
        hogarId: 'casa',
        compraId: 'compra-1',
        itemListaId: 'item-1',
        precioReferencia: null,
        eliminadoEn: null,
      },
    ]
    entorno.listaPort.datos.comprasVigentesIds = ['compra-1']
    entorno.compras.sincronizacion = vi.fn(async () => ({ pendientes: 0, rechazados: [] }))
    const { contenedor } = await montarApp(
      entorno,
      '/compra',
      estadoLista(linea('item-1', 'Leche')),
    )

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    await flush()

    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
    expect(entorno.listaPort.carrito).toEqual([])
    expect(contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.textContent).toBe(
      'Registrar compra',
    )
  })

  it('muestra los vínculos descartados del servidor como aviso, no como compra fallida', async () => {
    const entorno = crearEntorno()
    entorno.compras.sincronizacion = vi.fn(async () => ({
      pendientes: 0,
      rechazados: [
        {
          loteId: 'lote-x',
          motivo:
            'La compra se guardó, pero 1 ítem de la lista ya no existía y no se vinculó.',
          codigo: 'vinculos_lista_descartados' as const,
          itemListaIds: ['item-9'],
        },
      ],
    }))
    const { contenedor } = await montarApp(entorno, '/compra')

    expect(contenedor.textContent).toContain(
      'La compra se guardó, pero 1 ítem de la lista ya no existía y no se vinculó.',
    )
    expect(contenedor.textContent).not.toContain('La sincronización rechazó un registro pendiente')
  })

  it('el QR DIAN sigue prellenando el total con una lista activa', async () => {
    const entorno = prepararConLinea()
    const { contenedor } = await montarApp(
      entorno,
      '/compra',
      estadoLista(linea('item-1', 'Leche')),
    )

    await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/compra/escanear"]')?.click())
    await flush()
    expect(contenedor.textContent).toContain('Leyendo QR DIAN')

    const qr = `NumFac: FE99\nFecFac: 2026-11-22\nNitFac: 890900608\nValIva: 13571\nValTolFac: 85000\nCUFE: ${CUFE_VALIDO}`
    await act(async () => escribir(contenedor.querySelector<HTMLTextAreaElement>('#qr-texto-manual')!, qr))
    await act(async () => boton(contenedor, 'Leer contenido QR localmente')?.click())
    await flush()
    expect(contenedor.textContent).toContain('Precargado para confirmar')

    await act(async () => boton(contenedor, 'Editar manualmente')?.click())
    await flush()

    expect(contenedor.querySelector<HTMLInputElement>('#monto-input')?.value).toBe('85.000')
    expect(contenedor.textContent).toContain('Ítems de la lista (1)')
    expect(boton(contenedor, 'Personal')).toBeUndefined()
  })

  it('entra a la lista desde Compra rápida sin una sexta pestaña', async () => {
    const entorno = crearEntorno()
    const { contenedor } = await montarApp(entorno, '/compra')

    const enlace = contenedor.querySelector<HTMLAnchorElement>('a[href="/lista"]')
    expect(enlace?.textContent).toContain('Lista de mercado')

    await act(async () => enlace?.click())
    await flush()
    expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
  })
})

it('S2: salir de una compra de lista sin guardar no vincula la próxima compra normal', async () => {
  const entorno = crearEntorno()
  entorno.listaPort.datos.items = [itemLista('item-1', 'Leche')]
  const { contenedor } = await montarApp(entorno, '/compra', {
    lista: { items: [linea('item-1', 'Leche')] },
  })
  expect(contenedor.textContent).toContain('Ítems de la lista (1)')
  await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/lista"]')!.click())
  await flush()
  expect(contenedor.querySelector('h1')?.textContent).toBe('Lista de mercado')
  await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/compra"]')!.click())
  await flush()
  expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
  expect(boton(contenedor, 'Personal')).toBeDefined()
})

it('S5/S8: un rechazo histórico no impide limpiar un carrito confirmado', async () => {
  const entorno = crearEntorno()
  entorno.listaPort.datos.items = [itemLista('item-1', 'Leche')]
  entorno.listaPort.datos.comprasVigentesIds = ['compra-ok']
  entorno.listaPort.datos.vinculos = [{ id: 'link', hogarId: ALCANCE.hogarId,
    compraId: 'compra-ok', itemListaId: 'item-1', precioReferencia: null, eliminadoEn: null }]
  entorno.listaPort.carrito = [{ itemListaId: 'item-1', precioReferencia: null }]
  entorno.compras = { ...entorno.compras, sincronizacion: async () => ({
    pendientes: 0, rechazados: [{ loteId: 'lote-viejo', motivo: 'Ítem eliminado', codigo: 'item_lista_inexistente' }],
  }) }
  await montarApp(entorno, '/lista', { compraGuardada: { itemListaIds: ['item-1'], loteId: 'lote-ok' } })
  await flush()
  expect(entorno.listaPort.carrito).toEqual([])
})

it('S2/S4/S5: guardar la factura directamente ofrece el ajuste y vuelve a la lista', async () => {
  const entorno = crearEntorno()
  entorno.listaPort.datos.items = [itemLista('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' })]
  entorno.listaPort.datos.insumos = [insumo('insumo-1', 'Concentrado')]
  entorno.listaPort.carrito = [{ itemListaId: 'item-1', precioReferencia: null }]
  const { contenedor } = await montarApp(entorno, '/compra', {
    lista: { items: [linea('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' })] },
  })
  await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/compra/escanear"]')!.click())
  await flush()
  const qr = `NumFac: FE99\nFecFac: 2026-11-22\nNitFac: 890900608\nValTolFac: 85000\nCUFE: ${CUFE_VALIDO}`
  await act(async () => escribir(contenedor.querySelector<HTMLTextAreaElement>('#qr-texto-manual')!, qr))
  await act(async () => boton(contenedor, 'Leer contenido QR localmente')!.click())
  await flush()
  await act(async () => boton(contenedor, 'Mercado')!.click())
  await act(async () => boton(contenedor, 'Guardar factura ($85.000)')!.click())
  await flush()
  const lote = [...entorno.compraPort.pendientes.values()][0] as LoteCompraLista
  expect(lote.filas.compra_item_lista).toHaveLength(1)
  expect(document.body.querySelector('[role="dialog"]')?.textContent ?? '').toContain('Poner al 100 %')
})

it('S2/S4: la compra a cuotas también vincula la lista y ofrece el ajuste', async () => {
  const entorno = crearEntorno(CATALOGO_CON_TARJETA)
  entorno.listaPort.datos.items = [
    itemLista('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' }),
  ]
  entorno.listaPort.datos.insumos = [insumo('insumo-1', 'Concentrado')]
  entorno.listaPort.carrito = [{ itemListaId: 'item-1', precioReferencia: null }]
  const { contenedor } = await montarApp(entorno, '/compra', {
    lista: { items: [linea('item-1', 'Concentrado', { itemDespensaId: 'insumo-1' })] },
  })

  await act(async () => tecla(contenedor, '5')?.click())
  await act(async () => tecla(contenedor, '000')?.click())
  await act(async () => boton(contenedor, 'Mercado')?.click())
  await act(async () => boton(contenedor, 'Visa ••4521')!.click())
  const chip3 = [
    ...(contenedor.querySelector('[aria-label^="Número de cuotas"]')?.querySelectorAll('button') ??
      []),
  ].find((b) => b.textContent?.trim() === '3')
  await act(async () => chip3?.click())
  await flush()
  expect(contenedor.querySelector('h1')?.textContent).toBe('Compra a cuotas')

  await act(async () =>
    contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click(),
  )
  await flush()

  const lote = [...entorno.compraPort.pendientes.values()][0] as LoteCompraLista
  expect(lote.filas.compra_item_lista).toHaveLength(1)
  expect(document.body.querySelector('[role="dialog"]')?.textContent ?? '').toContain('Poner al 100 %')
})

it('S5 verifier: la acción de mover tiene un objetivo mínimo de 44 px', async () => {
  const entorno = crearEntorno()
  entorno.listaPort.datos.items = [itemLista('item-1', 'Leche', { seccion: 'lacteos' })]
  const { contenedor } = await montarApp(entorno)
  const mover = boton(contenedor, 'Mover Leche de sección')
  expect(mover).toBeDefined()
  expect(
    mover?.classList.contains('size-11') || mover?.classList.contains('min-h-11'),
  ).toBe(true)
})

it('S1/S2 verifier: a legacy cart row stays selected in Otros, and manual Otros survives typing', async () => {
  const entorno = crearEntorno()
  entorno.listaPort.datos.items = [
    itemLista('item-1', 'Sin pasillo', { seccion: null }),
    itemLista('item-2', 'Café', { seccion: 'despensa' }),
    itemLista('item-3', 'Banano', { seccion: 'frutas_verduras' }),
  ]
  await entorno.listaPort.guardarCarrito([{ itemListaId: 'item-1', precioReferencia: null }])
  const { contenedor } = await montarApp(entorno)
  expect([...contenedor.querySelectorAll('h3')].map((x) => x.textContent)).toEqual([
    'Frutas y verduras',
    'Despensa',
    'Otros',
  ])
  expect(boton(contenedor, 'Quitar Sin pasillo del carrito')?.getAttribute('aria-pressed')).toBe(
    'true',
  )
  await act(async () => contenedor.querySelector<HTMLButtonElement>('#lista-seccion')?.click())
  await flush()
  const otros = [...document.body.querySelectorAll('button')].find(
    (opcion) => opcion.textContent?.trim() === 'Otros' && opcion.getAttribute('role') === 'option',
  )
  expect(otros).toBeDefined()
  await act(async () => otros?.click())
  await act(async () =>
    escribir(contenedor.querySelector<HTMLInputElement>('#lista-nombre')!, 'HUEVOS AA'),
  )
  expect(contenedor.querySelector('#lista-seccion')?.textContent).toContain('Otros')
  await act(async () => contenedor.querySelector<HTMLFormElement>('form')?.requestSubmit())
  await flush()
  const lote = entorno.listaPort.enviados.at(-1)
  expect(lote?.filas.item_lista[0]).toMatchObject({ nombre: 'HUEVOS AA', seccion: 'otros' })
})
