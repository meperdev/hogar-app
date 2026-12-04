import { esFechaCivil } from '../domain/fechas'
import type { CentavosUsd } from '../domain/dolares'
import { calcularResumenGastos, type FiltroAmbitoGastos } from '../domain/gastos'
import { esPesos } from '../domain/pesos'
import type { AlcanceCompra } from './compraRapida'
import { clavePreferenciaIncluirPersonales } from './controladorObligaciones'
import {
  ErrorGastos,
  type ControladorGastos,
  type EditarCompraEntrada,
  type EditarPagoEntrada,
  type VistaGastosMes,
} from './gastos'

export type DatosGastos = {
  compras: Array<{
    id: string
    fecha: string
    creado_en?: string | undefined
    descripcion: string
    monto_total: number
    categoria_id: string
    ambito: 'hogar' | 'personal'
    miembro_id: string | null
    pago_tipo: 'contado' | 'financiado'
    medio_de_pago_id: string | null
    financiada_por_pasivo_id: string | null
    obligacion_id: string | null
    registrado_por: string
    origen: 'manual' | 'qr' | 'ocr' | 'correo'
  }>
  categorias: Array<{
    id: string
    nombre: string
    icono: string | null
    orden: number
    activa: boolean
  }>
  medios: Array<{
    id: string
    nombre: string
    tipo: 'efectivo' | 'cuenta'
    owner_miembro_id?: string | null | undefined
    activo: boolean
    orden?: number | undefined
    marca?: string | null | undefined
  }>
  /** Comercios y su logo elegido. Ausente en copias locales anteriores. */
  comercios?: Array<{ nombre: string; activo: boolean; marca: string | null }> | undefined
  pasivos: Array<{
    id: string
    nombre: string
    tipo: 'tarjeta' | 'credito' | 'deuda'
    ambito?: 'hogar' | 'personal' | undefined
    owner_miembro_id?: string | null | undefined
  }>
  planes: Array<{
    compra_id: string | null
    pasivo_id: string
    n_cuotas: number | null
  }>
  pagosDeuda?: Array<{
    id: string
    pasivo_id: string
    tipo: 'abono' | 'saldo_a_favor'
    monto: number
    fecha: string
    medio_de_pago_id: string | null
    registrado_por: string
    nota: string | null
    incluir_en_gastos?: boolean | undefined
    categoria_gasto_id?: string | null | undefined
    creado_en?: string | undefined
  }> | undefined
  miembros: Array<{
    id: string
    nombre: string
  }>
  /** Movimientos de dólares visibles; ausente en una base o copia vieja (E12). */
  movimientosDivisa?: Array<{
    id: string
    pasivo_id: string
    tipo: 'saldo' | 'compra' | 'pago'
    fecha: string
    centavos: CentavosUsd
    monto_cop: number | null
    compra_id?: string | null | undefined
    medio_de_pago_id?: string | null | undefined
    periodo_cubierto?: string | null | undefined
    nota?: string | null | undefined
    incluir_en_gastos?: boolean | undefined
    categoria_gasto_id?: string | null | undefined
    registrado_por: string
    creado_en?: string | undefined
  }> | undefined
}

export interface GastosPort {
  cargar(): Promise<{ datos: DatosGastos; sinConexion: boolean }>
  editarCompra(entrada: EditarCompraEntrada): Promise<void>
  anularCompra(compraId: string): Promise<void>
  editarAbono?(entrada: EditarPagoEntrada): Promise<void>
  eliminarAbono?(pagoId: string): Promise<void>
  leerPreferencia(clave: string): Promise<string | null>
  guardarPreferencia(clave: string, valor: string): Promise<void>
}

/**
 * Busca el logo elegido para una compra. La compra guarda "Comercio" o
 * "Comercio · nota", así que el texto debe empezar por el nombre completo.
 */
function crearBuscadorDeMarca(comercios: NonNullable<DatosGastos['comercios']>) {
  // Un comercio activo manda sobre uno archivado con el mismo nombre.
  const porNombre = new Map(
    [...comercios]
      .sort((a, b) => Number(a.activo) - Number(b.activo))
      .map((c) => [c.nombre.trim().toLowerCase(), c.marca]),
  )
  // El nombre más largo va primero: "Uber Eats" antes que "Uber".
  const lista = [...porNombre].sort(([a], [b]) => b.length - a.length)
  return (descripcion: string): string | null => {
    const texto = descripcion.trim().toLowerCase()
    const encontrado = lista.find(
      ([nombre]) => texto.startsWith(nombre) && !/^[\p{L}\p{N}]/u.test(texto.slice(nombre.length)),
    )
    return encontrado?.[1] ?? null
  }
}

export function crearControladorGastos(d: {
  port: GastosPort
  alcance: AlcanceCompra
}): ControladorGastos {
  // Shared with Balance and Obligaciones (S10): one preference per member.
  const clavePersonales = clavePreferenciaIncluirPersonales(d.alcance.miembroId)
  let incluirPersonalesConocido: boolean | null = null
  // Last raw snapshot (S11): every period/scope view is derived from it, so
  // switching never goes back to the port while the snapshot is usable.
  let instantanea: { datos: DatosGastos; sinConexion: boolean } | null = null

  function esPagoEnDolares(pagoId: string): boolean {
    return (instantanea?.datos.movimientosDivisa ?? []).some(
      (movimiento) => movimiento.id === pagoId && movimiento.tipo === 'pago',
    )
  }

  function derivarVista(
    { datos, sinConexion }: { datos: DatosGastos; sinConexion: boolean },
    periodo: string,
    ambito: FiltroAmbitoGastos,
  ): VistaGastosMes {
    const pasivosPorId = new Map(datos.pasivos.map((p) => [p.id, p]))
    const movimientos = datos.movimientosDivisa ?? []
    const centavosPorCompra = new Map(
      movimientos
        .filter((movimiento) => movimiento.tipo === 'compra' && movimiento.compra_id != null)
        .map((movimiento) => [movimiento.compra_id as string, movimiento.centavos]),
    )
    const pasivoPorCompra = new Map(
      movimientos
        .filter((movimiento) => movimiento.tipo === 'compra' && movimiento.compra_id != null)
        .map((movimiento) => [movimiento.compra_id as string, movimiento.pasivo_id]),
    )
    const pagosDivisa = movimientos
      .filter((movimiento) => movimiento.tipo === 'pago' && movimiento.monto_cop !== null)
      .flatMap((movimiento) => {
        const pasivo = pasivosPorId.get(movimiento.pasivo_id)
        if (!pasivo) return []
        return [{
          id: movimiento.id,
          pasivoId: movimiento.pasivo_id,
          pasivoNombre: pasivo.nombre,
          pasivoTipo: pasivo.tipo,
          pasivoAmbito: pasivo.ambito ?? 'hogar',
          pasivoOwnerMiembroId: pasivo.owner_miembro_id ?? null,
          tipo: 'abono' as const,
          monto: movimiento.monto_cop ?? 0,
          fecha: movimiento.fecha,
          medioDePagoId: movimiento.medio_de_pago_id ?? null,
          registradoPor: movimiento.registrado_por,
          nota: movimiento.nota ?? null,
          incluirEnGastos: Boolean(movimiento.incluir_en_gastos),
          categoriaGastoId: movimiento.categoria_gasto_id ?? null,
          creadoEn: movimiento.creado_en,
          centavosUsd: movimiento.centavos,
        }]
      })
    const pagosDeuda = (datos.pagosDeuda ?? []).flatMap((pg) => {
      const pasivo = pasivosPorId.get(pg.pasivo_id)
      if (!pasivo) return []
      return [{
        id: pg.id,
        pasivoId: pg.pasivo_id,
        pasivoNombre: pasivo.nombre,
        pasivoTipo: pasivo.tipo,
        pasivoAmbito: pasivo.ambito ?? 'hogar',
        pasivoOwnerMiembroId: pasivo.owner_miembro_id ?? null,
        tipo: pg.tipo,
        monto: pg.monto,
        fecha: pg.fecha,
        medioDePagoId: pg.medio_de_pago_id,
        registradoPor: pg.registrado_por,
        nota: pg.nota,
        incluirEnGastos: Boolean(pg.incluir_en_gastos),
        categoriaGastoId: pg.categoria_gasto_id ?? null,
        creadoEn: pg.creado_en,
      }]
    }).concat(pagosDivisa)
    const resumen = calcularResumenGastos({
      periodo,
      actorId: d.alcance.miembroId,
      ambito,
      compras: datos.compras.map((c) => ({
        id: c.id,
        fecha: c.fecha,
        creadoEn: c.creado_en,
        descripcion: c.descripcion,
        montoTotal: c.monto_total,
        categoriaId: c.categoria_id,
        ambito: c.ambito,
        miembroId: c.miembro_id,
        pagoTipo: c.pago_tipo,
        medioDePagoId: c.medio_de_pago_id,
        financiadaPorPasivoId: c.financiada_por_pasivo_id,
        obligacionId: c.obligacion_id,
        registradoPor: c.registrado_por,
        origen: c.origen,
        ...(centavosPorCompra.has(c.id) ? { centavosUsd: centavosPorCompra.get(c.id) } : {}),
        ...(pasivoPorCompra.has(c.id) ? { pasivoUsdId: pasivoPorCompra.get(c.id) } : {}),
      })),
      categorias: datos.categorias,
      medios: datos.medios.map((m) => ({
        id: m.id,
        nombre: m.nombre,
        tipo: m.tipo,
        ownerMiembroId: m.owner_miembro_id,
        activo: m.activo,
        orden: m.orden,
      })),
      pasivos: datos.pasivos,
      planes: datos.planes.flatMap((pl) =>
        pl.compra_id
          ? [{ compraId: pl.compra_id, pasivoId: pl.pasivo_id, nCuotas: pl.n_cuotas }]
          : [],
      ),
      miembros: datos.miembros,
      pagosDeuda,
    })
    const marcaPorMedio = new Map(datos.medios.map((m) => [m.id, m.marca]))
    const marcaDeCompra = crearBuscadorDeMarca(datos.comercios ?? [])
    return {
      ...resumen,
      movimientos: resumen.movimientos.map((movimiento) => {
        const marca = movimiento.esAbonoDeuda ? null : marcaDeCompra(movimiento.descripcion)
        return marca ? { ...movimiento, marcaComercio: marca } : movimiento
      }),
      abonosDeuda: resumen.abonosDeuda?.map((abono) => {
        const marca = abono.medioDePagoId ? marcaPorMedio.get(abono.medioDePagoId) : undefined
        return marca ? { ...abono, medioMarca: marca } : abono
      }),
      sinConexion,
    }
  }

  return {
    async cargarMes(periodo: string, ambito: FiltroAmbitoGastos): Promise<VistaGastosMes> {
      const { datos, sinConexion } = await d.port.cargar()
      instantanea = { datos, sinConexion }
      return derivarVista(instantanea, periodo, ambito)
    },

    vistaEnCache(periodo: string, ambito: FiltroAmbitoGastos): VistaGastosMes | null {
      return instantanea ? derivarVista(instantanea, periodo, ambito) : null
    },

    async leerIncluirPersonales(): Promise<boolean> {
      incluirPersonalesConocido = (await d.port.leerPreferencia(clavePersonales)) === 'true'
      return incluirPersonalesConocido
    },

    async guardarIncluirPersonales(valor: boolean): Promise<void> {
      await d.port.guardarPreferencia(clavePersonales, valor ? 'true' : 'false')
      incluirPersonalesConocido = valor
    },

    incluirPersonalesConocido(): boolean | null {
      return incluirPersonalesConocido
    },

    async editarCompra(entrada: EditarCompraEntrada): Promise<void> {
      const descripcion = entrada.descripcion.trim()
      if (descripcion.length > 200) {
        throw new ErrorGastos('La descripción no puede superar 200 caracteres.')
      }
      if (entrada.montoTotal !== undefined && (!esPesos(entrada.montoTotal) || entrada.montoTotal <= 0)) {
        throw new ErrorGastos('Ingresa un monto entero mayor a $0.')
      }
      if (entrada.fecha !== undefined && !esFechaCivil(entrada.fecha)) {
        throw new ErrorGastos('Selecciona una fecha válida.')
      }
      await d.port.editarCompra({
        ...entrada,
        descripcion,
      })
    },

    async anularCompra(compraId: string): Promise<void> {
      await d.port.anularCompra(compraId)
    },

    async editarAbono(entrada: EditarPagoEntrada): Promise<void> {
      if (esPagoEnDolares(entrada.pagoId)) {
        throw new ErrorGastos('Edita este pago en Obligaciones.')
      }
      if (!d.port.editarAbono) {
        throw new ErrorGastos('Edición de abonos no disponible.')
      }
      if (!esPesos(entrada.monto) || entrada.monto <= 0) {
        throw new ErrorGastos('Ingresa un monto entero mayor a $0.')
      }
      if (!esFechaCivil(entrada.fecha)) {
        throw new ErrorGastos('Selecciona una fecha válida.')
      }
      if (!entrada.medioId) {
        throw new ErrorGastos('Elige un medio de pago.')
      }
      if (entrada.incluirEnGastos && !entrada.categoriaGastoId) {
        throw new ErrorGastos('Elige una categoría para contarlo como gasto.')
      }
      await d.port.editarAbono({ ...entrada, nota: entrada.nota.trim() })
    },

    async eliminarAbono(pagoId: string): Promise<void> {
      if (esPagoEnDolares(pagoId)) {
        throw new ErrorGastos('Edita este pago en Obligaciones.')
      }
      if (!d.port.eliminarAbono) {
        throw new ErrorGastos('Eliminación de abonos no disponible.')
      }
      await d.port.eliminarAbono(pagoId)
    },
  }
}
