// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  ['/gastos', 'Gastos generales'],
  ['/obligaciones', 'Obligaciones del mes'],
  ['/balance', 'Balance de pareja'],
  ['/mascotas', 'Despensa de mascotas'],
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
    expect(contenedor.textContent).toContain('Medios de pago (contado)')
    expect(contenedor.textContent).toContain('Bancolombia · Santiago')
    expect(contenedor.textContent).toContain('Comercios frecuentes')
    expect(contenedor.textContent).toContain('Mercado Central Villa')
  })

  it('entrega todos los núcleos y datos derivados en Balance', async () => {
    const { contenedor } = await montar('/balance')
    expect(contenedor.querySelector('h1')?.textContent).toBe('Balance de pareja')
    expect(contenedor.textContent).toContain('Santiago')
    expect(contenedor.textContent).toContain('Camila')
    expect(contenedor.textContent).toMatch(/\$\d{1,3}(\.\d{3})+/)
    expect(contenedor.textContent).toContain('Salario')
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
})
