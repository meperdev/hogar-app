/**
 * Brand library: one row per brand. To add a brand, add its row here and its
 * 96x96 PNG in `public/logos/<logo>.png`. `clave` is stored in the database
 * when a person chooses the logo, so a published `clave` never changes.
 */
export type ClaseMarca = 'comercio' | 'medio'

type MarcaBase = {
  clave: string
  nombre: string
  /** File name in `public/logos`, or `null` when the brand has no image. */
  logo: string | null
  /** Other names, matched as whole words. Lowercase and without accents. */
  palabras: readonly string[]
  /** Pieces of text matched anywhere in the name, like "CarullaFresh". */
  contiene?: readonly string[]
}

export type ColoresComercio = { fondo: string; texto: string; acento: string; sombra: string }

export type MarcaComercio = MarcaBase & {
  /** Names that only count when they are the whole name, like "Ara". */
  exactos?: readonly string[]
  categoriaSugerida?: string
  colores: ColoresComercio
}

export type ColoresMedio = ColoresComercio & {
  gradiente: string
  bordeActivo: string
  brillo: string
}

export type MarcaMedio = MarcaBase & {
  colores: ColoresMedio
}

/** Stored when a person explicitly asks for no brand logo. */
export const SIN_LOGO = 'sin-logo'

/** Order matters: the first brand that matches a name wins. */
export const MARCAS_MEDIO: readonly MarcaMedio[] = [
  {
    clave: 'nequi',
    nombre: 'Nequi',
    logo: 'nequi',
    contiene: ['nequi'],
    palabras: [],
    colores: {
      fondo: '#200020',
      gradiente: 'linear-gradient(135deg, #320036 0%, #170019 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#DA0081',
      acento: '#DA0081',
      brillo: 'rgba(218, 0, 129, 0.36)',
      sombra: '0 10px 22px -6px rgba(218, 0, 129, 0.42), 0 0 0 2px #DA0081',
    },
  },
  {
    clave: 'bancolombia',
    nombre: 'Bancolombia',
    logo: 'bancolombia',
    contiene: ['bancolombia'],
    palabras: [],
    colores: {
      fondo: '#2C2A29',
      gradiente: 'linear-gradient(135deg, #383534 0%, #191817 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FDDA24',
      acento: '#FDDA24',
      brillo: 'rgba(253, 218, 36, 0.28)',
      sombra: '0 10px 22px -6px rgba(20, 19, 18, 0.46), 0 0 0 2px #FDDA24',
    },
  },
  {
    clave: 'bre-b',
    nombre: 'Bre-B',
    logo: null,
    contiene: ['bre-b', 'breb', 'bre b', 'llave'],
    palabras: [],
    colores: {
      fondo: '#004B3B',
      gradiente: 'linear-gradient(135deg, #006651 0%, #003328 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#7EF29D',
      acento: '#7EF29D',
      brillo: 'rgba(126, 242, 157, 0.30)',
      sombra: '0 10px 22px -6px rgba(0, 75, 59, 0.45), 0 0 0 2px #7EF29D',
    },
  },
  {
    clave: 'daviplata',
    nombre: 'Daviplata',
    logo: 'daviplata',
    contiene: ['daviplata'],
    palabras: [],
    colores: {
      fondo: '#B91C1C',
      gradiente: 'linear-gradient(135deg, #DC2626 0%, #8C1111 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FCA5A5',
      acento: '#FCA5A5',
      brillo: 'rgba(252, 165, 165, 0.28)',
      sombra: '0 10px 22px -6px rgba(185, 28, 28, 0.45), 0 0 0 2px #FCA5A5',
    },
  },
  {
    clave: 'davivienda',
    nombre: 'Davivienda',
    logo: 'davivienda',
    contiene: ['davivienda'],
    palabras: [],
    colores: {
      fondo: '#B91C1C',
      gradiente: 'linear-gradient(135deg, #DC2626 0%, #8C1111 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FCA5A5',
      acento: '#FCA5A5',
      brillo: 'rgba(252, 165, 165, 0.28)',
      sombra: '0 10px 22px -6px rgba(185, 28, 28, 0.45), 0 0 0 2px #FCA5A5',
    },
  },
  {
    clave: 'nu',
    nombre: 'Nu',
    logo: 'nu',
    contiene: ['nubank'],
    palabras: ['nu'],
    colores: {
      fondo: '#820AD1',
      gradiente: 'linear-gradient(135deg, #981EEB 0%, #580594 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#E9D5FF',
      acento: '#E9D5FF',
      brillo: 'rgba(233, 213, 255, 0.30)',
      sombra: '0 10px 22px -6px rgba(130, 10, 209, 0.48), 0 0 0 2px #E9D5FF',
    },
  },
  {
    clave: 'rappi',
    nombre: 'RappiPay',
    logo: 'rappi',
    contiene: ['rappi'],
    palabras: [],
    colores: {
      fondo: '#FF441F',
      gradiente: 'linear-gradient(135deg, #FF5B37 0%, #CC2604 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FED7AA',
      acento: '#FED7AA',
      brillo: 'rgba(254, 215, 170, 0.28)',
      sombra: '0 10px 22px -6px rgba(255, 68, 31, 0.45), 0 0 0 2px #FED7AA',
    },
  },
  {
    clave: 'bbva',
    nombre: 'BBVA',
    logo: 'bbva',
    contiene: ['bbva'],
    palabras: [],
    colores: {
      fondo: '#004481',
      gradiente: 'linear-gradient(135deg, #005AA8 0%, #002C57 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#7DD3FC',
      acento: '#7DD3FC',
      brillo: 'rgba(125, 211, 252, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 68, 129, 0.45), 0 0 0 2px #7DD3FC',
    },
  },
  {
    clave: 'banco-bogota',
    nombre: 'Banco de Bogotá',
    logo: 'banco-bogota',
    contiene: ['bogota'],
    palabras: [],
    colores: {
      fondo: '#0033A0',
      gradiente: 'linear-gradient(135deg, #0A46C2 0%, #00206B 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FACC15',
      acento: '#FACC15',
      brillo: 'rgba(250, 204, 21, 0.26)',
      sombra: '0 10px 22px -6px rgba(0, 51, 160, 0.45), 0 0 0 2px #FACC15',
    },
  },
  {
    clave: 'scotiabank-colpatria',
    nombre: 'Scotiabank Colpatria',
    logo: 'scotiabank-colpatria',
    contiene: ['colpatria', 'scotiabank'],
    palabras: [],
    colores: {
      fondo: '#EC111A',
      gradiente: 'linear-gradient(135deg, #F02830 0%, #9E0910 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FECACA',
      acento: '#FECACA',
      brillo: 'rgba(236, 17, 26, 0.30)',
      sombra: '0 10px 22px -6px rgba(236, 17, 26, 0.45), 0 0 0 2px #FECACA',
    },
  },
  {
    clave: 'banco-occidente',
    nombre: 'Banco de Occidente',
    logo: 'banco-occidente',
    contiene: ['occidente'],
    palabras: [],
    colores: {
      fondo: '#004A98',
      gradiente: 'linear-gradient(135deg, #0A61BD 0%, #002E61 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#7DD3FC',
      acento: '#7DD3FC',
      brillo: 'rgba(125, 211, 252, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 74, 152, 0.45), 0 0 0 2px #7DD3FC',
    },
  },
  {
    clave: 'av-villas',
    nombre: 'AV Villas',
    logo: 'av-villas',
    contiene: ['av villas', 'avvillas'],
    palabras: [],
    colores: {
      fondo: '#003B73',
      gradiente: 'linear-gradient(135deg, #00519E 0%, #002247 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FCA5A5',
      acento: '#FCA5A5',
      brillo: 'rgba(252, 165, 165, 0.26)',
      sombra: '0 10px 22px -6px rgba(0, 59, 115, 0.45), 0 0 0 2px #FCA5A5',
    },
  },
  {
    clave: 'banco-caja-social',
    nombre: 'Banco Caja Social',
    logo: 'banco-caja-social',
    contiene: ['caja social'],
    palabras: [],
    colores: {
      fondo: '#0062B8',
      gradiente: 'linear-gradient(135deg, #0C79D9 0%, #00417D 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BAE6FD',
      acento: '#BAE6FD',
      brillo: 'rgba(186, 230, 253, 0.26)',
      sombra: '0 10px 22px -6px rgba(0, 98, 184, 0.45), 0 0 0 2px #BAE6FD',
    },
  },
  {
    clave: 'falabella',
    nombre: 'Banco Falabella',
    logo: 'falabella',
    contiene: ['falabella'],
    palabras: [],
    colores: {
      fondo: '#2F7D18',
      gradiente: 'linear-gradient(135deg, #3D9C21 0%, #1F570E 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BEF264',
      acento: '#BEF264',
      brillo: 'rgba(190, 242, 100, 0.28)',
      sombra: '0 10px 22px -6px rgba(47, 125, 24, 0.45), 0 0 0 2px #BEF264',
    },
  },
  {
    clave: 'itau',
    nombre: 'Itaú',
    logo: 'itau',
    contiene: ['itau'],
    palabras: [],
    colores: {
      fondo: '#EC7000',
      gradiente: 'linear-gradient(135deg, #FF8314 0%, #B85200 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FEF08A',
      acento: '#FEF08A',
      brillo: 'rgba(254, 240, 138, 0.30)',
      sombra: '0 10px 22px -6px rgba(236, 112, 0, 0.46), 0 0 0 2px #FEF08A',
    },
  },
  {
    clave: 'lulo',
    nombre: 'Lulo Bank',
    logo: 'lulo',
    contiene: ['lulo'],
    palabras: [],
    colores: {
      fondo: '#0F172A',
      gradiente: 'linear-gradient(135deg, #1E293B 0%, #090D16 100%)',
      texto: '#D9F99D',
      bordeActivo: '#A3E635',
      acento: '#A3E635',
      brillo: 'rgba(163, 230, 53, 0.28)',
      sombra: '0 10px 22px -6px rgba(15, 23, 42, 0.48), 0 0 0 2px #A3E635',
    },
  },
  {
    clave: 'movii',
    nombre: 'Movii',
    logo: 'movii',
    contiene: ['movii'],
    palabras: [],
    colores: {
      fondo: '#7A0F46',
      gradiente: 'linear-gradient(135deg, #A31667 0%, #5C0A33 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F9A8D4',
      acento: '#F9A8D4',
      brillo: 'rgba(249, 168, 212, 0.28)',
      sombra: '0 10px 22px -6px rgba(122, 15, 70, 0.45), 0 0 0 2px #F9A8D4',
    },
  },
  {
    clave: 'uala',
    nombre: 'Ualá',
    logo: 'uala',
    contiene: ['uala'],
    palabras: [],
    colores: {
      fondo: '#0B2A6B',
      gradiente: 'linear-gradient(135deg, #123C93 0%, #071B45 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F9A8D4',
      acento: '#F9A8D4',
      brillo: 'rgba(249, 168, 212, 0.26)',
      sombra: '0 10px 22px -6px rgba(11, 42, 107, 0.45), 0 0 0 2px #F9A8D4',
    },
  },
  {
    clave: 'addi',
    nombre: 'Addi',
    logo: 'addi',
    contiene: [],
    palabras: ['addi'],
    colores: {
      fondo: '#3454D1',
      gradiente: 'linear-gradient(135deg, #4A6BEA 0%, #2440A8 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#C7D2FE',
      acento: '#C7D2FE',
      brillo: 'rgba(199, 210, 254, 0.28)',
      sombra: '0 10px 22px -6px rgba(52, 84, 209, 0.45), 0 0 0 2px #C7D2FE',
    },
  },
  {
    clave: 'powwi',
    nombre: 'Powwi',
    logo: 'powwi',
    contiene: ['powwi'],
    palabras: [],
    colores: {
      fondo: '#243B0C',
      gradiente: 'linear-gradient(135deg, #33520F 0%, #162505 100%)',
      texto: '#D9F99D',
      bordeActivo: '#BEF264',
      acento: '#BEF264',
      brillo: 'rgba(190, 242, 100, 0.26)',
      sombra: '0 10px 22px -6px rgba(36, 59, 12, 0.45), 0 0 0 2px #BEF264',
    },
  },
  {
    clave: 'mercado-pago',
    nombre: 'Mercado Pago',
    logo: 'mercado-pago',
    contiene: ['mercado pago', 'mercadopago'],
    palabras: [],
    colores: {
      fondo: '#009EE3',
      gradiente: 'linear-gradient(135deg, #00B1EA 0%, #0077B6 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BAE6FD',
      acento: '#BAE6FD',
      brillo: 'rgba(186, 230, 253, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 158, 227, 0.45), 0 0 0 2px #BAE6FD',
    },
  },
  {
    clave: 'paypal',
    nombre: 'PayPal',
    logo: 'paypal',
    contiene: ['paypal'],
    palabras: [],
    colores: {
      fondo: '#003087',
      gradiente: 'linear-gradient(135deg, #0040A3 0%, #001B4D 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#93C5FD',
      acento: '#93C5FD',
      brillo: 'rgba(147, 197, 253, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 48, 135, 0.45), 0 0 0 2px #93C5FD',
    },
  },
  {
    clave: 'banco-popular',
    nombre: 'Banco Popular',
    logo: 'banco-popular',
    contiene: ['banco popular'],
    palabras: [],
    colores: {
      fondo: '#115264',
      gradiente: 'linear-gradient(135deg, #176C83 0%, #0A3540 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#86EFAC',
      acento: '#86EFAC',
      brillo: 'rgba(134, 239, 172, 0.26)',
      sombra: '0 10px 22px -6px rgba(17, 82, 100, 0.45), 0 0 0 2px #86EFAC',
    },
  },
  {
    clave: 'banco-agrario',
    nombre: 'Banco Agrario',
    logo: 'banco-agrario',
    contiene: ['agrario'],
    palabras: [],
    colores: {
      fondo: '#2F6B12',
      gradiente: 'linear-gradient(135deg, #3F8A18 0%, #1F4709 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BEF264',
      acento: '#BEF264',
      brillo: 'rgba(190, 242, 100, 0.26)',
      sombra: '0 10px 22px -6px rgba(47, 107, 18, 0.45), 0 0 0 2px #BEF264',
    },
  },
  {
    clave: 'bancoomeva',
    nombre: 'Bancoomeva',
    logo: 'bancoomeva',
    contiene: ['bancoomeva', 'banco omeva'],
    palabras: [],
    colores: {
      fondo: '#2E7D5B',
      gradiente: 'linear-gradient(135deg, #3A9A70 0%, #1E523C 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BBF7D0',
      acento: '#BBF7D0',
      brillo: 'rgba(187, 247, 208, 0.26)',
      sombra: '0 10px 22px -6px rgba(46, 125, 91, 0.45), 0 0 0 2px #BBF7D0',
    },
  },
  {
    clave: 'banco-pichincha',
    nombre: 'Banco Pichincha',
    logo: 'banco-pichincha',
    contiene: ['pichincha'],
    palabras: [],
    colores: {
      fondo: '#0B2A5B',
      gradiente: 'linear-gradient(135deg, #123B7A 0%, #061834 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FDE047',
      acento: '#FDE047',
      brillo: 'rgba(253, 224, 71, 0.26)',
      sombra: '0 10px 22px -6px rgba(11, 42, 91, 0.45), 0 0 0 2px #FDE047',
    },
  },
  {
    clave: 'finandina',
    nombre: 'Banco Finandina',
    logo: 'finandina',
    contiene: ['finandina'],
    palabras: [],
    colores: {
      fondo: '#9B1230',
      gradiente: 'linear-gradient(135deg, #C21A3E 0%, #6E0B22 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FECACA',
      acento: '#FECACA',
      brillo: 'rgba(254, 202, 202, 0.26)',
      sombra: '0 10px 22px -6px rgba(155, 18, 48, 0.45), 0 0 0 2px #FECACA',
    },
  },
  {
    clave: 'visa',
    nombre: 'Visa',
    logo: null,
    contiene: ['visa'],
    palabras: [],
    colores: {
      fondo: '#1A1F71',
      gradiente: 'linear-gradient(135deg, #252B94 0%, #111552 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F7B600',
      acento: '#F7B600',
      brillo: 'rgba(247, 182, 0, 0.28)',
      sombra: '0 10px 22px -6px rgba(26, 31, 113, 0.45), 0 0 0 2px #F7B600',
    },
  },
  {
    clave: 'mastercard',
    nombre: 'Mastercard',
    logo: null,
    contiene: ['mastercard', 'master'],
    palabras: [],
    colores: {
      fondo: '#1F242D',
      gradiente: 'linear-gradient(135deg, #2B323F 0%, #13171D 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F79E1B',
      acento: '#F79E1B',
      brillo: 'rgba(247, 158, 27, 0.28)',
      sombra: '0 10px 22px -6px rgba(19, 23, 29, 0.48), 0 0 0 2px #F79E1B',
    },
  },
  {
    clave: 'fondo-comun',
    nombre: 'Fondo común',
    logo: null,
    contiene: ['fondo', 'comun', 'hogar'],
    palabras: [],
    colores: {
      fondo: '#0F5C48',
      gradiente: 'linear-gradient(135deg, #16765C 0%, #093E30 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#9BE8D0',
      acento: '#9BE8D0',
      brillo: 'rgba(155, 232, 208, 0.28)',
      sombra: '0 10px 22px -6px rgba(15, 92, 72, 0.46), 0 0 0 2px #9BE8D0',
    },
  },
  {
    clave: 'efectivo',
    nombre: 'Efectivo',
    logo: null,
    contiene: ['efectivo', 'cash', 'billete'],
    palabras: [],
    colores: {
      fondo: '#14532D',
      gradiente: 'linear-gradient(135deg, #1B6D3C 0%, #0E3B20 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#86EFAC',
      acento: '#86EFAC',
      brillo: 'rgba(134, 239, 172, 0.28)',
      sombra: '0 10px 22px -6px rgba(20, 83, 45, 0.46), 0 0 0 2px #86EFAC',
    },
  },
]

/** Order matters: the first brand that matches a name wins. */
export const MARCAS_COMERCIO: readonly MarcaComercio[] = [
  {
    clave: 'd1',
    nombre: 'D1',
    logo: 'd1',
    exactos: ['d1'],
    palabras: ['tiendas d1', 'tienda d1'],
    categoriaSugerida: 'mercado',
    colores: { fondo: '#D61F26', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(214, 31, 38, 0.45)' },
  },
  {
    clave: 'exito',
    nombre: 'Éxito',
    logo: 'exito',
    palabras: ['exito', 'almacenesexito'],
    categoriaSugerida: 'mercado',
    colores: { fondo: '#FFE600', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(234, 179, 8, 0.45)' },
  },
  {
    clave: 'ara',
    nombre: 'Ara',
    logo: 'ara',
    exactos: ['ara'],
    palabras: ['tiendas ara', 'tienda ara'],
    categoriaSugerida: 'mercado',
    colores: { fondo: '#EA580C', texto: '#FFFFFF', acento: '#FED7AA', sombra: '0 6px 16px -4px rgba(234, 88, 12, 0.45)' },
  },
  {
    clave: 'carulla',
    nombre: 'Carulla',
    logo: 'carulla',
    contiene: ['carulla'],
    palabras: [],
    categoriaSugerida: 'mercado',
    colores: { fondo: '#007A33', texto: '#FFFFFF', acento: '#BBF7D0', sombra: '0 6px 16px -4px rgba(0, 122, 51, 0.45)' },
  },
  {
    clave: 'rappi',
    nombre: 'Rappi',
    logo: 'rappi',
    contiene: ['rappi'],
    palabras: [],
    categoriaSugerida: 'mercado',
    colores: { fondo: '#FF441F', texto: '#FFFFFF', acento: '#FED7AA', sombra: '0 6px 16px -4px rgba(255, 68, 31, 0.45)' },
  },
  {
    clave: 'uber',
    nombre: 'Uber',
    logo: 'uber',
    palabras: ['uber', 'ubereats'],
    categoriaSugerida: 'transporte',
    colores: { fondo: '#111827', texto: '#FFFFFF', acento: '#9CA3AF', sombra: '0 6px 16px -4px rgba(17, 24, 39, 0.42)' },
  },
  {
    clave: 'farmatodo',
    nombre: 'Farmatodo',
    logo: 'farmatodo',
    contiene: ['farmatodo'],
    palabras: [],
    categoriaSugerida: 'salud',
    colores: { fondo: '#0057B8', texto: '#FFFFFF', acento: '#BFDBFE', sombra: '0 6px 16px -4px rgba(0, 87, 184, 0.45)' },
  },
  {
    clave: 'laika',
    nombre: 'Laika',
    logo: 'laika',
    contiene: ['laika'],
    palabras: [],
    categoriaSugerida: 'mascotas',
    colores: { fondo: '#6D28D9', texto: '#FFFFFF', acento: '#DDD6FE', sombra: '0 6px 16px -4px rgba(109, 40, 217, 0.45)' },
  },
  {
    clave: 'juan-valdez',
    nombre: 'Juan Valdez',
    logo: 'juan-valdez',
    contiene: ['juan valdez'],
    palabras: [],
    categoriaSugerida: 'entretenimiento',
    colores: { fondo: '#4E2A1E', texto: '#FFF7ED', acento: '#FDBA74', sombra: '0 6px 16px -4px rgba(78, 42, 30, 0.45)' },
  },
  {
    clave: 'cruz-verde',
    nombre: 'Cruz Verde',
    logo: 'cruz-verde',
    contiene: ['cruz verde'],
    palabras: [],
    colores: { fondo: '#00843D', texto: '#FFFFFF', acento: '#BBF7D0', sombra: '0 6px 16px -4px rgba(0, 132, 61, 0.45)' },
  },
  {
    clave: 'tostao',
    nombre: 'Tostao',
    logo: 'tostao',
    contiene: ['tostao'],
    palabras: [],
    colores: { fondo: '#F59E0B', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(245, 158, 11, 0.45)' },
  },
  {
    clave: 'jumbo',
    nombre: 'Jumbo',
    logo: 'jumbo',
    contiene: ['jumbo'],
    palabras: [],
    colores: { fondo: '#15803D', texto: '#FFFFFF', acento: '#BBF7D0', sombra: '0 6px 16px -4px rgba(21, 128, 61, 0.45)' },
  },
  {
    clave: 'makro',
    nombre: 'Makro',
    logo: 'makro',
    contiene: ['makro'],
    palabras: [],
    colores: { fondo: '#C8102E', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(200, 16, 46, 0.45)' },
  },
  {
    clave: 'olimpica',
    nombre: 'Olímpica',
    logo: 'olimpica',
    contiene: ['olimpica'],
    palabras: [],
    colores: { fondo: '#C81E1E', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(200, 30, 30, 0.45)' },
  },
  {
    clave: 'homecenter',
    nombre: 'Homecenter',
    logo: 'homecenter',
    contiene: ['homecenter'],
    palabras: [],
    colores: { fondo: '#C81E1E', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(200, 30, 30, 0.45)' },
  },
  {
    clave: 'dollarcity',
    nombre: 'Dollarcity',
    logo: null,
    contiene: ['dollarcity', 'dollar city'],
    palabras: [],
    colores: { fondo: '#0B5C30', texto: '#FFFFFF', acento: '#BEF264', sombra: '0 6px 16px -4px rgba(11, 92, 48, 0.45)' },
  },
  {
    clave: 'alkosto',
    nombre: 'Alkosto',
    logo: 'alkosto',
    contiene: ['alkosto'],
    palabras: [],
    colores: { fondo: '#003B8E', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(0, 59, 142, 0.45)' },
  },
  {
    clave: 'ktronix',
    nombre: 'Ktronix',
    logo: 'ktronix',
    contiene: ['ktronix'],
    palabras: [],
    colores: { fondo: '#013780', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(1, 55, 128, 0.45)' },
  },
  {
    clave: 'pricesmart',
    nombre: 'PriceSmart',
    logo: null,
    contiene: ['pricesmart', 'price smart'],
    palabras: [],
    colores: { fondo: '#00539B', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(0, 83, 155, 0.45)' },
  },
  {
    clave: 'colsubsidio',
    nombre: 'Colsubsidio',
    logo: 'colsubsidio',
    contiene: ['colsubsidio'],
    palabras: [],
    colores: { fondo: '#0B2A97', texto: '#FFFFFF', acento: '#FDE047', sombra: '0 6px 16px -4px rgba(11, 42, 151, 0.45)' },
  },
  {
    clave: 'frisby',
    nombre: 'Frisby',
    logo: 'frisby',
    contiene: ['frisby'],
    palabras: [],
    colores: { fondo: '#D81F26', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(216, 31, 38, 0.45)' },
  },
  {
    clave: 'mercado-libre',
    nombre: 'Mercado Libre',
    logo: 'mercado-libre',
    contiene: ['mercado libre', 'mercadolibre'],
    palabras: [],
    colores: { fondo: '#FFE600', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(234, 179, 8, 0.45)' },
  },
  {
    clave: 'amazon',
    nombre: 'Amazon',
    logo: 'amazon',
    palabras: ['amazon'],
    colores: { fondo: '#232F3E', texto: '#FFFFFF', acento: '#FF9900', sombra: '0 6px 16px -4px rgba(35, 47, 62, 0.45)' },
  },
  {
    clave: 'temu',
    nombre: 'Temu',
    logo: 'temu',
    palabras: ['temu'],
    colores: { fondo: '#FB7701', texto: '#FFFFFF', acento: '#FED7AA', sombra: '0 6px 16px -4px rgba(251, 119, 1, 0.45)' },
  },
  {
    clave: 'mcdonalds',
    nombre: 'McDonald’s',
    logo: 'mcdonalds',
    contiene: ['mcdonald'],
    palabras: ['mc donalds'],
    colores: { fondo: '#DA291C', texto: '#FFFFFF', acento: '#FDE047', sombra: '0 6px 16px -4px rgba(218, 41, 28, 0.45)' },
  },
  {
    clave: 'el-corral',
    nombre: 'El Corral',
    logo: 'el-corral',
    contiene: ['el corral'],
    palabras: [],
    colores: { fondo: '#E8503A', texto: '#FFFFFF', acento: '#FFEDD5', sombra: '0 6px 16px -4px rgba(232, 80, 58, 0.45)' },
  },
  {
    clave: 'cabify',
    nombre: 'Cabify',
    logo: 'cabify',
    contiene: ['cabify'],
    palabras: [],
    colores: { fondo: '#5B2E91', texto: '#FFFFFF', acento: '#DDD6FE', sombra: '0 6px 16px -4px rgba(91, 46, 145, 0.45)' },
  },
  {
    clave: 'indrive',
    nombre: 'inDrive',
    logo: 'indrive',
    contiene: ['indrive', 'in drive'],
    palabras: [],
    colores: { fondo: '#111827', texto: '#FFFFFF', acento: '#A3E22E', sombra: '0 6px 16px -4px rgba(17, 24, 39, 0.45)' },
  },
  {
    clave: 'didi',
    nombre: 'DiDi',
    logo: 'didi',
    palabras: ['didi'],
    colores: { fondo: '#FF6435', texto: '#FFFFFF', acento: '#FFEDD5', sombra: '0 6px 16px -4px rgba(255, 100, 53, 0.45)' },
  },
  {
    clave: 'netflix',
    nombre: 'Netflix',
    logo: 'netflix',
    contiene: ['netflix'],
    palabras: [],
    colores: { fondo: '#E50914', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(229, 9, 20, 0.45)' },
  },
  {
    clave: 'spotify',
    nombre: 'Spotify',
    logo: 'spotify',
    contiene: ['spotify'],
    palabras: [],
    colores: { fondo: '#1DB954', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(29, 185, 84, 0.45)' },
  },
  {
    clave: 'claro',
    nombre: 'Claro',
    logo: 'claro',
    palabras: ['claro'],
    colores: { fondo: '#DA291C', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(218, 41, 28, 0.45)' },
  },
  {
    clave: 'movistar',
    nombre: 'Movistar',
    logo: 'movistar',
    contiene: ['movistar'],
    palabras: [],
    colores: { fondo: '#019DF4', texto: '#FFFFFF', acento: '#BAE6FD', sombra: '0 6px 16px -4px rgba(1, 157, 244, 0.45)' },
  },
  {
    clave: 'tigo',
    nombre: 'Tigo',
    logo: 'tigo',
    palabras: ['tigo'],
    colores: { fondo: '#123A6B', texto: '#FFFFFF', acento: '#F472B6', sombra: '0 6px 16px -4px rgba(18, 58, 107, 0.45)' },
  },
  {
    clave: 'terpel',
    nombre: 'Terpel',
    logo: 'terpel',
    contiene: ['terpel'],
    palabras: [],
    colores: { fondo: '#C8102E', texto: '#FFFFFF', acento: '#FDE68A', sombra: '0 6px 16px -4px rgba(200, 16, 46, 0.45)' },
  },
  {
    clave: 'primax',
    nombre: 'Primax',
    logo: 'primax',
    contiene: ['primax'],
    palabras: [],
    colores: { fondo: '#0B2A97', texto: '#FFFFFF', acento: '#FB923C', sombra: '0 6px 16px -4px rgba(11, 42, 151, 0.45)' },
  },
]

export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

/** Words padded with spaces, so a search for " uber " never matches "hubert". */
function enPalabras(texto: string): string {
  const limpio = normalizar(texto)
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  return ` ${limpio} `
}

function tienePalabras(palabras: string, buscadas: readonly string[]): boolean {
  return buscadas.some((buscada) => palabras.includes(` ${buscada} `))
}

function adivinarComercio(nombre: string): MarcaComercio | undefined {
  const texto = normalizar(nombre)
  const palabras = enPalabras(nombre)
  return MARCAS_COMERCIO.find(
    (marca) => marca.exactos?.includes(texto) ||
      marca.contiene?.some((parte) => texto.includes(parte)) ||
      tienePalabras(palabras, marca.palabras),
  )
}

function adivinarMedio(nombre: string): MarcaMedio | undefined {
  const texto = normalizar(nombre)
  const palabras = enPalabras(nombre)
  return MARCAS_MEDIO.find(
    (marca) =>
      marca.contiene?.some((parte) => texto.includes(parte)) ||
      tienePalabras(palabras, marca.palabras),
  )
}

const COMERCIO_POR_CLAVE = new Map(MARCAS_COMERCIO.map((marca) => [marca.clave, marca]))
const MEDIO_POR_CLAVE = new Map(MARCAS_MEDIO.map((marca) => [marca.clave, marca]))

type MarcaDe<C extends ClaseMarca> = C extends 'comercio' ? MarcaComercio : MarcaMedio

export function adivinarMarca<C extends ClaseMarca>(
  clase: C,
  nombre: string,
): MarcaDe<C> | undefined {
  const marca = clase === 'comercio' ? adivinarComercio(nombre) : adivinarMedio(nombre)
  return marca as MarcaDe<C> | undefined
}

/**
 * The brand to show. A stored choice wins; without one, or with a brand this
 * version does not know yet, the name decides.
 */
export function marcaDe<C extends ClaseMarca>(
  clase: C,
  nombre: string,
  elegida: string | null | undefined,
): MarcaDe<C> | undefined {
  if (elegida === SIN_LOGO) return undefined
  const mapa = clase === 'comercio' ? COMERCIO_POR_CLAVE : MEDIO_POR_CLAVE
  const marca = elegida ? mapa.get(elegida) : undefined
  return (marca as MarcaDe<C> | undefined) ?? adivinarMarca(clase, nombre)
}

function alias(marca: MarcaComercio | MarcaMedio): readonly string[] {
  const exactos = 'exactos' in marca ? (marca.exactos ?? []) : []
  return [...marca.palabras, ...(marca.contiene ?? []), ...exactos]
}

/** 0 = name starts with it, 1 = a word or alias starts with it, 2 = inside. */
function cercania(marca: MarcaComercio | MarcaMedio, buscado: string): number | null {
  const nombre = enPalabras(marca.nombre)
  const otros = alias(marca).map(enPalabras)
  if (nombre.startsWith(` ${buscado}`)) return 0
  if (nombre.includes(` ${buscado}`) || otros.some((otro) => otro.includes(` ${buscado}`))) return 1
  return nombre.includes(buscado) || otros.some((otro) => otro.includes(buscado)) ? 2 : null
}

/** Brands that match the text, best match first. Empty text returns them all. */
export function buscarMarcas<C extends ClaseMarca>(clase: C, texto: string): MarcaDe<C>[] {
  const lista: readonly (MarcaComercio | MarcaMedio)[] =
    clase === 'comercio' ? MARCAS_COMERCIO : MARCAS_MEDIO
  const buscado = enPalabras(texto).trim()
  return lista
    .map((marca) => ({ marca, puesto: buscado ? cercania(marca, buscado) : 0 }))
    .filter((fila) => fila.puesto !== null)
    .sort((a, b) => a.puesto! - b.puesto! || a.marca.nombre.localeCompare(b.marca.nombre, 'es'))
    .map((fila) => fila.marca as MarcaDe<C>)
}
