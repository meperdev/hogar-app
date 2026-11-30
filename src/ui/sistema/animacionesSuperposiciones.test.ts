/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')

/**
 * Balanced CSS block that starts at the first occurrence of `aguja`.
 * Selectors and `@keyframes` both nest braces, so a plain regex is not enough.
 */
function bloqueCss(aguja: string): string {
  const inicio = CSS.indexOf(aguja)
  if (inicio === -1) throw new Error(`No se encontró ${aguja} en src/styles.css`)
  const abre = CSS.indexOf('{', inicio)
  if (abre === -1) throw new Error(`Falta la llave de ${aguja}`)
  let nivel = 0
  for (let indice = abre; indice < CSS.length; indice++) {
    if (CSS[indice] === '{') nivel++
    else if (CSS[indice] === '}') {
      nivel--
      if (nivel === 0) return CSS.slice(inicio, indice + 1)
    }
  }
  throw new Error(`Bloque sin cerrar: ${aguja}`)
}

describe('animación de superposiciones (S11)', () => {
  it('la hoja entra opaca: la página nunca se ve a través del panel', () => {
    const entrada = bloqueCss('@keyframes hogar-hoja-entrar')
    expect(entrada).not.toMatch(/\bopacity\b/)
  })

  it('la hoja entra desde el borde inferior', () => {
    const entrada = bloqueCss('@keyframes hogar-hoja-entrar')
    expect(entrada).toMatch(/translateY\(100%\)/)
  })

  it('el velo se atenúa con una curva de opacidad, no con la expo de movimiento', () => {
    const regla = bloqueCss('.hogar-scrim {')
    const animacion = regla.match(/animation:\s*([^;]+);/)
    expect(animacion).not.toBeNull()
    expect(animacion![1]).not.toContain('var(--ease-out)')
    expect(animacion![1]).toMatch(/\bease-out\b/)
  })
})
