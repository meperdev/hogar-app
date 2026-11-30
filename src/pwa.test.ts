/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { actualizarAlPublicar } from './pwa'

type Contenedor = Parameters<typeof actualizarAlPublicar>[0]

function crearContenedor(inicial: object | null) {
  const oyentes = new Map<string, Set<() => void>>()
  const actualizaciones = { cuenta: 0 }
  const falso = {
    controller: inicial,
    addEventListener(tipo: string, oyente: () => void) {
      const lista = oyentes.get(tipo) ?? new Set<() => void>()
      lista.add(oyente)
      oyentes.set(tipo, lista)
    },
    removeEventListener(tipo: string, oyente: () => void) {
      oyentes.get(tipo)?.delete(oyente)
    },
    getRegistration: async () => ({
      update: async () => {
        actualizaciones.cuenta += 1
      },
    }),
  }
  return {
    contenedor: falso as unknown as Contenedor,
    emitir(tipo: string) {
      for (const oyente of oyentes.get(tipo) ?? []) oyente()
    },
    actualizaciones,
  }
}

function ponerControl(contenedor: Contenedor, control: object | null) {
  ;(contenedor as unknown as { controller: object | null }).controller = control
}

describe('actualización automática de la PWA', () => {
  const limpiezas: Array<() => void> = []

  afterEach(() => {
    for (const limpiar of limpiezas.splice(0)) limpiar()
    vi.useRealTimers()
  })

  it('recarga una sola vez cuando un worker nuevo toma el control', () => {
    const recargas = vi.fn()
    const { contenedor, emitir } = crearContenedor({})
    limpiezas.push(actualizarAlPublicar(contenedor, recargas, 10_000_000))

    ponerControl(contenedor, { nuevo: true })
    emitir('controllerchange')
    emitir('controllerchange')

    expect(recargas).toHaveBeenCalledTimes(1)
  })

  it('no recarga en la primera instalación y sí en la siguiente', () => {
    const recargas = vi.fn()
    const { contenedor, emitir } = crearContenedor(null)
    limpiezas.push(actualizarAlPublicar(contenedor, recargas, 10_000_000))

    // First install: the worker claims an uncontrolled page.
    ponerControl(contenedor, {})
    emitir('controllerchange')
    expect(recargas).not.toHaveBeenCalled()

    // A later deploy replaces the worker that was already in charge.
    ponerControl(contenedor, { otro: true })
    emitir('controllerchange')
    expect(recargas).toHaveBeenCalledTimes(1)
  })

  it('pide una actualización cada minuto y al volver a la pestaña', async () => {
    vi.useFakeTimers()
    const { contenedor, actualizaciones } = crearContenedor({})
    const limpiar = actualizarAlPublicar(contenedor, vi.fn())
    limpiezas.push(limpiar)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(actualizaciones.cuenta).toBe(1)

    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
    expect(actualizaciones.cuenta).toBe(2)

    limpiar()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(actualizaciones.cuenta).toBe(2)
  })

  it('main.tsx engancha la actualización al publicar', () => {
    const main = readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8')
    expect(main).toContain('actualizarAlPublicar()')
  })
})
