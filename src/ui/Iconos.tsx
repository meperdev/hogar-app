import type { ReactNode } from 'react'

/**
 * Shared icon shell: 24 viewBox, 1.75 stroke, round caps and currentColor.
 * Icons are decorative by default; controls that are icon-only carry the
 * accessible name in an aria-label.
 */
function Icono({
  className = 'size-5',
  children,
}: {
  className?: string | undefined
  children: ReactNode
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

type PropsIcono = { className?: string | undefined }

/* Navegación del hogar */

export function IconoHogar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </Icono>
  )
}

export function IconoCompra({ className = 'size-[22px]' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </Icono>
  )
}

export function IconoObligaciones({ className = 'size-[22px]' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </Icono>
  )
}

export function IconoBalance({ className = 'size-[22px]' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="9" cy="9" r="3" />
      <circle cx="16" cy="9" r="3" />
      <path d="M3 19c0-3 2.5-5 6-5s6 2 6 5M14 14c3 0 6 1.8 6 5" />
    </Icono>
  )
}

export function IconoMascotas({ className = 'size-[22px]' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="7" cy="9" r="2" />
      <circle cx="12" cy="7" r="2" />
      <circle cx="17" cy="9" r="2" />
      <path d="M7 16c0-2.5 2.2-4 5-4s5 1.5 5 4c0 1.8-1.4 3-3 3h-4c-1.6 0-3-1.2-3-3z" />
    </Icono>
  )
}

/** Shopping list: lines with a check on the first one. */
export function IconoLista({ className = 'size-[22px]' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M8 5h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3" />
      <path d="M9 3h6v4H9z" />
      <path d="m7.5 11.5 1.5 1.5 3-3" />
      <path d="M14 13h3M14 17h3" />
    </Icono>
  )
}

export function IconoQr({ className = 'size-[18px]' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM19 19h2v2h-2zM14 20h3" />
    </Icono>
  )
}

export function IconoGastos({ className = 'size-[22px]' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M12 3v9h9" />
    </Icono>
  )
}

export function IconoComentario({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </Icono>
  )
}

/* Navegación y dirección */

export function ChevronIzquierda({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="m15 18-6-6 6-6" />
    </Icono>
  )
}

export function ChevronDerecha({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="m9 18 6-6-6-6" />
    </Icono>
  )
}

export function ChevronAbajo({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="m6 9 6 6 6-6" />
    </Icono>
  )
}

export function ChevronArriba({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="m18 15-6-6-6 6" />
    </Icono>
  )
}

export function Atras({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </Icono>
  )
}

export function Externo({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </Icono>
  )
}

/* Acciones */

export function Cerrar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Icono>
  )
}

export function Check({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M20 6 9 17l-5-5" />
    </Icono>
  )
}

export function Mas({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Icono>
  )
}

export function Copiar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </Icono>
  )
}

export function Compartir({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />
    </Icono>
  )
}

export function Enlace({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5" />
    </Icono>
  )
}

export function Editar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </Icono>
  )
}

export function Archivar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="3" y="3" width="18" height="5" rx="1" />
      <path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
      <path d="M10 12h4" />
    </Icono>
  )
}

export function Reactivar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </Icono>
  )
}

export function Papelera({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </Icono>
  )
}

export function MasOpciones({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="12" cy="5" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="19" r="1" fill="currentColor" stroke="none" />
    </Icono>
  )
}

export function Arrastrar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="9" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="18" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="18" r="1" fill="currentColor" stroke="none" />
    </Icono>
  )
}

export function Ajustes({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="8" cy="18" r="2" />
    </Icono>
  )
}

export function Buscar({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </Icono>
  )
}

/* Estado y avisos */

export function Alerta({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="m10.29 3.86-8.1 14A2 2 0 0 0 3.9 21h16.2a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </Icono>
  )
}

export function Info({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </Icono>
  )
}

export function Reloj({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icono>
  )
}

export function Correo({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </Icono>
  )
}

export function Calendario({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </Icono>
  )
}

/* Finanzas y personas */

export function Tarjeta({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </Icono>
  )
}

export function Banco({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M3 21h18" />
      <path d="M3 10h18" />
      <path d="m12 3 9 7H3l9-7" />
      <path d="M6 10v8M10 10v8M14 10v8M18 10v8" />
    </Icono>
  )
}

export function Efectivo({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 12h.01M18 12h.01" />
    </Icono>
  )
}

export function Usuario({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </Icono>
  )
}

export function Salir({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </Icono>
  )
}

/** Keypad backspace. */
export function Retroceso({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M20 5H9.6L3 12l6.6 7H20a1.6 1.6 0 0 0 1.6-1.6V6.6A1.6 1.6 0 0 0 20 5Z" />
      <path d="m14.8 9.2-5.6 5.6M9.2 9.2l5.6 5.6" />
    </Icono>
  )
}

/** Dog head: floppy ears, muzzle and nose. Used for pets with especie "perro". */
export function IconoPerro({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M7 6.5 4.2 5.2a1 1 0 0 0-1.4.8L2.5 11a2 2 0 0 0 2.2 2.1L6 13" />
      <path d="M17 6.5l2.8-1.3a1 1 0 0 1 1.4.8l.3 5a2 2 0 0 1-2.2 2.1L18 13" />
      <path d="M6 9.5a6 6 0 0 1 12 0V14a6 6 0 0 1-12 0Z" />
      <path d="M9.5 11h.01M14.5 11h.01" />
      <path d="M10.6 15.2h2.8L12 16.8Z" />
      <path d="M12 16.8v1.2" />
    </Icono>
  )
}

/** Cat head: pointed ears and whiskers. Used for pets with especie "gato". */
export function IconoGato({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <path d="M5 11.5V4.5l4.2 3.2a8 8 0 0 1 5.6 0L19 4.5v7" />
      <path d="M5 11.5a7 7 0 0 0 14 0" />
      <path d="M9.5 12h.01M14.5 12h.01" />
      <path d="M11 14.5h2l-1 1.2Z" />
      <path d="M2.5 13.5 7 14.2M2.5 16.2 7 15.5M21.5 13.5 17 14.2M21.5 16.2 17 15.5" />
    </Icono>
  )
}

/**
 * Cat with a plus badge: the pet creation action (S7). The cat is the same
 * glyph as `IconoGato`, scaled to leave room for the plus so both read at 44px.
 */
export function IconoGatoMas({ className = 'size-5' }: PropsIcono) {
  return (
    <Icono className={className}>
      <g transform="translate(-0.5 -1) scale(0.85)" strokeWidth={2}>
        <path d="M5 11.5V4.5l4.2 3.2a8 8 0 0 1 5.6 0L19 4.5v7" />
        <path d="M5 11.5a7 7 0 0 0 14 0" />
        <path d="M9.5 12h.01M14.5 12h.01" />
        <path d="M11 14.5h2l-1 1.2Z" />
      </g>
      <path d="M17.5 16v6M14.5 19h6" />
    </Icono>
  )
}
