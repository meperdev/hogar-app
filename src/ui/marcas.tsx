import { useState, type ReactNode } from 'react'

export type TipoMedioVisual = 'efectivo' | 'cuenta' | 'tarjeta' | 'prestamo' | 'medio'

export type IdentidadVisual = {
  fondo: string
  gradiente: string
  texto: string
  bordeActivo: string
  acento: string
  brillo: string
  sombra: string
  Logo: (props: { className?: string }) => ReactNode
}

export type ComercioRapido = {
  id: string
  nombre: string
  fondo: string
  texto: string
  acento: string
  sombra: string
  categoriaSugerida: string
  Logo: (props: { className?: string }) => ReactNode
}

export type AtajoMedioSugerido = {
  nombre: string
  tipo: 'efectivo' | 'cuenta'
}

export const ATAJOS_MEDIOS_SUGERIDOS: readonly AtajoMedioSugerido[] = [
  { nombre: 'Nequi', tipo: 'cuenta' },
  { nombre: 'Bancolombia', tipo: 'cuenta' },
  { nombre: 'Bre-B', tipo: 'cuenta' },
  { nombre: 'Daviplata', tipo: 'cuenta' },
  { nombre: 'Nu', tipo: 'cuenta' },
  { nombre: 'Efectivo', tipo: 'efectivo' },
]

export const ATAJOS_ENTIDADES_FINANCIERAS: readonly string[] = [
  'Bancolombia',
  'Davivienda',
  'Banco de Bogotá',
  'BBVA',
  'Nu',
  'Scotiabank Colpatria',
  'Banco de Occidente',
  'AV Villas',
  'Banco Caja Social',
  'Falabella',
  'Itaú',
  'Lulo Bank',
  'RappiPay',
  'Nequi',
  'Banco Popular',
  'Banco Agrario',
  'Bancoomeva',
  'Banco Pichincha',
  'Banco Finandina',
]

export type IdentidadComercio = {
  fondo: string
  texto: string
  acento: string
  sombra: string
  /**
   * Brand logo. Unknown merchants have none on purpose: `AvatarMarca` falls
   * back to their initial, so every local shop reads as itself instead of
   * sharing one generic bag.
   */
  Logo?: ((props: { className?: string }) => ReactNode) | undefined
}

export const ATAJOS_COMERCIOS_SUGERIDOS: readonly {
  nombre: string
  categoriaSugerida: string
}[] = [
  { nombre: 'D1', categoriaSugerida: 'mercado' },
  { nombre: 'Éxito', categoriaSugerida: 'mercado' },
  { nombre: 'Ara', categoriaSugerida: 'mercado' },
  { nombre: 'Carulla', categoriaSugerida: 'mercado' },
  { nombre: 'Jumbo', categoriaSugerida: 'mercado' },
  { nombre: 'Dollarcity', categoriaSugerida: 'hogar' },
  { nombre: 'Rappi', categoriaSugerida: 'mercado' },
  { nombre: 'Uber', categoriaSugerida: 'transporte' },
  { nombre: 'Farmatodo', categoriaSugerida: 'salud' },
  { nombre: 'Laika', categoriaSugerida: 'mascotas' },
  { nombre: 'Juan Valdez', categoriaSugerida: 'entretenimiento' },
]

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function crearLogoMarca(
  slug: string,
  Fallback: (props: { className?: string }) => ReactNode,
) {
  return function LogoMarca({ className = 'size-6' }: { className?: string }) {
    const [fallo, setFallo] = useState(false)
    if (fallo) return <Fallback className={className} />
    return (
      <img
        src={`/logos/${slug}.png`}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        onError={() => setFallo(true)}
        className={`${className} rounded-[24%] bg-white object-cover shadow-[0_1px_2px_rgba(0,0,0,0.18)]`}
      />
    )
  }
}

function LogoNequi({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="6" height="6" rx="1.5" fill="#DA0081" />
      <path d="M8 19V5l8 14V5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LogoBancolombia({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M3 8.5c5.5-3 12.5-3 18 0" stroke="#FDDA24" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M3 13c5.5-2.6 12.5-2.6 18 0" stroke="#0072CE" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M3 17.2c5.5-2.2 12.5-2.2 18 0" stroke="#EF3340" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function LogoBreB({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M13 3L5 14h6l-1 7 9-11h-6l0-7z" fill="#7EF29D" stroke="#7EF29D" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  )
}

function LogoDaviplata({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M3 11.5L12 4l9 7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 10.5V19h12v-8.5" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="12" cy="14.5" r="2" fill="#FCA5A5" />
    </svg>
  )
}

function LogoNu({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M4 17V9a3 3 0 0 1 6 0v8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14 7v8a3 3 0 0 0 6 0V7" stroke="#E9D5FF" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

function LogoRappi({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M3 13c2.5-4 5.5-4 9-1 3.5-3 6.5-3 9 1-2.5 3.5-5.5 4-9 1.5C8.5 17 5.5 16.5 3 13z" fill="currentColor" />
    </svg>
  )
}

function LogoBbva({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M4 7l5 10 5-10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 17l5-10 4 8" stroke="#7DD3FC" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LogoBogota({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M12 3l7 3v5c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V6l7-3z" stroke="#FACC15" strokeWidth="2.2" fill="none" />
      <circle cx="12" cy="11.5" r="2.5" fill="currentColor" />
    </svg>
  )
}

function LogoFondoComun({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M3 10.5L12 3l9 7.5" stroke="#9BE8D0" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 10v9h12v-9" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M10 19v-5h4v5" stroke="#9BE8D0" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

function LogoEfectivo({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="3" y="6" width="18" height="12" rx="2.5" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="2.8" fill="#86EFAC" />
      <path d="M6.5 9.5v5M17.5 9.5v5" stroke="#86EFAC" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function LogoVisa({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="2" />
      <path d="M7 10l3.2 5L17 9" stroke="#F7B600" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LogoMastercard({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <circle cx="9.5" cy="12" r="5.5" fill="#EB001B" />
      <circle cx="14.5" cy="12" r="5.5" fill="#F79E1B" fillOpacity="0.9" />
    </svg>
  )
}

function LogoPrestamo({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="8" stroke="#C7D2FE" strokeWidth="2.2" />
      <path d="M12 7.5v9M9.5 10.5c0-1.1 1.1-2 2.5-2s2.5.7 2.5 1.8c0 1.2-1.2 1.6-2.5 1.9-1.3.3-2.5.7-2.5 1.9 0 1.1 1.1 1.9 2.5 1.9s2.5-.8 2.5-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function LogoTarjetaGenerica({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="2.1" />
      <path d="M3 10h18" stroke="currentColor" strokeWidth="2.1" />
      <rect x="6" y="13.5" width="4" height="2.5" rx="0.6" fill="#CBD5E1" />
    </svg>
  )
}

function LogoCuentaGenerica({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M3 9l9-5 9 5H3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M6 12v5M10 12v5M14 12v5M18 12v5M3 19h18" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

const LogoNequiMarca = crearLogoMarca('nequi', LogoNequi)
const LogoBancolombiaMarca = crearLogoMarca('bancolombia', LogoBancolombia)
const LogoDaviviendaMarca = crearLogoMarca('davivienda', LogoDaviplata)
const LogoDaviplataMarca = crearLogoMarca('daviplata', LogoDaviplata)
const LogoNuMarca = crearLogoMarca('nu', LogoNu)
const LogoRappiMarca = crearLogoMarca('rappi', LogoRappi)
const LogoBbvaMarca = crearLogoMarca('bbva', LogoBbva)
const LogoBogotaMarca = crearLogoMarca('banco-bogota', LogoBogota)
const LogoColpatriaMarca = crearLogoMarca('scotiabank-colpatria', LogoCuentaGenerica)
const LogoOccidenteMarca = crearLogoMarca('banco-occidente', LogoCuentaGenerica)
const LogoAvVillasMarca = crearLogoMarca('av-villas', LogoCuentaGenerica)
const LogoCajaSocialMarca = crearLogoMarca('banco-caja-social', LogoCuentaGenerica)
const LogoFalabellaMarca = crearLogoMarca('falabella', LogoCuentaGenerica)
const LogoItauMarca = crearLogoMarca('itau', LogoCuentaGenerica)
const LogoLuloMarca = crearLogoMarca('lulo', LogoCuentaGenerica)
const LogoMoviiMarca = crearLogoMarca('movii', LogoCuentaGenerica)
const LogoUalaMarca = crearLogoMarca('uala', LogoCuentaGenerica)
const LogoAddiMarca = crearLogoMarca('addi', LogoCuentaGenerica)
const LogoPowwiMarca = crearLogoMarca('powwi', LogoCuentaGenerica)
const LogoMercadoPagoMarca = crearLogoMarca('mercado-pago', LogoCuentaGenerica)
const LogoPaypalMarca = crearLogoMarca('paypal', LogoCuentaGenerica)
const LogoBancoPopularMarca = crearLogoMarca('banco-popular', LogoCuentaGenerica)
const LogoBancoAgrarioMarca = crearLogoMarca('banco-agrario', LogoCuentaGenerica)
const LogoBancoomevaMarca = crearLogoMarca('bancoomeva', LogoCuentaGenerica)
const LogoBancoPichinchaMarca = crearLogoMarca('banco-pichincha', LogoCuentaGenerica)
const LogoFinandinaMarca = crearLogoMarca('finandina', LogoCuentaGenerica)

export function identidadMedio(nombre: string, tipo: TipoMedioVisual): IdentidadVisual {
  const n = normalizar(nombre)
  if (n.includes('nequi')) {
    return {
      fondo: '#200020',
      gradiente: 'linear-gradient(135deg, #320036 0%, #170019 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#DA0081',
      acento: '#DA0081',
      brillo: 'rgba(218, 0, 129, 0.36)',
      sombra: '0 10px 22px -6px rgba(218, 0, 129, 0.42), 0 0 0 2px #DA0081',
      Logo: LogoNequiMarca,
    }
  }
  if (n.includes('bancolombia')) {
    return {
      fondo: '#2C2A29',
      gradiente: 'linear-gradient(135deg, #383534 0%, #191817 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FDDA24',
      acento: '#FDDA24',
      brillo: 'rgba(253, 218, 36, 0.28)',
      sombra: '0 10px 22px -6px rgba(20, 19, 18, 0.46), 0 0 0 2px #FDDA24',
      Logo: LogoBancolombiaMarca,
    }
  }
  if (n.includes('bre-b') || n.includes('breb') || n.includes('bre b') || n.includes('llave')) {
    return {
      fondo: '#004B3B',
      gradiente: 'linear-gradient(135deg, #006651 0%, #003328 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#7EF29D',
      acento: '#7EF29D',
      brillo: 'rgba(126, 242, 157, 0.30)',
      sombra: '0 10px 22px -6px rgba(0, 75, 59, 0.45), 0 0 0 2px #7EF29D',
      Logo: LogoBreB,
    }
  }
  if (n.includes('daviplata') || n.includes('davivienda')) {
    return {
      fondo: '#B91C1C',
      gradiente: 'linear-gradient(135deg, #DC2626 0%, #8C1111 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FCA5A5',
      acento: '#FCA5A5',
      brillo: 'rgba(252, 165, 165, 0.28)',
      sombra: '0 10px 22px -6px rgba(185, 28, 28, 0.45), 0 0 0 2px #FCA5A5',
      Logo: n.includes('daviplata') ? LogoDaviplataMarca : LogoDaviviendaMarca,
    }
  }
  if (/\bnu\b/.test(n) || n.includes('nubank')) {
    return {
      fondo: '#820AD1',
      gradiente: 'linear-gradient(135deg, #981EEB 0%, #580594 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#E9D5FF',
      acento: '#E9D5FF',
      brillo: 'rgba(233, 213, 255, 0.30)',
      sombra: '0 10px 22px -6px rgba(130, 10, 209, 0.48), 0 0 0 2px #E9D5FF',
      Logo: LogoNuMarca,
    }
  }
  if (n.includes('rappi')) {
    return {
      fondo: '#FF441F',
      gradiente: 'linear-gradient(135deg, #FF5B37 0%, #CC2604 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FED7AA',
      acento: '#FED7AA',
      brillo: 'rgba(254, 215, 170, 0.28)',
      sombra: '0 10px 22px -6px rgba(255, 68, 31, 0.45), 0 0 0 2px #FED7AA',
      Logo: LogoRappiMarca,
    }
  }
  if (n.includes('bbva')) {
    return {
      fondo: '#004481',
      gradiente: 'linear-gradient(135deg, #005AA8 0%, #002C57 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#7DD3FC',
      acento: '#7DD3FC',
      brillo: 'rgba(125, 211, 252, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 68, 129, 0.45), 0 0 0 2px #7DD3FC',
      Logo: LogoBbvaMarca,
    }
  }
  if (n.includes('bogota')) {
    return {
      fondo: '#0033A0',
      gradiente: 'linear-gradient(135deg, #0A46C2 0%, #00206B 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FACC15',
      acento: '#FACC15',
      brillo: 'rgba(250, 204, 21, 0.26)',
      sombra: '0 10px 22px -6px rgba(0, 51, 160, 0.45), 0 0 0 2px #FACC15',
      Logo: LogoBogotaMarca,
    }
  }
  if (n.includes('colpatria') || n.includes('scotiabank')) {
    return {
      fondo: '#EC111A',
      gradiente: 'linear-gradient(135deg, #F02830 0%, #9E0910 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FECACA',
      acento: '#FECACA',
      brillo: 'rgba(236, 17, 26, 0.30)',
      sombra: '0 10px 22px -6px rgba(236, 17, 26, 0.45), 0 0 0 2px #FECACA',
      Logo: LogoColpatriaMarca,
    }
  }
  if (n.includes('occidente')) {
    return {
      fondo: '#004A98',
      gradiente: 'linear-gradient(135deg, #0A61BD 0%, #002E61 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#7DD3FC',
      acento: '#7DD3FC',
      brillo: 'rgba(125, 211, 252, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 74, 152, 0.45), 0 0 0 2px #7DD3FC',
      Logo: LogoOccidenteMarca,
    }
  }
  if (n.includes('av villas') || n.includes('avvillas')) {
    return {
      fondo: '#003B73',
      gradiente: 'linear-gradient(135deg, #00519E 0%, #002247 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FCA5A5',
      acento: '#FCA5A5',
      brillo: 'rgba(252, 165, 165, 0.26)',
      sombra: '0 10px 22px -6px rgba(0, 59, 115, 0.45), 0 0 0 2px #FCA5A5',
      Logo: LogoAvVillasMarca,
    }
  }
  if (n.includes('caja social')) {
    return {
      fondo: '#0062B8',
      gradiente: 'linear-gradient(135deg, #0C79D9 0%, #00417D 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BAE6FD',
      acento: '#BAE6FD',
      brillo: 'rgba(186, 230, 253, 0.26)',
      sombra: '0 10px 22px -6px rgba(0, 98, 184, 0.45), 0 0 0 2px #BAE6FD',
      Logo: LogoCajaSocialMarca,
    }
  }
  if (n.includes('falabella')) {
    return {
      fondo: '#2F7D18',
      gradiente: 'linear-gradient(135deg, #3D9C21 0%, #1F570E 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BEF264',
      acento: '#BEF264',
      brillo: 'rgba(190, 242, 100, 0.28)',
      sombra: '0 10px 22px -6px rgba(47, 125, 24, 0.45), 0 0 0 2px #BEF264',
      Logo: LogoFalabellaMarca,
    }
  }
  if (n.includes('itau')) {
    return {
      fondo: '#EC7000',
      gradiente: 'linear-gradient(135deg, #FF8314 0%, #B85200 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FEF08A',
      acento: '#FEF08A',
      brillo: 'rgba(254, 240, 138, 0.30)',
      sombra: '0 10px 22px -6px rgba(236, 112, 0, 0.46), 0 0 0 2px #FEF08A',
      Logo: LogoItauMarca,
    }
  }
  if (n.includes('lulo')) {
    return {
      fondo: '#0F172A',
      gradiente: 'linear-gradient(135deg, #1E293B 0%, #090D16 100%)',
      texto: '#D9F99D',
      bordeActivo: '#A3E635',
      acento: '#A3E635',
      brillo: 'rgba(163, 230, 53, 0.28)',
      sombra: '0 10px 22px -6px rgba(15, 23, 42, 0.48), 0 0 0 2px #A3E635',
      Logo: LogoLuloMarca,
    }
  }
  if (n.includes('movii')) {
    return {
      fondo: '#7A0F46',
      gradiente: 'linear-gradient(135deg, #A31667 0%, #5C0A33 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F9A8D4',
      acento: '#F9A8D4',
      brillo: 'rgba(249, 168, 212, 0.28)',
      sombra: '0 10px 22px -6px rgba(122, 15, 70, 0.45), 0 0 0 2px #F9A8D4',
      Logo: LogoMoviiMarca,
    }
  }
  if (n.includes('uala')) {
    return {
      fondo: '#0B2A6B',
      gradiente: 'linear-gradient(135deg, #123C93 0%, #071B45 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F9A8D4',
      acento: '#F9A8D4',
      brillo: 'rgba(249, 168, 212, 0.26)',
      sombra: '0 10px 22px -6px rgba(11, 42, 107, 0.45), 0 0 0 2px #F9A8D4',
      Logo: LogoUalaMarca,
    }
  }
  if (/\baddi\b/.test(n)) {
    return {
      fondo: '#3454D1',
      gradiente: 'linear-gradient(135deg, #4A6BEA 0%, #2440A8 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#C7D2FE',
      acento: '#C7D2FE',
      brillo: 'rgba(199, 210, 254, 0.28)',
      sombra: '0 10px 22px -6px rgba(52, 84, 209, 0.45), 0 0 0 2px #C7D2FE',
      Logo: LogoAddiMarca,
    }
  }
  if (n.includes('powwi')) {
    return {
      fondo: '#243B0C',
      gradiente: 'linear-gradient(135deg, #33520F 0%, #162505 100%)',
      texto: '#D9F99D',
      bordeActivo: '#BEF264',
      acento: '#BEF264',
      brillo: 'rgba(190, 242, 100, 0.26)',
      sombra: '0 10px 22px -6px rgba(36, 59, 12, 0.45), 0 0 0 2px #BEF264',
      Logo: LogoPowwiMarca,
    }
  }
  if (n.includes('mercado pago') || n.includes('mercadopago')) {
    return {
      fondo: '#009EE3',
      gradiente: 'linear-gradient(135deg, #00B1EA 0%, #0077B6 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BAE6FD',
      acento: '#BAE6FD',
      brillo: 'rgba(186, 230, 253, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 158, 227, 0.45), 0 0 0 2px #BAE6FD',
      Logo: LogoMercadoPagoMarca,
    }
  }
  if (n.includes('paypal')) {
    return {
      fondo: '#003087',
      gradiente: 'linear-gradient(135deg, #0040A3 0%, #001B4D 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#93C5FD',
      acento: '#93C5FD',
      brillo: 'rgba(147, 197, 253, 0.28)',
      sombra: '0 10px 22px -6px rgba(0, 48, 135, 0.45), 0 0 0 2px #93C5FD',
      Logo: LogoPaypalMarca,
    }
  }
  if (n.includes('banco popular')) {
    return {
      fondo: '#115264',
      gradiente: 'linear-gradient(135deg, #176C83 0%, #0A3540 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#86EFAC',
      acento: '#86EFAC',
      brillo: 'rgba(134, 239, 172, 0.26)',
      sombra: '0 10px 22px -6px rgba(17, 82, 100, 0.45), 0 0 0 2px #86EFAC',
      Logo: LogoBancoPopularMarca,
    }
  }
  if (n.includes('agrario')) {
    return {
      fondo: '#2F6B12',
      gradiente: 'linear-gradient(135deg, #3F8A18 0%, #1F4709 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BEF264',
      acento: '#BEF264',
      brillo: 'rgba(190, 242, 100, 0.26)',
      sombra: '0 10px 22px -6px rgba(47, 107, 18, 0.45), 0 0 0 2px #BEF264',
      Logo: LogoBancoAgrarioMarca,
    }
  }
  if (n.includes('bancoomeva') || n.includes('banco omeva')) {
    return {
      fondo: '#2E7D5B',
      gradiente: 'linear-gradient(135deg, #3A9A70 0%, #1E523C 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#BBF7D0',
      acento: '#BBF7D0',
      brillo: 'rgba(187, 247, 208, 0.26)',
      sombra: '0 10px 22px -6px rgba(46, 125, 91, 0.45), 0 0 0 2px #BBF7D0',
      Logo: LogoBancoomevaMarca,
    }
  }
  if (n.includes('pichincha')) {
    return {
      fondo: '#0B2A5B',
      gradiente: 'linear-gradient(135deg, #123B7A 0%, #061834 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FDE047',
      acento: '#FDE047',
      brillo: 'rgba(253, 224, 71, 0.26)',
      sombra: '0 10px 22px -6px rgba(11, 42, 91, 0.45), 0 0 0 2px #FDE047',
      Logo: LogoBancoPichinchaMarca,
    }
  }
  if (n.includes('finandina')) {
    return {
      fondo: '#9B1230',
      gradiente: 'linear-gradient(135deg, #C21A3E 0%, #6E0B22 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#FECACA',
      acento: '#FECACA',
      brillo: 'rgba(254, 202, 202, 0.26)',
      sombra: '0 10px 22px -6px rgba(155, 18, 48, 0.45), 0 0 0 2px #FECACA',
      Logo: LogoFinandinaMarca,
    }
  }
  if (n.includes('visa')) {
    return {
      fondo: '#1A1F71',
      gradiente: 'linear-gradient(135deg, #252B94 0%, #111552 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F7B600',
      acento: '#F7B600',
      brillo: 'rgba(247, 182, 0, 0.28)',
      sombra: '0 10px 22px -6px rgba(26, 31, 113, 0.45), 0 0 0 2px #F7B600',
      Logo: LogoVisa,
    }
  }
  if (n.includes('mastercard') || n.includes('master')) {
    return {
      fondo: '#1F242D',
      gradiente: 'linear-gradient(135deg, #2B323F 0%, #13171D 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#F79E1B',
      acento: '#F79E1B',
      brillo: 'rgba(247, 158, 27, 0.28)',
      sombra: '0 10px 22px -6px rgba(19, 23, 29, 0.48), 0 0 0 2px #F79E1B',
      Logo: LogoMastercard,
    }
  }
  if (n.includes('fondo') || n.includes('comun') || n.includes('hogar')) {
    return {
      fondo: '#0F5C48',
      gradiente: 'linear-gradient(135deg, #16765C 0%, #093E30 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#9BE8D0',
      acento: '#9BE8D0',
      brillo: 'rgba(155, 232, 208, 0.28)',
      sombra: '0 10px 22px -6px rgba(15, 92, 72, 0.46), 0 0 0 2px #9BE8D0',
      Logo: LogoFondoComun,
    }
  }
  if (n.includes('efectivo') || n.includes('cash') || n.includes('billete') || tipo === 'efectivo') {
    return {
      fondo: '#14532D',
      gradiente: 'linear-gradient(135deg, #1B6D3C 0%, #0E3B20 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#86EFAC',
      acento: '#86EFAC',
      brillo: 'rgba(134, 239, 172, 0.28)',
      sombra: '0 10px 22px -6px rgba(20, 83, 45, 0.46), 0 0 0 2px #86EFAC',
      Logo: LogoEfectivo,
    }
  }
  if (tipo === 'prestamo') {
    return {
      fondo: '#2D4387',
      gradiente: 'linear-gradient(135deg, #3A56AD 0%, #1F2F63 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#C7D2FE',
      acento: '#C7D2FE',
      brillo: 'rgba(199, 210, 254, 0.26)',
      sombra: '0 10px 22px -6px rgba(45, 67, 135, 0.45), 0 0 0 2px #C7D2FE',
      Logo: LogoPrestamo,
    }
  }
  if (tipo === 'tarjeta') {
    return {
      fondo: '#1E293B',
      gradiente: 'linear-gradient(135deg, #2B394F 0%, #121A26 100%)',
      texto: '#FFFFFF',
      bordeActivo: '#94A3B8',
      acento: '#CBD5E1',
      brillo: 'rgba(148, 163, 184, 0.26)',
      sombra: '0 10px 22px -6px rgba(18, 26, 38, 0.45), 0 0 0 2px #CBD5E1',
      Logo: LogoTarjetaGenerica,
    }
  }
  return {
    fondo: '#1F3A5F',
    gradiente: 'linear-gradient(135deg, #2A4E7D 0%, #152842 100%)',
    texto: '#FFFFFF',
    bordeActivo: '#93C5FD',
    acento: '#CBD5E1',
    brillo: 'rgba(147, 197, 253, 0.26)',
    sombra: '0 10px 22px -6px rgba(31, 58, 95, 0.45), 0 0 0 2px #93C5FD',
    Logo: LogoCuentaGenerica,
  }
}

/** Copy shown on a payment-method card, derived from the medio type. */
export type EtiquetaTipoMedio = 'Crédito' | 'Débito' | 'Cuenta' | 'Efectivo'

export function etiquetaTipoMedio(nombre: string, tipo: TipoMedioVisual): EtiquetaTipoMedio {
  const n = normalizar(nombre)
  if (n.includes('debito')) return 'Débito'
  if (n.includes('credito')) return 'Crédito'
  if (tipo === 'efectivo' || n.includes('efectivo') || n.includes('cash') || n.includes('billete')) {
    return 'Efectivo'
  }
  if (tipo === 'tarjeta' || tipo === 'prestamo') return 'Crédito'
  return 'Cuenta'
}

/**
 * Same-hue tonal gradient for payment-method cards. Each stop is a mix of the
 * identity base color with white or black, so the card never shifts hue.
 */
export function degradadoTonal(base: string): string {
  return `linear-gradient(155deg, color-mix(in oklab, ${base} 78%, white) 0%, ${base} 52%, color-mix(in oklab, ${base} 72%, black) 100%)`
}

export type PartesNombreMedio = {
  nombre: string
  propietario: string | null
  ultimos4: string | null
}

/**
 * Splits a stored medio name such as `Visa ••4521 (Santiago)` or
 * `Bancolombia · Santiago` into the parts a card renders on separate lines.
 */
export function partesNombreMedio(nombre: string): PartesNombreMedio {
  const original = nombre.trim()
  const digitos = original.match(/•+\s*(\d{2,4})/)
  const parentesis = original.match(/\(([^)]*)\)/)
  const conPunto = original.split('·')
  const propietario =
    (parentesis?.[1]?.trim() || (conPunto.length > 1 ? conPunto.slice(1).join('·').trim() : '')) ||
    null
  const sinDetalles = original
    .replace(/\([^)]*\)/g, ' ')
    .replace(/·.*$/, ' ')
    .replace(/•+\s*\d{2,4}/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return {
    nombre: sinDetalles || original,
    propietario,
    ultimos4: digitos?.[1] ?? null,
  }
}

function LogoCanasta({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5 10h14l-1.5 9h-11L5 10z" />
      <path d="M9 10l3-5 3 5" />
    </svg>
  )
}

function LogoEstrella({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12 3l2.6 5.6 6.2.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1-4.5-4.3 6.2-.8L12 3z" />
    </svg>
  )
}

function LogoHoja({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M19 4C11 4 5 9.5 5 17c4.5 0 14-1.5 14-13z" />
      <path d="M5 19l6-6" />
    </svg>
  )
}

function LogoAuto({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5 14l1.5-5h11L19 14v4H5v-4z" />
      <circle cx="8" cy="18" r="1.5" fill="currentColor" />
      <circle cx="16" cy="18" r="1.5" fill="currentColor" />
    </svg>
  )
}

function LogoCruz({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z" />
    </svg>
  )
}

function LogoHuella({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <circle cx="7.5" cy="9" r="1.8" />
      <circle cx="12" cy="7" r="1.8" />
      <circle cx="16.5" cy="9" r="1.8" />
      <path d="M7.5 16c0-2.2 2-3.8 4.5-3.8s4.5 1.6 4.5 3.8c0 1.7-1.3 3-3 3h-3c-1.7 0-3-1.3-3-3z" />
    </svg>
  )
}

function LogoTaza({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z" />
      <path d="M16 10h2.5a2.5 2.5 0 0 1 0 5H16" />
    </svg>
  )
}

function LogoBolsaComercio({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M6 8h12l1 12H5L6 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  )
}

const PALETA_COMERCIO_CUSTOM = [
  { fondo: '#0F5C48', texto: '#FFFFFF', acento: '#9BE8D0', sombra: '0 6px 16px -4px rgba(15, 92, 72, 0.42)' },
  { fondo: '#2D4387', texto: '#FFFFFF', acento: '#C7D2FE', sombra: '0 6px 16px -4px rgba(45, 67, 135, 0.42)' },
  { fondo: '#7C2D12', texto: '#FFF7ED', acento: '#FDBA74', sombra: '0 6px 16px -4px rgba(124, 45, 18, 0.42)' },
  { fondo: '#4C1D95', texto: '#FFFFFF', acento: '#DDD6FE', sombra: '0 6px 16px -4px rgba(76, 29, 149, 0.42)' },
  { fondo: '#0E7490', texto: '#FFFFFF', acento: '#A5F3FC', sombra: '0 6px 16px -4px rgba(14, 116, 144, 0.42)' },
] as const

const LogoD1Marca = crearLogoMarca('d1', LogoCanasta)
const LogoExitoMarca = crearLogoMarca('exito', LogoEstrella)
const LogoAraMarca = crearLogoMarca('ara', LogoCanasta)
const LogoCarullaMarca = crearLogoMarca('carulla', LogoHoja)
const LogoUberMarca = crearLogoMarca('uber', LogoAuto)
const LogoFarmatodoMarca = crearLogoMarca('farmatodo', LogoCruz)
const LogoLaikaMarca = crearLogoMarca('laika', LogoHuella)
const LogoJuanValdezMarca = crearLogoMarca('juan-valdez', LogoTaza)
const LogoCruzVerdeMarca = crearLogoMarca('cruz-verde', LogoCruz)
const LogoTostaoMarca = crearLogoMarca('tostao', LogoTaza)
const LogoJumboMarca = crearLogoMarca('jumbo', LogoCanasta)
const LogoHomecenterMarca = crearLogoMarca('homecenter', LogoBolsaComercio)
const LogoOlimpicaMarca = crearLogoMarca('olimpica', LogoBolsaComercio)
const LogoMakroMarca = crearLogoMarca('makro', LogoCanasta)
const LogoAlkostoMarca = crearLogoMarca('alkosto', LogoCanasta)
const LogoKtronixMarca = crearLogoMarca('ktronix', LogoBolsaComercio)
const LogoColsubsidioMarca = crearLogoMarca('colsubsidio', LogoBolsaComercio)
const LogoFrisbyMarca = crearLogoMarca('frisby', LogoBolsaComercio)
const LogoMercadoLibreMarca = crearLogoMarca('mercado-libre', LogoBolsaComercio)
const LogoAmazonMarca = crearLogoMarca('amazon', LogoBolsaComercio)
const LogoTemuMarca = crearLogoMarca('temu', LogoBolsaComercio)
const LogoMcDonaldsMarca = crearLogoMarca('mcdonalds', LogoBolsaComercio)
const LogoCabifyMarca = crearLogoMarca('cabify', LogoAuto)
const LogoInDriveMarca = crearLogoMarca('indrive', LogoAuto)
const LogoDidiMarca = crearLogoMarca('didi', LogoAuto)
const LogoNetflixMarca = crearLogoMarca('netflix', LogoBolsaComercio)
const LogoSpotifyMarca = crearLogoMarca('spotify', LogoBolsaComercio)
const LogoClaroMarca = crearLogoMarca('claro', LogoBolsaComercio)
const LogoMovistarMarca = crearLogoMarca('movistar', LogoBolsaComercio)
const LogoTigoMarca = crearLogoMarca('tigo', LogoBolsaComercio)
const LogoTerpelMarca = crearLogoMarca('terpel', LogoAuto)
const LogoPrimaxMarca = crearLogoMarca('primax', LogoAuto)
const LogoElCorralMarca = crearLogoMarca('el-corral', LogoBolsaComercio)

export const COMERCIOS_RAPIDOS: readonly ComercioRapido[] = [
  { id: 'd1', nombre: 'D1', fondo: '#D61F26', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(214, 31, 38, 0.45)', categoriaSugerida: 'mercado', Logo: LogoD1Marca },
  { id: 'exito', nombre: 'Éxito', fondo: '#FFE600', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(234, 179, 8, 0.45)', categoriaSugerida: 'mercado', Logo: LogoExitoMarca },
  { id: 'ara', nombre: 'Ara', fondo: '#EA580C', texto: '#FFFFFF', acento: '#FED7AA', sombra: '0 6px 16px -4px rgba(234, 88, 12, 0.45)', categoriaSugerida: 'mercado', Logo: LogoAraMarca },
  { id: 'carulla', nombre: 'Carulla', fondo: '#007A33', texto: '#FFFFFF', acento: '#BBF7D0', sombra: '0 6px 16px -4px rgba(0, 122, 51, 0.45)', categoriaSugerida: 'mercado', Logo: LogoCarullaMarca },
  { id: 'rappi', nombre: 'Rappi', fondo: '#FF441F', texto: '#FFFFFF', acento: '#FED7AA', sombra: '0 6px 16px -4px rgba(255, 68, 31, 0.45)', categoriaSugerida: 'mercado', Logo: LogoRappiMarca },
  { id: 'uber', nombre: 'Uber', fondo: '#111827', texto: '#FFFFFF', acento: '#9CA3AF', sombra: '0 6px 16px -4px rgba(17, 24, 39, 0.42)', categoriaSugerida: 'transporte', Logo: LogoUberMarca },
  { id: 'farmatodo', nombre: 'Farmatodo', fondo: '#0057B8', texto: '#FFFFFF', acento: '#BFDBFE', sombra: '0 6px 16px -4px rgba(0, 87, 184, 0.45)', categoriaSugerida: 'salud', Logo: LogoFarmatodoMarca },
  { id: 'laika', nombre: 'Laika', fondo: '#6D28D9', texto: '#FFFFFF', acento: '#DDD6FE', sombra: '0 6px 16px -4px rgba(109, 40, 217, 0.45)', categoriaSugerida: 'mascotas', Logo: LogoLaikaMarca },
  { id: 'juan-valdez', nombre: 'Juan Valdez', fondo: '#4E2A1E', texto: '#FFF7ED', acento: '#FDBA74', sombra: '0 6px 16px -4px rgba(78, 42, 30, 0.45)', categoriaSugerida: 'entretenimiento', Logo: LogoJuanValdezMarca },
]

export function identidadComercio(nombre: string): IdentidadComercio {
  const n = normalizar(nombre)
  if (n === 'd1' || n.includes('tiendas d1')) return COMERCIOS_RAPIDOS[0]!
  if (n.includes('exito')) return COMERCIOS_RAPIDOS[1]!
  if (n === 'ara' || n.includes('tiendas ara')) return COMERCIOS_RAPIDOS[2]!
  if (n.includes('carulla')) return COMERCIOS_RAPIDOS[3]!
  if (n.includes('rappi')) return COMERCIOS_RAPIDOS[4]!
  if (n.includes('uber')) return COMERCIOS_RAPIDOS[5]!
  if (n.includes('farmatodo') || n.includes('cruz verde')) {
    return n.includes('cruz verde')
      ? { fondo: '#00843D', texto: '#FFFFFF', acento: '#BBF7D0', sombra: '0 6px 16px -4px rgba(0, 132, 61, 0.45)', Logo: LogoCruzVerdeMarca }
      : COMERCIOS_RAPIDOS[6]!
  }
  if (n.includes('laika')) return COMERCIOS_RAPIDOS[7]!
  if (n.includes('juan valdez') || n.includes('tostao')) {
    return n.includes('tostao')
      ? { fondo: '#F59E0B', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(245, 158, 11, 0.45)', Logo: LogoTostaoMarca }
      : COMERCIOS_RAPIDOS[8]!
  }
  if (n.includes('jumbo')) {
    return { fondo: '#15803D', texto: '#FFFFFF', acento: '#BBF7D0', sombra: '0 6px 16px -4px rgba(21, 128, 61, 0.45)', Logo: LogoJumboMarca }
  }
  if (n.includes('makro')) {
    return { fondo: '#C8102E', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(200, 16, 46, 0.45)', Logo: LogoMakroMarca }
  }
  if (n.includes('olimpica')) {
    return { fondo: '#C81E1E', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(200, 30, 30, 0.45)', Logo: LogoOlimpicaMarca }
  }
  if (n.includes('homecenter')) {
    return { fondo: '#C81E1E', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(200, 30, 30, 0.45)', Logo: LogoHomecenterMarca }
  }
  if (n.includes('dollarcity')) {
    return { fondo: '#0B5C30', texto: '#FFFFFF', acento: '#BEF264', sombra: '0 6px 16px -4px rgba(11, 92, 48, 0.45)', Logo: LogoBolsaComercio }
  }
  if (n.includes('alkosto')) {
    return { fondo: '#003B8E', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(0, 59, 142, 0.45)', Logo: LogoAlkostoMarca }
  }
  if (n.includes('ktronix')) {
    return { fondo: '#013780', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(1, 55, 128, 0.45)', Logo: LogoKtronixMarca }
  }
  if (n.includes('pricesmart') || n.includes('price smart')) {
    return { fondo: '#00539B', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(0, 83, 155, 0.45)', Logo: LogoCanasta }
  }
  if (n.includes('colsubsidio')) {
    return { fondo: '#0B2A97', texto: '#FFFFFF', acento: '#FDE047', sombra: '0 6px 16px -4px rgba(11, 42, 151, 0.45)', Logo: LogoColsubsidioMarca }
  }
  if (n.includes('frisby')) {
    return { fondo: '#D81F26', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(216, 31, 38, 0.45)', Logo: LogoFrisbyMarca }
  }
  if (n.includes('mercado libre') || n.includes('mercadolibre')) {
    return { fondo: '#FFE600', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(234, 179, 8, 0.45)', Logo: LogoMercadoLibreMarca }
  }
  if (/\bamazon\b/.test(n)) {
    return { fondo: '#232F3E', texto: '#FFFFFF', acento: '#FF9900', sombra: '0 6px 16px -4px rgba(35, 47, 62, 0.45)', Logo: LogoAmazonMarca }
  }
  if (/\btemu\b/.test(n)) {
    return { fondo: '#FB7701', texto: '#FFFFFF', acento: '#FED7AA', sombra: '0 6px 16px -4px rgba(251, 119, 1, 0.45)', Logo: LogoTemuMarca }
  }
  if (n.includes('mcdonald')) {
    return { fondo: '#DA291C', texto: '#FFFFFF', acento: '#FDE047', sombra: '0 6px 16px -4px rgba(218, 41, 28, 0.45)', Logo: LogoMcDonaldsMarca }
  }
  if (n.includes('el corral')) {
    return { fondo: '#E8503A', texto: '#FFFFFF', acento: '#FFEDD5', sombra: '0 6px 16px -4px rgba(232, 80, 58, 0.45)', Logo: LogoElCorralMarca }
  }
  if (n.includes('cabify')) {
    return { fondo: '#5B2E91', texto: '#FFFFFF', acento: '#DDD6FE', sombra: '0 6px 16px -4px rgba(91, 46, 145, 0.45)', Logo: LogoCabifyMarca }
  }
  if (n.includes('indrive') || n.includes('in drive')) {
    return { fondo: '#111827', texto: '#FFFFFF', acento: '#A3E22E', sombra: '0 6px 16px -4px rgba(17, 24, 39, 0.45)', Logo: LogoInDriveMarca }
  }
  if (/\bdidi\b/.test(n)) {
    return { fondo: '#FF6435', texto: '#FFFFFF', acento: '#FFEDD5', sombra: '0 6px 16px -4px rgba(255, 100, 53, 0.45)', Logo: LogoDidiMarca }
  }
  if (n.includes('netflix')) {
    return { fondo: '#E50914', texto: '#FFFFFF', acento: '#FCA5A5', sombra: '0 6px 16px -4px rgba(229, 9, 20, 0.45)', Logo: LogoNetflixMarca }
  }
  if (n.includes('spotify')) {
    return { fondo: '#1DB954', texto: '#161E1B', acento: '#161E1B', sombra: '0 6px 16px -4px rgba(29, 185, 84, 0.45)', Logo: LogoSpotifyMarca }
  }
  if (/\bclaro\b/.test(n)) {
    return { fondo: '#DA291C', texto: '#FFFFFF', acento: '#FECACA', sombra: '0 6px 16px -4px rgba(218, 41, 28, 0.45)', Logo: LogoClaroMarca }
  }
  if (n.includes('movistar')) {
    return { fondo: '#019DF4', texto: '#FFFFFF', acento: '#BAE6FD', sombra: '0 6px 16px -4px rgba(1, 157, 244, 0.45)', Logo: LogoMovistarMarca }
  }
  if (/\btigo\b/.test(n)) {
    return { fondo: '#123A6B', texto: '#FFFFFF', acento: '#F472B6', sombra: '0 6px 16px -4px rgba(18, 58, 107, 0.45)', Logo: LogoTigoMarca }
  }
  if (n.includes('terpel')) {
    return { fondo: '#C8102E', texto: '#FFFFFF', acento: '#FDE68A', sombra: '0 6px 16px -4px rgba(200, 16, 46, 0.45)', Logo: LogoTerpelMarca }
  }
  if (n.includes('primax')) {
    return { fondo: '#0B2A97', texto: '#FFFFFF', acento: '#FB923C', sombra: '0 6px 16px -4px rgba(11, 42, 151, 0.45)', Logo: LogoPrimaxMarca }
  }
  let hash = 0
  for (let i = 0; i < n.length; i += 1) {
    hash = (hash * 31 + n.charCodeAt(i)) >>> 0
  }
  const paleta = PALETA_COMERCIO_CUSTOM[hash % PALETA_COMERCIO_CUSTOM.length]!
  return { ...paleta }
}

export function IconoCategoria({
  nombre,
  icono,
  className = 'size-4 shrink-0',
}: {
  nombre: string
  icono: string | null
  className?: string
}) {
  const clave = normalizar(`${icono ?? ''} ${nombre}`)
  if (clave.includes('mercado')) return <LogoCanasta className={className} />
  if (clave.includes('transporte')) return <LogoAuto className={className} />
  if (clave.includes('salud')) return <LogoCruz className={className} />
  if (clave.includes('mascota')) return <LogoHuella className={className} />
  if (clave.includes('entretenimiento')) return <LogoTaza className={className} />
  if (clave.includes('servicio')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M13 3L5 14h6l-1 7 9-11h-6V3z" />
      </svg>
    )
  }
  if (clave.includes('arriendo')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <circle cx="8" cy="14" r="3.5" />
        <path d="M11.5 14H21v3M17.5 14v2.5" />
      </svg>
    )
  }
  if (clave.includes('hogar') || clave.includes('electro')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M3 10.5L12 3l9 7.5" />
        <path d="M6 10v9h12v-9" />
      </svg>
    )
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  )
}
