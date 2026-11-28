// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComentariosRapidosPort } from '../../app/comentariosRapidos'
import type { Hogar } from '../../app/fundacion'
import type { MediosDePagoPort } from '../../app/mediosDePago'
import { TarjetaComentariosRapidos } from './TarjetaComentariosRapidos'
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
