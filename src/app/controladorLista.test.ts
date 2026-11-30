import { describe, expect, it } from 'vitest'
import type { MascotasPort, ResultadoEnvioMascotas } from './controladorMascotas'
import {
  crearControladorLista,
  type DatosLista,
  type LineaCarritoGuardada,
  type ListaPort,
  type MotivoRechazoLista,
} from './controladorLista'
import { ErrorLista } from './lista'
import type { LoteLista } from '../domain/loteLista'
import type { LoteMascotas } from '../domain/loteMascotas'
import type { ItemDespensa, ObservacionNivel } from '../domain/mascotas'
import type { SeccionLista } from '../domain/seccionesLista'

const ALCANCE = { hogarId: 'hogar-1', miembroId: 'ana' }
const AHORA = () => new Date('2026-11-22T15:00:00Z')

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
  rechazados: { loteId: string; motivo: string }[] = []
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
      if (this.rechazo) {
        this.rechazados.push({ loteId: lote.lote_id, motivo: 'El ítem cambió en otro dispositivo.' })
        continue
      }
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
    return { pendientes: this.pendientes.length, rechazados: [...this.rechazados] }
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

function montar() {
  let seq = 0
  const port = new PuertoListaFalso()
  const mascotas = new MascotasFalso()
  const controlador = crearControladorLista({
    port,
    mascotas,
    alcance: ALCANCE,
    ahora: AHORA,
    nuevoId: () => `01950000-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
  })
  return { port, mascotas, controlador }
}

function insumo(id: string, extra: Partial<ItemDespensa> = {}): ItemDespensa {
  return {
    id,
    mascotaId: null,
    nombre: id,
    tipo: 'comida',
    categoriaId: 'cat-mascotas',
    frecuenciaDias: 30,
    umbralAlertaPct: 20,
    montoHabitual: 50_000,
    activo: true,
    ...extra,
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

describe('controlador de la lista de mercado', () => {
  it('agrega un ítem y lo muestra al instante aunque no haya red', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()
    port.sinRed = true
    await controlador.cargar()

    const resultado = await controlador.agregarItem({ nombre: 'Leche', cantidad: '2 L' })
    expect(resultado.sinConexion).toBe(true)
    expect(port.pendientes).toHaveLength(1)

    const vista = await controlador.cargar()
    expect(vista.pendientes.map((item) => item.item.nombre)).toEqual(['Leche'])
    expect(vista.pendientes[0]?.item.cantidad).toBe('2 L')
    expect(vista.pendientes[0]?.seq).toBeNull()
  })

  it('agrega sin esperar la red: la vista local lo muestra y la carga siguiente lo envía', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()
    const lecturas = port.lecturas

    const { itemListaId } = await controlador.agregarItem({ nombre: 'Café' })

    expect(port.enviados).toEqual([])
    expect(port.lecturas).toBe(lecturas)
    const local = await controlador.vistaLocal()
    expect(local?.pendientes.map((item) => item.item.id)).toEqual([itemListaId])

    const vista = await controlador.cargar()
    expect(port.enviados.map((lote) => lote.tipo)).toEqual(['item_lista_alta'])
    expect(vista.pendientes.map((item) => item.item.nombre)).toEqual(['Café'])
  })

  it('marcar en el carrito y leer la vista local no consultan el servidor', async () => {
    const { port, controlador } = montar()
    port.datos.items = [{
      id: 'item-1', hogarId: ALCANCE.hogarId, nombre: 'Leche', cantidad: null,
      itemDespensaId: null, seccion: null, eliminadoEn: null, seq: 3,
    }]
    await controlador.cargar()
    const lecturas = port.lecturas

    await controlador.marcarEnCarrito('item-1')
    const vista = await controlador.vistaLocal()

    expect(port.lecturas).toBe(lecturas)
    expect(vista?.carrito.map((linea) => linea.itemListaId)).toEqual(['item-1'])
    expect(vista?.pendientes[0]?.enCarrito).toBe(true)
  })

  it('eliminar usa la copia local: no relee el servidor y la vista local ya no lo muestra', async () => {
    const { port, controlador } = montar()
    port.datos.items = [{
      id: 'item-1', hogarId: ALCANCE.hogarId, nombre: 'Arena', cantidad: null,
      itemDespensaId: null, seccion: null, eliminadoEn: null, seq: 7,
    }]
    await controlador.cargar()
    const lecturas = port.lecturas

    const resultado = await controlador.eliminarItem('item-1')

    expect(resultado).toEqual({ estado: 'eliminado', sinConexion: false })
    expect(port.lecturas).toBe(lecturas)
    expect(port.enviados.map((lote) => lote.tipo)).toEqual(['item_lista_eliminar'])
    expect((await controlador.vistaLocal())?.pendientes).toEqual([])
  })

  it('eliminar un ítem recién agregado cuya alta ya salió relee su seq y lo elimina', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()
    const { itemListaId } = await controlador.agregarItem({ nombre: 'Pan' })
    // El alta se envió en segundo plano, pero la copia local aún no tiene `seq`.
    await port.enviarPendientes()

    const resultado = await controlador.eliminarItem(itemListaId)

    expect(resultado).toEqual({ estado: 'eliminado', sinConexion: false })
    expect(port.enviados.map((lote) => lote.tipo)).toEqual(['item_lista_alta', 'item_lista_eliminar'])
    expect((await controlador.vistaLocal())?.pendientes).toEqual([])
  })

  it('sin copia local la vista local no existe', async () => {
    const { controlador } = montar()
    await expect(controlador.vistaLocal()).resolves.toBeNull()
  })

  it('elimina un alta pendiente cancelando su lote, sin enviar tombstone', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()
    port.sinRed = true
    const { itemListaId } = await controlador.agregarItem({ nombre: 'Pan' })

    const resultado = await controlador.eliminarItem(itemListaId)
    expect(resultado).toEqual({ estado: 'eliminado', sinConexion: false })
    expect(port.pendientes).toHaveLength(0)
    expect(port.enviados).toEqual([])
  })

  it('un conflicto al eliminar se devuelve tipado y no borra el ítem en silencio', async () => {
    const { port, controlador } = montar()
    port.datos.items = [{
      id: 'item-1',
      hogarId: ALCANCE.hogarId,
      nombre: 'Arena',
      cantidad: null,
      itemDespensaId: null,
      seccion: null,
      eliminadoEn: null,
      seq: 7,
    }]
    port.rechazo = 'conflicto'

    const resultado = await controlador.eliminarItem('item-1')
    expect(resultado.estado).toBe('conflicto')
    expect(port.datos.items).toHaveLength(1)

    const vista = await controlador.cargar()
    expect(vista.pendientes.map((item) => item.item.id)).toEqual(['item-1'])
  })

  it('marca, cambia y quita el precio estimado del carrito local (L1)', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()

    await controlador.marcarEnCarrito('item-1', 15_000)
    await controlador.fijarPrecioReferencia('item-1', 9_900)
    expect(port.carrito).toEqual([{ itemListaId: 'item-1', precioReferencia: 9_900 }])

    await expect(controlador.marcarEnCarrito('item-2', -5)).rejects.toBeInstanceOf(ErrorLista)
    await expect(controlador.fijarPrecioReferencia('item-3', 1_000)).rejects.toThrow(
      'Marca el ítem en el carrito primero.',
    )

    await controlador.desmarcarCarrito('item-1')
    expect(port.carrito).toEqual([])
  })

  it('el carrito sobrevive a otra instancia y se limpia solo al confirmar el guardado', async () => {
    const { port, mascotas, controlador } = montar()
    port.datos.items = [{
      id: 'item-1',
      hogarId: ALCANCE.hogarId,
      nombre: 'Leche',
      cantidad: null,
      itemDespensaId: null,
      seccion: null,
      eliminadoEn: null,
      seq: 1,
    }]
    await controlador.marcarEnCarrito('item-1', 12_000)

    const otra = crearControladorLista({
      port,
      mascotas,
      alcance: ALCANCE,
      ahora: AHORA,
      nuevoId: () => 'id-reinicio',
    })
    const vista = await otra.cargar()
    expect(vista.carrito).toEqual([
      {
        itemListaId: 'item-1',
        nombre: 'Leche',
        cantidad: null,
        itemDespensaId: null,
        precioReferencia: 12_000,
      },
    ])

    await otra.limpiarCarrito()
    expect(port.carrito).toEqual([])
    const tercera = crearControladorLista({
      port,
      mascotas,
      alcance: ALCANCE,
      ahora: AHORA,
      nuevoId: () => 'id-reinicio-2',
    })
    expect((await tercera.cargar()).carrito).toEqual([])
  })

  it('sugiere solo insumos en alerta sin un ítem pendiente que los referencie', async () => {
    const { port, controlador } = montar()
    port.datos.insumos = [insumo('insumo-a'), insumo('insumo-b')]
    port.datos.observaciones = [
      observacion('obs-a', 'insumo-a', 10),
      observacion('obs-b', 'insumo-b', 5),
    ]
    port.datos.items = [{
      id: 'item-a',
      hogarId: ALCANCE.hogarId,
      nombre: 'Concentrado',
      cantidad: null,
      itemDespensaId: 'insumo-a',
      seccion: null,
      eliminadoEn: null,
      seq: 1,
    }]

    const vista = await controlador.cargar()
    expect(vista.sugerencias.map((sugerencia) => sugerencia.item.id)).toEqual(['insumo-b'])
    expect(vista.sugerencias[0]?.nivelActual).toBe(5)
    expect(vista.sugerencias[0]?.estado).toBe('alerta')
  })

  it('deriva los insumos activos y distintos a ofrecer para el ajuste tras la compra', async () => {
    const { port, controlador } = montar()
    port.datos.insumos = [insumo('insumo-a'), insumo('insumo-b'), insumo('insumo-c', { activo: false })]
    port.datos.items = [
      { id: 'item-1', hogarId: ALCANCE.hogarId, nombre: 'Uno', cantidad: null, itemDespensaId: 'insumo-a', seccion: null, eliminadoEn: null, seq: 1 },
      { id: 'item-2', hogarId: ALCANCE.hogarId, nombre: 'Dos', cantidad: null, itemDespensaId: 'insumo-a', seccion: null, eliminadoEn: null, seq: 2 },
      { id: 'item-3', hogarId: ALCANCE.hogarId, nombre: 'Tres', cantidad: null, itemDespensaId: 'insumo-b', seccion: null, eliminadoEn: null, seq: 3 },
      { id: 'item-4', hogarId: ALCANCE.hogarId, nombre: 'Cuatro', cantidad: null, itemDespensaId: 'insumo-c', seccion: null, eliminadoEn: null, seq: 4 },
    ]

    await expect(
      controlador.insumosParaAjusteTrasCompra(['item-1', 'item-2', 'item-3', 'item-4']),
    ).resolves.toEqual(['insumo-a', 'insumo-b'])
  })

  it('ajustarInsumos envía un lote de ajuste al 100 % por insumo y reporta cada fallo', async () => {
    const { mascotas, controlador } = montar()
    mascotas.fallidos.add('insumo-b')

    const resultados = await controlador.ajustarInsumos(['insumo-a', 'insumo-b'])

    expect(resultados).toEqual([
      { itemDespensaId: 'insumo-a', estado: 'aplicado' },
      { itemDespensaId: 'insumo-b', estado: 'rechazado', mensaje: 'No tienes permiso para ajustar ese insumo.' },
    ])
    expect(mascotas.enviados).toHaveLength(2)
    const [primero, segundo] = mascotas.enviados
    expect(primero?.tipo).toBe('ajuste_nivel')
    expect(segundo?.tipo).toBe('ajuste_nivel')
    expect(primero?.lote_id).not.toBe(segundo?.lote_id)
    if (primero?.tipo === 'ajuste_nivel') {
      expect(primero.filas.nivel_despensa[0]).toMatchObject({
        item_despensa_id: 'insumo-a',
        nivel_pct: 100,
        origen: 'ajuste',
      })
    }
  })

  it('agrega con la sección sugerida por el nombre', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()

    const { itemListaId } = await controlador.agregarItem({ nombre: 'Leche' })

    const lote = port.pendientes.at(-1)
    expect(lote?.tipo).toBe('item_lista_alta')
    if (lote?.tipo !== 'item_lista_alta') return
    expect(lote.filas.item_lista[0]?.seccion).toBe('lacteos')

    const local = await controlador.vistaLocal()
    expect(local?.pendientes[0]?.item.id).toBe(itemListaId)
    expect(local?.pendientes[0]?.item.seccion).toBe('lacteos')
    expect(local?.secciones).toEqual([
      expect.objectContaining({ seccion: 'lacteos', etiqueta: 'Lácteos y huevos' }),
    ])
  })

  it('una sección explícita gana a la sugerencia del nombre', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()

    await controlador.agregarItem({ nombre: 'Leche', seccion: 'bebidas' })

    const lote = port.pendientes.at(-1)
    if (lote?.tipo !== 'item_lista_alta') return
    expect(lote.filas.item_lista[0]?.seccion).toBe('bebidas')
    expect((await controlador.vistaLocal())?.secciones.map((grupo) => grupo.seccion)).toEqual([
      'bebidas',
    ])
  })

  it('una sugerencia de mascotas entra en la sección Mascotas', async () => {
    const { port, controlador } = montar()
    port.datos.insumos = [insumo('insumo-1', { nombre: 'Concentrado' })]
    port.datos.observaciones = [observacion('obs-1', 'insumo-1', 10)]
    const vista = await controlador.cargar()
    const sugerencia = vista.sugerencias[0]
    if (!sugerencia) throw new Error('falta la sugerencia')

    const { itemListaId } = await controlador.agregarSugerencia(sugerencia.item)

    const lote = port.pendientes.at(-1)
    if (lote?.tipo !== 'item_lista_alta') return
    expect(lote.filas.item_lista[0]?.seccion).toBe('mascotas')
    const local = await controlador.vistaLocal()
    expect(local?.pendientes.find((item) => item.item.id === itemListaId)?.item.seccion).toBe(
      'mascotas',
    )
  })

  it('mover de sección es local primero y el lote sale en la carga siguiente', async () => {
    const { port, controlador } = montar()
    port.datos.items = [{
      id: 'item-1',
      hogarId: ALCANCE.hogarId,
      nombre: 'Leche',
      cantidad: null,
      itemDespensaId: null,
      seccion: 'lacteos',
      eliminadoEn: null,
      seq: 7,
    }]
    await controlador.cargar()
    const lecturas = port.lecturas

    const resultado = await controlador.moverSeccion('item-1', 'bebidas')

    expect(resultado).toEqual({ estado: 'movido', sinConexion: false })
    expect(port.lecturas).toBe(lecturas)
    expect(port.enviados).toEqual([])
    const lote = port.pendientes.at(-1)
    expect(lote?.tipo).toBe('item_lista_seccion')
    if (lote?.tipo !== 'item_lista_seccion') return
    expect(lote.filas.item_lista[0]).toEqual({ id: 'item-1', seccion: 'bebidas', base_seq: 7 })

    const local = await controlador.vistaLocal()
    expect(local?.pendientes[0]?.item.seccion).toBe('bebidas')
    expect(local?.secciones.map((grupo) => grupo.seccion)).toEqual(['bebidas'])

    const vista = await controlador.cargar()
    expect(port.enviados.map((enviado) => enviado.tipo)).toEqual(['item_lista_seccion'])
    expect(vista.pendientes[0]?.item.seccion).toBe('bebidas')
  })

  it('mover un alta pendiente reescribe su lote en vez de enviar un movimiento', async () => {
    const { port, controlador } = montar()
    await controlador.cargar()
    port.sinRed = true
    const { itemListaId } = await controlador.agregarItem({ nombre: 'Leche' })

    const resultado = await controlador.moverSeccion(itemListaId, 'bebidas')

    expect(resultado.estado).toBe('movido')
    expect(port.enviados).toEqual([])
    expect(port.pendientes).toHaveLength(1)
    const lote = port.pendientes[0]
    expect(lote?.tipo).toBe('item_lista_alta')
    if (lote?.tipo !== 'item_lista_alta') return
    expect(lote.filas.item_lista[0]?.seccion).toBe('bebidas')
    expect((await controlador.vistaLocal())?.pendientes[0]?.item.seccion).toBe('bebidas')
  })

  it('un movimiento rechazado vuelve a la sección del servidor y deja el rechazo visible', async () => {
    const { port, controlador } = montar()
    port.datos.items = [{
      id: 'item-1',
      hogarId: ALCANCE.hogarId,
      nombre: 'Leche',
      cantidad: null,
      itemDespensaId: null,
      seccion: 'lacteos',
      eliminadoEn: null,
      seq: 7,
    }]
    await controlador.cargar()
    port.rechazo = 'conflicto'

    await controlador.moverSeccion('item-1', 'bebidas')
    expect((await controlador.vistaLocal())?.pendientes[0]?.item.seccion).toBe('bebidas')

    const vista = await controlador.cargar()
    expect(vista.pendientes.map((item) => item.item.id)).toEqual(['item-1'])
    expect(vista.pendientes[0]?.item.seccion).toBe('lacteos')
    expect(vista.sincronizacion.rechazados).toHaveLength(1)
    expect(vista.sincronizacion.rechazados[0]?.motivo).toBe(
      'El ítem cambió en otro dispositivo.',
    )
  })
})
