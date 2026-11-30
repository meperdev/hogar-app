import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { COMERCIOS_RAPIDOS, identidadComercio, identidadMedio } from './marcas'

const DIRECTORIO_LOGOS = resolve(process.cwd(), 'public/logos')
const COMERCIO_DESCONOCIDO = 'Comercio inventado xyz'
const MEDIO_DESCONOCIDO = 'Medio inventado xyz'

/** Merchants added to the catalog, matched by what a person would type. */
const COMERCIOS_NUEVOS = [
  'Makro',
  'Alkosto',
  'Ktronix',
  'Colsubsidio',
  'Frisby',
  'Mercado Libre',
  'Amazon',
  'Temu',
  "McDonald's",
  'Cabify',
  'inDrive',
  'DiDi',
  'Netflix',
  'Spotify',
  'Claro',
  'Movistar',
  'Tigo',
  'Terpel',
  'Primax',
  'El Corral',
] as const

/** Local payment methods added to the catalog. */
const MEDIOS_NUEVOS = [
  'Movii',
  'Ualá',
  'Addi',
  'Powwi',
  'Mercado Pago',
  'PayPal',
  'Banco Popular',
  'Banco Agrario',
  'Bancoomeva',
  'Banco Pichincha',
  'Banco Finandina',
] as const

/** Names that contain a short brand word but are not that brand. */
const NOMBRES_QUE_NO_SON_MARCA = [
  'Tienda Contigo',
  'Metropolitano',
  'Amazonas',
  'Temuco',
  'Mercado Central',
  'Aclarado',
  'Didier',
  'Adidas',
] as const

describe('identidadComercio reconoce los comercios nuevos', () => {
  const generico = identidadComercio(COMERCIO_DESCONOCIDO).Logo

  it('un comercio desconocido conserva el logo genérico', () => {
    expect(identidadComercio(COMERCIO_DESCONOCIDO).Logo).toBe(generico)
  })

  for (const nombre of COMERCIOS_NUEVOS) {
    it(`${nombre} usa su propio logo`, () => {
      expect(identidadComercio(nombre).Logo).not.toBe(generico)
    })
  }

  it('cada comercio nuevo tiene un logo distinto', () => {
    const logos = new Set(COMERCIOS_NUEVOS.map((nombre) => identidadComercio(nombre).Logo))
    expect(logos.size).toBe(COMERCIOS_NUEVOS.length)
  })
})

describe('los comercios sin símbolo aislable usan un ícono genérico', () => {
  const generico = identidadComercio(COMERCIO_DESCONOCIDO).Logo

  it('Dollarcity conserva sus colores y el ícono genérico de bolsa', () => {
    const identidad = identidadComercio('Dollarcity')
    expect(identidad.fondo).toBe('#0B5C30')
    expect(identidad.Logo).toBe(generico)
  })

  it('PriceSmart conserva sus colores y un ícono genérico, no un PNG', () => {
    const identidad = identidadComercio('PriceSmart')
    expect(identidad.fondo).toBe('#00539B')
    const html = renderToStaticMarkup(createElement(identidad.Logo, {}))
    expect(html).toContain('<svg')
    expect(html).not.toContain('<img')
  })
})

describe('identidadComercio no confunde palabras cortas', () => {
  const generico = identidadComercio(COMERCIO_DESCONOCIDO).Logo

  for (const nombre of NOMBRES_QUE_NO_SON_MARCA) {
    it(`"${nombre}" sigue en el logo genérico`, () => {
      expect(identidadComercio(nombre).Logo).toBe(generico)
    })
  }
})

describe('identidadMedio reconoce los medios nuevos', () => {
  const generico = identidadMedio(MEDIO_DESCONOCIDO, 'cuenta').Logo

  it('un medio desconocido conserva el logo genérico', () => {
    expect(identidadMedio(MEDIO_DESCONOCIDO, 'cuenta').Logo).toBe(generico)
  })

  for (const nombre of MEDIOS_NUEVOS) {
    it(`${nombre} usa su propio logo`, () => {
      expect(identidadMedio(nombre, 'cuenta').Logo).not.toBe(generico)
    })
  }

  it('cada medio nuevo tiene un logo distinto', () => {
    const logos = new Set(MEDIOS_NUEVOS.map((nombre) => identidadMedio(nombre, 'cuenta').Logo))
    expect(logos.size).toBe(MEDIOS_NUEVOS.length)
  })
})

describe('identidadMedio no confunde palabras cortas', () => {
  const generico = identidadMedio(MEDIO_DESCONOCIDO, 'cuenta').Logo

  for (const nombre of ['Addidas', 'Popular', 'Cuenta ahorros']) {
    it(`"${nombre}" sigue en el logo genérico`, () => {
      expect(identidadMedio(nombre, 'cuenta').Logo).toBe(generico)
    })
  }
})

describe('las identidades existentes no cambian', () => {
  it('D1 conserva su identidad', () => {
    const identidad = identidadComercio('D1')
    expect(identidad.fondo).toBe('#D61F26')
    expect(identidad.Logo).toBe(COMERCIOS_RAPIDOS[0]!.Logo)
  })

  it('Éxito conserva su identidad', () => {
    const identidad = identidadComercio('Éxito')
    expect(identidad.fondo).toBe('#FFE600')
    expect(identidad.Logo).toBe(COMERCIOS_RAPIDOS[1]!.Logo)
  })

  it('Nequi conserva su identidad', () => {
    expect(identidadMedio('Nequi', 'cuenta').fondo).toBe('#200020')
  })

  it('Bancolombia conserva su identidad', () => {
    expect(identidadMedio('Bancolombia', 'cuenta').fondo).toBe('#2C2A29')
  })

  it('Nu conserva su identidad', () => {
    expect(identidadMedio('Nu', 'cuenta').fondo).toBe('#820AD1')
  })
})

describe('cada slug de crearLogoMarca tiene su PNG 96x96', () => {
  const fuente = readFileSync(resolve(process.cwd(), 'src/ui/marcas.tsx'), 'utf8')
  const slugs = Array.from(
    fuente.matchAll(/crearLogoMarca\(\s*'([a-z0-9-]+)'/g),
    (coincidencia) => coincidencia[1]!,
  )
  const archivos = readdirSync(DIRECTORIO_LOGOS)
  const firmaPng = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

  it('el catálogo declara logos', () => {
    expect(slugs.length).toBeGreaterThan(0)
  })

  for (const slug of slugs) {
    it(`${slug}.png existe y mide 96x96`, () => {
      expect(archivos).toContain(`${slug}.png`)
      const bytes = readFileSync(resolve(DIRECTORIO_LOGOS, `${slug}.png`))
      expect([...bytes.subarray(0, 8)]).toEqual(firmaPng)
      expect(bytes.readUInt32BE(16)).toBe(96)
      expect(bytes.readUInt32BE(20)).toBe(96)
    })
  }
})
