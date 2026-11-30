import type {
  AbonoDeudaGasto,
  CategoriaGasto,
  CategoriaResumenGasto,
  ComparativaMesAnterior,
  FiltroAmbitoGastos,
  MedioGasto,
  MovimientoGasto,
  ResumenGastosMes,
} from '../domain/gastos'

export type {
  AbonoDeudaGasto,
  CategoriaGasto,
  CategoriaResumenGasto,
  ComparativaMesAnterior,
  FiltroAmbitoGastos,
  MedioGasto,
  MovimientoGasto,
  ResumenGastosMes,
}

import type { EditarPagoEntrada } from './obligaciones'

export type { EditarPagoEntrada }

export type EditarCompraEntrada = {
  compraId: string
  descripcion: string
  categoriaId: string
  montoTotal?: number | undefined
  fecha?: string | undefined
  medioDePagoId?: string | null | undefined
}

export class ErrorGastos extends Error {}

export type VistaGastosMes = ResumenGastosMes & {
  sinConexion: boolean
}

export interface ControladorGastos {
  cargarMes(periodo: string, ambito: FiltroAmbitoGastos): Promise<VistaGastosMes>
  /**
   * Synchronous view derived from the last raw snapshot (S11): changing the
   * period or the scope never needs another port round trip. Optional so test
   * doubles and older controllers keep working: without it the UI refetches.
   */
  vistaEnCache?(periodo: string, ambito: FiltroAmbitoGastos): VistaGastosMes | null
  /** Shared household preference (S10): the same switch state in every screen. */
  leerIncluirPersonales(): Promise<boolean>
  guardarIncluirPersonales(valor: boolean): Promise<void>
  /**
   * Last value this controller read or wrote, or null before the first read.
   * Synchronous, so a warm re-entry paints the right scope in the first frame.
   */
  incluirPersonalesConocido?(): boolean | null
  editarCompra(entrada: EditarCompraEntrada): Promise<void>
  anularCompra(compraId: string): Promise<void>
  editarAbono?(entrada: EditarPagoEntrada): Promise<void>
  eliminarAbono?(pagoId: string): Promise<void>
}
