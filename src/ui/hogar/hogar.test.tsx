// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComentariosRapidosPort } from '../../app/comentariosRapidos'
import type { ComerciosPort } from '../../app/comercios'
import type { Hogar } from '../../app/fundacion'
import type { MediosDePagoPort } from '../../app/mediosDePago'
import { TarjetaCategorias } from './TarjetaCategorias'
import { TarjetaComentariosRapidos } from './TarjetaComentariosRapidos'
import { TarjetaComercios } from './TarjetaComercios'
import { TarjetaMediosDePago } from './TarjetaMediosDePago'

const raices: Root[] = []

function hogarDePrueba(): Hogar {
  const santiago = { id: 'm-santiago', nombre: 'Santiago', rol: 'admin' as const, activo: true }
  const camila = { id: 'm-camila', nombre: 'Camila', rol: 'miembro' as const, activo: true }
  return {
    id: 'h-1',
    nombre: 'Casa Santiago y Camila',
    miembroActual: santiago,
    miembros: [santiago, camila],
  }
}

async function montar(nodo: React.ReactNode) {
  const contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => {
    raiz.render(nodo)
  })
  await act(async () => {
    await new Promise((resolver) => setTimeout(resolver, 20))
  })
  return { contenedor }
}

function esperar(ms: number) {
  return act(async () => {
    await new Promise((resolver) => setTimeout(resolver, ms))
  })
}

async function clic(elemento: Element | null | undefined) {
  if (!elemento) throw new Error('Elemento no encontrado')
  await act(async () => {
    elemento.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await act(async () => {
    await new Promise((resolver) => setTimeout(resolver, 10))
  })
}

afterEach(() => {
  for (const raiz of raices.splice(0)) act(() => raiz.unmount())
  document.body.innerHTML = ''
})

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

describe('Tarjeta de comercios', () => {
  function comerciosDePrueba(eliminar: (comercioId: string) => Promise<void>): ComerciosPort {
    return {
      listar: vi.fn(async () => ({
        comercios: [
          { id: 'com-d1', nombre: 'D1', categoriaSugeridaId: null, activo: true, orden: 0 },
          {
            id: 'com-mpm',
            nombre: 'Maspormenos',
            categoriaSugeridaId: null,
            activo: false,
            orden: 1,
          },
        ],
        categorias: [],
      })),
      crear: vi.fn(),
      editar: vi.fn(),
      cambiarActivo: vi.fn(),
      eliminar,
      reordenar: vi.fn(async () => {}),
    }
  }

  it('elimina un comercio activo desde el menú de la fila', async () => {
    const eliminar = vi.fn(async () => {})
    const { contenedor } = await montar(
      <TarjetaComercios hogar={hogarDePrueba()} comercios={comerciosDePrueba(eliminar)} />,
    )

    await clic(contenedor.querySelector('button[aria-label="Acciones de D1"]'))
    const eliminarItem = [...document.querySelectorAll('[role="menuitem"]')].find(
      (item) => item.textContent === 'Eliminar',
    )
    await clic(eliminarItem)
    const dialogo = document.querySelector('[role="alertdialog"]')
    expect(dialogo?.textContent).toContain('¿Eliminar «D1»?')
    await clic(
      [...dialogo!.querySelectorAll('button')].find(
        (boton) => boton.textContent?.trim() === 'Eliminar',
      ),
    )

    expect(eliminar).toHaveBeenCalledWith('com-d1')
    expect(contenedor.querySelector('li[data-comercio-id="com-d1"]')).toBeNull()
  })

  it('elimina un comercio archivado sin reactivarlo primero', async () => {
    const eliminar = vi.fn(async () => {})
    const { contenedor } = await montar(
      <TarjetaComercios hogar={hogarDePrueba()} comercios={comerciosDePrueba(eliminar)} />,
    )

    await clic(contenedor.querySelector('button[aria-label="Acciones de Maspormenos"]'))
    await clic(document.querySelector('[role="menuitem"][aria-label="Eliminar Maspormenos"]'))
    const dialogo = document.querySelector('[role="alertdialog"]')
    await clic(
      [...dialogo!.querySelectorAll('button')].find(
        (boton) => boton.textContent?.trim() === 'Eliminar',
      ),
    )

    expect(eliminar).toHaveBeenCalledWith('com-mpm')
  })
})

async function escribir(entrada: HTMLInputElement, texto: string) {
  const valor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!
  await act(async () => {
    valor.set!.call(entrada, texto)
    entrada.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function elegirLogo(contenedor: Element, texto: string, opcion: string) {
  await clic(contenedor.querySelector('button[aria-label^="Cambiar logo"]'))
  await escribir(document.querySelector<HTMLInputElement>('[role="dialog"] input')!, texto)
  await clic(document.querySelector(`[role="dialog"] button[data-marca="${opcion}"]`))
}

describe('Buscador de logos', () => {
  const comercio = { id: 'com-1', nombre: 'La tienda', categoriaSugeridaId: null, activo: true, orden: 0 }

  function comercios(elegirMarca: NonNullable<ComerciosPort['elegirMarca']>): ComerciosPort {
    return {
      listar: vi.fn(async () => ({ comercios: [{ ...comercio, marca: 'ara' }], categorias: [] })),
      crear: vi.fn(async (entrada) => ({ ...comercio, id: 'com-2', nombre: entrada.nombre })),
      editar: vi.fn(async () => ({ ...comercio })),
      cambiarActivo: vi.fn(),
      eliminar: vi.fn(),
      reordenar: vi.fn(),
      elegirMarca,
    }
  }

  async function abrirEdicion(contenedor: Element, nombre: string) {
    await clic(contenedor.querySelector(`button[aria-label="Acciones de ${nombre}"]`))
    await clic(document.querySelector(`[role="menuitem"][aria-label="Editar ${nombre}"]`))
  }

  const enviar = (formulario: Element | null | undefined) =>
    act(async () => {
      formulario!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await new Promise((resolver) => setTimeout(resolver, 20))
    })

  it('muestra el logo elegido y lo cambia al editar', async () => {
    const elegirMarca = vi.fn(async (id: string, marca: string | null) => ({ id, marca }))
    const { contenedor } = await montar(
      <TarjetaComercios hogar={hogarDePrueba()} comercios={comercios(elegirMarca)} />,
    )
    const fila = () => contenedor.querySelector('li[data-comercio-id="com-1"]')!
    expect(fila().querySelector('img')?.getAttribute('src')).toBe('/logos/ara.png')

    await abrirEdicion(contenedor, 'La tienda')
    await elegirLogo(contenedor, 'exito', 'exito')
    await enviar(fila().querySelector('form'))

    expect(elegirMarca).toHaveBeenCalledWith('com-1', 'exito')
    expect(fila().querySelector('img')?.getAttribute('src')).toBe('/logos/exito.png')
  })

  it('editar solo el nombre conserva el logo y no lo vuelve a guardar', async () => {
    const elegirMarca = vi.fn(async (id: string, marca: string | null) => ({ id, marca }))
    const { contenedor } = await montar(
      <TarjetaComercios hogar={hogarDePrueba()} comercios={comercios(elegirMarca)} />,
    )
    await abrirEdicion(contenedor, 'La tienda')
    await enviar(contenedor.querySelector('li[data-comercio-id="com-1"] form'))
    expect(elegirMarca).not.toHaveBeenCalled()
    expect(contenedor.querySelector('li[data-comercio-id="com-1"] img')?.getAttribute('src')).toBe('/logos/ara.png')
  })

  it('si el comercio se crea pero el logo falla, lo dice y conserva el comercio', async () => {
    const elegirMarca = vi.fn(async () => {
      throw new Error('red')
    })
    const { contenedor } = await montar(
      <TarjetaComercios hogar={hogarDePrueba()} comercios={comercios(elegirMarca)} />,
    )
    await clic(contenedor.querySelector('button[aria-label="Agregar comercio"]'))
    await escribir(contenedor.querySelector<HTMLInputElement>('input')!, 'Nuevo')
    await elegirLogo(contenedor, 'd1', 'd1')
    await enviar(contenedor.querySelector('form'))

    expect(contenedor.querySelector('li[data-comercio-id="com-2"]')).not.toBeNull()
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'Guardamos "Nuevo", pero no su logo.',
    )
  })

  it('avisa cuando ninguna marca coincide y permite quitar el logo', async () => {
    const elegirMarca = vi.fn(async (id: string, marca: string | null) => ({ id, marca }))
    const { contenedor } = await montar(
      <TarjetaComercios hogar={hogarDePrueba()} comercios={comercios(elegirMarca)} />,
    )
    await abrirEdicion(contenedor, 'La tienda')
    await clic(contenedor.querySelector('button[aria-label^="Cambiar logo"]'))
    await escribir(document.querySelector<HTMLInputElement>('[role="dialog"] input')!, 'xyzxyz')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('No encontramos esa marca.')
    await clic(document.querySelector('[role="dialog"] button[data-marca="sin-logo"]'))
    await enviar(contenedor.querySelector('li[data-comercio-id="com-1"] form'))
    expect(elegirMarca).toHaveBeenCalledWith('com-1', 'sin-logo')
    expect(contenedor.querySelector('li[data-comercio-id="com-1"] img')).toBeNull()
  })

  it('no ofrece el logo de un medio que esa persona no puede cambiar', async () => {
    const hogar = hogarDePrueba()
    const camila = hogar.miembros[1]!
    const medio = { id: 'med-1', nombre: 'Ahorros', tipo: 'cuenta' as const, ownerTipo: 'miembro' as const,
      ownerMiembroId: camila.id, activo: true, orden: 0 }
    const elegirMarca = vi.fn(async (id: string, marca: string | null) => ({ id, marca }))
    const puerto: MediosDePagoPort = {
      listar: vi.fn(async () => [medio]),
      crear: vi.fn(async () => ({ ...medio, id: 'med-2', ownerTipo: 'hogar' as const, ownerMiembroId: null })),
      editar: vi.fn(async () => medio),
      cambiarActivo: vi.fn(),
      reordenar: vi.fn(),
      elegirMarca,
    }
    const { contenedor } = await montar(
      <TarjetaMediosDePago hogar={{ ...hogar, miembroActual: camila }} mediosDePago={puerto} />,
    )
    const dueno = async (id: string) => {
      await clic(contenedor.querySelector(`[id="${id}"]`))
      await clic([...document.querySelectorAll('[role="option"]')].find((o) => o.textContent?.includes('Del hogar')))
    }
    const cambiar = () => contenedor.querySelector('button[aria-label^="Cambiar logo"]')

    await clic(contenedor.querySelector('button[aria-label="Agregar medio"]'))
    await escribir(contenedor.querySelector<HTMLInputElement>('#medio-nuevo-nombre')!, 'Nuevo')
    await elegirLogo(contenedor, 'nequi', 'nequi')
    await dueno('medio-nuevo-dueno')
    expect(cambiar()).toBeNull()
    await enviar(contenedor.querySelector('form'))
    expect(puerto.crear).toHaveBeenCalledOnce()
    expect(elegirMarca).not.toHaveBeenCalled()

    await abrirEdicion(contenedor, 'Ahorros')
    await elegirLogo(contenedor, 'nu', 'nu')
    await dueno('editar-medio-dueno-med-1')
    expect(cambiar()).toBeNull()
    await enviar(contenedor.querySelector('form'))
    expect(puerto.editar).toHaveBeenCalledOnce()
    expect(elegirMarca).not.toHaveBeenCalled()
  })

  it('cambia el logo de un medio de pago', async () => {
    const medio = { id: 'med-1', nombre: 'Ahorros', tipo: 'cuenta' as const, ownerTipo: 'hogar' as const,
      ownerMiembroId: null, activo: true, orden: 0 }
    const elegirMarca = vi.fn(async (id: string, marca: string | null) => ({ id, marca }))
    const puerto: MediosDePagoPort = {
      listar: vi.fn(async () => [medio]),
      crear: vi.fn(),
      editar: vi.fn(async () => medio),
      cambiarActivo: vi.fn(),
      reordenar: vi.fn(),
      elegirMarca,
    }
    const { contenedor } = await montar(<TarjetaMediosDePago hogar={hogarDePrueba()} mediosDePago={puerto} />)
    await abrirEdicion(contenedor, 'Ahorros')
    await elegirLogo(contenedor, 'nequi', 'nequi')
    await enviar(contenedor.querySelector('[data-medio-id="med-1"]')?.closest('li')?.querySelector('form'))
    expect(elegirMarca).toHaveBeenCalledWith('med-1', 'nequi')
    expect(contenedor.querySelector('span[data-medio-id="med-1"] img')?.getAttribute('src')).toBe('/logos/nequi.png')
  })
})

describe('Tarjeta de categorías', () => {
  it('crea, edita y elimina una categoría', async () => {
    const crear = vi.fn(async (entrada: { nombre: string; icono: string }) => ({
      id: 'cat-educacion',
      nombre: entrada.nombre.trim(),
      icono: entrada.icono,
      activo: true,
      orden: 10,
    }))
    const editar = vi.fn(async (entrada: { categoriaId: string; nombre: string; icono: string }) => ({
      id: entrada.categoriaId,
      nombre: entrada.nombre.trim(),
      icono: entrada.icono,
      activo: true,
      orden: 10,
    }))
    const eliminar = vi.fn(async () => {})
    const reactivar = vi.fn(async () => ({
      id: 'cat-vieja',
      nombre: 'Vieja',
      icono: 'otros',
      activo: true,
      orden: 11,
    }))
    const categorias = {
      listar: vi.fn(async () => [
        { id: 'cat-mercado', nombre: 'Mercado', icono: 'mercado', activo: true, orden: 1 },
        { id: 'cat-vieja', nombre: 'Vieja', icono: 'otros', activo: false, orden: 2 },
      ]),
      crear,
      editar,
      eliminar,
      retirar: vi.fn(async (_id: string) => {}),
      reactivar,
      reordenar: vi.fn(async (_ids: string[]) => {}),
    }

    const { contenedor } = await montar(
      <TarjetaCategorias hogar={hogarDePrueba()} categorias={categorias} />,
    )

    await clic(contenedor.querySelector('button[aria-label="Agregar categoría"]'))
    const input = contenedor.querySelector<HTMLInputElement>('#categoria-nueva-nombre')!
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(input, 'Educación')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await clic(contenedor.querySelector('[aria-label="Icono de la categoría"] button'))
    await clic(
      [...contenedor.querySelectorAll('button')].find(
        (boton) => boton.textContent?.trim() === 'Guardar categoría',
      ),
    )
    expect(crear).toHaveBeenCalledWith({ nombre: 'Educación', icono: 'mercado' })
    expect(contenedor.textContent).toContain('Educación')
    await act(async () => {
      contenedor.querySelector('button[aria-label="Reordenar Educación"]')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    })
    expect(categorias.reordenar).toHaveBeenCalledWith(['cat-educacion', 'cat-mercado'])

    await clic(contenedor.querySelector('button[aria-label="Acciones de Mercado"]'))
    const editarItem = [...document.querySelectorAll('[role="menuitem"]')].find(
      (item) => item.textContent === 'Editar',
    )
    await clic(editarItem)
    const inputEditar = contenedor.querySelector<HTMLInputElement>('#categoria-editar-nombre-cat-mercado')!
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(inputEditar, 'Mercado y despensa')
      inputEditar.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await clic(
      [...contenedor.querySelectorAll('button')].find(
        (boton) => boton.textContent?.trim() === 'Guardar cambios',
      ),
    )
    expect(editar).toHaveBeenCalledWith({
      categoriaId: 'cat-mercado',
      nombre: 'Mercado y despensa',
      icono: 'mercado',
    })

    await clic(contenedor.querySelector('button[aria-label="Acciones de Mercado y despensa"]'))
    const eliminarItem = [...document.querySelectorAll('[role="menuitem"]')].find(
      (item) => item.textContent === 'Eliminar',
    )
    await clic(eliminarItem)
    await clic(
      [...document.querySelector('[role="alertdialog"]')!.querySelectorAll('button')].find(
        (boton) => boton.textContent?.trim() === 'Eliminar',
      ),
    )
    expect(categorias.retirar).toHaveBeenCalledWith('cat-mercado')
    expect(contenedor.textContent).toContain('Categorías archivadas (1)')
  })

  it('arrastra una categoría sobre otra igual que medios de pago y comercios', async () => {
    const reordenar = vi.fn(async (_ids: string[]) => {})
    const categorias = {
      listar: vi.fn(async () => [
        { id: 'cat-mercado', nombre: 'Mercado', icono: 'mercado', activo: true, orden: 1 },
        { id: 'cat-servicios', nombre: 'Servicios', icono: 'servicios', activo: true, orden: 2 },
      ]),
      crear: vi.fn(),
      editar: vi.fn(),
      eliminar: vi.fn(async () => {}),
      retirar: vi.fn(async (_id: string) => {}),
      reactivar: vi.fn(),
      reordenar,
    }
    const { contenedor } = await montar(
      <TarjetaCategorias hogar={hogarDePrueba()} categorias={categorias} />,
    )

    // jsdom no maqueta: se fijan las filas a 64 px para que el arrastre tenga geometría.
    const filas = [...contenedor.querySelectorAll<HTMLLIElement>('li[data-categoria-id]')]
    expect(filas).toHaveLength(2)
    filas.forEach((fila, indice) => {
      fila.getBoundingClientRect = () =>
        ({ top: indice * 64, height: 64, bottom: indice * 64 + 64, left: 0, right: 300, width: 300, x: 0, y: indice * 64, toJSON: () => ({}) }) as DOMRect
    })

    const puntero = (tipo: string, clientY: number) => {
      const evento = new MouseEvent(tipo, { bubbles: true, clientY })
      Object.defineProperty(evento, 'pointerId', { value: 1 })
      Object.defineProperty(evento, 'pointerType', { value: 'touch' })
      return evento
    }
    const asa = contenedor.querySelector<HTMLButtonElement>('button[aria-label="Reordenar Mercado"]')!
    await act(async () => {
      asa.dispatchEvent(puntero('pointerdown', 32))
    })
    await act(async () => {
      asa.dispatchEvent(puntero('pointermove', 100))
    })
    expect(filas[0]!.style.transform).toBe('translateY(64px)')
    expect(filas[1]!.style.transform).toBe('translateY(-64px)')

    await act(async () => {
      asa.dispatchEvent(puntero('pointerup', 100))
    })
    expect(reordenar).toHaveBeenCalledWith(['cat-servicios', 'cat-mercado'])
    expect(contenedor.querySelectorAll<HTMLLIElement>('li[data-categoria-id]')[0]?.dataset.categoriaId)
      .toBe('cat-servicios')
  })
})

describe('Tarjetas del hogar', () => {
  it('expone Editar y Archivar en el menú de cada medio', async () => {
    const cambiarActivo = vi.fn(async (id: string, activo: boolean) => ({ id, activo }))
    const mediosDePago: MediosDePagoPort = {
      listar: vi.fn(async () => [
        {
          id: 'mp-1',
          nombre: 'Bancolombia · Santiago',
          tipo: 'cuenta' as const,
          ownerTipo: 'miembro' as const,
          ownerMiembroId: 'm-santiago',
          activo: true,
          orden: 0,
        },
        {
          id: 'mp-2',
          nombre: 'Cuenta común · Hogar',
          tipo: 'cuenta' as const,
          ownerTipo: 'hogar' as const,
          ownerMiembroId: null,
          activo: true,
          orden: 1,
        },
      ]),
      crear: vi.fn(),
      editar: vi.fn(),
      cambiarActivo,
      reordenar: vi.fn(async () => {}),
    }

    const { contenedor } = await montar(
      <TarjetaMediosDePago hogar={hogarDePrueba()} mediosDePago={mediosDePago} />,
    )

    expect(contenedor.querySelectorAll('li[data-medio-id]').length).toBe(2)
    expect(
      contenedor.querySelector('button[aria-label="Reordenar Bancolombia · Santiago"]'),
    ).not.toBeNull()
    expect(contenedor.textContent).toContain('Santiago · Cuenta')

    await clic(contenedor.querySelector('button[aria-label="Acciones de Bancolombia · Santiago"]'))

    const menu = document.querySelector('[role="menu"]')
    expect(menu).not.toBeNull()
    expect(menu?.textContent).toContain('Editar')
    expect(menu?.textContent).toContain('Archivar')

    const editar = [...document.querySelectorAll('[role="menuitem"]')].find(
      (item) => item.textContent === 'Editar',
    )
    await clic(editar)
    expect(contenedor.querySelector('#editar-medio-nombre-mp-1')).not.toBeNull()

    await clic(contenedor.querySelector('button[aria-label="Acciones de Bancolombia · Santiago"]'))
    const archivar = [...document.querySelectorAll('[role="menuitem"]')].find(
      (item) => item.textContent === 'Archivar',
    )
    await clic(archivar)
    expect(cambiarActivo).toHaveBeenCalledWith('mp-1', false)
  })

  it('muestra, ordena y lleva a editar las obligaciones que sirven para pagar', async () => {
    const reordenar = vi.fn(async () => {})
    const reordenarConObligaciones = vi.fn(async () => {})
    const onEditarObligacion = vi.fn()
    const tarjeta = {
      tipo: 'tarjeta' as const, id: 'pas-visa', nombre: 'Visa ••4521', ambito: 'hogar' as const,
      ownerMiembroId: 'm-camila', ultimos4: '4521', diaCorte: 15, diaPago: 25, tasa: null, pagoLibre: false,
    }
    const mediosDePago: MediosDePagoPort = {
      listar: vi.fn(async () => [{
        id: 'mp-1', nombre: 'Nequi', tipo: 'cuenta' as const, ownerTipo: 'hogar' as const,
        ownerMiembroId: null, activo: true, orden: 0,
      }]),
      listarObligaciones: vi.fn(async () => [
        tarjeta,
        { ...tarjeta, id: 'pas-libre', nombre: 'Zeta', ultimos4: null, pagoLibre: true, ambito: 'personal' as const },
      ]),
      crear: vi.fn(),
      cambiarActivo: vi.fn(),
      reordenar,
      reordenarConObligaciones,
    }
    const { contenedor } = await montar(
      <TarjetaMediosDePago
        hogar={hogarDePrueba()}
        mediosDePago={mediosDePago}
        onEditarObligacion={onEditarObligacion}
      />,
    )
    const ids = () => [...contenedor.querySelectorAll('li[data-medio-id]')]
      .map((fila) => fila.getAttribute('data-medio-id'))
    expect(ids()).toEqual(['mp-1', 'pas-visa', 'pas-libre'])
    expect(contenedor.textContent).toContain('Camila · Tarjeta de crédito con cuotas')
    expect(contenedor.textContent).toContain('Camila · Tarjeta de crédito con pago mensual · Personal')

    await clic(contenedor.querySelector('button[aria-label="Acciones de Visa ••4521"]'))
    const opciones = [...document.querySelectorAll('[role="menuitem"]')]
    expect(opciones.map((item) => item.textContent)).toEqual(['Editar obligación'])
    await clic(opciones[0])
    expect(onEditarObligacion).toHaveBeenCalledWith(expect.objectContaining({ id: 'pas-visa' }))

    await act(async () => {
      contenedor.querySelector('button[aria-label="Reordenar Visa ••4521"]')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    })
    await esperar(10)
    expect(reordenarConObligaciones).toHaveBeenCalledWith(['pas-visa', 'mp-1', 'pas-libre'])
    expect(reordenar).not.toHaveBeenCalled()
    expect(ids()).toEqual(['pas-visa', 'mp-1', 'pas-libre'])
  })

  for (const falla of ['listar', 'listarObligaciones'] as const) {
    it(`no deja ordenar una lista incompleta cuando falla ${falla}`, async () => {
      const medio = {
        id: 'mp-1', nombre: 'Uno', tipo: 'cuenta' as const, ownerTipo: 'hogar' as const,
        ownerMiembroId: null, activo: true, orden: 0,
      }
      const tarjeta = {
        tipo: 'tarjeta' as const, id: 'pas-1', nombre: 'Uno', ambito: 'hogar' as const,
        ownerMiembroId: null, ultimos4: null, diaCorte: 15, diaPago: 25, tasa: null, orden: 0,
      }
      const reordenar = vi.fn(async () => {})
      const reordenarConObligaciones = vi.fn(async () => {})
      const mediosDePago: MediosDePagoPort = {
        listar: vi.fn(async () => [medio, { ...medio, id: 'mp-2', nombre: 'Dos', orden: 2 }]),
        listarObligaciones: vi.fn(async () => [tarjeta, { ...tarjeta, id: 'pas-2', nombre: 'Dos', orden: 2 }]),
        crear: vi.fn(),
        cambiarActivo: vi.fn(),
        reordenar,
        reordenarConObligaciones,
        [falla]: vi.fn(async () => { throw new Error('sin red') }),
      }
      const { contenedor } = await montar(
        <TarjetaMediosDePago hogar={hogarDePrueba()} mediosDePago={mediosDePago} />,
      )
      expect(contenedor.querySelectorAll('li[data-medio-id]').length).toBe(2)
      const asa = contenedor.querySelector<HTMLButtonElement>('button[aria-label="Reordenar Dos"]')!
      expect(asa.disabled).toBe(true)
      await act(async () => {
        asa.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
      })
      await esperar(10)
      expect(reordenar).not.toHaveBeenCalled()
      expect(reordenarConObligaciones).not.toHaveBeenCalled()
      expect(contenedor.querySelector('[role="alert"]')).not.toBeNull()
    })
  }

  it('pide confirmación antes de eliminar un comentario frecuente', async () => {
    const eliminar = vi.fn(async () => {})
    const comentariosRapidos: ComentariosRapidosPort = {
      listar: vi.fn(async () => ({
        comentarios: [
          {
            id: 'coment-mercado',
            categoriaId: 'cat-mercado',
            texto: 'Mercado de la semana',
            activo: true,
            orden: 0,
          },
        ],
        categorias: [{ id: 'cat-mercado', nombre: 'Mercado', icono: 'mercado', orden: 1 }],
      })),
      crear: vi.fn(),
      eliminar,
    }

    const { contenedor } = await montar(
      <TarjetaComentariosRapidos hogar={hogarDePrueba()} comentariosRapidos={comentariosRapidos} />,
    )

    // Category groups are subgroup headings, not section headings.
    expect(contenedor.querySelector('h2')?.textContent).toBe('Comentarios frecuentes')
    expect(contenedor.querySelector('h3')?.textContent).toBe('Mercado')

    const cerrar = contenedor.querySelector(
      '[aria-label="Eliminar comentario Mercado de la semana"]',
    )
    expect(cerrar).not.toBeNull()

    await clic(cerrar)

    const dialogo = document.querySelector('[role="alertdialog"]')
    expect(dialogo).not.toBeNull()
    expect(dialogo?.textContent).toContain('¿Eliminar «Mercado de la semana»?')
    expect(eliminar).not.toHaveBeenCalled()

    const cancelar = [...document.querySelectorAll('button')].find(
      (boton) => boton.textContent === 'Cancelar',
    )
    await clic(cancelar)
    // S11: the confirmation plays its 150 ms exit before leaving the DOM.
    await esperar(200)
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(eliminar).not.toHaveBeenCalled()

    await clic(contenedor.querySelector('[aria-label="Eliminar comentario Mercado de la semana"]'))
    const confirmar = [...document.querySelectorAll('button')].find(
      (boton) => boton.textContent === 'Eliminar',
    )
    await clic(confirmar)
    expect(eliminar).toHaveBeenCalledWith('coment-mercado')
    expect(
      contenedor.querySelector('[aria-label="Eliminar comentario Mercado de la semana"]'),
    ).toBeNull()
  })
})
