import { z } from 'zod'
import type { AlcanceCompra, ControladorCompraRapida } from './compraRapida'
import type { ControladorBalance } from './balance'
import type { ComentariosRapidosPort } from './comentariosRapidos'
import type { CategoriasPort } from './categorias'
import type { ComerciosPort } from './comercios'
import type { ControladorGastos } from './gastos'
import type { InvitacionesPort } from './invitaciones'
import type { ControladorMascotas } from './mascotas'
import type { ControladorLista } from './lista'
import type { MediosDePagoPort } from './mediosDePago'
import type { ControladorObligaciones } from './obligaciones'

export type Sesion = { usuarioId: string }
export type Rol = 'admin' | 'miembro'
export type Miembro = {
  id: string
  nombre: string
  rol: Rol
  activo: boolean
  tieneCuenta?: boolean | undefined
}
export type Hogar = {
  id: string
  nombre: string
  miembroActual: Miembro
  miembros: Miembro[]
}
export type NombreHogar = { nombre: string; nombreMiembro: string }
export type HogarCreado = { hogarId: string; miembroId: string }

export interface AuthPort {
  observarSesion(observar: (sesion: Sesion | null) => void): () => void
  pedirCodigo(correo: string): Promise<void>
  verificarCodigo(correo: string, codigo: string): Promise<void>
  salir(): Promise<void>
}

/**
 * Optional password access. Accounts are still created only through the email code,
 * which also works as the recovery path: sign in with a code, then set a new password.
 */
export interface ContrasenaPort {
  ingresar(correo: string, contrasena: string): Promise<void>
  /** Sets or replaces the password of the signed-in user. */
  definir(contrasena: string): Promise<void>
}

export const LARGO_MINIMO_CONTRASENA = 8

export interface HogarPort {
  cargar(sesion: Sesion): Promise<Hogar | null>
  crear(nombres: NombreHogar): Promise<HogarCreado>
}

export type Servicios = {
  auth: AuthPort
  hogares: HogarPort
  contrasenas?: ContrasenaPort
  invitaciones?: InvitacionesPort
  mediosDePago?: MediosDePagoPort
  comercios?: ComerciosPort
  categorias?: CategoriasPort
  comentariosRapidos?: ComentariosRapidosPort
  /** Núcleo 1: controlador de compra rápida por actor (ver `compraRapida.ts`). */
  compras?: (alcance: AlcanceCompra) => ControladorCompraRapida
  /** Núcleo 2: controlador de Obligaciones del mes (ver `obligaciones.ts`). */
  obligaciones?: (alcance: AlcanceCompra) => ControladorObligaciones
  /** Núcleo 3: controlador de Balance de pareja y exportación (ver `balance.ts`). */
  balance?: (alcance: AlcanceCompra) => ControladorBalance
  /** Núcleo 4: controlador de Despensa de mascotas (ver `mascotas.ts`). */
  mascotas?: (alcance: AlcanceCompra) => ControladorMascotas
  /** Lista de mercado compartida del hogar (ver `lista.ts`). */
  lista?: (alcance: AlcanceCompra) => ControladorLista
  /** Panel de gastos generales por categoría y movimientos del mes. */
  gastos?: (alcance: AlcanceCompra) => ControladorGastos
}

export class ErrorFundacion extends Error {}

/** Invalid email: forms show it on the email field, whatever field failed last. */
export class ErrorCorreo extends ErrorFundacion {}

const correoValido = z.string().trim().pipe(z.email())
const codigoValido = z.string().trim().regex(/^[0-9]{6}$/)
const nombresValidos = z.object({
  nombre: z.string().trim().min(1),
  nombreMiembro: z.string().trim().min(1),
})

function validarCorreo(correo: string): string {
  const resultado = correoValido.safeParse(correo)
  if (!resultado.success) throw new ErrorCorreo('Ingresa un correo válido.')
  return resultado.data
}

export async function pedirCodigo(auth: AuthPort, correo: string) {
  await auth.pedirCodigo(validarCorreo(correo))
}

export async function verificarCodigo(
  auth: AuthPort, correo: string, codigo: string,
) {
  const resultado = codigoValido.safeParse(codigo)
  if (!resultado.success) {
    throw new ErrorFundacion('Ingresa el código de seis dígitos.')
  }
  await auth.verificarCodigo(validarCorreo(correo), resultado.data)
}

// Passwords are never trimmed: spaces are valid characters.
export async function ingresarConContrasena(
  contrasenas: ContrasenaPort, correo: string, contrasena: string,
) {
  const correoValidado = validarCorreo(correo)
  if (!contrasena) throw new ErrorFundacion('Ingresa tu contraseña.')
  await contrasenas.ingresar(correoValidado, contrasena)
}

export async function definirContrasena(
  contrasenas: ContrasenaPort, contrasena: string, confirmacion: string,
) {
  // Count characters (code points), not UTF-16 units: an emoji is one character.
  if ([...contrasena].length < LARGO_MINIMO_CONTRASENA) {
    throw new ErrorFundacion(
      `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`,
    )
  }
  if (contrasena !== confirmacion) throw new ErrorFundacion('Las contraseñas no coinciden.')
  await contrasenas.definir(contrasena)
}

export async function crearHogar(hogares: HogarPort, nombres: NombreHogar) {
  const resultado = nombresValidos.safeParse(nombres)
  if (!resultado.success) {
    throw new ErrorFundacion('Ingresa el nombre del hogar y tu nombre.')
  }
  return hogares.crear(resultado.data)
}

export function estadoInvitacion(rol: Rol) {
  return rol === 'admin' ? 'pendiente' : 'sin-permiso'
}
