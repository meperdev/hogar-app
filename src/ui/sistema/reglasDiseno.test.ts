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

/**
 * Raw inputs still allowed by the system. `CampoMonto` is the hero amount
 * field in Compra rápida: it is a 34px display field, not a form control, and
 * the system's `Entrada` cannot carry its transparent, auto-sizing skin.
 */
const ENTRADAS_PERMITIDAS: Record<string, RegExp> = {
  'compraRapida/PiezasCompra.tsx': /hogar-cop min-h-11 w-auto/,
}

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

/**
 * JSX elements of one tag. The match runs to `/>` so attribute values with
 * arrow functions do not cut the element early.
 */
function elementosAbiertos(texto: string, etiqueta: string) {
  const resultado: Array<{ bloque: string; numero: number }> = []
  let desde = 0
  const apertura = `<${etiqueta}`
  while ((desde = texto.indexOf(apertura, desde)) !== -1) {
    const cierre = texto.indexOf('/>', desde)
    const fin = cierre === -1 ? Math.min(texto.length, desde + 400) : cierre + 2
    resultado.push({
      bloque: texto.slice(desde, fin),
      numero: texto.slice(0, desde).split('\n').length,
    })
    desde += apertura.length
  }
  return resultado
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
        // An inset selection edge is part of the border, not a floating card.
        .filter(({ linea }) => !/shadow-\[inset_/u.test(linea))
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

  it('no usa entradas crudas fuera de sistema (usa Entrada, Casilla o Interruptor)', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) => {
      if (relativa.startsWith('sistema/')) return []
      return elementosAbiertos(texto, 'input')
        .filter(({ bloque }) => /type="(?:checkbox|radio|text|number|date)"/u.test(bloque))
        .filter(({ bloque }) => {
          const permitido = ENTRADAS_PERMITIDAS[relativa]
          return !(permitido && permitido.test(bloque))
        })
        .map(({ numero }) => `${relativa}:${numero} <input crudo>`)
    })
    expect(infracciones).toEqual([])
  })

  it('no usa role="switch" fuera de sistema (usa Interruptor)', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) => {
      if (relativa.startsWith('sistema/')) return []
      return lineasCon(texto, /role="switch"/u).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      )
    })
    expect(infracciones).toEqual([])
  })

  it('no usa un select nativo fuera de sistema (usa Selector)', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) => {
      if (relativa.startsWith('sistema/')) return []
      return elementosAbiertos(texto, 'select').map(
        ({ numero }) => `${relativa}:${numero} <select nativo>`,
      )
    })
    expect(infracciones).toEqual([])
  })

  it('no usa tamaños de texto en píxeles que ya son tokens', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /text-\[(?:12|13|15|17|20|28|34)px\]/u).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      ),
    )
    expect(infracciones).toEqual([])
  })

  it('no usa colores hexadecimales en className fuera de sistema y marcas', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) => {
      if (relativa.startsWith('sistema/') || relativa === 'marcas.tsx') return []
      return lineasCon(texto, /className=.*#[0-9a-fA-F]{3,8}/u).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      )
    })
    expect(infracciones).toEqual([])
  })

  it('no usa anillos de selección fraccionarios', () => {
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      lineasCon(texto, /ring-\[1\.5px\]/u).map(
        ({ numero, linea }) => `${relativa}:${numero} ${linea.trim()}`,
      ),
    )
    expect(infracciones).toEqual([])
  })
  it('apila las capas flotantes de modo que un menú nunca quede bajo su hoja', () => {
    // Bug 2026-11-30: el menú de acciones de la mascota se abría por debajo de
    // la hoja y el toque caía en el formulario de atrás.
    const capa = (relativa: string) => {
      const archivo = archivos.find((item) => item.relativa === relativa)
      expect(archivo).toBeDefined()
      const coincidencia = /z-\[(\d+)\]/u.exec(archivo!.texto)
      expect(coincidencia).not.toBeNull()
      return Number(coincidencia![1])
    }
    const menu = capa('sistema/MenuAcciones.tsx')
    const hoja = capa('sistema/HojaInferior.tsx')
    const confirmacion = capa('sistema/DialogoConfirmacion.tsx')
    expect(confirmacion).toBeGreaterThan(hoja)
    expect(menu).toBeGreaterThan(hoja)
    expect(menu).toBeGreaterThan(confirmacion)
  })

  it('cada aria-labelledby literal apunta a un id literal que existe en src/ui', () => {
    // Bug 2026-11-28: sections in screen states no test renders (scanner
    // duplicate/URL-only/precargado) pointed at ids nobody declared.
    const declarados = new Set(
      archivos.flatMap(({ texto }) => [...texto.matchAll(/\bid="([^"]+)"/gu)].map((m) => m[1])),
    )
    const infracciones = archivos.flatMap(({ relativa, texto }) =>
      [...texto.matchAll(/aria-labelledby="([^"]+)"/gu)]
        .flatMap((m) => m[1]!.trim().split(/\s+/))
        .filter((id) => !declarados.has(id))
        .map((id) => `${relativa}: ${id}`),
    )
    expect(infracciones).toEqual([])
  })
})
