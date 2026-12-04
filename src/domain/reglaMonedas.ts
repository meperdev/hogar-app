import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

/**
 * Regla de tipos contra la mezcla de monedas (bug de revisión: un total podía
 * sumar centavos de dólar a pesos). Usa el compilador de TypeScript ya presente
 * como dependencia de desarrollo: no agrega paquetes ni ESLint.
 *
 * El tipo opaco `CentavosUsd` frena la suma directa, pero quedan atajos que
 * compilan (Number, +, plantillas, JSON, casts). Esta regla los busca en los
 * archivos que recibe, sin tocar el código de producción.
 */

export type Hallazgo = {
  archivo: string
  /** Línea 1-based. */
  linea: number
  motivo: string
}

const SINK_NUMERICO = new Set(['Number', 'String', 'parseInt', 'parseFloat'])
const METODOS_DE_TEXTO = new Set(['toString', 'valueOf', 'toFixed', 'toLocaleString'])

function opcionesDelProyecto(): ts.CompilerOptions {
  const config = ts.findConfigFile(process.cwd(), ts.sys.fileExists, 'tsconfig.app.json')
  if (config === undefined) throw new Error('No encuentro tsconfig.app.json')
  const leido = ts.readConfigFile(config, ts.sys.readFile)
  const parseado = ts.parseJsonConfigFileContent(leido.config, ts.sys, process.cwd())
  return { ...parseado.options, noEmit: true, types: [] }
}

function normalizar(ruta: string): string {
  return ruta.replace(/\\/g, '/')
}

function esDolares(ruta: string): boolean {
  return normalizar(ruta).endsWith('/src/domain/dolares.ts')
}

function permiteCentavosUsd(ruta: string): boolean {
  const r = normalizar(ruta)
  return (
    esDolares(r) ||
    r.includes('/src/data/') ||
    r.includes('/src/app/demo/')
  )
}

function permiteSalidaANumero(ruta: string): boolean {
  const r = normalizar(ruta)
  return esDolares(r) || r.includes('/src/data/')
}

function revisaTipoDeclarado(ruta: string): boolean {
  const r = normalizar(ruta)
  return (
    r.includes('/src/domain/') ||
    r.includes('/src/app/') ||
    r.includes('/src/ui/')
  )
}

function contieneCentavos(tipo: ts.Type): boolean {
  if (tipo.isUnion()) return tipo.types.some((parte) => contieneCentavos(parte))
  if (tipo.isIntersection()) return tipo.types.some((parte) => contieneCentavos(parte))
  return tipo.aliasSymbol?.name === 'CentavosUsd'
}

function tipoEsNumber(nodo: ts.TypeNode): boolean {
  if (nodo.kind === ts.SyntaxKind.NumberKeyword) return true
  if (ts.isUnionTypeNode(nodo) || ts.isIntersectionTypeNode(nodo)) {
    return nodo.types.some((parte) => tipoEsNumber(parte))
  }
  if (ts.isParenthesizedTypeNode(nodo)) return tipoEsNumber(nodo.type)
  return false
}

/** Recorre los archivos indicados y devuelve cada uso que mezcla monedas. */
export function revisarMezclaDeMonedas(archivos: string[]): Hallazgo[] {
  // Un archivo que no nombra los centavos ni las ayudantes no puede contener
  // ninguna forma prohibida; omitirlo del programa mantiene la regla bajo 20 s.
  const relevantes = archivos.filter((archivo) => {
    const texto = ts.sys.readFile(archivo)
    return texto !== undefined && /centavos|aNumeroParaEnvio/i.test(texto)
  })
  const programa = ts.createProgram({ rootNames: relevantes, options: opcionesDelProyecto() })
  const checker = programa.getTypeChecker()
  const hallazgos: Hallazgo[] = []

  for (const archivo of relevantes) {
    const fuente = programa.getSourceFile(archivo)
    if (fuente === undefined) continue
    const denunciar = (nodo: ts.Node, motivo: string) => {
      const { line } = fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente))
      hallazgos.push({ archivo, linea: line + 1, motivo })
    }
    const tipoDe = (nodo: ts.Expression): ts.Type => checker.getTypeAtLocation(nodo)
    const conCentavos = (nodo: ts.Expression): boolean => contieneCentavos(tipoDe(nodo))

    const visitar = (nodo: ts.Node): void => {
      // 1. Centavos usados como número, texto o JSON.
      if (!esDolares(archivo)) {
        if (ts.isPrefixUnaryExpression(nodo)) {
          const operador = nodo.operator
          if (
            (operador === ts.SyntaxKind.PlusToken ||
              operador === ts.SyntaxKind.MinusToken) &&
            conCentavos(nodo.operand)
          ) {
            denunciar(nodo, 'unario sobre centavos de dólar')
          }
        }
        if (ts.isBinaryExpression(nodo)) {
          const suma =
            nodo.operatorToken.kind === ts.SyntaxKind.PlusToken ||
            nodo.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken
          if (suma && (conCentavos(nodo.left) || conCentavos(nodo.right))) {
            denunciar(nodo, 'suma o concatenación con centavos de dólar')
          }
        }
        if (ts.isTemplateExpression(nodo)) {
          if (nodo.templateSpans.some((span) => conCentavos(span.expression))) {
            denunciar(nodo, 'plantilla de texto con centavos de dólar')
          }
        }
        if (ts.isAsExpression(nodo) || ts.isTypeAssertionExpression(nodo)) {
          const origen = tipoDe(nodo.expression)
          const destino = checker.getTypeFromTypeNode(nodo.type)
          if (contieneCentavos(origen) && !contieneCentavos(destino)) {
            denunciar(nodo, 'cast que saca centavos de dólar hacia number')
          }
        }
        if (ts.isCallExpression(nodo)) {
          const nombre = nodo.expression.getText(fuente)
          const primero = nodo.arguments[0]
          if (
            SINK_NUMERICO.has(nombre) &&
            primero !== undefined &&
            ts.isExpression(primero) &&
            conCentavos(primero)
          ) {
            denunciar(nodo, `${nombre}() sobre centavos de dólar`)
          }
          if (nombre === 'JSON.stringify') {
            const argumento = nodo.arguments[0]
            if (argumento !== undefined && ts.isExpression(argumento) && conCentavos(argumento)) {
              denunciar(nodo, 'JSON.stringify directo de centavos de dólar')
            }
          }
          if (
            ts.isPropertyAccessExpression(nodo.expression) &&
            METODOS_DE_TEXTO.has(nodo.expression.name.text) &&
            conCentavos(nodo.expression.expression)
          ) {
            const metodo = nodo.expression.name.text
            denunciar(
              nodo,
              metodo === 'valueOf'
                ? 'método numérico sobre centavos de dólar'
                : 'método de texto sobre centavos de dólar',
            )
          }
          // Un argumento en centavos que entra a un parámetro any/unknown
          // pierde el tipo sin que se note. Solo funciones declaradas en src.
          const llevaCentavos = nodo.arguments.some(
            (argumento) => ts.isExpression(argumento) && conCentavos(argumento),
          )
          const firma = llevaCentavos ? checker.getResolvedSignature(nodo) : undefined
          const declaracion = firma?.getDeclaration()
          if (
            llevaCentavos &&
            declaracion !== undefined &&
            ts.isFunctionLike(declaracion) &&
            normalizar(declaracion.getSourceFile().fileName).includes('/src/')
          ) {
            nodo.arguments.forEach((argumento, indice) => {
              const parametro = declaracion.parameters[indice]
              if (parametro?.type === undefined) return
              const tipoParametro = checker.getTypeFromTypeNode(parametro.type)
              if (
                (tipoParametro.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0 &&
                ts.isExpression(argumento) &&
                conCentavos(argumento)
              ) {
                denunciar(argumento, 'centavos como argumento any o unknown')
              }
            })
          }
        }
      }
      // Límite conocido (N3): `.map(Number)` y `.join(...)` no se detectan sin
      // análisis de flujo; quedan documentados en la regla y en el registro de bugs.

      // 2. Entrada/salida de centavos fuera de dolares.ts, data y demo.
      if (ts.isCallExpression(nodo)) {
        const nombre = nodo.expression.getText(fuente)
        if (
          (nombre === 'centavosUsd' || nombre === 'esCentavosUsd') &&
          !permiteCentavosUsd(archivo)
        ) {
          denunciar(nodo, `${nombre}() fuera de dolares.ts, data o demo`)
        }
        if (nombre === 'aNumeroParaEnvio' && !permiteSalidaANumero(archivo)) {
          denunciar(nodo, 'aNumeroParaEnvio() fuera de dolares.ts y data')
        }
      }

      // 3. Cast hacia CentavosUsd fuera de dolares.ts.
      if (
        (ts.isAsExpression(nodo) || ts.isTypeAssertionExpression(nodo)) &&
        !esDolares(archivo)
      ) {
        const origen = tipoDe(nodo.expression)
        const destino = checker.getTypeFromTypeNode(nodo.type)
        if (!contieneCentavos(origen) && contieneCentavos(destino)) {
          denunciar(nodo, 'cast hacia CentavosUsd fuera de dolares.ts')
        }
      }

      // 4. Tipo con "centavos" declarado como number.
      if (
        revisaTipoDeclarado(archivo) &&
        ts.isTypeAliasDeclaration(nodo) &&
        /centavos/i.test(nodo.name.text) &&
        tipoEsNumber(nodo.type)
      ) {
        denunciar(nodo, `tipo ${nodo.name.text} declara centavos como number`)
      }

      ts.forEachChild(nodo, visitar)
    }

    visitar(fuente)
  }

  return hallazgos.sort(
    (a, b) => a.archivo.localeCompare(b.archivo) || a.linea - b.linea,
  )
}

/** Todos los archivos de `src` que no son pruebas. */
export function archivosFuente(raiz = join(process.cwd(), 'src')): string[] {
  return readdirSync(raiz).flatMap((nombre) => {
    const ruta = join(raiz, nombre)
    if (statSync(ruta).isDirectory()) return archivosFuente(ruta)
    return /\.(ts|tsx)$/.test(ruta) && !/\.test\.(ts|tsx)$/.test(ruta) ? [ruta] : []
  })
}
