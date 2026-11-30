/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const CSS = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')

/** Balanced CSS block that starts at `aguja` (selectors nest braces). */
function bloqueCss(aguja: string, desde = 0): string {
  const inicio = CSS.indexOf(aguja, desde)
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

/**
 * iOS 26/27 compone un borde de scroll (scroll edge effect, "scroll pocket")
 * sobre la banda del borde superior de la app instalada, y la pinta con el
 * color del primer contenedor `fixed`/`sticky` opaco que toca ese borde. Si la
 * app no reclama ese borde, el sistema emborrona el contenido de la cabecera y
 * vuelve a muestrear cada superposición `fixed` que se abre encima.
 *
 * Fuentes: WebKit bug 302272 (el tinte del "forehead" cambia con el elemento
 * fijo), outline/outline#14238, readest#7888, opencode#53297 y el análisis del
 * predicado `_shouldHideTopScrollPocket = _hasVisibleColorExtensionView(Top)`
 * en WebKit (https://zenn.dev/uakihir0/articles/260920-ios27-pwa-blur).
 *
 * Por eso la cabecera tiene que ser dueña del borde superior: `fixed` o
 * `sticky` en el borde, ancho completo, más alta que 10 px, y con un
 * `background-color` opaco propio (el color se lee del estilo, no del pixel).
 */
describe('la cabecera reclama el borde superior en iOS (S8)', () => {
  it('la cabecera es un contenedor fijo o pegado al borde superior', () => {
    const cabecera = bloqueCss('.hogar-header {')
    expect(cabecera).toMatch(/position:\s*(sticky|fixed)/)
    expect(cabecera).toMatch(/top:\s*0/)
  })

  it('la cabecera es opaca: el sistema puede leer un color propio del borde', () => {
    const cabecera = bloqueCss('.hogar-header {')
    expect(cabecera).toMatch(/background:\s*var\(--color-hogar-fondo\)/)
    expect(cabecera).not.toMatch(/\bopacity:/)
    expect(cabecera).not.toMatch(/background:[^;]*rgba\(/)
  })

  it('ninguna regla del encabezado deja su color a merced de la superposición', () => {
    // El encabezado compacto y el de título grande solo cambian el relleno:
    // si alguno perdiera el `background` opaco, el borde volvería al sistema.
    for (const variante of ['.hogar-header--compacto {', '.hogar-header--titulo-grande {']) {
      const bloque = bloqueCss(variante)
      expect(bloque).not.toMatch(/background:\s*transparent/)
      expect(bloque).not.toMatch(/\bopacity:/)
    }
  })
})
