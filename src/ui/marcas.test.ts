import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { COMERCIOS_RAPIDOS, crearInicial, identidadComercio, identidadMedio } from './marcas'
import { AvatarMarca } from './sistema/AvatarMarca'
import { adivinarMarca, buscarMarcas, MARCAS_COMERCIO, MARCAS_MEDIO, SIN_LOGO } from './marcasCatalogo'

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
  'Panadería Hubert',
  'Peluquería Exitosa',
  'Apto D1',
] as const

describe('identidadComercio reconoce los comercios nuevos', () => {
  it('un comercio desconocido usa su inicial, no una bolsa compartida', () => {
    expect(identidadComercio(COMERCIO_DESCONOCIDO).Logo).toBeUndefined()
  })

  for (const nombre of COMERCIOS_NUEVOS) {
    it(`${nombre} usa su propio logo`, () => {
      expect(identidadComercio(nombre).Logo).toBeTypeOf('function')
    })
  }

  it('cada comercio nuevo tiene un logo distinto', () => {
    const logos = new Set(COMERCIOS_NUEVOS.map((nombre) => identidadComercio(nombre).Logo))
    expect(logos.size).toBe(COMERCIOS_NUEVOS.length)
  })
})

describe('los comercios sin símbolo aislable conservan su color de marca', () => {
  it('Dollarcity conserva sus colores y su bolsa de marca', () => {
    const identidad = identidadComercio('Dollarcity')
    expect(identidad.fondo).toBe('#0B5C30')
    expect(identidad.Logo).toBeTypeOf('function')
  })

  it('PriceSmart conserva sus colores y un ícono SVG, no un PNG', () => {
    const identidad = identidadComercio('PriceSmart')
    expect(identidad.fondo).toBe('#00539B')
    const html = renderToStaticMarkup(createElement(identidad.Logo!, {}))
    expect(html).toContain('<svg')
    expect(html).not.toContain('<img')
  })
})

describe('identidadComercio no confunde palabras cortas', () => {
  for (const nombre of NOMBRES_QUE_NO_SON_MARCA) {
    it(`"${nombre}" sigue sin logo de marca`, () => {
      expect(identidadComercio(nombre).Logo).toBeUndefined()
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

describe('un logo que no carga', () => {
  it('muestra la inicial del comercio, no la de la marca', () => {
    const Inicial = crearInicial('D1')
    const html = renderToStaticMarkup(
      createElement(AvatarMarca, { nombre: 'la tienda', logo: createElement(Inicial) }),
    )
    expect(html).toContain('>L<')
    expect(html).not.toContain('>D<')
  })
})

describe('los nombres pegados conservan su logo', () => {
  const PEGADOS = { InDriver: 'inDrive', AlmacenesExito: 'Éxito', CarullaFresh: 'Carulla', NetflixCol: 'Netflix',
    HomecenterSodimac: 'Homecenter', Supermakro: 'Makro', SuperOlimpica: 'Olímpica', Alkostos: 'Alkosto' }
  for (const [escrito, marca] of Object.entries(PEGADOS)) {
    it(`"${escrito}" muestra el logo de ${marca}`, () => {
      expect(adivinarMarca('comercio', escrito)?.nombre).toBe(marca)
    })
  }
})

describe('una elección guardada manda sobre el nombre', () => {
  it('usa la marca elegida aunque el nombre diga otra cosa', () => {
    expect(identidadComercio('La tienda de abajo', 'd1').Logo).toBe(identidadComercio('D1').Logo)
    expect(identidadMedio('Ahorros', 'cuenta', 'nequi').Logo).toBe(identidadMedio('Nequi', 'cuenta').Logo)
  })

  it('"sin logo" quita la marca adivinada', () => {
    expect(identidadComercio('Uber', SIN_LOGO).Logo).toBeUndefined()
    expect(identidadMedio('Nequi', 'cuenta', SIN_LOGO)).toEqual(identidadMedio('Otra', 'cuenta'))
    expect(identidadMedio('Nequi', 'tarjeta', SIN_LOGO)).toEqual(identidadMedio('Otra', 'tarjeta'))
  })

  it('sin elección, o con una marca que esta versión no conoce, adivina por el nombre', () => {
    for (const marca of [null, undefined, 'marca-futura']) {
      expect(identidadComercio('Uber', marca)).toEqual(identidadComercio('Uber'))
      expect(identidadMedio('Nequi', 'cuenta', marca)).toEqual(identidadMedio('Nequi', 'cuenta'))
    }
  })
})

describe('buscador de marcas', () => {
  const nombres = (texto: string, clase: 'comercio' | 'medio') =>
    buscarMarcas(clase, texto).map((marca) => marca.nombre)

  it('ignora tildes y mayúsculas', () => {
    expect(nombres('EXITO', 'comercio')).toEqual(['Éxito'])
  })

  it('encuentra por otro nombre de la marca', () => {
    expect(nombres('nubank', 'medio')).toEqual(['Nu'])
  })

  it('pone primero las que empiezan por el texto', () => {
    const encontradas = nombres('banco', 'medio')
    expect(encontradas.length).toBeGreaterThan(3)
    expect(encontradas[0]!.startsWith('Banco')).toBe(true)
  })

  it('no mezcla comercios con medios de pago', () => {
    expect(nombres('nequi', 'comercio')).toEqual([])
    expect(nombres('carulla', 'medio')).toEqual([])
  })

  it('sin texto muestra toda la lista y sin coincidencias queda vacío', () => {
    expect(buscarMarcas('comercio', '  ').length).toBe(MARCAS_COMERCIO.length)
    expect(buscarMarcas('medio', 'xyzxyz')).toEqual([])
  })
})

describe('la lista de marcas está sana', () => {
  const todas = [...MARCAS_COMERCIO, ...MARCAS_MEDIO]
  const archivos = readdirSync(DIRECTORIO_LOGOS)
  const firmaPng = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

  it('las claves no se repiten y no usan la clave reservada', () => {
    for (const lista of [MARCAS_COMERCIO, MARCAS_MEDIO]) {
      const claves = lista.map((marca) => marca.clave)
      expect(new Set(claves).size).toBe(claves.length)
      expect(claves).not.toContain(SIN_LOGO)
    }
  })

  it('cada marca se reconoce por su propio nombre', () => {
    for (const marca of MARCAS_COMERCIO) {
      expect(adivinarMarca('comercio', marca.nombre)?.clave).toBe(marca.clave)
    }
    for (const marca of MARCAS_MEDIO) {
      expect(adivinarMarca('medio', marca.nombre)?.clave).toBe(marca.clave)
    }
  })

  it('cada imagen guardada pertenece a una marca', () => {
    const usadas = new Set(todas.map((marca) => `${marca.logo}.png`))
    expect(archivos.filter((archivo) => !usadas.has(archivo))).toEqual([])
  })

  for (const marca of todas) {
    it(`${marca.clave} tiene una clave válida y su PNG 96x96`, () => {
      expect(marca.clave).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(marca.clave.length).toBeLessThanOrEqual(40)
      if (marca.logo === null) return
      expect(archivos).toContain(`${marca.logo}.png`)
      const bytes = readFileSync(resolve(DIRECTORIO_LOGOS, `${marca.logo}.png`))
      expect([...bytes.subarray(0, 8)]).toEqual(firmaPng)
      expect(bytes.readUInt32BE(16)).toBe(96)
      expect(bytes.readUInt32BE(20)).toBe(96)
    })
  }
})
