import { useState } from 'react'
import type { AporteMiembroVista, IngresoFijoVista } from '../../app/balance'
import { formatearPesos } from '../../domain/pesos'
import { formatearFechaCortaEs, parsearDigitosCop } from '../compraRapida/formatoCop'
import { AyudaInfo, claseAyudaCampo } from '../ComponentesBase'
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

/**
 * Hairline divider between rows of a Lista. The primitive's own divider is
 * evaluated on the inner row, so it never shows; this draws it on the wrapper.
 */
export const separadorFila =
  'relative after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-hogar-borde last:after:hidden'

/** Personal-expenses toggle that rides under the month selector on the same keyline. */
export function FilaPersonal({
  id,
  checked,
  disabled = false,
  onChange,
}: {
  id: string
  checked: boolean
  disabled?: boolean | undefined
  onChange: (valor: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-hogar-borde px-4 py-2.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <label
          htmlFor={id}
          className="cursor-pointer text-[13px] font-medium text-hogar-tinta"
        >
          Incluir mis gastos personales
        </label>
        <AyudaInfo
          etiqueta="Información sobre gastos personales en balance"
          texto="Tus personales no cuentan como aporte al hogar."
        />
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="hogar-switch hogar-switch--sm"
      />
    </div>
  )
}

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
            className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-hogar-tinta"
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
      className={separadorFila}
      titulo={miembro.nombre}
      icono={<AvatarMiembro nombre={miembro.nombre} tamano={32} />}
      meta={meta}
      valor={
        <span className="flex flex-col items-end gap-0.5">
          <Monto valor={miembro.aporte} tamano="md" />
          <span className="text-[12px] tabular-nums text-hogar-tinta-suave">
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
              <p className="m-0 text-[13px] font-semibold text-hogar-tinta">
                {miembro.nombre}
              </p>
              {filas.length > 0 ? (
                filas.map((fila) => (
                  <div
                    key={fila.etiqueta}
                    className="flex items-baseline justify-between gap-3 text-[13px]"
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

export type FilaResumen = {
  etiqueta: string
  valor: string
  nota?: string | undefined
  total?: boolean | undefined
}

/** Key/value rows: one right edge for every value. */
export function ResumenFilas({ filas }: { filas: FilaResumen[] }) {
  return (
    <dl className="m-0 flex flex-col gap-2">
      {filas.map((fila) => (
        <div key={fila.etiqueta} className="flex items-baseline justify-between gap-3">
          <dt className="min-w-0 text-[13px] text-hogar-tinta-suave">{fila.etiqueta}</dt>
          <dd
            className={`m-0 shrink-0 text-right tabular-nums ${
              fila.total ? 'text-[15px] font-semibold text-hogar-tinta' : 'text-[13px] font-medium text-hogar-tinta'
            }`}
          >
            {fila.valor}
            {fila.nota ? (
              <span className="ml-1.5 text-[12px] font-normal text-hogar-tinta-suave">
                {fila.nota}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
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
      className={separadorFila}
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
              variante="fantasma"
              tamano="sm"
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
          <Monto valor={item.montoEfectivo} tamano="md" />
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
      className={separadorFila}
      titulo={descripcion}
      meta={`${miembroNombre} · Variable`}
      valor={
        <span className="flex flex-col items-end gap-1">
          <Monto valor={monto} tamano="md" />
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
      setErrorEnvio(causa instanceof Error ? causa.message : 'No se pudo confirmar')
    }
  }

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="m-0 text-[15px] font-semibold text-hogar-tinta break-words">
          Marcar recibido · {item.descripcion}
        </h3>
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
        <p role="alert" className="m-0 text-[12px] font-semibold text-hogar-peligro">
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

/** Shared switch row for Ajustes, on the same field skin as the forms. */
export function InterruptorBalance({
  id,
  etiqueta,
  ayuda,
  checked,
  disabled = false,
  onChange,
}: {
  id: string
  etiqueta: string
  ayuda: string
  checked: boolean
  disabled?: boolean | undefined
  onChange: (valor: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <label
          htmlFor={id}
          className="block cursor-pointer text-[13px] font-semibold text-hogar-tinta break-words"
        >
          {etiqueta}
        </label>
        <p className={claseAyudaCampo}>{ayuda}</p>
      </div>
      <div className="flex min-h-11 min-w-11 shrink-0 items-center justify-center">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="hogar-switch"
        />
      </div>
    </div>
  )
}
