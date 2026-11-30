/**
 * Secciones fijas de la lista de mercado (S2, S4): son los pasillos del
 * mercado, no las categorías de gasto (`Categoria`). El catálogo fija los ids,
 * las etiquetas y el orden de exhibición; `sugerirSeccion` propone una a partir
 * del nombre y la persona siempre puede cambiarla.
 *
 * Módulo puro: sin IO, sin React, sin Dexie y sin `Date.now()`.
 */

export type SeccionLista =
  | 'frutas_verduras'
  | 'carnes'
  | 'lacteos'
  | 'panaderia'
  | 'despensa'
  | 'bebidas'
  | 'aseo_hogar'
  | 'cuidado_personal'
  | 'mascotas'
  | 'otros'

export type CatalogoSeccionLista = {
  readonly id: SeccionLista
  readonly etiqueta: string
}

/** Orden de exhibición de la lista agrupada (S2). */
export const SECCIONES_LISTA: readonly CatalogoSeccionLista[] = [
  { id: 'frutas_verduras', etiqueta: 'Frutas y verduras' },
  { id: 'carnes', etiqueta: 'Carnes, pollo y pescado' },
  { id: 'lacteos', etiqueta: 'Lácteos y huevos' },
  { id: 'panaderia', etiqueta: 'Panadería' },
  { id: 'despensa', etiqueta: 'Despensa' },
  { id: 'bebidas', etiqueta: 'Bebidas' },
  { id: 'aseo_hogar', etiqueta: 'Aseo del hogar' },
  { id: 'cuidado_personal', etiqueta: 'Cuidado personal' },
  { id: 'mascotas', etiqueta: 'Mascotas' },
  { id: 'otros', etiqueta: 'Otros' },
]

/** Sección de un ítem sin sección, incluidos los anteriores a S3 (`seccion` null). */
export const SECCION_POR_DEFECTO: SeccionLista = 'otros'

export function esSeccionLista(valor: unknown): valor is SeccionLista {
  return typeof valor === 'string' && SECCIONES_LISTA.some((seccion) => seccion.id === valor)
}

export function etiquetaSeccion(id: SeccionLista): string {
  return SECCIONES_LISTA.find((seccion) => seccion.id === id)?.etiqueta ?? 'Otros'
}

// ---------------------------------------------------------------------------
// Diccionario de sugerencias (S4): español de Colombia, una lista por sección.
// El nombre y el diccionario se normalizan igual (minúsculas, sin tildes), así
// que aquí se escriben con tilde por legibilidad.
// ---------------------------------------------------------------------------

const PALABRAS_FRUTAS_VERDURAS: readonly string[] = [
  'tomate',
  'cebolla',
  'papa',
  'ñame',
  'yuca',
  'plátano',
  'banano',
  'manzana',
  'limón',
  'aguacate',
  'zanahoria',
  'cilantro',
  'mora',
  'lulo',
  'maracuyá',
  'naranja',
  'lechuga',
  'pera',
  'piña',
  'papaya',
  'guayaba',
  'melón',
  'sandía',
  'durazno',
  'guanábana',
]

const PALABRAS_CARNES: readonly string[] = [
  'carne',
  'res',
  'pollo',
  'cerdo',
  'chorizo',
  'salchicha',
  'jamón',
  'pescado',
  'tilapia',
  'camarón',
  'costilla',
  'molida',
  'pechuga',
  'chuleta',
  'lomo',
  'bistec',
]

const PALABRAS_LACTEOS: readonly string[] = [
  'leche',
  'queso',
  'cuajada',
  'yogur',
  'kumis',
  'mantequilla',
  'crema de leche',
  'huevo',
  'arequipe',
]

const PALABRAS_PANADERIA: readonly string[] = [
  'pan',
  'arepa',
  'tostada',
  'almojábana',
  'pandebono',
  'buñuelo',
  'torta',
]

const PALABRAS_DESPENSA: readonly string[] = [
  'arroz',
  'maní',
  'papas fritas',
  'fríjol',
  'lenteja',
  'garbanzo',
  'aceite',
  'azúcar',
  'panela',
  'sal',
  'café',
  'chocolate',
  'pasta',
  'harina',
  'atún',
  'enlatado',
  'salsa',
  'avena',
  'cereal',
  'galleta',
]

const PALABRAS_BEBIDAS: readonly string[] = ['agua', 'gaseosa', 'jugo', 'cerveza', 'vino', 'té', 'malta']

const PALABRAS_ASEO_HOGAR: readonly string[] = [
  // Decisiones del diccionario: el papel higiénico vive en aseo del hogar (es
  // pasillo de aseo y papeles) y "jabón" sola también; "jabón de baño" es una
  // frase de cuidado personal y gana por ser multi-palabra.
  'jabón',
  'detergente',
  'suavizante',
  'cloro',
  'límpido',
  'lavaloza',
  'esponja',
  'papel higiénico',
  'servilleta',
  'bolsa de basura',
  'bolsas de basura',
  'desinfectante',
  'blanqueador',
  'jabón de loza',
  'jabón en polvo',
  'jabón de ropa',
  'agua oxigenada',
]

const PALABRAS_CUIDADO_PERSONAL: readonly string[] = [
  'champú',
  'shampoo',
  'crema dental',
  'cepillo de dientes',
  'cepillo dental',
  'desodorante',
  'jabón de baño',
  'toalla higiénica',
  'toallas higiénicas',
  'afeitadora',
  'enjuague bucal',
  'crema para peinar',
]

const PALABRAS_MASCOTAS: readonly string[] = [
  'concentrado',
  'croqueta',
  // "arena" sola se entiende como arena sanitaria en un hogar con gato.
  'arena',
  'arena para gato',
  'arena de gato',
  'snack para perro',
  'snack para gato',
  'comida para perro',
  'comida para gato',
  'alimento para perro',
  'alimento para gato',
  'para perro',
  'para gato',
]

const PALABRAS_POR_SECCION: Readonly<Record<SeccionLista, readonly string[]>> = {
  frutas_verduras: PALABRAS_FRUTAS_VERDURAS,
  carnes: PALABRAS_CARNES,
  lacteos: PALABRAS_LACTEOS,
  panaderia: PALABRAS_PANADERIA,
  despensa: PALABRAS_DESPENSA,
  bebidas: PALABRAS_BEBIDAS,
  aseo_hogar: PALABRAS_ASEO_HOGAR,
  cuidado_personal: PALABRAS_CUIDADO_PERSONAL,
  mascotas: PALABRAS_MASCOTAS,
  otros: [],
}

const DIACRITICOS = /[\u0300-\u036f]/g

/** Minúsculas y sin tildes; la `ñ` queda como `n` en ambos lados de la comparación. */
function normalizarTexto(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(DIACRITICOS, '')
}

/** Palabras del nombre: solo letras y dígitos latinos, sin signos ni espacios. */
function palabrasDe(texto: string): string[] {
  return normalizarTexto(texto)
    .split(/[^a-z0-9]+/)
    .filter((palabra) => palabra !== '')
}

type EntradaPalabra = {
  seccion: SeccionLista
  palabra: string
}

type EntradaFrase = {
  seccion: SeccionLista
  palabras: readonly string[]
}

type IndiceDiccionario = {
  sueltas: readonly EntradaPalabra[]
  /** Frases de más palabras primero: la frase completa gana a la palabra suelta. */
  frases: readonly EntradaFrase[]
}

function construirIndice(): IndiceDiccionario {
  const sueltas: EntradaPalabra[] = []
  const frases: EntradaFrase[] = []

  for (const { id: seccion } of SECCIONES_LISTA) {
    for (const texto of PALABRAS_POR_SECCION[seccion]) {
      const palabras = palabrasDe(texto)
      const [primera, ...resto] = palabras
      if (primera === undefined) continue
      if (resto.length === 0) sueltas.push({ seccion, palabra: primera })
      else frases.push({ seccion, palabras })
    }
  }

  frases.sort((a, b) => b.palabras.length - a.palabras.length)
  return { sueltas, frases }
}

const INDICE = construirIndice()

const SECCION_POR_PALABRA = new Map<string, SeccionLista>()
for (const entrada of INDICE.sueltas) {
  if (!SECCION_POR_PALABRA.has(entrada.palabra)) {
    SECCION_POR_PALABRA.set(entrada.palabra, entrada.seccion)
  }
}

function contieneSecuencia(palabras: readonly string[], buscada: readonly string[]): boolean {
  for (let inicio = 0; inicio + buscada.length <= palabras.length; inicio += 1) {
    const coincide = buscada.every((palabra, salto) => palabras[inicio + salto] === palabra)
    if (coincide) return true
  }
  return false
}

/**
 * Solo el plural regular (`s` o `es`): "tomates", "huevos", "limones" sí;
 * "panela" no cae en "pan" ni "salchicha" en "sal".
 */
function esPluralDe(palabra: string, singular: string): boolean {
  return palabra === `${singular}s` || palabra === `${singular}es`
}

/**
 * Sugiere la sección de un ítem a partir de su nombre (S4). Insensible a
 * mayúsculas y tildes; la frase completa gana a la palabra suelta
 * ("jabón de baño" ≠ "jabón"), la palabra exacta gana al plural y lo que no se
 * reconoce cae en "otros".
 */
export function sugerirSeccion(nombre: string): SeccionLista {
  const palabras = palabrasDe(nombre)
  if (palabras.length === 0) return SECCION_POR_DEFECTO

  for (const frase of INDICE.frases) {
    if (contieneSecuencia(palabras, frase.palabras)) return frase.seccion
  }

  for (const palabra of palabras) {
    const seccion = SECCION_POR_PALABRA.get(palabra)
    if (seccion !== undefined) return seccion
  }

  for (const palabra of palabras) {
    for (const entrada of INDICE.sueltas) {
      if (esPluralDe(palabra, entrada.palabra)) return entrada.seccion
    }
  }

  return SECCION_POR_DEFECTO
}
