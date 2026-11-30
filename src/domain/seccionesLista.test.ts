import { describe, expect, it } from 'vitest'
import {
  esSeccionLista,
  etiquetaSeccion,
  SECCION_POR_DEFECTO,
  SECCIONES_LISTA,
  sugerirSeccion,
} from './seccionesLista'

describe('catálogo de secciones de la lista (S2)', () => {
  it('fija los ids, las etiquetas y el orden de exhibición de las diez secciones', () => {
    expect(SECCIONES_LISTA).toEqual([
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
    ])
    expect(SECCION_POR_DEFECTO).toBe('otros')
  })

  it('reconoce solo los ids del catálogo y traduce su etiqueta', () => {
    for (const seccion of SECCIONES_LISTA) {
      expect(esSeccionLista(seccion.id)).toBe(true)
      expect(etiquetaSeccion(seccion.id)).toBe(seccion.etiqueta)
    }

    expect(esSeccionLista('frutas')).toBe(false)
    expect(esSeccionLista('')).toBe(false)
    expect(esSeccionLista(null)).toBe(false)
    expect(esSeccionLista(7)).toBe(false)
  })
})

describe('sugerirSeccion (S4)', () => {
  it('sugiere frutas y verduras', () => {
    for (const nombre of ['Tomate', 'Cebolla cabezona', 'Papa criolla', 'Yuca', 'Plátano', 'Manzana', 'Limón', 'Aguacate', 'Zanahoria', 'Cilantro', 'Mora', 'Lulo', 'Maracuyá', 'Naranja', 'Lechuga']) {
      expect(sugerirSeccion(nombre)).toBe('frutas_verduras')
    }
  })

  it('sugiere carnes, pollo y pescado', () => {
    for (const nombre of ['Carne', 'Res', 'Pollo', 'Cerdo', 'Chorizo', 'Salchicha', 'Jamón', 'Pescado', 'Tilapia', 'Camarón', 'Costilla', 'Carne molida']) {
      expect(sugerirSeccion(nombre)).toBe('carnes')
    }
  })

  it('sugiere lácteos y huevos', () => {
    for (const nombre of ['Leche', 'Queso', 'Cuajada', 'Yogur', 'Kumis', 'Mantequilla', 'Crema de leche', 'Huevo', 'Arequipe']) {
      expect(sugerirSeccion(nombre)).toBe('lacteos')
    }
  })

  it('sugiere panadería', () => {
    for (const nombre of ['Pan', 'Arepa', 'Tostada', 'Almojábana', 'Pandebono', 'Buñuelo', 'Torta']) {
      expect(sugerirSeccion(nombre)).toBe('panaderia')
    }
  })

  it('sugiere despensa, incluidas las galletas', () => {
    for (const nombre of ['Arroz', 'Fríjol', 'Lenteja', 'Garbanzo', 'Aceite', 'Azúcar', 'Panela', 'Sal', 'Café', 'Chocolate', 'Pasta', 'Harina', 'Atún', 'Enlatado', 'Salsa', 'Avena', 'Cereal', 'Galletas']) {
      expect(sugerirSeccion(nombre)).toBe('despensa')
    }
  })

  it('sugiere bebidas', () => {
    for (const nombre of ['Agua', 'Gaseosa', 'Jugo', 'Cerveza', 'Vino', 'Té', 'Malta']) {
      expect(sugerirSeccion(nombre)).toBe('bebidas')
    }
  })

  it('sugiere aseo del hogar', () => {
    for (const nombre of ['Jabón', 'Detergente', 'Suavizante', 'Cloro', 'Límpido', 'Lavaloza', 'Esponja', 'Papel higiénico', 'Servilleta', 'Bolsas de basura', 'Desinfectante']) {
      expect(sugerirSeccion(nombre)).toBe('aseo_hogar')
    }
  })

  it('sugiere cuidado personal', () => {
    for (const nombre of ['Champú', 'Shampoo', 'Crema dental', 'Cepillo de dientes', 'Desodorante', 'Jabón de baño', 'Toallas higiénicas', 'Afeitadora']) {
      expect(sugerirSeccion(nombre)).toBe('cuidado_personal')
    }
  })

  it('sugiere mascotas, también con la frase suelta "para perro"', () => {
    for (const nombre of ['Concentrado', 'Arena para gato', 'Croqueta', 'Snack para perro', 'Comida para gato', 'Purina para perro']) {
      expect(sugerirSeccion(nombre)).toBe('mascotas')
    }
  })

  it('ignora mayúsculas y tildes', () => {
    expect(sugerirSeccion('PLÁTANO')).toBe('frutas_verduras')
    expect(sugerirSeccion('Jabón')).toBe('aseo_hogar')
    expect(sugerirSeccion('CERVEZA')).toBe('bebidas')
    expect(sugerirSeccion('café')).toBe('despensa')
    expect(sugerirSeccion('Arequipe')).toBe('lacteos')
  })

  it('acepta el plural regular de la palabra clave', () => {
    expect(sugerirSeccion('Tomates')).toBe('frutas_verduras')
    expect(sugerirSeccion('Huevos')).toBe('lacteos')
    expect(sugerirSeccion('Fríjoles')).toBe('despensa')
    expect(sugerirSeccion('Arepas')).toBe('panaderia')
    expect(sugerirSeccion('Limones')).toBe('frutas_verduras')
  })

  it('no confunde la palabra clave con otra que solo empieza igual', () => {
    // "sal" no debe capturar "salchicha" ni "pan" capturar "panela".
    expect(sugerirSeccion('Salchichas')).toBe('carnes')
    expect(sugerirSeccion('Panela')).toBe('despensa')
    expect(sugerirSeccion('Resma de papel')).toBe('otros')
  })

  it('prefiere la frase completa sobre la palabra suelta', () => {
    // "jabón" sola es aseo del hogar; "jabón de baño" es cuidado personal.
    expect(sugerirSeccion('Jabón')).toBe('aseo_hogar')
    expect(sugerirSeccion('Jabón de baño')).toBe('cuidado_personal')
    // "agua" sola es bebidas; "agua oxigenada" es aseo del hogar.
    expect(sugerirSeccion('Agua')).toBe('bebidas')
    expect(sugerirSeccion('Agua oxigenada')).toBe('aseo_hogar')
    // "crema de leche" es lácteos aunque "crema dental" sea cuidado personal.
    expect(sugerirSeccion('Crema de leche')).toBe('lacteos')
    expect(sugerirSeccion('Crema dental')).toBe('cuidado_personal')
  })

  it('reconoce el ñame, el maní y la frase papas fritas', () => {
    expect(sugerirSeccion('Ñame')).toBe('frutas_verduras')
    expect(sugerirSeccion('Maní')).toBe('despensa')
    // La frase gana a "papa", que sola es frutas y verduras.
    expect(sugerirSeccion('Papas')).toBe('frutas_verduras')
    expect(sugerirSeccion('Papas fritas')).toBe('despensa')
    expect(sugerirSeccion('papas fritas de paquete')).toBe('despensa')
  })

  it('cae en otros cuando no reconoce ninguna palabra', () => {
    expect(sugerirSeccion('')).toBe('otros')
    expect(sugerirSeccion('   ')).toBe('otros')
    expect(sugerirSeccion('Regalo de cumpleaños')).toBe('otros')
    expect(sugerirSeccion('123')).toBe('otros')
  })
})
