/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ_UI = resolve(process.cwd(), 'src/ui')

/**
 * Sites still shipping a "Cargando" text box. Emptied in T7b: every screen
 * loads with a skeleton, so any new occurrence is a regression.
 */
const CARGANDO_PERMITIDO = new Set<string>([])

const GLIFOS_ICONO = /[←→‹›✓✕×▾▲◷ℹ✉↗]|⋮⋮/u

function archivosFuente(dir: string): string[] {
  const resultado: string[] = []
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const ruta = resolve(dir, entrada.name)
    if (entrada.isDirectory()) resultado.push(...archivosFuente(ruta))
    else if (entrada.name.endsWith('.tsx') && !entrada.name.includes('.test.')) {
      resultado.push(ruta)
    }
  }
  return resultado
}

const archivos = archivosFuente(RAIZ_UI).map((ruta) => ({
  ruta,
  relativa: relative(RAIZ_UI, ruta).replace(/\\/g, '/'),
  texto: readFileSync(ruta, 'utf8'),
}))

function lineasCon(texto: string, patron: RegExp) {
  return texto
    .split('\n')
    .map((linea, indice) => ({ linea, numero: indice + 1 }))
    .filter(({ linea }) => patron.test(linea))
}

describe('reglas de diseño (S9.13)', () => {
  it('no usa pesos 800/900', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /font-(extrabold|black)/).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      ),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa transiciones sobre todas las propiedades', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /transition-(?:all)/).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      ),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa franjas repetidas', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /repeating-linear-gradient/).map(
        ({ numero }) => `${relativa}:${numero}`,
      ),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa glifos de texto como iconos', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, GLIFOS_ICONO).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      ),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa "Cargando" como texto visible', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) => {
      if (CARGANDO_PERMITIDO.has(relativa)) return []
      return lineasCon(texto, /(?<![A-Za-z])Cargando/)
        .filter(({ linea }) => !linea.includes('sr-only') && !linea.includes('aria-label'))
        .map(({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`)
    })
    expect(infracciones).toEqual([])
  })

  it('no importa desde ComponentesBase', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /['"][^'"]*ComponentesBase['"]/).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      ),
    )
    expect(infracciones).toEqual([])
  })

  it('no declara borde y sombra en el mismo elemento (tarjeta fantasma)', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /shadow-\[/u)
        .filter(({ linea }) => /(?:^|[\s"'`])border(?:-|[\s"'`])/u.test(linea))
        .map(({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa radios de tarjeta fuera de los tokens', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /rounded-(?:2xl|\[20px\])/u).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      ),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa guion largo en el texto', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /—/u).map(({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa flechas después del texto de un enlace', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /→/u).map(({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa degradados en botones', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) => {
      return [...texto.matchAll(/<button[\s\S]*?>/g)]
        .filter((coincidencia) => coincidencia[0].includes('bg-gradient-to-'))
        .map((coincidencia) => {
          const numero = texto.slice(0, coincidencia.index ?? 0).split('\n').length
          return `${relativa}:${numero} ${coincidencia[0].trim()}`
        })
    })
    expect(infracciones).toEqual([])
  })
})
