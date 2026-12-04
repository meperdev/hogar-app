import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { archivosFuente, revisarMezclaDeMonedas, type Hallazgo } from './reglaMonedas'

const directorio = mkdtempSync(join(tmpdir(), 'regla-monedas-'))
let consecutivo = 0

afterAll(() => {
  rmSync(directorio, { recursive: true, force: true })
})

const PRELUDIO = [
  'declare const marca: unique symbol',
  'type CentavosUsd = { readonly [marca]: true }',
  'declare const usd: CentavosUsd',
  'declare const p: { saldoPendiente: number }',
  'declare function centavosUsd(n: number): CentavosUsd',
  'declare function esCentavosUsd(n: unknown): boolean',
  'declare function aNumeroParaEnvio(c: CentavosUsd): number',
  'declare function formatearPesos(n: number): string',
]

function archivo(cuerpo: string): string {
  const carpeta = join(directorio, 'src', 'domain')
  mkdirSync(carpeta, { recursive: true })
  const ruta = join(carpeta, `fixture-${(consecutivo += 1)}.ts`)
  writeFileSync(ruta, `${PRELUDIO.join('\n')}\n${cuerpo}\n`, 'utf8')
  return ruta
}

const lineaDelCuerpo = PRELUDIO.length + 1

const prohibidas: Array<{ cuerpo: string; motivo: string; ruta: string }> = [
  ['Number(usd)', 'Number() sobre centavos de dólar'],
  ['+usd', 'unario sobre centavos de dólar'],
  ['-usd', 'unario sobre centavos de dólar'],
  ['String(usd)', 'String() sobre centavos de dólar'],
  ['export const t = parseInt(usd)', 'parseInt() sobre centavos de dólar'],
  ['export const t = parseFloat(usd)', 'parseFloat() sobre centavos de dólar'],
  ['parseFloat(usd as unknown as string)', 'cast que saca centavos de dólar hacia number'],
  ['export const t = `$${usd}`', 'plantilla de texto con centavos de dólar'],
  ['export const t = "" + usd', 'suma o concatenación con centavos de dólar'],
  ['export const t = usd + 1', 'suma o concatenación con centavos de dólar'],
  ['export const t = JSON.stringify(usd)', 'JSON.stringify directo de centavos de dólar'],
  ['export const t = JSON.parse(JSON.stringify(usd)) + 1', 'JSON.stringify directo de centavos de dólar'],
  ['export const t = usd as unknown as number', 'cast que saca centavos de dólar hacia number'],
  ['export const t = usd! + 1', 'suma o concatenación con centavos de dólar'],
  ['export const t = centavosUsd(p.saldoPendiente)', 'centavosUsd() fuera de dolares.ts, data o demo'],
  ['export const t = esCentavosUsd(p.saldoPendiente)', 'esCentavosUsd() fuera de dolares.ts, data o demo'],
  ['export const t = aNumeroParaEnvio(usd)', 'aNumeroParaEnvio() fuera de dolares.ts y data'],
  ['export const t = 1 as unknown as CentavosUsd', 'cast hacia CentavosUsd fuera de dolares.ts'],
  ['export const t = usd.toString()', 'método de texto sobre centavos de dólar'],
  ['export const t = usd.valueOf()', 'método numérico sobre centavos de dólar'],
  ['export const t = usd.toFixed(2)', 'método de texto sobre centavos de dólar'],
  ['export const t = usd.toLocaleString()', 'método de texto sobre centavos de dólar'],
  ['declare function aceptaAny(x: any): void; aceptaAny(usd)', 'centavos como argumento any o unknown'],
  ['declare function aceptaUnknown(x: unknown): void; aceptaUnknown(usd)', 'centavos como argumento any o unknown'],
  ['type SaldoCentavos = number | null', 'tipo SaldoCentavos declara centavos como number'],
].map(([cuerpo, motivo]) => ({ cuerpo: cuerpo!, motivo: motivo!, ruta: archivo(cuerpo!) }))

const BUENO = archivo(
  [
    'declare function sumar(a: CentavosUsd, b: CentavosUsd): CentavosUsd',
    'type Lote = { deuda: CentavosUsd; total: number }',
    'export const s = sumar(usd, usd)',
    'export const lote: Lote = { deuda: usd, total: p.saldoPendiente }',
    'export const json = JSON.stringify(lote)',
    'export const texto = `total ${p.saldoPendiente}`',
    'export const cop = p.saldoPendiente + 1',
    'export const n = Number("1")',
  ].join('\n'),
)

const deFixtures: Hallazgo[] = revisarMezclaDeMonedas([
  ...prohibidas.map((caso) => caso.ruta),
  BUENO,
])

describe('regla de mezcla de monedas', () => {
  for (const caso of prohibidas) {
    it(`reporta ${caso.cuerpo}`, () => {
      const encontrados = deFixtures.filter((hallazgo) => hallazgo.archivo === caso.ruta)
      expect(encontrados).toHaveLength(1)
      expect(encontrados[0]?.linea).toBe(lineaDelCuerpo)
      expect(encontrados[0]?.motivo).toContain(caso.motivo)
    })
  }

  it('no reporta serializar un lote ni usar los ayudantes permitidos', () => {
    expect(deFixtures.filter((hallazgo) => hallazgo.archivo === BUENO)).toEqual([])
  })

  it('recorre todo src sin hallazgos y tarda menos de 20 s', () => {
    const inicio = Date.now()
    const encontrados = revisarMezclaDeMonedas(archivosFuente())
    const duracion = Date.now() - inicio
    expect(encontrados).toEqual([])
    expect(duracion).toBeLessThan(20_000)
  }, 30_000)
})
