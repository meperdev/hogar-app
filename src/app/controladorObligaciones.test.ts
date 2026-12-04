import { describe, expect, it, vi } from 'vitest'
import type { LoteObligaciones } from '../domain/loteObligaciones'
import {
  clavePreferenciaIncluirPersonales,
  crearControladorObligaciones,
  mensajeRechazo,
  type DatosObligaciones,
  type ObligacionesPort,
  type ResultadoEnvio,
} from './controladorObligaciones'
import type { BorradorPasivo } from './obligaciones'

const ALCANCE = { hogarId: 'hogar', miembroId: 'camila' }

function datosBase(): DatosObligaciones {
  return {
    miembros: [{ id: 'santiago', nombre: 'Santiago' }, { id: 'camila', nombre: 'Camila' }],
    categorias: [{ id: 'cat-mercado', nombre: 'Mercado' }, { id: 'cat-arriendo', nombre: 'Arriendo' }],
    medios: [
      { id: 'nequi-camila', nombre: 'Nequi · Camila', owner_miembro_id: 'camila' },
      { id: 'cuenta-comun', nombre: 'Cuenta común · Hogar', owner_miembro_id: null },
    ],
    pasivos: [
      { id: 'visa', tipo: 'tarjeta', nombre: 'Visa', ambito: 'hogar', owner_miembro_id: 'santiago', ultimos_4: '4521' },
      { id: 'visa-camila', tipo: 'tarjeta', nombre: 'Visa personal', ambito: 'personal', owner_miembro_id: 'camila', ultimos_4: '9900' },
    ],
    planes: [
      { id: 'plan', pasivo_id: 'visa', compra_id: 'compra-exito', fecha_inicio: '2026-11-10', capital: 300000, sistema: 'capital_fijo', n_cuotas: 3 },
      { id: 'plan-p', pasivo_id: 'visa-camila', compra_id: null, fecha_inicio: '2026-11-01', capital: 50000, sistema: 'sin_calendario', n_cuotas: null },
    ],
    cuotas: [
      { id: 'c1', plan_id: 'plan', numero: 1, fecha_vencimiento: '2026-11-25', capital: 100000 },
      { id: 'c2', plan_id: 'plan', numero: 2, fecha_vencimiento: '2026-12-25', capital: 100000 },
      { id: 'c3', plan_id: 'plan', numero: 3, fecha_vencimiento: '2027-01-25', capital: 100000 },
    ],
    costos: [
      { id: 'k1', pasivo_id: 'visa', cuota_id: 'c1', monto: 6299, fecha_causacion: '2026-11-25', origen: 'calculado', seq: 41 },
    ],
    pagos: [],
    obligaciones: [
      { id: 'arriendo', nombre: 'Arriendo apartamento', categoria_id: 'cat-arriendo', monto_estimado: 1800000, dia_vencimiento: 5, periodicidad: 'mensual', mes_inicio: '2026-01', activa: true },
    ],
    compras: [
      { id: 'compra-exito', fecha: '2026-11-10', monto_total: 300000, ambito: 'hogar', miembro_id: null, descripcion: 'Mercado Éxito', obligacion_id: null, periodo: null },
      { id: 'compra-personal', fecha: '2026-11-12', monto_total: 140000, ambito: 'personal', miembro_id: 'camila', descripcion: 'Ropa', obligacion_id: null, periodo: null },
      // Recibo de noviembre pagado el 2 de diciembre: agenda de noviembre, gasto de diciembre.
      { id: 'compra-arriendo', fecha: '2026-12-02', monto_total: 1800000, ambito: 'hogar', miembro_id: null, descripcion: 'Arriendo apartamento', obligacion_id: 'arriendo', periodo: '2026-11' },
    ],
  }
}

class PuertoMemoria implements ObligacionesPort {
  enviados: LoteObligaciones[] = []
  respuesta: ResultadoEnvio = { estado: 'aplicado' }
  preferencias = new Map<string, string>()
  ediciones: unknown[] = []
  saldos: unknown[] = []

  constructor(public datos: DatosObligaciones) {}

  async cargar() {
    return structuredClone(this.datos)
  }
  async enviar(lote: LoteObligaciones) {
    this.enviados.push(lote)
    return this.respuesta
  }
  async editarPasivo(entrada: unknown) {
    this.ediciones.push(entrada)
  }
  async actualizarSaldo(entrada: unknown) {
    this.saldos.push(entrada)
    const e = entrada as { pasivoId: string; saldoVisto: number; saldoNuevo: number; planId: string; fecha: string }
    const diferencia = e.saldoNuevo - e.saldoVisto
    if (diferencia > 0) {
      this.datos.planes.push({
        id: e.planId,
        pasivo_id: e.pasivoId,
        compra_id: null,
        fecha_inicio: e.fecha,
        capital: diferencia,
        sistema: 'sin_calendario',
        n_cuotas: null,
      })
    }
  }
  async eliminarPasivo(_pasivoId: string): Promise<{ accion: 'eliminado' | 'archivado' }> {
    return { accion: 'eliminado' }
  }
  async leerPreferencia(clave: string) {
    return this.preferencias.get(clave) ?? null
  }
  async guardarPreferencia(clave: string, valor: string) {
    this.preferencias.set(clave, valor)
  }
}

function montar(datos = datosBase(), ahora = '2026-11-20T15:00:00Z') {
  const port = new PuertoMemoria(datos)
  let n = 0
  const controlador = crearControladorObligaciones({
    port,
    alcance: ALCANCE,
    ahora: () => new Date(ahora),
    nuevoId: () => `id-${++n}`,
  })
  return { port, controlador }
}

const pagoCanonico = { pasivoId: 'visa', cuotaId: 'c1', medioId: 'nequi-camila', fecha: '2026-11-25', capital: 100000, interes: 6299, nota: '' }

describe('agenda del mes', () => {
  it('tres tarjetas derivadas sin doble conteo y agenda por periodo', async () => {
    const { controlador } = montar()
    const agenda = await controlador.cargarMes('2026-11')
    expect(agenda.resumen).toEqual({
      periodo: '2026-11',
      consumoReal: 300000, // la compra a cuotas una sola vez; el arriendo cuenta en diciembre por su fecha
      capitalPagado: 0,
      capitalPendiente: 100000,
      costoFinanciero: 6299,
    })
    const arriendo = agenda.pagadas.find((i) => i.tipo === 'obligacion')
    expect(arriendo).toMatchObject({ nombre: 'Arriendo apartamento', periodo: '2026-11', pago: { fecha: '2026-12-02', monto: 1800000 } })
    const cuota = agenda.pendientes.find((i) => i.tipo === 'cuota')
    expect(cuota).toMatchObject({ cuotaId: 'c1', numero: 1, nCuotas: 3, interes: 6299, interesOrigen: 'calculado', estado: 'pendiente', pasivoNombre: 'Visa ••4521', titular: { tipo: 'miembro', nombre: 'Santiago' } })
    expect((await controlador.cargarMes('2026-12')).resumen.consumoReal).toBe(1800000)
  })

  it('el pago de la cuota mueve capital pagado y nunca el consumo', async () => {
    const d = datosBase()
    d.pagos.push({ id: 'a1', pasivo_id: 'visa', tipo: 'abono', cuota_id: 'c1', monto: 106299, fecha: '2026-11-25', registrado_por: 'camila' })
    const { controlador } = montar(d, '2026-11-26T15:00:00Z')
    const agenda = await controlador.cargarMes('2026-11')
    expect(agenda.resumen).toMatchObject({ consumoReal: 300000, capitalPagado: 100000, capitalPendiente: 0, costoFinanciero: 6299 })
    expect(agenda.pagadas.find((i) => i.tipo === 'cuota')).toMatchObject({ cuotaId: 'c1', pagoEnlazado: { monto: 106299, registradoPor: 'Camila' } })
  })

  it('incluir_personales es una preferencia local que solo suma lo propio', async () => {
    const { controlador, port } = montar()
    expect(await controlador.leerIncluirPersonales()).toBe(false)
    await controlador.guardarIncluirPersonales(true)
    expect(port.preferencias.get(clavePreferenciaIncluirPersonales('camila'))).toBe('true')
    expect((await controlador.cargarMes('2026-11')).resumen.consumoReal).toBe(440000)
  })

  it('una cuota sin pagar después de su vencimiento pasa a vencidas', async () => {
    const { controlador } = montar(datosBase(), '2026-11-28T15:00:00Z')
    const agenda = await controlador.cargarMes('2026-11')
    expect(
      agenda.vencidas.map((i) =>
        i.tipo === 'cuota'
          ? i.cuotaId
          : i.tipo === 'obligacion'
            ? i.obligacionId
            : i.tipo === 'tarjeta'
              ? i.pasivoId
              : i.pagoId,
      ),
    ).toEqual(['c1'])
  })

  it('deriva cualquier mes del último snapshot sin volver al puerto (S11)', async () => {
    const { controlador, port } = montar()
    const cargar = vi.spyOn(port, 'cargar')

    const noviembre = await controlador.cargarMes('2026-11')
    expect(cargar).toHaveBeenCalledTimes(1)

    const diciembre = controlador.vistaEnCache!('2026-12')
    expect(diciembre?.agenda.resumen).toEqual({
      periodo: '2026-12',
      consumoReal: 1800000,
      capitalPagado: 0,
      capitalPendiente: 100000,
      costoFinanciero: 0,
    })
    expect(diciembre?.medios.map((m) => m.id)).toEqual(['nequi-camila', 'cuenta-comun'])
    expect(diciembre?.incluirPersonales).toBe(false)
    expect(controlador.vistaEnCache!('2026-11')?.agenda.resumen).toEqual(noviembre.resumen)
    expect(cargar).toHaveBeenCalledTimes(1)
  })

  it('no tiene vista en caché antes de cargar el mes', () => {
    const { controlador } = montar()
    expect(controlador.vistaEnCache!('2026-11')).toBeNull()
  })
})

describe('registrar pago', () => {
  it('pago canónico: $106.299 baja el saldo de $306.299 a $200.000 y aporta completo a Camila', async () => {
    const { controlador, port } = montar()
    expect(await controlador.prepararPagoCuota('c1')).toEqual({ ...pagoCanonico, medioId: null })
    expect(await controlador.evaluarPago(pagoCanonico)).toEqual({
      estado: 'valido',
      monto: 106299,
      montoTotalCop: 106299,
      saldoAntes: 306299,
      saldoDespues: 200000,
      capitalAplicado: 100000,
      aporte: { miembroId: 'camila', monto: 106299 },
    })
    const r = await controlador.registrarPago(pagoCanonico, { dividirSobrepago: false })
    expect(r.resumen).toBe('Pago registrado: $106.299')
    const [lote] = port.enviados
    expect(lote?.tipo).toBe('pago')
    expect(lote?.filas.pago_de_deuda).toEqual([
      expect.objectContaining({ tipo: 'abono', pasivo_id: 'visa', cuota_id: 'c1', medio_de_pago_id: 'nequi-camila', monto: 106299, fecha: '2026-11-25' }),
    ])
    expect(lote?.filas.costo_financiero).toBeUndefined()
  })

  it('el aporte depende del libro y del medio, no del FIFO', async () => {
    const { controlador } = montar()
    const comun = await controlador.evaluarPago({ ...pagoCanonico, medioId: 'cuenta-comun' })
    expect(comun).toMatchObject({ estado: 'valido', monto: 106299, aporte: null })
    const personal = await controlador.evaluarPago({ pasivoId: 'visa-camila', cuotaId: null, medioId: 'nequi-camila', fecha: '2026-11-20', capital: 20000, interes: null, nota: '' })
    expect(personal).toMatchObject({ estado: 'valido', aporte: null })
  })

  it('interés corregido contra el extracto: el saldo causado usa el nuevo monto y el lote lo deja manual', async () => {
    const { controlador, port } = montar()
    const corregido = { ...pagoCanonico, interes: 7000 }
    expect(await controlador.evaluarPago(corregido)).toMatchObject({ estado: 'valido', monto: 107000, saldoAntes: 307000, saldoDespues: 200000 })
    await controlador.registrarPago(corregido, { dividirSobrepago: false })
    // El servidor aplica la corrección con el seq visto y la guarda con origen='manual'.
    expect(port.enviados[0]?.filas.costo_financiero).toEqual([{ id: 'k1', base_seq: 41, monto: 7000 }])
  })

  it('pasivo sin tasa: un interés del extracto entra como costo manual nuevo', async () => {
    const { controlador, port } = montar()
    await controlador.registrarPago({ pasivoId: 'visa-camila', cuotaId: null, medioId: 'nequi-camila', fecha: '2026-11-20', capital: 20000, interes: 1500, nota: '' }, { dividirSobrepago: false })
    expect(port.enviados[0]?.filas.costo_financiero).toEqual([
      expect.objectContaining({ tipo: 'interes', monto: 1500, origen: 'manual', pasivo_id: 'visa-camila', fecha_causacion: '2026-11-20' }),
    ])
    expect(port.enviados[0]?.filas.pago_de_deuda?.[0]).toMatchObject({ monto: 21500 })
  })

  it('posible pago duplicado: no se confirma ni se divide', async () => {
    const d = datosBase()
    d.pagos.push({ id: 'a1', pasivo_id: 'visa', tipo: 'abono', cuota_id: 'c1', monto: 106299, fecha: '2026-11-25', registrado_por: 'santiago' })
    const { controlador, port } = montar(d)
    expect(await controlador.evaluarPago(pagoCanonico)).toEqual({
      estado: 'duplicado',
      existente: { fecha: '2026-11-25', monto: 106299, registradoPor: 'Santiago' },
    })
    await expect(controlador.registrarPago(pagoCanonico, { dividirSobrepago: true })).rejects.toThrow('▲ Posible pago duplicado')
    expect(port.enviados).toHaveLength(0)
    // Como adelanto sin cuota sí se evalúa contra el tope.
    expect(await controlador.evaluarPago({ ...pagoCanonico, cuotaId: null, interes: null, fecha: '2026-11-26' })).toMatchObject({ estado: 'valido', monto: 100000, saldoAntes: 200000, saldoDespues: 100000 })
  })

  it('sobrepago: solo con confirmación se divide en abono hasta el tope y saldo a favor', async () => {
    const d = datosBase()
    d.pagos.push({ id: 'a1', pasivo_id: 'visa', tipo: 'abono', cuota_id: 'c1', monto: 106299, fecha: '2026-11-25', registrado_por: 'santiago' })
    const { controlador, port } = montar(d)
    const b = { ...pagoCanonico, cuotaId: null, fecha: '2026-11-26', capital: 250000, interes: null }
    expect(await controlador.evaluarPago(b)).toEqual({
      estado: 'sobrepago', monto: 250000, tope: 200000, excedente: 50000, aporte: { miembroId: 'camila', monto: 200000 },
    })
    await expect(controlador.registrarPago(b, { dividirSobrepago: false })).rejects.toThrow('▲ Posible pago duplicado o sobrepago')
    await controlador.registrarPago(b, { dividirSobrepago: true })
    expect(port.enviados[0]?.filas.pago_de_deuda).toEqual([
      expect.objectContaining({ tipo: 'abono', monto: 200000, cuota_id: null }),
      expect.objectContaining({ tipo: 'saldo_a_favor', monto: 50000, cuota_id: null }),
    ])
  })

  it('un pago parcial no puede enlazar la cuota', async () => {
    const { controlador } = montar()
    expect(await controlador.evaluarPago({ ...pagoCanonico, capital: 60000, interes: null })).toMatchObject({ estado: 'invalido', campo: 'monto' })
  })

  it('traduce los rechazos del servidor', async () => {
    const { controlador, port } = montar()
    port.respuesta = { estado: 'rechazado', motivo: 'duplicado', detalle: 'pago_de_deuda_cuota_key' }
    await expect(controlador.registrarPago(pagoCanonico, { dividirSobrepago: false })).rejects.toThrow('▲ Posible pago duplicado')
    expect(mensajeRechazo({ motivo: 'invalido', detalle: 'el abono supera el saldo causado a su fecha' })).toBe('▲ Posible pago duplicado o sobrepago')
    expect(mensajeRechazo({ motivo: 'conflicto' })).toContain('otro dispositivo')
    expect(mensajeRechazo({ motivo: 'duplicado', detalle: 'lote_id usado por otra operación' })).toBe(
      'Ese envío ya se usó en otra operación. Intenta de nuevo.',
    )
  })
})

describe('obligación recurrente', () => {
  it('pagarla crea una compra del hogar con su periodo y su categoría', async () => {
    const { controlador, port } = montar()
    await controlador.registrarPagoObligacion({ obligacionId: 'arriendo', periodo: '2026-12', medioId: 'nequi-camila', fecha: '2026-12-05', monto: 1800000 })
    expect(port.enviados[0]).toMatchObject({ tipo: 'pago_obligacion' })
    expect(port.enviados[0]?.filas.compra).toEqual([
      expect.objectContaining({ obligacion_id: 'arriendo', periodo: '2026-12', categoria_id: 'cat-arriendo', ambito: 'hogar', monto_total: 1800000, fecha: '2026-12-05' }),
    ])
  })
})

describe('alta de pasivo', () => {
  const base: BorradorPasivo = {
    tipo: 'deuda', nombre: 'Préstamo remodelación cocina', ambito: 'hogar', titularMiembroId: null, tasa: null,
    tarjeta: null, credito: null, deuda: { acreedor: 'Almacén El Hogar' },
    plan: { origen: 'desembolso', capital: 2000000, fechaInicio: '2026-11-10', calendario: null },
  }

  it('deuda del hogar sin tasa con desembolso sin calendario aparece en pasivos y prepara abono libre', async () => {
    const { controlador, port } = montar()
    expect(controlador.validarPasivo(base)).toBeNull()
    await controlador.crearPasivo(base)
    const f = port.enviados[0]?.filas
    expect(f?.pasivo?.[0]).toMatchObject({ tipo: 'deuda', owner_tipo: 'hogar', owner_miembro_id: null, tasa_tipo: null, tasa_ppm: null })
    expect(f?.deuda?.[0]).toMatchObject({ acreedor: 'Almacén El Hogar' })
    expect(f?.plan_de_cuotas?.[0]).toMatchObject({ origen: 'desembolso', sistema: 'sin_calendario', n_cuotas: null, fecha_primera_cuota: null })
    expect(f?.cuota).toBeUndefined()

    const pasivoId = String(f!.pasivo![0]!.id)
    const planId = String(f!.plan_de_cuotas![0]!.id)
    port.datos.pasivos.push({ id: pasivoId, tipo: 'deuda', nombre: 'Cuenta pendiente Kiroi', ambito: 'hogar', owner_miembro_id: null, ultimos_4: null })
    port.datos.planes.push({ id: planId, pasivo_id: pasivoId, compra_id: null, fecha_inicio: '2026-11-10', capital: 1_426_000, sistema: 'sin_calendario', n_cuotas: null })

    const agenda = await controlador.cargarMes('2026-11')
    expect(agenda.pasivos).toContainEqual(expect.objectContaining({
      pasivoId, nombre: 'Cuenta pendiente Kiroi', saldoPendiente: 1_426_000, tieneSinCalendario: true, cuotasAbiertasMes: 0,
      saldoEnCuotas: 0, saldoFueraCalendario: 1_426_000,
    }))
    // La Visa del fixture tiene todo su saldo en cuotas programadas.
    expect(agenda.pasivos).toContainEqual(expect.objectContaining({
      pasivoId: 'visa', saldoPendiente: 306_299, saldoEnCuotas: 306_299, saldoFueraCalendario: 0,
    }))
    const borradorAbono = await controlador.prepararPagoPasivo(pasivoId)
    expect(borradorAbono).toMatchObject({ pasivoId, cuotaId: null, capital: 0, interes: null })

    const eliminacion = await controlador.eliminarPasivo(pasivoId)
    expect(eliminacion).toEqual({ accion: 'eliminado', resumen: 'Obligación eliminada' })
  })

  it('crédito con saldo inicial, tasa E.A. exacta y calendario conocido', async () => {
    const { controlador, port } = montar()
    expect(controlador.equivalenciaTasa({ tipo: 'EA', porcentaje: 28.32 }).mv).toBeCloseTo(2.0997, 4)
    await controlador.crearPasivo({
      ...base, tipo: 'credito', nombre: 'Crédito libre inversión', titularMiembroId: 'santiago', deuda: null,
      credito: { entidad: 'Banco', referencia: null }, tasa: { tipo: 'EA', porcentaje: 28.32 },
      plan: { origen: 'saldo_inicial', capital: 100000, fechaInicio: '2026-11-01', calendario: { nCuotas: 3, fechaPrimeraCuota: '2026-12-31' } },
    })
    const f = port.enviados[0]?.filas
    expect(f?.pasivo?.[0]).toMatchObject({ owner_tipo: 'miembro', tasa_tipo: 'EA', tasa_ppm: 283200 })
    expect(f?.plan_de_cuotas?.[0]).toMatchObject({ origen: 'saldo_inicial', sistema: 'capital_fijo', n_cuotas: 3, tasa_ppm: 283200 })
    expect(f?.cuota?.map((c) => [c.fecha_vencimiento, c.capital])).toEqual([
      ['2026-12-31', 33334], ['2027-01-31', 33333], ['2027-02-28', 33333],
    ])
  })

  it('una tarjeta nueva en modo libre envía pago_libre_desde con la fecha de hoy', async () => {
    const { controlador, port } = montar()
    const tarjeta: BorradorPasivo = {
      ...base,
      tipo: 'tarjeta',
      nombre: 'Visa libre',
      deuda: null,
      plan: null,
      titularMiembroId: 'santiago',
      tarjeta: { diaCorte: 20, diaPago: 25, ultimos4: '7777', cupo: null, pagoLibre: true },
    }
    await controlador.crearPasivo(tarjeta)
    expect(port.enviados[0]?.filas.tarjeta?.[0]).toMatchObject({ pago_libre_desde: '2026-11-20' })

    await controlador.crearPasivo({ ...tarjeta, tarjeta: { ...tarjeta.tarjeta!, pagoLibre: false } })
    expect(port.enviados[1]?.filas.tarjeta?.[0]).toMatchObject({ pago_libre_desde: null })
  })

  it('política de fase 1: tarjeta de un miembro y sin desembolso', () => {
    const { controlador } = montar()
    const tarjeta: BorradorPasivo = {
      ...base, tipo: 'tarjeta', nombre: 'Visa', deuda: null, plan: null,
      tarjeta: { diaCorte: 15, diaPago: 25, ultimos4: '4521', cupo: null },
    }
    expect(controlador.validarPasivo(tarjeta)?.campo).toBe('titular')
    expect(controlador.validarPasivo({ ...tarjeta, titularMiembroId: 'santiago' })).toBeNull()
    expect(controlador.validarPasivo({ ...tarjeta, titularMiembroId: 'santiago', plan: base.plan })?.mensaje).toContain('no recibe desembolsos')
  })
})

function datosConTarjetaLibre(opciones: {
  saldo?: number
  pagoLibreDesde?: string | null
  ambito?: 'hogar' | 'personal'
  pagos?: DatosObligaciones['pagos']
} = {}): DatosObligaciones {
  const saldo = opciones.saldo ?? 100_000
  return {
    ...datosBase(),
    pasivos: [
      ...datosBase().pasivos,
      {
        id: 'visa-libre',
        tipo: 'tarjeta',
        nombre: 'Visa libre',
        ambito: opciones.ambito ?? 'hogar',
        owner_miembro_id: opciones.ambito === 'personal' ? 'camila' : 'santiago',
        ultimos_4: '7777',
        seq: 9,
        tasa_tipo: 'EA',
        tasa_ppm: 283_200,
        dia_corte: 20,
        dia_pago: 25,
        cupo: 2_000_000,
        pago_libre_desde: opciones.pagoLibreDesde === undefined ? '2026-11-01' : opciones.pagoLibreDesde,
      },
    ],
    planes: [
      ...datosBase().planes,
      { id: 'plan-libre', pasivo_id: 'visa-libre', compra_id: null, fecha_inicio: '2026-11-01', capital: saldo, sistema: 'sin_calendario', n_cuotas: null },
    ],
    pagos: opciones.pagos ?? [],
  }
}

describe('tarjetas con pago mensual libre', () => {
  it('un pago del 30 de noviembre que cubre diciembre cuenta en noviembre y marca diciembre pagada', async () => {
    const datos = datosConTarjetaLibre({
      pagos: [{
        id: 'a1',
        pasivo_id: 'visa-libre',
        tipo: 'abono',
        cuota_id: null,
        monto: 100_000,
        fecha: '2026-11-30',
        registrado_por: 'santiago',
        periodo_cubierto: '2026-12',
      }],
    })
    const { controlador } = montar(datos, '2026-12-03T15:00:00Z')

    const noviembre = await controlador.cargarMes('2026-11')
    expect(noviembre.totalPagadoMes).toBe(100_000)
    expect(noviembre.pagadas.find((i) => i.tipo === 'abono')).toMatchObject({
      tipo: 'abono',
      pagoId: 'a1',
      periodoCubierto: '2026-12',
      monto: 100_000,
      estado: 'pagada',
    })
    expect(noviembre.pagadas.find((i) => i.tipo === 'tarjeta')).toBeUndefined()

    const diciembre = await controlador.cargarMes('2026-12')
    const tarjetaDiciembre = diciembre.pagadas.find((i) => i.tipo === 'tarjeta')
    expect(tarjetaDiciembre).toMatchObject({
      tipo: 'tarjeta',
      pasivoId: 'visa-libre',
      periodo: '2026-12',
      fechaVencimiento: '2026-12-25',
      estado: 'pagada',
      montoPagado: 100_000,
      saldoPendiente: 0,
    })
    // El abono ya contó en noviembre; en diciembre solo queda el arriendo pagado el 2.
    expect(diciembre.totalPagadoMes).toBe(1_800_000)
  })

  it('la tarjeta libre sin pago aparece pendiente o vencida y sin monto inventado', async () => {
    const { controlador } = montar(datosConTarjetaLibre(), '2026-12-03T15:00:00Z')
    const pendiente = await controlador.cargarMes('2026-12')
    expect(pendiente.pendientes.find((i) => i.tipo === 'tarjeta')).toMatchObject({
      fechaVencimiento: '2026-12-25',
      estado: 'pendiente',
      montoPagado: 0,
    })

    const { controlador: vencido } = montar(datosConTarjetaLibre(), '2026-12-26T15:00:00Z')
    expect((await vencido.cargarMes('2026-12')).vencidas.find((i) => i.tipo === 'tarjeta')).toMatchObject({
      estado: 'vencida',
    })
  })

  it('no muestra vencida la primera mensualidad anterior a pago_libre_desde', async () => {
    const { controlador } = montar(
      datosConTarjetaLibre({ pagoLibreDesde: '2026-12-20' }),
      '2026-12-25T15:00:00Z',
    )
    expect((await controlador.cargarMes('2026-12')).vencidas.find((i) => i.tipo === 'tarjeta')).toBeUndefined()
  })

  it('la tarjeta personal solo aparece cuando la preferencia está activa', async () => {
    const { controlador } = montar(
      datosConTarjetaLibre({ ambito: 'personal' }),
      '2026-12-03T15:00:00Z',
    )
    expect((await controlador.cargarMes('2026-12')).pendientes.find((i) => i.tipo === 'tarjeta')).toBeUndefined()
    await controlador.guardarIncluirPersonales(true)
    expect((await controlador.cargarMes('2026-12')).pendientes.find((i) => i.tipo === 'tarjeta')).toMatchObject({
      pasivoId: 'visa-libre',
    })
  })

  it('un pago por encima del saldo pide actualizar el saldo y no se divide ni con confirmación', async () => {
    const { controlador, port } = montar(datosConTarjetaLibre({ saldo: 50_000 }), '2026-12-03T15:00:00Z')
    const borrador = {
      pasivoId: 'visa-libre',
      cuotaId: null,
      medioId: 'nequi-camila',
      fecha: '2026-12-03',
      capital: 60_000,
      interes: null,
      nota: '',
    }
    expect(await controlador.evaluarPago(borrador)).toEqual({
      estado: 'actualizar_saldo', moneda: 'COP', monto: 60_000, tope: 50_000, excedente: 10_000, fecha: '2026-12-03',
    })
    await expect(controlador.registrarPago(borrador, { dividirSobrepago: true })).rejects.toThrow(
      /[Aa]ctualiza el saldo/,
    )
    expect(port.enviados).toHaveLength(0)
  })

  it('un pago retroactivo se limita a la deuda a su fecha; actualizar el saldo lo deja válido (C12)', async () => {
    const datos = datosConTarjetaLibre({ saldo: 100_000 })
    const plan = datos.planes.find((p) => p.id === 'plan-libre')
    if (plan) plan.fecha_inicio = '2026-12-02'
    const { controlador, port } = montar(datos, '2026-12-03T15:00:00Z')
    const borrador = {
      pasivoId: 'visa-libre',
      cuotaId: null,
      medioId: 'nequi-camila',
      fecha: '2026-12-02',
      capital: 150_000,
      interes: null,
      nota: '',
    }

    expect(await controlador.evaluarPago(borrador)).toMatchObject({
      estado: 'actualizar_saldo', moneda: 'COP', tope: 100_000, excedente: 50_000, fecha: '2026-12-02',
    })

    await controlador.actualizarSaldo!({
      pasivoId: 'visa-libre',
      saldoNuevo: 150_000,
      fecha: '2026-12-02',
    })
    expect(port.saldos[0]).toMatchObject({ saldoVisto: 100_000, saldoNuevo: 150_000, fecha: '2026-12-02' })

    expect(await controlador.evaluarPago(borrador)).toMatchObject({ estado: 'valido', monto: 150_000 })
    await controlador.registrarPago(borrador, { dividirSobrepago: false })
    // El puerto de prueba no aplica el lote: se refleja el pago para leer el mes.
    port.datos.pagos.push({
      id: 'pago-dic', pasivo_id: 'visa-libre', tipo: 'abono', cuota_id: null,
      monto: 150_000, fecha: '2026-12-02', registrado_por: 'camila',
    })
    const diciembre = await controlador.cargarMes('2026-12')
    expect(diciembre.pagadas.find((i) => i.tipo === 'tarjeta')).toMatchObject({
      estado: 'pagada', montoPagado: 150_000,
    })

    await expect(
      controlador.actualizarSaldo!({ pasivoId: 'visa-libre', saldoNuevo: 1, fecha: '2026-12-04' }),
    ).rejects.toThrow(/futura/)
  })

  it('un pago del 2 con saldo del 3 se limita a cero y deja el saldo final en 5.000.000 (C12)', async () => {
    const datos = datosConTarjetaLibre({ saldo: 5_000_000 })
    const plan = datos.planes.find((p) => p.id === 'plan-libre')
    if (plan) plan.fecha_inicio = '2026-12-03'
    const { controlador, port } = montar(datos, '2026-12-03T15:00:00Z')
    const borrador = {
      pasivoId: 'visa-libre',
      cuotaId: null,
      medioId: 'nequi-camila',
      fecha: '2026-12-02',
      capital: 850_000,
      interes: null,
      nota: '',
    }

    expect(await controlador.evaluarPago(borrador)).toMatchObject({
      estado: 'actualizar_saldo', moneda: 'COP', tope: 0, excedente: 850_000, fecha: '2026-12-02',
    })

    await controlador.actualizarSaldo!({
      pasivoId: 'visa-libre',
      saldoNuevo: 5_850_000,
      fecha: '2026-12-02',
    })
    expect(port.saldos[0]).toMatchObject({
      saldoVisto: 5_000_000, saldoNuevo: 5_850_000, fecha: '2026-12-02',
    })

    expect(await controlador.evaluarPago(borrador)).toMatchObject({ estado: 'valido' })
    await controlador.registrarPago(borrador, { dividirSobrepago: false })
    port.datos.pagos.push({
      id: 'pago-dic2', pasivo_id: 'visa-libre', tipo: 'abono', cuota_id: null,
      monto: 850_000, fecha: '2026-12-02', registrado_por: 'camila',
    })
    const diciembre = await controlador.cargarMes('2026-12')
    expect(diciembre.pagadas.find((i) => i.tipo === 'tarjeta')).toMatchObject({
      estado: 'pagada', saldoPendiente: 5_000_000,
    })
  })

  it('un pago del 2 no puede superar el saldo actual aunque a esa fecha hubiera más (C12)', async () => {
    const datos = datosConTarjetaLibre({
      saldo: 1_000_000,
      pagos: [{
        id: 'pago-dic3', pasivo_id: 'visa-libre', tipo: 'abono', cuota_id: null,
        monto: 900_000, fecha: '2026-12-03', registrado_por: 'camila',
      }],
    })
    const plan = datos.planes.find((p) => p.id === 'plan-libre')
    if (plan) plan.fecha_inicio = '2026-12-01'
    const { controlador } = montar(datos, '2026-12-03T15:00:00Z')

    expect(await controlador.evaluarPago({
      pasivoId: 'visa-libre',
      cuotaId: null,
      medioId: 'nequi-camila',
      fecha: '2026-12-02',
      capital: 500_000,
      interes: null,
      nota: '',
    })).toMatchObject({ estado: 'actualizar_saldo', tope: 100_000, excedente: 400_000, fecha: '2026-12-02' })
  })

  it('el lote del abono guarda el mes que cubre', async () => {
    const { controlador, port } = montar(datosConTarjetaLibre(), '2026-12-03T15:00:00Z')
    await controlador.registrarPago({
      pasivoId: 'visa-libre',
      cuotaId: null,
      medioId: 'nequi-camila',
      fecha: '2026-11-30',
      capital: 50_000,
      interes: null,
      nota: '',
      periodoCubierto: '2026-12',
    }, { dividirSobrepago: false })
    expect(port.enviados[0]?.filas.pago_de_deuda?.[0]).toMatchObject({
      tipo: 'abono', monto: 50_000, periodo_cubierto: '2026-12',
    })
  })

  it('el borrador de pago de una tarjeta libre no lo cuenta en Gastos', async () => {
    const { controlador } = montar(datosConTarjetaLibre(), '2026-12-03T15:00:00Z')
    const borrador = await controlador.prepararPagoPasivo('visa-libre')
    expect(borrador.incluirEnGastos).toBeUndefined()
    expect(borrador.categoriaGastoId).toBeUndefined()
  })

  it('editar un pasivo usa la versión vista y actualizar saldo usa el saldo visto y la fecha de hoy', async () => {
    const { controlador, port } = montar(datosConTarjetaLibre(), '2026-12-03T15:00:00Z')
    await controlador.editarPasivo!({
      pasivoId: 'visa-libre',
      baseSeq: 9,
      nombre: 'Visa renombrada',
      tarjeta: { diaPago: 28, pagoLibre: true },
    })
    expect(port.ediciones).toEqual([{
      pasivoId: 'visa-libre',
      baseSeq: 9,
      nombre: 'Visa renombrada',
      tarjeta: { diaPago: 28, pagoLibre: true },
    }])

    await controlador.actualizarSaldo!({ pasivoId: 'visa-libre', saldoNuevo: 150_000 })
    expect(port.saldos).toEqual([{
      pasivoId: 'visa-libre',
      saldoVisto: 100_000,
      saldoNuevo: 150_000,
      fecha: '2026-12-03',
      planId: expect.any(String),
    }])
  })

  it('el total pagado es pagos y obligaciones por fecha, nunca capital FIFO (C11)', async () => {
    const datos = datosBase()
    datos.pagos.push({
      id: 'a-cuota', pasivo_id: 'visa', tipo: 'abono', cuota_id: 'c1', monto: 106_299, fecha: '2026-11-25', registrado_por: 'camila',
    })
    const { controlador } = montar(datos, '2026-11-26T15:00:00Z')
    const noviembre = await controlador.cargarMes('2026-11')
    // El pago enlazado cuenta una vez por su fecha; no se suma el capital FIFO.
    expect(noviembre.resumen.capitalPagado).toBe(100_000)
    expect(noviembre.totalPagadoMes).toBe(106_299)
    const diciembre = await controlador.cargarMes('2026-12')
    expect(diciembre.totalPagadoMes).toBe(1_800_000)
  })

  it('un abono libre que el FIFO aplica a una cuota no se cuenta dos veces (C11)', async () => {
    const datos = datosBase()
    // Abono sin cuota: el FIFO cubre c1, pero el total solo cuenta el pago.
    datos.pagos.push({
      id: 'a-libre', pasivo_id: 'visa', tipo: 'abono', cuota_id: null, monto: 100_000, fecha: '2026-11-20', registrado_por: 'camila',
    })
    const { controlador } = montar(datos, '2026-11-21T15:00:00Z')
    const noviembre = await controlador.cargarMes('2026-11')
    expect(noviembre.resumen.capitalPagado).toBe(93_701)
    expect(noviembre.totalPagadoMes).toBe(100_000)
  })
})
