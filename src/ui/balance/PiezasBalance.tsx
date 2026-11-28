import { useState } from 'react'
import type { AporteMiembroVista, IngresoFijoVista } from '../../app/balance'
import { formatearPesos } from '../../domain/pesos'
import { formatearFechaCortaEs, parsearDigitosCop } from '../compraRapida/formatoCop'
import { claseAyudaCampo } from '../sistema'
import { Check } from '../Iconos'
import { nombreMesPeriodoEs } from '../periodos'
import {
  AvatarMiembro,
  Boton,
  Campo,
  Desplegable,
  Entrada,
  Estado,
  FilaLista,
  Monto,
  Panel,
} from '../sistema'

const COLORES_APORTE = [
  'bg-hogar-primario',
  'bg-hogar-indigo',
  'bg-hogar-ambar',
  'bg-hogar-peligro',
] as const

/** Stacked solid bar with a 2px gap between members. */
export function BarraAportes({
  miembros,
  totalAportes,
}: {
  miembros: AporteMiembroVista[]
  totalAportes: number
}) {
  const etiqueta = miembros.map((m) => `${m.nombre} ${m.pctTotal}`).join(', ')

  return (
    <div className="flex flex-col gap-2.5">
      <div
        data-barra-aportes
        role="img"
        aria-label={`Distribución de aportes: ${etiqueta}`}
        className="flex h-3 w-full items-stretch gap-[2px] overflow-hidden rounded-full bg-hogar-superficie-suave"
      >
        {totalAportes > 0
          ? miembros.map((miembro, indice) =>
              miembro.aporte > 0 ? (
                <div
                  key={miembro.miembroId}
                  data-segmento-aporte
                  style={{ width: `${(miembro.aporte * 100) / totalAportes}%` }}
                  className={`h-full transition-[width] duration-[var(--dur-base)] ease-[var(--ease-out)] ${
                    COLORES_APORTE[indice % COLORES_APORTE.length]
                  }`}
                />
              ) : null,
            )
          : null}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0">
        {miembros.map((miembro) => (
          <li
            key={miembro.miembroId}
            className="inline-flex min-w-0 items-center gap-1.5 text-sm text-hogar-tinta"
          >
            <AvatarMiembro nombre={miembro.nombre} tamano={24} />
            <span className="min-w-0 truncate">{miembro.nombre}</span>
            <span className="tabular-nums font-semibold">{miembro.pctTotal}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One member row inside the aportes list. */
export function FilaMiembroAporte({
  miembro,
  mostrarPctIngreso,
}: {
  miembro: AporteMiembroVista
  mostrarPctIngreso: boolean
}) {
  const meta =
    mostrarPctIngreso && miembro.pctIngreso !== null
      ? `${miembro.pctIngreso} de sus ingresos`
      : mostrarPctIngreso
        ? 'Sin ingresos este mes'
        : undefined

  return (
    <FilaLista
      titulo={miembro.nombre}
      icono={<AvatarMiembro nombre={miembro.nombre} tamano={32} />}
      meta={meta}
      valor={
        <span className="flex flex-col items-end gap-0.5">
          <Monto valor={miembro.aporte} tamano="lista" />
          <span className="text-xs tabular-nums text-hogar-tinta-suave">
            {miembro.pctTotal} del total
          </span>
        </span>
      }
    />
  )
}

/** What each member's aporte is made of, one fact per line. */
export function DesgloseAportes({
  miembros,
  periodo,
}: {
  miembros: AporteMiembroVista[]
  periodo: string
}) {
  const mes = nombreMesPeriodoEs(periodo)

  return (
    <Desplegable titulo={`Qué incluye cada aporte en ${mes}`}>
      <div className="flex flex-col gap-3.5">
        {miembros.map((miembro) => {
          const filas: { etiqueta: string; valor: number }[] = []
          if (miembro.desglose.comprasContado > 0) {
            filas.push({ etiqueta: 'Compras al contado', valor: miembro.desglose.comprasContado })
          }
          if (miembro.desglose.pagosDeuda > 0) {
            filas.push({ etiqueta: 'Pagos de deuda', valor: miembro.desglose.pagosDeuda })
          }
          if (miembro.desglose.costosDirectos > 0) {
            filas.push({ etiqueta: 'Costos directos', valor: miembro.desglose.costosDirectos })
          }
          if (miembro.desglose.transferenciasFondoComun > 0) {
            filas.push({
              etiqueta: 'Fondo común',
              valor: miembro.desglose.transferenciasFondoComun,
            })
          }
          return (
            <div key={miembro.miembroId} className="flex flex-col gap-1">
              <p className="m-0 text-sm font-semibold text-hogar-tinta">
                {miembro.nombre}
              </p>
              {filas.length > 0 ? (
                filas.map((fila) => (
                  <div
                    key={fila.etiqueta}
                    className="flex items-baseline justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0 text-hogar-tinta-suave">{fila.etiqueta}</span>
                    <span className="shrink-0 tabular-nums text-hogar-tinta">
                      {formatearPesos(fila.valor)}
                    </span>
                  </div>
                ))
              ) : (
                <p className={claseAyudaCampo}>Sin movimientos este mes.</p>
              )}
            </div>
          )
        })}
      </div>
    </Desplegable>
  )
}

type DatosRecibido = {
  ingresoId: string
  montoEsperado: number
  montoRecibido: number
  fechaRecepcion: string
  recepcionExistente: { id: string; baseSeq: number } | null
}

/** Income row: amount once, status as Estado, "Marcar recibido" as the row action. */
export function FilaIngreso({
  item,
  recibido,
  fechaRecibida,
  expandido,
  onAlternar,
}: {
  item: IngresoFijoVista
  recibido: boolean
  fechaRecibida: string | null
  expandido: boolean
  onAlternar: () => void
}) {
  return (
    <FilaLista
      alinear="inicio"
      titulo={item.descripcion}
      meta={
        <span className="flex flex-col items-start gap-1.5">
          <span>
            {recibido
              ? `${item.miembroNombre} · Fijo`
              : `${item.miembroNombre} · Esperado ${formatearFechaCortaEs(item.fechaEsperada)}`}
          </span>
          {recibido ? null : (
            <Boton
              variante="fantasmaPrimario"
              tamano="sm"
              icono={<Check />}
              className="-ml-3"
              aria-expanded={expandido}
              onClick={onAlternar}
            >
              Marcar recibido
            </Boton>
          )}
        </span>
      }
      valor={
        <span className="flex flex-col items-end gap-1">
          <Monto valor={item.montoEfectivo} tamano="lista" />
          <Estado tono={recibido ? 'activo' : 'pendiente'}>
            {recibido
              ? `Recibido${fechaRecibida ? ` ${formatearFechaCortaEs(fechaRecibida)}` : ''}`
              : 'Esperado'}
          </Estado>
        </span>
      }
    />
  )
}

/** Variable income row, always already received. */
export function FilaIngresoVariable({
  descripcion,
  miembroNombre,
  monto,
  fecha,
}: {
  descripcion: string
  miembroNombre: string
  monto: number
  fecha: string
}) {
  return (
    <FilaLista
      alinear="inicio"
      titulo={descripcion}
      meta={`${miembroNombre} · Variable`}
      valor={
        <span className="flex flex-col items-end gap-1">
          <Monto valor={monto} tamano="lista" />
          <Estado tono="activo">Recibido {formatearFechaCortaEs(fecha)}</Estado>
        </span>
      }
    />
  )
}

/** Inline form that confirms a fixed income, opened from its row action. */
export function FormularioRecibido({
  item,
  ocupado,
  onConfirmar,
  onCancelar,
}: {
  item: IngresoFijoVista
  ocupado: boolean
  onConfirmar: (datos: DatosRecibido) => Promise<void>
  onCancelar: () => void
}) {
  const [montoTexto, setMontoTexto] = useState(formatearPesos(item.montoEfectivo))
  const [fecha, setFecha] = useState(item.fechaRecepcion ?? item.fechaEsperada)
  const [errorMonto, setErrorMonto] = useState('')
  const [errorEnvio, setErrorEnvio] = useState('')

  const difiere = item.montoRecibido !== null && item.montoRecibido !== item.montoEsperado

  async function confirmar() {
    const monto = parsearDigitosCop(montoTexto)
    if (monto <= 0) {
      setErrorMonto('Ingresa un monto mayor a $0.')
      return
    }
    setErrorMonto('')
    setErrorEnvio('')
    try {
      await onConfirmar({
        ingresoId: item.ingresoId,
        montoEsperado: item.montoEsperado,
        montoRecibido: monto,
        fechaRecepcion: fecha,
        recepcionExistente:
          item.recepcionId && item.recepcionBaseSeq !== null
            ? { id: item.recepcionId, baseSeq: item.recepcionBaseSeq }
            : null,
      })
      onCancelar()
    } catch (causa) {
      setErrorEnvio(causa instanceof Error ? causa.message : 'No pudimos confirmar')
    }
  }

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-base font-semibold text-hogar-tinta break-words">
          Marcar recibido
        </h3>
        <p className="m-0 text-sm leading-snug text-hogar-tinta-suave break-words">
          {item.descripcion}
        </p>
      </div>
      <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
        <Campo
          id={`monto-rec-${item.serieId}`}
          etiqueta="Monto recibido"
          ayuda={difiere ? `Base: ${formatearPesos(item.montoEsperado)}` : undefined}
          error={errorMonto || undefined}
        >
          <Entrada
            aria-label={`Monto recibido ${item.descripcion}`}
            type="text"
            inputMode="numeric"
            className="tabular-nums font-semibold"
            value={montoTexto}
            disabled={ocupado}
            onChange={(e) => {
              const n = parsearDigitosCop(e.target.value)
              setMontoTexto(n > 0 ? formatearPesos(n) : '')
            }}
          />
        </Campo>
        <Campo id={`fecha-rec-${item.serieId}`} etiqueta="Fecha">
          <Entrada
            type="date"
            value={fecha}
            disabled={ocupado}
            onChange={(e) => setFecha(e.target.value)}
          />
        </Campo>
      </div>
      {errorEnvio ? (
        <p role="alert" className="m-0 text-xs font-semibold text-hogar-peligro">
          {errorEnvio}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        <Boton cargando={ocupado} onClick={() => void confirmar()}>
          Confirmar recibido
        </Boton>
        <Boton variante="secundario" disabled={ocupado} onClick={onCancelar}>
          Cancelar
        </Boton>
      </div>
    </Panel>
  )
}

