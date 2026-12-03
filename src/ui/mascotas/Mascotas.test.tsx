// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { crearControladorMascotas, type DatosDespensa, type MascotasPort } from '../../app/controladorMascotas'
import type { Hogar, Servicios, Sesion } from '../../app/fundacion'
import type { LoteMascotas } from '../../domain/loteMascotas'
import { RutasFundacion } from '../RutasFundacion'
import { EVENTO_COMPRAS_ACTUALIZADAS, notificarComprasActualizadas } from '../eventosDatos'

const raices: Root[] = []

function hogarDePrueba(): Hogar {
  const santiago = { id: 'm-santiago', nombre: 'Santiago', rol: 'admin' as const, activo: true }
  const camila = { id: 'm-camila', nombre: 'Camila', rol: 'miembro' as const, activo: true }
  return { id: 'h-1', nombre: 'Casa Santiago y Camila', miembroActual: santiago, miembros: [santiago, camila] }
}

function datosIniciales(): DatosDespensa {
  return {
    mascotas: [
      { id: 'mas-luna', nombre: 'Luna', especie: 'perro', fechaNacimiento: null, colores: [], activa: true, seq: 3 },
      { id: 'mas-milo', nombre: 'Milo', especie: 'gato', fechaNacimiento: null, colores: [], activa: true, seq: 4 },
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
    ],
    observaciones: [
      {
        id: 'obs-conc',
        itemDespensaId: 'it-conc',
        compraId: null,
        fecha: '2026-11-20',
        nivelPct: 50,
        origen: 'ajuste',
        ambito: 'hogar',
      },
      {
        id: 'obs-arena',
        itemDespensaId: 'it-arena',
        compraId: 'c-arena',
        fecha: '2026-11-11',
        nivelPct: 100,
        origen: 'compra',
        ambito: 'hogar',
      },
    ],
    compras: [
      {
        id: 'c-milo-conc',
        fecha: '2026-11-15',
        descripcion: 'Concentrado gato 3 kg',
        montoTotal: 68_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: 'mas-milo',
        itemDespensaId: null,
      },
      {
        id: 'c-arena',
        fecha: '2026-11-11',
        descripcion: 'Arena sanitaria 10 kg',
        montoTotal: 42_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: 'mas-milo',
        itemDespensaId: 'it-arena',
      },
      {
        id: 'c-luna-vet',
        fecha: '2026-11-08',
        descripcion: 'Consulta veterinaria',
        montoTotal: 115_000,
        categoriaId: 'cat-mascotas',
        ambito: 'hogar',
        mascotaId: 'mas-luna',
        itemDespensaId: null,
      },
      {
        id: 'c-shampoo',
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
        id: 'c-taxi',
        fecha: '2026-11-08',
        descripcion: 'Taxi veterinaria',
        montoTotal: 18_000,
        categoriaId: 'cat-transporte',
        ambito: 'hogar',
        mascotaId: 'mas-luna',
        itemDespensaId: null,
      },
      {
        id: 'c-personal',
        fecha: '2026-11-16',
        descripcion: 'Correa personal',
        montoTotal: 35_000,
        categoriaId: 'cat-mascotas',
        ambito: 'personal',
        mascotaId: 'mas-luna',
        itemDespensaId: null,
      },
    ],
    categorias: [
      { id: 'cat-mascotas', nombre: 'Mascotas' },
      { id: 'cat-transporte', nombre: 'Transporte' },
    ],
    medios: [
      { id: 'med-comun', nombre: 'Cuenta común · Hogar', tipo: 'medio', ambito: null },
      {
        id: 'tar-visa',
        nombre: 'Visa Hogar ••4521',
        tipo: 'tarjeta',
        ambito: 'hogar',
        ultimos4: '4521',
        diaCorte: 25,
        diaPago: 10,
        tasa: null,
      },
    ],
  }
}

function crearPuertoEnMemoria(estadoInicial = datosIniciales()) {
  const estado = structuredClone(estadoInicial)
  const lotesEnviados: LoteMascotas[] = []
  let snap: DatosDespensa | null = null
  let seq = estado.mascotas.reduce((mayor, mascota) => Math.max(mayor, mascota.seq), 0)

  const port: MascotasPort = {
    async leer() {
      return structuredClone(estado)
    },
    async leerInstantanea() {
      return snap ? structuredClone(snap) : null
    },
    async guardarInstantanea(datos) {
      snap = structuredClone(datos)
    },
    async enviarLote(lote) {
      lotesEnviados.push(lote)
      if (lote.tipo === 'mascota') {
        const m = lote.filas.mascota[0]
        seq += 1
        estado.mascotas.push({
          id: m.id,
          nombre: m.nombre,
          especie: m.especie,
          fechaNacimiento: m.fecha_nacimiento,
          colores: m.colores,
          activa: true,
          seq,
        })
        return { estado: 'aplicado', filas: [{ tabla: 'mascota', id: m.id, seq }] }
      } else if (lote.tipo === 'mascota_editar') {
        const m = lote.filas.mascota[0]
        const mascota = estado.mascotas.find((candidata) => candidata.id === m.id)
        if (!mascota || mascota.seq !== m.base_seq) {
          return { estado: 'rechazado', motivo: 'conflicto' }
        }
        mascota.nombre = m.nombre
        mascota.especie = m.especie
        mascota.colores = m.colores
        seq += 1
        mascota.seq = seq
        return { estado: 'aplicado', filas: [{ tabla: 'mascota', id: mascota.id, seq }] }
      } else if (lote.tipo === 'mascota_eliminar') {
        const m = lote.filas.mascota[0]
        const mascota = estado.mascotas.find((candidata) => candidata.id === m.id)
        if (!mascota || mascota.seq !== m.base_seq) {
          return { estado: 'rechazado', motivo: 'conflicto' }
        }
        mascota.activa = false
        seq += 1
        mascota.seq = seq
        for (const item of estado.items) {
          const ids = (item.mascotaIds ?? (item.mascotaId ? [item.mascotaId] : [])).filter(
            (id) => id !== mascota.id,
          )
          item.mascotaIds = ids
          item.mascotaId = ids.length === 1 ? ids[0]! : null
        }
        return { estado: 'aplicado', filas: [{ tabla: 'mascota', id: mascota.id, seq }] }
      } else if (lote.tipo === 'item_despensa') {
        const i = lote.filas.item_despensa[0]
        estado.items.push({
          id: i.id,
          mascotaId: i.mascota_id,
          mascotaIds: i.mascota_ids ?? (i.mascota_id ? [i.mascota_id] : []),
          nombre: i.nombre,
          tipo: i.tipo,
          categoriaId: i.categoria_id,
          frecuenciaDias: i.frecuencia_dias,
          umbralAlertaPct: i.umbral_alerta_pct,
          montoHabitual: i.monto_habitual,
          activo: true,
        })
      } else if (lote.tipo === 'ajuste_nivel') {
        const n = lote.filas.nivel_despensa[0]
        estado.observaciones.push({
          id: n.id,
          itemDespensaId: n.item_despensa_id,
          compraId: null,
          fecha: n.fecha,
          nivelPct: n.nivel_pct,
          origen: 'ajuste',
          ambito: 'hogar',
        })
      } else {
        const c = lote.filas.compra[0]
        const n = lote.filas.nivel_despensa[0]
        estado.compras.push({
          id: c.id,
          fecha: c.fecha,
          descripcion: c.descripcion,
          montoTotal: c.monto_total,
          categoriaId: c.categoria_id,
          ambito: c.ambito,
          mascotaId: c.mascota_id,
          itemDespensaId: c.item_despensa_id,
        })
        estado.observaciones.push({
          id: n.id,
          itemDespensaId: n.item_despensa_id,
          compraId: c.id,
          fecha: n.fecha,
          nivelPct: 100,
          origen: 'compra',
          ambito: c.ambito,
        })
        if (c.ambito === 'hogar' && lote.actualizar_monto_habitual) {
          const it = estado.items.find((x) => x.id === c.item_despensa_id)
          if (it) it.montoHabitual = c.monto_total
        }
      }
      return { estado: 'aplicado' }
    },
  }

  return { port, estado, lotesEnviados }
}

function montarApp(ruta: string, port: MascotasPort) {
  const contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)

  let seq = 0
  const hogar = hogarDePrueba()
  const servicios: Servicios = {
    auth: {
      observarSesion(observar) {
        observar({ usuarioId: 'u-1' } satisfies Sesion)
        return () => {}
      },
      async pedirCodigo() {},
      async verificarCodigo() {},
      async salir() {},
    },
    hogares: {
      async cargar() {
        return hogar
      },
      async crear() {
        return { hogarId: hogar.id, miembroId: hogar.miembroActual.id }
      },
    },
    mascotas: (alcance) =>
      crearControladorMascotas({
        port,
        alcance,
        ahora: () => new Date('2026-11-22T12:00:00Z'),
        nuevoId: () => `01950000-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
      }),
  }

  act(() => {
    raiz.render(
      <MemoryRouter initialEntries={[ruta]}>
        <RutasFundacion servicios={servicios} />
      </MemoryRouter>,
    )
  })
  return { contenedor }
}

const esperar = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 25))
  })
}

function escribir(el: HTMLInputElement | HTMLSelectElement, valor: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  act(() => {
    setter?.call(el, valor)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

afterEach(() => {
  for (const r of raices.splice(0)) act(() => r.unmount())
  document.body.innerHTML = ''
})

/** The fixtures live in November 2026: the clock must not depend on the day the suite runs. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-25T15:00:00-05:00'))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('UI Despensa de mascotas (Núcleo 4)', () => {
  it('muestra gasto reconciliable $245.000, filtra por mascota y ajusta nivel inline disparando alerta', async () => {
    const { port } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    expect(contenedor.textContent).toContain('Luna y Milo')
    expect(contenedor.textContent).toContain('$245.000')
    expect(contenedor.textContent).toContain('Concentrado adulto 12 kg')
    expect(contenedor.textContent).toContain('Arena sanitaria 10 kg')

    // Filtra por Milo
    const chipMilo = Array.from(contenedor.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Milo'),
    )
    expect(chipMilo).toBeTruthy()
    act(() => {
      chipMilo!.click()
    })
    expect(contenedor.textContent).not.toContain('Concentrado adulto 12 kg')
    expect(contenedor.textContent).toContain('Arena sanitaria 10 kg')

    // Vuelve a Todas
    const chipTodas = Array.from(contenedor.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Todas'),
    )
    act(() => {
      chipTodas!.click()
    })

    // Barra inferior solo tiene la acción Agregar insumo y el detalle muestra totales por mascota
    const barra = contenedor.querySelector('[aria-label="Agregar insumo de mascotas"]')
    expect(barra?.textContent).toContain('Agregar insumo')
    expect(barra?.textContent).not.toContain('Recomprar')
    expect(contenedor.textContent).toContain('Ver detalle (4)')
    expect(contenedor.textContent).toContain('Milo')

    // Ajustar nivel de Concentrado de 50 % a 20 % -> dispara ▲ Por acabarse
    const btnAbrirAjuste = contenedor.querySelector<HTMLButtonElement>(
      'button[aria-label="Ajustar nivel de Concentrado adulto 12 kg"]',
    )!
    expect(btnAbrirAjuste).toBeTruthy()
    act(() => {
      btnAbrirAjuste.click()
    })
    const inputNivel = contenedor.querySelector('#nivel-it-conc') as HTMLInputElement
    expect(inputNivel).toBeTruthy()
    escribir(inputNivel, '20')
    const btnGuardarNivel = Array.from(contenedor.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Guardar ajuste de nivel'),
    )
    await act(async () => {
      btnGuardarNivel!.click()
    })
    await esperar()

    expect(contenedor.textContent).toContain('Por acabarse')
    expect(contenedor.textContent).toContain('20 %')
  })

  it('rotula el gasto en sentence case, filtra con chips y dibuja barras sin franjas', async () => {
    const { port } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    expect(contenedor.textContent).toContain('Gasto en mascotas')
    expect(contenedor.textContent).not.toContain('Gasto en Mascotas (')

    // T9b: el gasto es el hero de marca y sus tiles hacen de filtro.
    expect(contenedor.querySelector('#gasto-heading')).toBeNull()
    const hero = contenedor.querySelector('.superficie-marca')!
    const filtros = hero.querySelector('[role="group"][aria-label="Filtrar despensa por mascota"]')
    expect(filtros).not.toBeNull()
    const chipTodas = [...(filtros?.querySelectorAll('button') ?? [])].find((b) =>
      b.textContent?.includes('Todas'),
    )
    expect(chipTodas?.getAttribute('aria-pressed')).toBe('true')
    expect([...(filtros?.querySelectorAll('button') ?? [])].map((b) => b.textContent?.trim())).toEqual([
      'Todas',
      'Luna',
      'Milo',
      'Compartido',
    ])

    const barras = [...contenedor.querySelectorAll('[role="progressbar"]')]
    expect(barras.length).toBeGreaterThan(0)
    for (const barra of barras) {
      expect(barra.getAttribute('aria-label')).toMatch(/^Nivel observado de /)
      expect(barra.outerHTML).not.toContain('repeating')
    }
  })

  it('crea nuevo insumo en /mascotas/nuevo-insumo y vuelve a la despensa', async () => {
    const { port } = crearPuertoEnMemoria()
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2024-02-10T15:00:00-05:00'))
      const { contenedor: contFeb } = montarApp('/mascotas/nuevo-insumo', port)
      await esperar()
      expect((contFeb.querySelector('#duracion-dias') as HTMLInputElement).value).toBe('29')

      vi.setSystemTime(new Date('2026-10-15T15:00:00-05:00'))
      const { contenedor: contOct } = montarApp('/mascotas/nuevo-insumo', port)
      await esperar()
      expect((contOct.querySelector('#duracion-dias') as HTMLInputElement).value).toBe('31')

      vi.setSystemTime(new Date('2026-11-26T15:00:00-05:00'))
      const { contenedor } = montarApp('/mascotas/nuevo-insumo', port)
      await esperar()

      expect((contenedor.querySelector('#duracion-dias') as HTMLInputElement).value).toBe('30')

      escribir(contenedor.querySelector('#nombre-insumo') as HTMLInputElement, 'Antipulgas mensual')
      escribir(contenedor.querySelector('#duracion-dias') as HTMLInputElement, '30')
      escribir(contenedor.querySelector('#umbral-alerta') as HTMLInputElement, '20')
      const inputPrecio = contenedor.querySelector('#precio-insumo') as HTMLInputElement
      escribir(inputPrecio, '95000')
      expect(inputPrecio.value).toBe('$95.000')

      const form = contenedor.querySelector('form')!
      await act(async () => {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      })
      await esperar()

      expect(contenedor.textContent).toContain('Antipulgas mensual')
      expect(contenedor.textContent).toContain('Sin registros aún')
    } finally {
      vi.useRealTimers()
    }
  })

  it('permite escoger varias mascotas al agregar un insumo y filtra por cualquiera de ellas', async () => {
    const { port, estado, lotesEnviados } = crearPuertoEnMemoria()
    estado.mascotas.push({ id: 'mas-kiroi', nombre: 'Kiroi', especie: 'gato', fechaNacimiento: null, colores: [], activa: true, seq: 5 })

    const { contenedor } = montarApp('/mascotas/nuevo-insumo', port)
    await esperar()

    escribir(contenedor.querySelector('#nombre-insumo') as HTMLInputElement, 'Gel dental gatos')
    await act(async () => {
      contenedor.querySelector<HTMLInputElement>('#insumo-mascota-mas-kiroi')?.click()
      contenedor.querySelector<HTMLInputElement>('#insumo-mascota-mas-luna')?.click()
    })

    const form = contenedor.querySelector('form')!
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()

    expect(lotesEnviados[0]).toMatchObject({
      tipo: 'item_despensa',
      filas: {
        item_despensa: [expect.objectContaining({ nombre: 'Gel dental gatos', mascota_id: null, mascota_ids: ['mas-kiroi', 'mas-luna'] })],
      },
    })
    expect(contenedor.textContent).toContain('Kiroi, Luna')

    await act(async () => {
      Array.from(contenedor.querySelectorAll('button')).find((b) => b.textContent?.includes('Luna'))?.click()
    })
    expect(contenedor.textContent).toContain('Gel dental gatos')

    await act(async () => {
      Array.from(contenedor.querySelectorAll('button')).find((b) => b.textContent?.includes('Milo'))?.click()
    })
    expect(contenedor.textContent).not.toContain('Gel dental gatos')
  })

  it('D11: la recompra con tarjeta en modo libre no pide cuotas y no crea plan', async () => {
    const estado = datosIniciales()
    estado.medios = [
      { id: 'med-comun', nombre: 'Cuenta común · Hogar', tipo: 'medio', ambito: null },
      {
        id: 'tar-libre',
        nombre: 'Alkosto Hogar',
        tipo: 'tarjeta',
        ambito: 'hogar',
        ultimos4: '9012',
        diaCorte: 5,
        diaPago: 26,
        tasa: null,
        pagoLibre: true,
      },
    ]
    const { port, lotesEnviados } = crearPuertoEnMemoria(estado)
    const { contenedor } = montarApp('/mascotas/recomprar/it-conc', port)
    await esperar()

    await act(async () => {
      contenedor.querySelector<HTMLButtonElement>('#recompra-medio')?.click()
    })
    const opcion = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) =>
      item.textContent?.includes('Alkosto Hogar'),
    )
    await act(async () => {
      opcion?.click()
    })

    expect(contenedor.querySelector('#recompra-cuotas')).toBeNull()
    expect(contenedor.textContent).toContain('Suma a la deuda de la tarjeta.')

    await act(async () => {
      contenedor.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()
    const lote = lotesEnviados.at(-1)
    expect(lote).toMatchObject({ tipo: 'recompra' })
    if (!lote || lote.tipo !== 'recompra') throw new Error('Sin lote de recompra')
    expect(lote.filas.cuota).toHaveLength(0)
    expect(lote.filas.plan_de_cuotas).toMatchObject([{ sistema: 'sin_calendario' }])
  })

  it('recompra 1-tap en /mascotas/recomprar/:itemId sube nivel a 100 % y suma gasto solo si hogar (I23)', async () => {
    const { port, estado, lotesEnviados } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas/recomprar/it-conc', port)
    await esperar()

    expect(contenedor.textContent).toContain('Recomprar insumo')
    const inputMonto = contenedor.querySelector('#recompra-monto') as HTMLInputElement
    expect(inputMonto.value).toBe('$165.000')

    // Cambia precio a 170.000 y guarda como hogar actualizando monto habitual
    escribir(inputMonto, '170000')
    expect(inputMonto.value).toBe('$170.000')
    const form = contenedor.querySelector('form')!
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()
    // La cifra del héroe interpola (S10.2): espera el final del tween.
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 380))
    })

    expect(contenedor.textContent).toContain('$415.000') // 245.000 + 170.000
    expect(estado.items.find((i) => i.id === 'it-conc')?.montoHabitual).toBe(170_000)
    expect(lotesEnviados[0]).toMatchObject({ tipo: 'recompra', actualizar_monto_habitual: true })

    // Ahora probar ámbito personal: oculta/desactiva actualizar monto habitual
    const { contenedor: c2 } = montarApp('/mascotas/recomprar/it-conc', port)
    await esperar()
    const btnPersonal = Array.from(c2.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Personal',
    )
    act(() => {
      btnPersonal!.click()
    })
    expect(c2.querySelector('#recompra-actualizar-habitual')).toBeNull()
    await act(async () => {
      c2.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()
    expect(lotesEnviados.at(-1)).toMatchObject({ tipo: 'recompra', actualizar_monto_habitual: false })
  })

  it('recarga Mascotas ante evento hogar:compras-actualizadas y emite evento al recomprar', async () => {
    const { port, estado } = crearPuertoEnMemoria()
    const leerEspia = vi.spyOn(port, 'leer')
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    expect(contenedor.textContent).toContain('$245.000')
    expect(leerEspia).toHaveBeenCalledTimes(1)

    estado.compras.push({
      id: 'c-premio',
      fecha: '2026-11-23',
      descripcion: 'Galletas',
      montoTotal: 30_000,
      categoriaId: 'cat-mascotas',
      ambito: 'hogar',
      mascotaId: 'mas-luna',
      itemDespensaId: null,
    })

    await act(async () => {
      notificarComprasActualizadas()
    })
    await esperar()
    // La cifra del héroe interpola (S10.2): espera el final del tween.
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 380))
    })

    expect(leerEspia).toHaveBeenCalledTimes(2)
    expect(contenedor.textContent).toContain('$275.000')

    let eventoRecibido = false
    const handler = () => {
      eventoRecibido = true
    }
    window.addEventListener(EVENTO_COMPRAS_ACTUALIZADAS, handler)
    const { contenedor: contRecompra } = montarApp('/mascotas/recomprar/it-conc', port)
    await esperar()
    await act(async () => {
      contRecompra.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()
    window.removeEventListener(EVENTO_COMPRAS_ACTUALIZADAS, handler)
    expect(eventoRecibido).toBe(true)
  })
})

describe('Creación de mascota desde la barra de acción (S7)', () => {
  it('abre la hoja, elige un color y crea la mascota con ese color', async () => {
    const { port, estado, lotesEnviados } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    const barra = contenedor.querySelector('[aria-label="Agregar insumo de mascotas"]')!
    const botonAgregar = barra.querySelector<HTMLButtonElement>(
      'button[aria-label="Agregar mascota"]',
    )
    expect(botonAgregar).not.toBeNull()
    expect(
      [...contenedor.querySelectorAll('summary')].map((s) => s.textContent?.trim()),
    ).not.toContain('Agregar mascota')

    act(() => {
      botonAgregar!.click()
    })
    const hoja = document.querySelector('[role="dialog"]')
    expect(hoja?.textContent).toContain('Agregar mascota')

    escribir(hoja!.querySelector('#nueva-mascota-nombre') as HTMLInputElement, 'Nala')

    const negro = hoja!.querySelector<HTMLButtonElement>('button[aria-label="Color Negro"]')!
    expect(negro.getAttribute('aria-pressed')).toBe('false')
    expect(negro.querySelector('svg')).toBeNull()
    act(() => {
      negro.click()
    })
    expect(negro.getAttribute('aria-pressed')).toBe('true')
    expect(negro.textContent).not.toContain('✓')

    await act(async () => {
      hoja!
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()

    expect(lotesEnviados.at(-1)).toMatchObject({
      tipo: 'mascota',
      filas: { mascota: [expect.objectContaining({ nombre: 'Nala', colores: ['negro'] })] },
    })
    expect(estado.mascotas.find((m) => m.nombre === 'Nala')?.colores).toEqual(['negro'])

    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 200))
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    const tileNala = [...contenedor.querySelectorAll<HTMLElement>('[data-tile-mascota]')].find(
      (tile) => tile.textContent?.includes('Nala'),
    )!
    const burbuja = tileNala.querySelector<HTMLElement>('[data-color-mascota]')!
    expect(burbuja).not.toBeNull()
    expect(burbuja.dataset.colorMascota).toBe('negro')
    expect(burbuja.style.backgroundColor).not.toBe('')

    const tileLuna = [...contenedor.querySelectorAll<HTMLElement>('[data-tile-mascota]')].find(
      (tile) => tile.textContent?.includes('Luna'),
    )!
    expect(tileLuna.querySelector('[data-color-mascota]')).toBeNull()
  })

  it('crea un gato de tres colores y recorta las manchas dentro de la silueta', async () => {
    const { port, estado, lotesEnviados } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    const agregar = contenedor.querySelector<HTMLButtonElement>(
      'button[aria-label="Agregar mascota"]',
    )!
    act(() => agregar.click())
    const hoja = document.querySelector('[role="dialog"]')!
    escribir(hoja.querySelector('#nueva-mascota-nombre') as HTMLInputElement, 'Kiroi')
    await act(async () => hoja.querySelector<HTMLButtonElement>('#nueva-mascota-especie')!.click())
    const gato = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((opcion) => opcion.textContent?.trim() === 'Gato')!
    await act(async () => gato.click())

    const gris = hoja.querySelector<HTMLButtonElement>('button[aria-label="Color Gris"]')!
    const blanco = hoja.querySelector<HTMLButtonElement>('button[aria-label="Color Blanco"]')!
    act(() => {
      gris.click()
    })
    act(() => {
      blanco.click()
    })
    act(() => hoja.querySelector<HTMLButtonElement>('button[aria-label="Color Negro"]')!.click())
    expect(gris.getAttribute('aria-pressed')).toBe('true')
    expect(blanco.getAttribute('aria-pressed')).toBe('true')
    expect(hoja.querySelectorAll('[data-manchas-pelaje] > path')).toHaveLength(2)
    expect(hoja.querySelector<HTMLElement>('[data-perfil-color-mascota]')?.style.backgroundImage).toBe('')

    await act(async () => {
      hoja
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()

    expect(lotesEnviados.at(-1)).toMatchObject({
      tipo: 'mascota',
      filas: {
        mascota: [expect.objectContaining({ nombre: 'Kiroi', colores: ['gris', 'blanco', 'negro'] })],
      },
    })
    expect(estado.mascotas.find((m) => m.nombre === 'Kiroi')?.colores).toEqual(['gris', 'blanco', 'negro'])

    const tile = [...contenedor.querySelectorAll<HTMLElement>('[data-tile-mascota]')].find(
      (elemento) => elemento.textContent?.includes('Kiroi'),
    )!
    const perfil = tile.querySelector<HTMLElement>('[data-color-mascota]')!
    expect(perfil.dataset.colorMascota).toBe('gris,blanco,negro')
    expect(perfil.style.backgroundImage).toBe('')
    expect(perfil.querySelector('[data-manchas-pelaje]')?.getAttribute('clip-path'))
      .toBe(`url(#${perfil.querySelector('clipPath')?.id})`)
  })

  it('elimina una mascota repetida desde la hoja de edición', async () => {
    const { port, estado, lotesEnviados } = crearPuertoEnMemoria()
    estado.mascotas.push({
      id: 'mas-kiroi',
      nombre: 'Kiroi',
      especie: 'gato',
      fechaNacimiento: null,
      colores: [],
      activa: true,
      seq: 5,
    })
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    const boton = (nombre: string) =>
      [...contenedor.querySelectorAll<HTMLButtonElement>('button')].find(
        (elemento) =>
          (elemento.getAttribute('aria-label') ?? elemento.textContent?.trim()) === nombre,
      )!

    act(() => boton('Kiroi').click())
    act(() => boton('Editar Kiroi').click())
    const hoja = document.querySelector('[role="dialog"]')!
    act(() => {
      hoja.querySelector<HTMLButtonElement>('button[aria-label="Acciones de la mascota"]')!
        .click()
    })
    act(() => {
      [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')]
        .find((elemento) => elemento.textContent?.trim() === 'Eliminar mascota')!
        .click()
    })

    const confirmacion = document.querySelector('[role="alertdialog"]')!
    expect(confirmacion.textContent).toContain('¿Eliminar «Kiroi»?')
    await act(async () => {
      [...confirmacion.querySelectorAll<HTMLButtonElement>('button')]
        .find((elemento) => elemento.textContent?.trim() === 'Eliminar')!
        .click()
    })
    await esperar()

    expect(lotesEnviados.at(-1)).toMatchObject({
      tipo: 'mascota_eliminar',
      filas: { mascota: [{ id: 'mas-kiroi', base_seq: 5 }] },
    })
    expect(estado.mascotas.find((m) => m.id === 'mas-kiroi')?.activa).toBe(false)
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 220))
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    const tiles = [...contenedor.querySelectorAll<HTMLElement>('[data-tile-mascota]')]
    expect(tiles.some((tile) => tile.textContent?.includes('Kiroi'))).toBe(false)
  })

  it('vuelve a tocar el color elegido para quitarlo', async () => {
    const { port } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    act(() => {
      contenedor
        .querySelector<HTMLButtonElement>('button[aria-label="Agregar mascota"]')!
        .click()
    })
    const hoja = document.querySelector('[role="dialog"]')!
    const rojo = hoja.querySelector<HTMLButtonElement>('button[aria-label="Color Rojo"]')!
    act(() => {
      rojo.click()
    })
    expect(rojo.getAttribute('aria-pressed')).toBe('true')
    act(() => {
      rojo.click()
    })
    expect(rojo.getAttribute('aria-pressed')).toBe('false')
  })
})

describe('Hoja de creación de mascota: reinicio y colores (S7, verificación)', () => {
  it('S7: a dismissed creation sheet reopens clean (no color, default species)', async () => {
    const { port, lotesEnviados } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()
    const add = contenedor.querySelector<HTMLButtonElement>('button[aria-label="Agregar mascota"]')
    expect(add).not.toBeNull()
    act(() => add!.click())
    const white = () => document.querySelector<HTMLButtonElement>('[role="dialog"] [aria-label="Color Blanco"]')!
    act(() => white().click())
    expect(white().getAttribute('aria-pressed')).toBe('true')
    const especie = () => document.querySelector<HTMLButtonElement>('#nueva-mascota-especie')!
    await act(async () => especie().click())
    const gato = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (o) => o.textContent?.trim() === 'Gato',
    )!
    await act(async () => gato.click())
    await act(async () => { await new Promise((r) => setTimeout(r, 220)) })
    expect(especie().textContent?.trim()).toBe('Gato')
    act(() => document.querySelector<HTMLButtonElement>('[role="dialog"] [aria-label="Cerrar"]')!.click())
    await act(async () => { await new Promise((r) => setTimeout(r, 220)) })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(lotesEnviados).toHaveLength(0)
    act(() => add!.click())
    expect(white().getAttribute('aria-pressed')).toBe('false')
    expect(especie().textContent?.trim()).toBe('Perro')
  })

  it('S7/S1: all twelve controls are glyphless and white and black tint only their own bubbles', async () => {
    const { port } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()
    const add = contenedor.querySelector<HTMLButtonElement>('button[aria-label="Agregar mascota"]')!
    for (const [label, name, ink] of [['Blanco', 'Nieve', 'rgb(22, 30, 27)'], ['Negro', 'Sombra', 'rgb(255, 255, 255)']] as const) {
      act(() => add.click())
      const sheet = document.querySelector('[role="dialog"]')!
      const swatches = [...sheet.querySelectorAll<HTMLButtonElement>('[aria-label="Perfil de color de la mascota"] button')]
      expect(swatches).toHaveLength(12)
      expect(swatches.every((b) => b.textContent === '' && !b.querySelector('svg') && b.getAttribute('aria-pressed') === 'false')).toBe(true)
      const swatch = swatches.find((b) => b.getAttribute('aria-label') === `Color ${label}`)!
      act(() => swatch.click())
      expect(swatch.getAttribute('aria-pressed')).toBe('true')
      escribir(sheet.querySelector<HTMLInputElement>('input')!, name)
      await act(async () => { sheet.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
      await act(async () => { await new Promise((r) => setTimeout(r, 220)) })
      const tile = [...contenedor.querySelectorAll('[data-tile-mascota]')].find((t) => t.textContent === name)!
      const bubble = tile.querySelector<HTMLElement>('[data-color-mascota]')!
      expect(bubble.classList.contains('border-white/60')).toBe(true)
      expect(bubble.style.color).toBe(ink)
    }
    for (const name of ['Luna', 'Todas', 'Compartido']) {
      const tile = [...contenedor.querySelectorAll('[data-tile-mascota]')].find((t) => t.textContent === name)!
      expect(tile.querySelector('[data-color-mascota]')).toBeNull()
    }
  })
})

describe('Hero de mascotas (S10.4)', () => {
  it('lleva el gasto al hero con las mascotas como filtro y la alerta en su tile', async () => {
    const { port } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    expect(contenedor.querySelector('h1')?.textContent).toBe('Mascotas')
    expect(contenedor.querySelectorAll('.superficie-marca')).toHaveLength(1)
    const hero = contenedor.querySelector('.superficie-marca')!

    expect(hero.textContent).toContain('Gasto en mascotas')
    expect(hero.querySelector('[data-monto-display]')?.textContent).toBe('$245.000')
    expect(hero.querySelector('[aria-label="Información del cálculo de gasto en mascotas"]')).not.toBeNull()
    expect(hero.textContent).toMatch(/alerta/)

    // Sin alertas todavía: ningún tile dibuja el punto.
    expect(hero.querySelector('[data-alerta-mascota]')).toBeNull()

    // Un insumo bajo dispara el punto en el tile de su mascota.
    const btnAbrirAjuste = contenedor.querySelector<HTMLButtonElement>(
      'button[aria-label="Ajustar nivel de Concentrado adulto 12 kg"]',
    )!
    act(() => {
      btnAbrirAjuste.click()
    })
    escribir(contenedor.querySelector('#nivel-it-conc') as HTMLInputElement, '20')
    const btnGuardarNivel = Array.from(contenedor.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Guardar ajuste de nivel'),
    )
    await act(async () => {
      btnGuardarNivel!.click()
    })
    await esperar()

    const tileLuna = [...hero.querySelectorAll<HTMLElement>('[data-tile-mascota]')].find((tile) =>
      tile.textContent?.includes('Luna'),
    )!
    expect(tileLuna.querySelector('[data-alerta-mascota]')).not.toBeNull()
    expect(hero.textContent).toContain('1 alerta')

    // Each pet tile shows its species glyph; "Todas" keeps the paw.
    const especiePorTile = Object.fromEntries(
      [...hero.querySelectorAll<HTMLElement>('[data-tile-mascota]')].map((tile) => [
        tile.textContent?.trim(),
        tile.querySelector('[data-especie]')?.getAttribute('data-especie') ?? null,
      ]),
    )
    expect(especiePorTile).toMatchObject({ Luna: 'perro', Milo: 'gato', Todas: null })
  })
})

describe('Edición de mascota desde el hero (S13)', () => {
  function tileDe(contenedor: HTMLElement, nombre: string): HTMLElement {
    return [...contenedor.querySelectorAll<HTMLElement>('[data-tile-mascota]')].find(
      (tile) => tile.textContent?.trim() === nombre,
    )!
  }

  const lapiz = (contenedor: HTMLElement) =>
    contenedor.querySelector<HTMLButtonElement>('button[aria-label^="Editar "]')

  it('muestra el lápiz solo con una mascota elegida y abre la hoja con sus valores', async () => {
    const { port } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    expect(lapiz(contenedor)).toBeNull()

    act(() => tileDe(contenedor, 'Milo').click())
    const boton = lapiz(contenedor)
    expect(boton).not.toBeNull()
    expect(boton!.getAttribute('aria-label')).toBe('Editar Milo')
    // Vive en la fila del encabezado del hero, junto al resumen de alertas.
    expect(boton!.parentElement?.textContent).toContain('Sin alertas')

    act(() => tileDe(contenedor, 'Compartido').click())
    expect(lapiz(contenedor)).toBeNull()
    act(() => tileDe(contenedor, 'Todas').click())
    expect(lapiz(contenedor)).toBeNull()

    act(() => tileDe(contenedor, 'Milo').click())
    act(() => lapiz(contenedor)!.click())
    const hoja = document.querySelector('[role="dialog"]')!
    expect(hoja.textContent).toContain('Editar mascota')
    expect((hoja.querySelector('#editar-mascota-nombre') as HTMLInputElement).value).toBe('Milo')
    expect(hoja.querySelector('#editar-mascota-especie')?.textContent?.trim()).toBe('Gato')
    expect(
      [...hoja.querySelectorAll<HTMLButtonElement>('[aria-label="Perfil de color de la mascota"] button')].every(
        (swatch) => swatch.getAttribute('aria-pressed') === 'false',
      ),
    ).toBe(true)
  })

  it('guarda los cambios, cierra la hoja y actualiza el tile al instante', async () => {
    const { port, lotesEnviados } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    act(() => tileDe(contenedor, 'Luna').click())
    act(() => lapiz(contenedor)!.click())
    const hoja = () => document.querySelector('[role="dialog"]')!

    escribir(hoja().querySelector('#editar-mascota-nombre') as HTMLInputElement, 'Luna María')
    await act(async () => hoja().querySelector<HTMLButtonElement>('#editar-mascota-especie')!.click())
    const gato = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (opcion) => opcion.textContent?.trim() === 'Gato',
    )!
    await act(async () => gato.click())
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 220))
    })
    act(() => hoja().querySelector<HTMLButtonElement>('[aria-label="Color Gris"]')!.click())

    await act(async () => {
      hoja().querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await esperar()

    expect(lotesEnviados.at(-1)).toMatchObject({
      tipo: 'mascota_editar',
      filas: {
        mascota: [
          {
            id: 'mas-luna',
            nombre: 'Luna María',
            especie: 'gato',
            colores: ['gris'],
            base_seq: 3,
          },
        ],
      },
    })

    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 220))
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    const tileLuna = tileDe(contenedor, 'Luna María')
    expect(tileLuna).toBeTruthy()
    expect(tileLuna.querySelector<HTMLElement>('[data-color-mascota]')?.dataset.colorMascota).toBe(
      'gris',
    )
  })

  it('Cancelar descarta los cambios y al reabrir muestra los valores actuales', async () => {
    const { port, lotesEnviados } = crearPuertoEnMemoria()
    const { contenedor } = montarApp('/mascotas', port)
    await esperar()

    act(() => tileDe(contenedor, 'Luna').click())
    act(() => lapiz(contenedor)!.click())
    escribir(
      document.querySelector<HTMLInputElement>('#editar-mascota-nombre')!,
      'Luna Borrada',
    )
    const cancelar = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
      (boton) => boton.getAttribute('aria-label') === 'Cerrar',
    )!
    act(() => cancelar.click())
    await act(async () => {
      await new Promise((resolver) => setTimeout(resolver, 220))
    })

    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(lotesEnviados).toHaveLength(0)
    expect(contenedor.textContent).not.toContain('Luna Borrada')
    expect(tileDe(contenedor, 'Luna')).toBeTruthy()

    act(() => lapiz(contenedor)!.click())
    expect(
      (document.querySelector('#editar-mascota-nombre') as HTMLInputElement).value,
    ).toBe('Luna')
  })
})

it('S13: cancelar un borrador conserva la mascota, su filtro y su insumo', async () => {
  const { port, lotesEnviados } = crearPuertoEnMemoria()
  const { contenedor } = montarApp('/mascotas', port)
  await esperar()
  const boton = (nombre: string) =>
    [...document.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === nombre,
    )!
  act(() => boton('Luna').click())
  expect(boton('Editar Luna')).toBeDefined()
  act(() => boton('Editar Luna').click())
  const campo = () => document.querySelector<HTMLInputElement>('#editar-mascota-nombre')!
  escribir(campo(), 'Luna borrador')
  act(() => boton('Cerrar').click())
  expect(lotesEnviados).toEqual([])
  expect(contenedor.textContent).toContain('Concentrado adulto 12 kg')
  act(() => boton('Editar Luna').click())
  expect(campo().value).toBe('Luna')
})

it('S13: una recarga no cambia la versión de un formulario abierto', async () => {
  const { port, estado, lotesEnviados } = crearPuertoEnMemoria()
  montarApp('/mascotas', port)
  await esperar()
  const boton = (nombre: string) =>
    [...document.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === nombre,
    )!
  act(() => boton('Luna').click())
  act(() => boton('Editar Luna').click())
  Object.assign(estado.mascotas[0]!, { colores: ['negro'], seq: 99 })
  act(() => notificarComprasActualizadas())
  await esperar()
  escribir(document.querySelector<HTMLInputElement>('#editar-mascota-nombre')!, 'Luna borrador')
  await act(async () => boton('Guardar cambios').click())
  expect(estado.mascotas[0]?.colores).toEqual(['negro'])
  expect(lotesEnviados[0]).toMatchObject({ filas: { mascota: [{ base_seq: 3 }] } })
  // La hoja sigue abierta y se rellena con la fila fresca del servidor.
  expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  expect(document.querySelector<HTMLInputElement>('#editar-mascota-nombre')!.value).toBe('Luna')
  expect(
    document
      .querySelector<HTMLButtonElement>('[role="dialog"] [aria-label="Color Negro"]')!
      .getAttribute('aria-pressed'),
  ).toBe('true')
})
