import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChipComercio } from './index'

let raiz: Root | null = null
let contenedor: HTMLDivElement | null = null

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  raiz = createRoot(contenedor)
})

afterEach(async () => {
  await act(async () => raiz?.unmount())
  raiz = null
  contenedor?.remove()
  contenedor = null
  document.body.innerHTML = ''
})

async function renderizar(elemento: React.ReactNode) {
  await act(async () => raiz!.render(elemento))
}

describe('ChipComercio', () => {
  it('alterna aria-pressed al pulsarlo sin check al elegirlo', async () => {
    const elegir = vi.fn()
    await renderizar(<ChipComercio nombre="D1" onElegir={elegir} />)

    const chip = contenedor!.querySelector<HTMLButtonElement>('button')!
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    expect(chip.textContent).toContain('D1')
    expect(chip.querySelector('[data-check]')).toBeNull()
    expect(contenedor!.querySelector('[title="D1"]')).not.toBeNull()

    await act(async () => chip.click())
    expect(elegir).toHaveBeenCalledTimes(1)

    await renderizar(<ChipComercio nombre="D1" seleccionado onElegir={elegir} />)
    const activo = contenedor!.querySelector<HTMLButtonElement>('button')!
    expect(activo.getAttribute('aria-pressed')).toBe('true')
    expect(activo.querySelector('[data-check]')).toBeNull()
    expect(activo.className).toContain('hogar-chip-comercio--activo')
    expect(activo.className).toContain('bg-hogar-primario-suave')
    expect(activo.className).toContain('shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]')
    expect(activo.className).not.toContain('ring-')
    expect(activo.getAttribute('data-seleccionado')).toBe('true')
  })

  it('mantiene el nombre accesible cuando el comercio es largo', async () => {
    await renderizar(<ChipComercio nombre="Almacenes Éxito Norte" onElegir={() => undefined} />)
    const chip = contenedor!.querySelector<HTMLButtonElement>('button')!
    expect(chip.getAttribute('aria-label')).toBe('Almacenes Éxito Norte')
    expect(chip.textContent).toContain('Almacenes Éxito Norte')
  })

  it('reserva dos líneas completas para nombres como Hiperconcentrados', async () => {
    await renderizar(<ChipComercio nombre="Hiperconcentrados" onElegir={() => undefined} />)
    const chip = contenedor!.querySelector<HTMLButtonElement>('button')!
    const avatar = chip.querySelector<HTMLElement>('span[title="Hiperconcentrados"]')!
    const etiqueta = [...chip.querySelectorAll<HTMLElement>('span')].find((span) =>
      span.textContent?.includes('Hiperconcentrados'),
    )!

    expect(chip.className).toContain('size-[88px]')
    expect(avatar.className).toContain('size-9')
    expect(avatar.textContent).toBe('H')
    expect(etiqueta.className).toContain('text-[11px]')
    expect(etiqueta.className).toContain('[overflow-wrap:anywhere]')
    expect(etiqueta.className).toContain('line-clamp-2')
  })
})
