import { z } from 'zod'
import type { ObligacionDeCompra } from './compraRapida'

export type TipoMedioPago = 'efectivo' | 'cuenta'
export type DuenoMedioPago = 'miembro' | 'hogar'

export type MedioDePagoItem = {
  id: string
  nombre: string
  tipo: TipoMedioPago
  esDebito?: boolean | undefined
  ownerTipo: DuenoMedioPago
  ownerMiembroId: string | null
  activo: boolean
  orden: number
  /** Logo elegido. Ausente o nulo = se adivina por el nombre. */
  marca?: string | null | undefined
}

export type NuevoMedioEntrada = {
  nombre: string
  tipo: TipoMedioPago
  esDebito?: boolean | undefined
  ownerTipo: DuenoMedioPago
  ownerMiembroId?: string | null | undefined
}

export type EditarMedioEntrada = {
  medioId: string
  nombre: string
  esDebito?: boolean | undefined
  ownerTipo: DuenoMedioPago
  ownerMiembroId?: string | null | undefined
}

export interface MediosDePagoPort {
  listar(hogarId: string): Promise<MedioDePagoItem[]>
  crear(entrada: NuevoMedioEntrada): Promise<MedioDePagoItem>
  editar?(entrada: EditarMedioEntrada): Promise<MedioDePagoItem>
  cambiarActivo(medioId: string, activo: boolean): Promise<{ id: string; activo: boolean }>
  eliminar?(medioId: string): Promise<void>
  reordenar(ids: string[]): Promise<void>
  /** Guarda el logo elegido; `null` vuelve a adivinarlo por el nombre. */
  elegirMarca?(id: string, marca: string | null): Promise<{ id: string; marca: string | null }>
  /** Tarjetas y préstamos que Compra ofrece para pagar, con la misma regla. */
  listarObligaciones?(hogarId: string): Promise<ObligacionDeCompra[]>
  /** Guarda un solo orden para medios y obligaciones mezclados. */
  reordenarConObligaciones?(ids: string[]): Promise<void>
}

export class ErrorMedioDePago extends Error {}

const esquemaNuevoMedio = z.object({
  nombre: z.string().trim().min(1).max(80),
  tipo: z.enum(['efectivo', 'cuenta']),
  esDebito: z.boolean().optional(),
  ownerTipo: z.enum(['miembro', 'hogar']),
  ownerMiembroId: z.string().uuid().nullable().optional(),
}).refine((entrada) => !entrada.esDebito || entrada.tipo === 'cuenta')

export function validarNuevoMedio(entrada: NuevoMedioEntrada): NuevoMedioEntrada {
  const res = esquemaNuevoMedio.safeParse(entrada)
  if (!res.success) {
    throw new ErrorMedioDePago('Ingresa un nombre entre 1 y 80 caracteres.')
  }
  return res.data
}
