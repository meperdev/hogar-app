// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { OPCIONES_WORKBOX, RECURSOS_INCLUIDOS } from '../vite.config'

const regla = OPCIONES_WORKBOX.runtimeCaching[0]!
const coincide = (url: string, sameOrigin = true) =>
  regla.urlPattern({ url: new URL(url), sameOrigin })

describe('los logos se descargan cuando se usan', () => {
  it('no se descargan al instalar la app', () => {
    expect(RECURSOS_INCLUIDOS.some((ruta) => ruta.includes('logos'))).toBe(false)
    expect(OPCIONES_WORKBOX.globIgnores).toContain('logos/**')
  })

  it('el teléfono guarda los que muestra, con un tope', () => {
    expect(OPCIONES_WORKBOX.runtimeCaching).toHaveLength(1)
    expect(regla.handler).toBe('CacheFirst')
    expect(regla.options.expiration.maxEntries).toBe(200)
    // Solo respuestas correctas: un error nunca queda guardado como logo.
    expect(regla.options.cacheableResponse.statuses).toEqual([200])
  })

  it('solo guarda imágenes de /logos de la propia app', () => {
    expect(coincide('https://hogar.test/logos/d1.png')).toBe(true)
    expect(coincide('https://otro.test/logos/d1.png', false)).toBe(false)
    for (const ruta of ['/api/logos/d1.png', '/auth/v1/user', '/rest/v1/compra', '/logos/d1.json', '/']) {
      expect(coincide(`https://hogar.test${ruta}`)).toBe(false)
    }
  })
})
