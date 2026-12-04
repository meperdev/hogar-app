import { useContext, useEffect, useState, type ReactNode } from 'react'
import {
  marcaDe,
  MARCAS_COMERCIO,
  normalizar,
  type ClaseMarca,
  type MarcaComercio,
  type MarcaMedio,
} from './marcasCatalogo'
import { ContextoNombreMarca } from './sistema/AvatarMarca'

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

type PropsLogo = { className?: string }
type ComponenteLogo = (props: PropsLogo) => ReactNode

function crearLogoMarca(slug: string, Fallback: ComponenteLogo): ComponenteLogo {
  return function LogoMarca({ className = 'size-6' }: PropsLogo) {
    const [fallo, setFallo] = useState(false)
    useEffect(() => {
      if (!fallo) return
      // A logo that failed without network loads as soon as it comes back.
      const reintentar = () => setFallo(false)
      window.addEventListener('online', reintentar)
      return () => window.removeEventListener('online', reintentar)
    }, [fallo])
    if (fallo) return <Fallback className={className} />
    return (
      <img
        src={`/logos/${slug}.png`}
        alt=""
        aria-hidden="true"
        loading="lazy"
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

/** Drawn symbol for a payment brand without image, or while it cannot load. */
const DIBUJO_MEDIO: Record<string, ComponenteLogo> = {
  nequi: LogoNequi,
  bancolombia: LogoBancolombia,
  'bre-b': LogoBreB,
  daviplata: LogoDaviplata,
  davivienda: LogoDaviplata,
  nu: LogoNu,
  rappi: LogoRappi,
  bbva: LogoBbva,
  'banco-bogota': LogoBogota,
  visa: LogoVisa,
  mastercard: LogoMastercard,
  'fondo-comun': LogoFondoComun,
  efectivo: LogoEfectivo,
}

const LOGOS = new Map<string, ComponenteLogo>()

/** One component per image, so React keeps the loaded logo between renders. */
function logoDe(clase: ClaseMarca, slug: string, Fallback: ComponenteLogo): ComponenteLogo {
  const llave = `${clase}/${slug}`
  const listo = LOGOS.get(llave)
  if (listo) return listo
  const nuevo = crearLogoMarca(slug, Fallback)
  LOGOS.set(llave, nuevo)
  return nuevo
}

function logoMedio(marca: MarcaMedio): ComponenteLogo {
  const dibujo = DIBUJO_MEDIO[marca.clave] ?? LogoCuentaGenerica
  return marca.logo ? logoDe('medio', marca.logo, dibujo) : dibujo
}

export function identidadMedio(
  nombre: string,
  tipo: TipoMedioVisual,
  elegida?: string | null,
): IdentidadVisual {
  const marca =
    marcaDe('medio', nombre, elegida) ??
    (tipo === 'efectivo' ? marcaDe('medio', 'Efectivo', 'efectivo') : undefined)
  if (marca) return { ...marca.colores, Logo: logoMedio(marca) }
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

const DIBUJO_COMERCIO: Record<string, ComponenteLogo> = {
  dollarcity: LogoBolsaComercio,
  pricesmart: LogoCanasta,
}

/** Initial of a merchant, shown while its image cannot load. */
export function crearInicial(nombreMarca: string): ComponenteLogo {
  return function InicialMarca() {
    const nombre = useContext(ContextoNombreMarca)?.trim() || nombreMarca
    return <span>{nombre.charAt(0).toUpperCase()}</span>
  }
}

function logoComercio(marca: MarcaComercio): ComponenteLogo | undefined {
  if (!marca.logo) return DIBUJO_COMERCIO[marca.clave]
  return logoDe('comercio', marca.logo, crearInicial(marca.nombre))
}

export const COMERCIOS_RAPIDOS: readonly ComercioRapido[] = MARCAS_COMERCIO.flatMap((marca) => {
  const Logo = logoComercio(marca)
  return marca.categoriaSugerida && Logo
    ? [{
        id: marca.clave,
        nombre: marca.nombre,
        ...marca.colores,
        categoriaSugerida: marca.categoriaSugerida,
        Logo,
      }]
    : []
})

export function identidadComercio(nombre: string, elegida?: string | null): IdentidadComercio {
  const marca = marcaDe('comercio', nombre, elegida)
  if (marca) return { ...marca.colores, Logo: logoComercio(marca) }
  const n = normalizar(nombre)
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
