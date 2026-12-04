// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { centavosUsd } from '../../domain/dolares'
import { Campo, CampoMontoUsd, Monto, MontoUsd } from './index'

const raices: Root[] = []

function montar(nodo: React.ReactNode) {
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  act(() => raiz.render(nodo))
  return contenedor
}

function escribir(input: HTMLInputElement, valor: string, caret = valor.length) {
  input.focus()
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, valor)
  input.setSelectionRange(caret, caret)
  act(() => {
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(async () => {
  await act(async () => {
    for (const raiz of raices.splice(0)) raiz.unmount()
  })
  document.body.innerHTML = ''
})

describe('MontoUsd (D1)', () => {
  it('escribe el prefijo US$, siempre dos decimales y miles con punto', () => {
    const contenedor = montar(
      <>
        <MontoUsd valor={centavosUsd(35_000)} />
        <MontoUsd valor={centavosUsd(1_234_567)} />
        <MontoUsd valor={centavosUsd(-35_000)} />
      </>,
    )
    const montos = [...contenedor.querySelectorAll('[data-monto-usd]')].map((el) => el.textContent)
    expect(montos).toEqual(['US$350,00', 'US$12.345,67', '-US$350,00'])
  })

  it('comparte tamaños, tonos y tabular-nums con Monto', () => {
    const contenedor = montar(
      <div>
        <Monto valor={350_000} tamano="lg" tono="positivo" />
        <MontoUsd valor={centavosUsd(35_000)} tamano="lg" tono="positivo" />
      </div>,
    )
    const cop = contenedor.querySelector('[data-monto]')!
    const usd = contenedor.querySelector('[data-monto-usd]')!
    for (const clase of ['tabular-nums', 'font-semibold', 'text-2xl', 'text-hogar-primario']) {
      expect(cop.className).toContain(clase)
      expect(usd.className).toContain(clase)
    }
  })
})

describe('CampoMontoUsd (D1)', () => {
  it('acepta coma decimal y punto de miles y devuelve centavos', () => {
    const onCambiar = vi.fn()
    const contenedor = montar(
      <Campo id="valor-dolares" etiqueta="Valor en dólares">
        <CampoMontoUsd valor={null} onCambiar={onCambiar} />
      </Campo>,
    )
    const input = contenedor.querySelector<HTMLInputElement>('#valor-dolares')!
    expect(input.type).toBe('text')
    expect(input.inputMode).toBe('decimal')
    expect((contenedor.querySelector('label') as HTMLLabelElement).htmlFor).toBe('valor-dolares')

    escribir(input, '1.234,56')
    expect(onCambiar).toHaveBeenLastCalledWith(centavosUsd(123_456))
    expect(input.value).toBe('1.234,56')
  })

  it('rechaza el tercer decimal sin mover el caret', () => {
    const onCambiar = vi.fn()
    const contenedor = montar(<CampoMontoUsd valor={null} onCambiar={onCambiar} aria-label="Dólares que pagas" />)
    const input = contenedor.querySelector<HTMLInputElement>('[aria-label="Dólares que pagas"]')!
    escribir(input, '350,12')
    escribir(input, '350,123', 7)
    expect(input.value).toBe('350,12')
    expect(input.selectionStart).toBe(6)
    expect(onCambiar).toHaveBeenLastCalledWith(centavosUsd(35_012))
  })

  it('no salta el caret al escribir en medio del número', () => {
    const contenedor = montar(<CampoMontoUsd valor={null} onCambiar={() => {}} aria-label="Valor en dólares" />)
    const input = contenedor.querySelector<HTMLInputElement>('[aria-label="Valor en dólares"]')!
    escribir(input, '1234,56')
    escribir(input, '12534,56', 3)
    expect(input.value).toBe('12534,56')
    expect(input.selectionStart).toBe(3)
  })

  it('muestra el prefijo US$ fijo y completa a dos decimales al salir', () => {
    const contenedor = montar(
      <Campo id="valor-dolares" etiqueta="Valor en dólares">
        <CampoMontoUsd valor={centavosUsd(75_000)} onCambiar={() => {}} />
      </Campo>,
    )
    const prefijo = contenedor.querySelector('[data-prefijo-monto-usd]')
    expect(prefijo?.textContent).toBe('US$')
    expect(prefijo?.getAttribute('aria-hidden')).toBe('true')
    expect((contenedor.querySelector('label') as HTMLLabelElement).textContent).toContain('dólares')
    const input = contenedor.querySelector<HTMLInputElement>('#valor-dolares')!
    expect(input.value).toBe('750,00')

    escribir(input, '10,5')
    act(() => {
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    })
    expect(input.value).toBe('10,50')
  })

  it('muestra el valor recibido y toma el foco', () => {
    const contenedor = montar(
      <Campo id="deuda-dolares" etiqueta="Deuda en dólares">
        <CampoMontoUsd valor={centavosUsd(1_234_567)} onCambiar={() => {}} />
      </Campo>,
    )
    const input = contenedor.querySelector<HTMLInputElement>('#deuda-dolares')!
    expect(input.value).toBe('12.345,67')
    input.focus()
    expect(document.activeElement).toBe(input)
  })
})
