import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TarjetaMedio } from './index'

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

describe('TarjetaMedio', () => {
  it('expone nombre, tipo y últimos cuatro dígitos, y marca la selección', async () => {
    await renderizar(
      <TarjetaMedio
        medioId="mp-visa"
        nombre="Visa ••4521 (Santiago)"
        tipo="tarjeta"
        ultimos4="4521"
        propietario="Santiago"
      />,
    )

    const tarjeta = contenedor!.querySelector<HTMLButtonElement>('button[data-medio-id="mp-visa"]')!
    expect(tarjeta).not.toBeNull()
    expect(tarjeta.getAttribute('aria-pressed')).toBe('false')
    expect(tarjeta.getAttribute('aria-label')).toBe('Visa ••4521 (Santiago)')
    expect(tarjeta.textContent).toContain('Crédito')
    expect(tarjeta.textContent).toContain('Visa')
    expect(tarjeta.textContent).toContain('Santiago')
    expect(tarjeta.textContent).toContain('•• 4521')
    expect(tarjeta.querySelector('[data-tablero-emv]')).not.toBeNull()
    expect(tarjeta.querySelector('[data-check]')).toBeNull()

    await renderizar(
      <TarjetaMedio
        medioId="mp-visa"
        nombre="Visa ••4521 (Santiago)"
        tipo="tarjeta"
        ultimos4="4521"
        propietario="Santiago"
        seleccionado
      />,
    )

    const activa = contenedor!.querySelector<HTMLButtonElement>('button[data-medio-id="mp-visa"]')!
    expect(activa.getAttribute('aria-pressed')).toBe('true')
    expect(activa.querySelector('[data-check]')).not.toBeNull()
    expect(activa.className).toContain('hogar-tarjeta-medio--activa')
  })

  it('rotula el tipo según el medio y omite el chip EMV fuera de tarjetas', async () => {
    await renderizar(
      <>
        <TarjetaMedio medioId="mp-efectivo" nombre="Efectivo · Santiago" tipo="efectivo" />
        <TarjetaMedio medioId="mp-cuenta" nombre="Bancolombia · Santiago" tipo="cuenta" />
        <TarjetaMedio medioId="mp-visa-debito" nombre="Visa débito" tipo="tarjeta" />
      </>,
    )

    const [efectivo, cuenta, debito] = [...contenedor!.querySelectorAll('button')]
    expect(efectivo!.textContent).toContain('Efectivo')
    expect(efectivo!.querySelector('[data-tablero-emv]')).toBeNull()
    expect(cuenta!.textContent).toContain('Cuenta')
    expect(cuenta!.querySelector('[data-tablero-emv]')).toBeNull()
    expect(debito!.textContent).toContain('Débito')
    expect(debito!.querySelector('[data-tablero-emv]')).not.toBeNull()
  })

  it('la variante mini es una miniatura no interactiva', async () => {
    await renderizar(
      <TarjetaMedio medioId="mp-mini" nombre="Visa ••4521" tipo="tarjeta" variante="mini" />,
    )

    const mini = contenedor!.querySelector('[data-medio-id="mp-mini"]')!
    expect(mini).not.toBeNull()
    expect(mini.getAttribute('role')).toBeNull()
    expect(contenedor!.querySelector('button')).toBeNull()
    expect(mini.getAttribute('aria-hidden')).toBe('true')
    expect(mini.className).toContain('hogar-tarjeta-medio--mini')
  })
})
