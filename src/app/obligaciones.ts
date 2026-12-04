/**
 * Contrato de la capa `app` para el núcleo 2 (Obligaciones del mes).
 *
 * La UI (`src/ui/**`) solo habla con `ControladorObligaciones`. Montos en pesos
 * enteros COP; fechas civiles `YYYY-MM-DD` (America/Bogota); periodos `YYYY-MM`.
 * Todo lo que devuelve `cargarMes` es DERIVADO de los hechos: nada se guarda.
 *
 * Referencias: docs/flows/obligaciones-del-mes.md, docs/data-model.md §3.6,
 * §3.8–§3.11, §3.15, §8 y §9.
 */

import type { CentavosUsd } from '../domain/dolares'
import type { Ambito } from './compraRapida'

export type { Ambito }

export type EstadoCuota = 'pagada' | 'parcial' | 'pendiente' | 'vencida'
export type EstadoObligacion = 'pagada' | 'pendiente' | 'vencida'

/** Titular visible de un pasivo: un miembro o el hogar. */
export type Titular = { tipo: 'miembro'; miembroId: string; nombre: string } | { tipo: 'hogar' }

/** Movimiento del libro de dólares de una tarjeta (E2, E9). */
export type MovimientoDivisaItem = {
  id: string
  tipo: 'saldo' | 'compra' | 'pago'
  fecha: string
  /** Centavos de dólar; con signo en `saldo`. */
  centavos: CentavosUsd
  /** Valor en pesos que salió o entró ese día (`null` en `saldo`). */
  montoCop: number | null
  nota: string | null
  registradoPor: string
  periodoCubierto?: string | null | undefined
  /** Versión de la fila para `editar_pago_divisa` (E6). */
  seq: number
  medioDePagoId: string | null
  incluirEnGastos: boolean
  categoriaGastoId: string | null
}

export type ItemCuota = {
  tipo: 'cuota'
  cuotaId: string
  pasivoId: string
  pasivoNombre: string
  pasivoTipo: 'tarjeta' | 'credito' | 'deuda'
  ambito: Ambito
  titular: Titular
  /** Ej. "Mercado Éxito" (descripción de la compra) o el nombre del pasivo. */
  descripcion: string
  numero: number
  nCuotas: number
  fechaVencimiento: string
  capital: number
  /** Interés con `cuota_id` (balde Costo financiero); `null` = sin interés. */
  interes: number | null
  interesOrigen: 'calculado' | 'manual' | null
  /** Estado FIFO derivado. `restante` = lo que falta cubrir de capital + interés. */
  estado: EstadoCuota
  restante: number
  /** Pago completo enlazado a esta cuota, si existe. */
  pagoEnlazado: { fecha: string; monto: number; registradoPor: string } | null
}

export type ItemObligacion = {
  tipo: 'obligacion'
  obligacionId: string
  nombre: string
  categoriaNombre: string
  periodo: string
  fechaVencimiento: string
  montoEstimado: number | null
  estado: EstadoObligacion
  /** Compra que la cerró (por `periodo`, aunque su `fecha` sea de otro mes). */
  pago: { fecha: string; monto: number } | null
}

/** Ítem del mes de una tarjeta en modo libre (C7): sin monto inventado. */
export type ItemTarjetaMes = {
  tipo: 'tarjeta'
  pasivoId: string
  nombre: string
  ambito: Ambito
  titular: Titular
  periodo: string
  fechaVencimiento: string
  estado: 'pagada' | 'pendiente' | 'vencida'
  montoPagado: number
  pagos: { id: string; fecha: string; monto: number; registradoPor: string }[]
  saldoPendiente: number
  /** Pagos en dólares que cubren el periodo; su `montoCop` ya está en `montoPagado`. */
  pagosDolares: { id: string; fecha: string; centavos: CentavosUsd; montoCop: number; registradoPor: string }[]
  /** Deuda que sigue abierta en el periodo (E10). `null` = ninguna. */
  falta?: 'pesos' | 'dolares' | null
}

/** Pago de una deuda que suma al Pagado del mes (C8). */
export type ItemAbonoMes = {
  tipo: 'abono'
  pagoId: string
  pasivoId: string
  pasivoNombre: string
  pasivoTipo: 'tarjeta' | 'credito' | 'deuda'
  ambito: Ambito
  titular: Titular
  fecha: string
  /** Misma fecha: solo existe para ordenar junto a los demás ítems. */
  fechaVencimiento: string
  monto: number
  medioNombre: string
  registradoPor: string
  periodoCubierto: string | null
  estado: 'pagada'
  /** Pago en dólares: centavos de dólar, aparte de `monto` en pesos (S5). */
  centavosUsd?: CentavosUsd | null | undefined
}

export type ItemAgenda = ItemCuota | ItemObligacion | ItemTarjetaMes | ItemAbonoMes

export type AbonoPasivoItem = {
  id: string
  fecha: string
  monto: number
  medioDePagoId?: string | null | undefined
  medioNombre: string
  registradoPor: string
  nota: string | null
  tipo: 'abono' | 'saldo_a_favor'
  incluirEnGastos?: boolean | undefined
  categoriaGastoId?: string | null | undefined
  categoriaGastoNombre?: string | null | undefined
}

/** Valores actuales de un pasivo para el formulario de edición (S1, C3). */
export type EdicionPasivo = {
  nombre: string
  titularMiembroId: string | null
  tasa: null | { tipo: 'EA' | 'MV'; porcentaje: number }
  tarjeta: null | {
    diaCorte: number
    diaPago: number
    ultimos4: string | null
    cupo: number | null
    /** `true` si la tarjeta tiene deuda en dólares (E1). */
    dolares?: boolean
  }
  credito: null | { entidad: string; referencia: string | null }
  deuda: null | { acreedor: string }
  pagoLibre: boolean
}

export type ItemPasivoSaldo = {
  pasivoId: string
  nombre: string
  tipo: 'tarjeta' | 'credito' | 'deuda'
  ambito: Ambito
  titular: Titular
  saldoPendiente: number
  /** Parte del saldo con cuota programada (cualquier mes). Suma con `saldoFueraCalendario` = `saldoPendiente`. */
  saldoEnCuotas?: number | undefined
  /** Parte del saldo sin cuota: planes sin calendario y costos sin cuota. Es saldo, no cargo del mes. */
  saldoFueraCalendario?: number | undefined
  tieneSinCalendario: boolean
  tieneComprasRegistradas?: boolean | undefined
  cuotasAbiertasMes?: number | undefined
  abonos?: AbonoPasivoItem[] | undefined
  /** Versión vista de la fila `pasivo`, requerida por `editar_pasivo` (C3). */
  seq?: number | undefined
  /** `null` = comportamiento anterior; una fecha = modo mensual libre (C1). */
  pagoLibreDesde?: string | null | undefined
  /** Datos actuales para abrir el formulario de edición. */
  editable?: EdicionPasivo | undefined
  /** Libro de dólares de la tarjeta (E9); ausente/null = sin deuda en dólares. */
  dolares?: { saldoCentavos: CentavosUsd; movimientos: MovimientoDivisaItem[] } | null
}

export type EditarPasivoEntrada = {
  pasivoId: string
  /** `seq` que vio el formulario; uno viejo se rechaza con PT409. */
  baseSeq: number
  nombre?: string
  titularMiembroId?: string | null
  tasa?: null | { tipo: 'EA' | 'MV'; porcentaje: number }
  tarjeta?: null | {
    diaCorte?: number
    diaPago?: number
    ultimos4?: string | null
    cupo?: number | null
    pagoLibre?: boolean
    /** `true` habilita la deuda en dólares; apagarla con saldo ≠ 0 se rechaza (E1). */
    dolares?: boolean
  }
  credito?: null | { entidad?: string; referencia?: string | null }
  deuda?: null | { acreedor?: string }
}

/** Las tres tarjetas: derivadas, nunca guardadas ni sumadas entre sí. */
export type ResumenMes = {
  periodo: string
  /** Σ Compra.monto_total del hogar con `fecha` en el mes (+ personales propias si la vista lo pide). */
  consumoReal: number
  /** Capital de cuotas del mes ya cubierto por PagoDeDeuda (FIFO). */
  capitalPagado: number
  /** Capital de cuotas del mes que aún no salió de caja. */
  capitalPendiente: number
  /** Σ CostoFinanciero del hogar causado en el mes (balde aparte). */
  costoFinanciero: number
}

export type AgendaMes = {
  resumen: ResumenMes
  vencidas: ItemAgenda[]
  pendientes: ItemAgenda[]
  pagadas: ItemAgenda[]
  pasivos?: ItemPasivoSaldo[] | undefined
  categorias?: { id: string; nombre: string }[] | undefined
  /** Dinero pagado en el mes por cuotas, obligaciones y abonos (C8). */
  totalPagadoMes?: number | undefined
  /** Deuda en dólares de las tarjetas visibles, en centavos; se muestra aparte (S3). */
  totalDeudaDolares?: CentavosUsd | undefined
}

export type MedioPagoOpcion = {
  id: string
  nombre: string
  /** `null` = medio del hogar (Cuenta común): no hay aporte individual. */
  duenoMiembroId: string | null
}

/** Borrador de "Registrar pago" de una cuota o de un pago libre a un pasivo. */
export type BorradorPago = {
  pasivoId: string
  /** Enlace declarativo a la cuota que el pago cubre completa; `null` = adelanto o parcial. */
  cuotaId: string | null
  medioId: string | null
  fecha: string
  /** Capital que se aplica (editable: parcial o extraordinario). */
  capital: number
  /**
   * Interés ligado a la cuota. Editable contra el extracto: si cambia frente a
   * la estimación `calculado`, se guarda con `origen='manual'`. `null` = sin tasa.
   */
  interes: number | null
  nota: string
  incluirEnGastos?: boolean | undefined
  categoriaGastoId?: string | null | undefined
  /** Mes que cubre este pago; `null`/ausente = el de `fecha` (C2). */
  periodoCubierto?: string | null | undefined
  /**
   * Parte en dólares del mismo pago (S7). `capital` puede ser 0 si solo se
   * pagan dólares; `montoCop` es el valor en pesos que salió de la cuenta.
   */
  dolares?: { centavos: CentavosUsd; montoCop: number } | null | undefined
}

export type EditarPagoEntrada = {
  pagoId: string
  monto: number
  fecha: string
  medioId: string
  nota: string
  incluirEnGastos: boolean
  categoriaGastoId: string | null
}

export type Aporte = { miembroId: string; monto: number } | null

/** Resultado de evaluar un pago antes de guardarlo (I20). */
export type EvaluacionPago =
  | {
      estado: 'valido'
      monto: number
      /** Pesos que salen de la cuenta: capital/interés + valor COP de los dólares. */
      montoTotalCop: number
      saldoAntes: number
      saldoDespues: number
      capitalAplicado: number
      aporte: Aporte
      /** Saldo en dólares antes del pago (solo si hay parte en dólares). */
      saldoDolaresAntes?: CentavosUsd | null
      /** Saldo en dólares que queda tras el pago (solo si hay parte en dólares). */
      saldoDolaresDespues?: CentavosUsd | null
    }
  /** "▲ Posible pago duplicado": no se puede confirmar ni dividir. */
  | { estado: 'duplicado'; existente: { fecha: string; monto: number; registradoPor: string } }
  /**
   * "▲ Posible pago duplicado o sobrepago": solo con confirmación explícita se
   * divide en `abono` hasta `tope` + `saldo_a_favor` por `excedente`.
   */
  | { estado: 'sobrepago'; monto: number; tope: number; excedente: number; aporte: Aporte }
  /**
   * Tarjeta en modo libre: el pago supera el saldo actual y no se divide (C9).
   * Primero hay que actualizar el saldo.
   */
  | {
      estado: 'actualizar_saldo'
      monto: number
      tope: number
      excedente: number
      /** Fecha del pago que se quiere registrar (C12). */
      fecha: string
      moneda: 'COP'
    }
  | {
      estado: 'actualizar_saldo'
      monto: number
      tope: CentavosUsd
      excedente: CentavosUsd
      /** Fecha del pago que se quiere registrar (C12). */
      fecha: string
      moneda: 'USD'
    }
  | { estado: 'invalido'; campo: 'medio' | 'monto' | 'fecha' | 'interes'; mensaje: string }

export type ResultadoRegistro = { loteId: string; resumen: string }

export type PlanCapitalBorrador =
  | null
  | {
      origen: 'saldo_inicial' | 'desembolso'
      capital: number
      fechaInicio: string
      /** `sin_calendario` por defecto: sin inventar cuotas. */
      calendario: null | { nCuotas: number; fechaPrimeraCuota: string }
    }

export type BorradorPasivo = {
  tipo: 'tarjeta' | 'credito' | 'deuda'
  nombre: string
  ambito: Ambito
  /** Tarjeta y crédito: siempre un miembro. Deuda: miembro u hogar (`null`). */
  titularMiembroId: string | null
  /** `null` = "Sin tasa" (preseleccionado). Porcentaje con decimales, ej. 28.32. */
  tasa: null | { tipo: 'EA' | 'MV'; porcentaje: number }
  tarjeta: null | {
    diaCorte: number
    diaPago: number
    ultimos4: string | null
    cupo: number | null
    /** Tarjeta nueva en modo mensual libre: envía `pago_libre_desde` = hoy. */
    pagoLibre?: boolean | undefined
    /** Tarjeta nueva con deuda en dólares y su saldo inicial (E9). */
    dolares?: { centavos: CentavosUsd; fecha: string } | null | undefined
  }
  credito: null | { entidad: string; referencia: string | null }
  deuda: null | { acreedor: string }
  plan: PlanCapitalBorrador
}

export type ErrorFormulario = { campo: string; mensaje: string }

export type BorradorPagoObligacion = {
  obligacionId: string
  periodo: string
  medioId: string | null
  fecha: string
  monto: number
}

/** Edición o borrado de un pago en dólares (`editar_pago_divisa`, E6). */
export type EditarPagoDivisaEntrada = {
  pagoDivisaId: string
  /** `seq` que vio el formulario; uno viejo se rechaza con PT409. */
  baseSeq: number
  centavos: CentavosUsd
  montoCop: number
  fecha: string
  medioId: string
  periodoCubierto: string | null
  nota: string
  incluirEnGastos: boolean
  categoriaGastoId: string | null
}

export interface ControladorObligaciones {
  /** Agenda y tarjetas del mes; `incluirPersonales` es la preferencia local. */
  cargarMes(periodo: string): Promise<AgendaMes>
  /**
   * Agenda, medios y preferencia derivados del último snapshot (S11): cambiar
   * de mes no vuelve al puerto. Opcional para los dobles de prueba.
   */
  vistaEnCache?(periodo: string): {
    agenda: AgendaMes
    medios: MedioPagoOpcion[]
    incluirPersonales: boolean
  } | null
  leerIncluirPersonales(): Promise<boolean>
  /** Preferencia LOCAL del dispositivo: no se sincroniza y no altera aportes. */
  guardarIncluirPersonales(valor: boolean): Promise<void>
  medios(): Promise<MedioPagoOpcion[]>

  /** Borrador precargado para pagar una cuota completa en su vencimiento. */
  prepararPagoCuota(cuotaId: string): Promise<BorradorPago>
  prepararPagoPasivo(pasivoId: string): Promise<BorradorPago>
  evaluarPago(borrador: BorradorPago): Promise<EvaluacionPago>
  /** `dividirSobrepago` solo tras la confirmación explícita del aviso de sobrepago. */
  registrarPago(borrador: BorradorPago, opciones: { dividirSobrepago: boolean }): Promise<ResultadoRegistro>
  editarPago?(entrada: EditarPagoEntrada): Promise<void>
  eliminarPago?(pagoId: string): Promise<void>

  registrarPagoObligacion(borrador: BorradorPagoObligacion): Promise<ResultadoRegistro>

  /** Equivalencia exacta E.A. ⇄ M.V. para mostrar en el formulario. */
  equivalenciaTasa(tasa: { tipo: 'EA' | 'MV'; porcentaje: number }): { ea: number; mv: number }
  validarPasivo(borrador: BorradorPasivo): ErrorFormulario | null
  crearPasivo(borrador: BorradorPasivo): Promise<ResultadoRegistro>
  /** Edita una obligación existente con la versión que vio el formulario (S1, C3). */
  editarPasivo?(entrada: EditarPasivoEntrada): Promise<void>
  /** Ajusta el saldo al del banco, arriba o abajo, sin contarlo como compra (S6, C4). */
  actualizarSaldo?(entrada: { pasivoId: string; saldoNuevo: number; fecha?: string }): Promise<void>
  /** Actualiza la deuda en dólares de la tarjeta sin contarla como compra (S8, E6). */
  actualizarSaldoDolares?(entrada: { pasivoId: string; saldoNuevo: CentavosUsd; fecha?: string }): Promise<void>
  /** Corrige los dos números de un pago en dólares (E6). */
  editarPagoDolares?(entrada: EditarPagoDivisaEntrada): Promise<void>
  eliminarPagoDolares?(pagoDivisaId: string): Promise<void>
  eliminarPasivo(pasivoId: string): Promise<{ accion: 'eliminado' | 'archivado'; resumen: string }>
}
