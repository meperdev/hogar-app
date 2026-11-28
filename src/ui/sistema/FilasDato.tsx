import type { ReactNode } from 'react'

export type FilaDato = {
  etiqueta: ReactNode
  valor: ReactNode
  nota?: ReactNode | undefined
  /** Emphasizes the value as the row's total. */
  total?: boolean | undefined
}

export type VarianteFilasDato = 'lista' | 'columnas'

/**
 * Key/value rows as a real `dl`. `lista` stacks them with one right edge for
 * every value; `columnas` splits them into even columns for a surface footer
 * (the hairline between columns and the light-on-brand colors come from
 * `styles.css` so the component stays surface agnostic).
 */
export function FilasDato({
  filas,
  variante = 'lista',
  className = '',
}: {
  filas: FilaDato[]
  variante?: VarianteFilasDato | undefined
  className?: string | undefined
}) {
  if (variante === 'columnas') {
    return (
      <dl
        className={`hogar-filas-dato-columnas m-0 grid ${className}`.trim()}
        style={{ gridTemplateColumns: `repeat(${Math.max(filas.length, 1)}, minmax(0, 1fr))` }}
      >
        {filas.map((fila, indice) => (
          <div
            key={indice}
            data-celda-dato
            className={`flex min-w-0 flex-col ${indice > 0 ? 'border-l pl-3.5' : 'pr-3.5'}`.trim()}
          >
            <dt className="m-0 text-xs leading-snug">{fila.etiqueta}</dt>
            <dd className="m-0 mt-auto pt-0.5 text-lg font-semibold leading-snug tabular-nums">
              {fila.valor}
            </dd>
          </div>
        ))}
      </dl>
    )
  }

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
