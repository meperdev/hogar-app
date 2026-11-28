import type { ReactNode } from 'react'
import { Interruptor, type TamanoInterruptor } from './Interruptor'

/**
 * Label + optional help + switch row. One geometry for every settings toggle,
 * so personal-expenses, balance and ajustes rows stop drifting apart.
 */
export function FilaInterruptor({
  id,
  etiqueta,
  ayuda,
  informacion,
  checked,
  onChange,
  disabled = false,
  tamano = 'md',
  className = '',
}: {
  id: string
  etiqueta: string
  /** Help line under the label. */
  ayuda?: string | undefined
  /** Extra control right after the label, e.g. an `AyudaInfo`. */
  informacion?: ReactNode | undefined
  checked: boolean
  onChange: (valor: boolean) => void
  disabled?: boolean | undefined
  tamano?: TamanoInterruptor | undefined
  className?: string | undefined
}) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`.trim()}>
      <div className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <label
            htmlFor={id}
            className="cursor-pointer text-sm font-semibold text-hogar-tinta break-words"
          >
            {etiqueta}
          </label>
          {informacion}
        </span>
        {ayuda ? (
          <p className="m-0 text-xs leading-snug text-hogar-tinta-suave break-words">{ayuda}</p>
        ) : null}
      </div>
      <div className="flex min-h-11 min-w-11 shrink-0 items-center justify-center">
        <Interruptor
          id={id}
          checked={checked}
          onChange={onChange}
          disabled={disabled}
          tamano={tamano}
        />
      </div>
    </div>
  )
}
