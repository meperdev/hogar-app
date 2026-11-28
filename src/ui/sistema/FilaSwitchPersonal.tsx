import { AyudaInfo } from './AyudaInfo'

/**
 * Compact row with a label, an optional help note and a switch. Used by the
 * monthly views to include or exclude the member's personal movements.
 */
export function FilaSwitchPersonal({
  id,
  checked,
  disabled = false,
  onChange,
  etiqueta = 'Incluir mis gastos personales',
  ayuda,
  etiquetaAyuda = 'Información sobre gastos personales',
}: {
  id: string
  checked: boolean
  disabled?: boolean | undefined
  onChange: (valor: boolean) => void
  etiqueta?: string | undefined
  ayuda?: string | undefined
  etiquetaAyuda?: string | undefined
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-hogar-borde/80 bg-hogar-fondo/45 px-3 py-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <label
          htmlFor={id}
          className="cursor-pointer text-xs font-semibold text-hogar-tinta-suave"
        >
          {etiqueta}
        </label>
        {ayuda ? <AyudaInfo etiqueta={etiquetaAyuda} texto={ayuda} /> : null}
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
