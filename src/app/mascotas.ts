import type { Ambito, CategoriaOpcion, MedioOpcion } from './compraRapida'
import type {
  ColorMascota,
  EspecieMascota,
  EstadoItemDespensa,
  GastoMascotasMes,
  MascotaLeida,
  TipoInsumo,
} from '../domain/mascotas'

export type { Ambito, CategoriaOpcion, MedioOpcion }

export type VistaDespensa = {
  periodo: string
  hoy: string
  sinConexion: boolean
  /** With their row version: the edit sheet captures it when it opens (S13). */
  mascotas: MascotaLeida[]
  mascotasActivas: MascotaLeida[]
  items: EstadoItemDespensa[]
  gastoMes: GastoMascotasMes
  categoriaMascotasId: string | null
  categorias: Pick<CategoriaOpcion, 'id' | 'nombre'>[]
  medios: MedioOpcion[]
}

export type EntradaCrearMascota = {
  nombre: string
  especie: EspecieMascota
  fechaNacimiento: string | null
  color?: ColorMascota | null
}

/** Fields a pet edit can change (S13); `fechaNacimiento` stays as created. */
export type EntradaEditarMascota = {
  mascotaId: string
  nombre: string
  especie: EspecieMascota
  color: ColorMascota | null
  /**
   * The row version the form saw when it opened, not the latest one the screen
   * happens to have: a background refresh must never make the draft overwrite a
   * change it never showed (S13).
   */
  baseSeq: number
}

/**
 * Outcome of a pet edit (S13). It is written to the local copy first and sent
 * right away; a conflict restores the pre-edit row, refreshes it and returns it
 * so the sheet can refill from current data; any other failure reverts it.
 */
export type ResultadoEditarMascota =
  | { estado: 'guardado' }
  | { estado: 'conflicto'; mensaje: string; mascota?: MascotaLeida | null }
  | { estado: 'error'; mensaje: string }

export type EntradaCrearInsumo = {
  nombre: string
  mascotaId: string | null
  mascotaIds?: string[] | undefined
  tipo: TipoInsumo
  categoriaId: string
  frecuenciaDias: number | null
  umbralAlertaPct: number
  montoHabitual: number | null
}

export type EntradaAjusteNivel = {
  itemDespensaId: string
  nivelPct: number
  fecha?: string
}

export type EntradaRecompra = {
  itemId: string
  mascotaId: string | null
  fecha: string
  descripcion: string
  monto: number
  ambito: Ambito
  medioId: string
  cuotas: number
  actualizarMontoHabitual: boolean
}

export interface ControladorMascotas {
  cargar(periodo?: string): Promise<VistaDespensa>
  /**
   * Vista de otro periodo desde el último snapshot (S11): cambiar de mes no
   * vuelve al puerto. Opcional para los dobles de prueba.
   */
  vistaEnCache?(periodo?: string): VistaDespensa | null
  crearMascota(entrada: EntradaCrearMascota): Promise<{ loteId: string }>
  /** Edits a pet: nombre, especie and color (S13). */
  editarMascota(entrada: EntradaEditarMascota): Promise<ResultadoEditarMascota>
  crearInsumo(entrada: EntradaCrearInsumo): Promise<{ loteId: string }>
  ajustarNivel(entrada: EntradaAjusteNivel): Promise<{ loteId: string }>
  recomprar(entrada: EntradaRecompra): Promise<{ loteId: string }>
}
