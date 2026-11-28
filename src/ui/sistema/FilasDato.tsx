import type { ReactNode } from 'react'

export type FilaDato = {
  etiqueta: ReactNode
  valor: ReactNode
  nota?: ReactNode | undefined
  /** Emphasizes the value as the row's total. */
  total?: boolean | undefined
}

/**
 * Key/value rows as a real `dl`: one right edge for every value. Shared by the
 * balance summaries and the gastos totals.
 */
export function FilasDato({ filas, className = '' }: { filas: FilaDato[]; className?: string | undefined }) {
  return (
    <dl className={`m-0 flex flex-col gap-2 ${className}`.trim()}>
      {filas.map((fila, indice) => (
        <div key={indice} className="flex items-baseline justify-between gap-3">
          <dt className="min-w-0 text-sm text-hogar-tinta-suave">{fila.etiqueta}</dt>
          <dd
            className={`m-0 shrink-0 text-right tabular-nums ${
              fila.total ? 'text-base font-semibold text-hogar-tinta' : 'text-sm font-medium text-hogar-tinta'
            }`}
          >
            {fila.valor}
            {fila.nota ? (
              <span className="ml-1.5 text-xs font-normal text-hogar-tinta-suave">{fila.nota}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}
