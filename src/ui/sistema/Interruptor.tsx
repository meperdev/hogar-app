export type TamanoInterruptor = 'sm' | 'md'

/**
 * On/off control as a real checkbox with `role="switch"`. The skin lives in
 * styles.css so the thumb springs with the shared easing.
 */
export function Interruptor({
  id,
  checked,
  onChange,
  disabled = false,
  tamano = 'md',
  etiqueta,
  className = '',
}: {
  id?: string | undefined
  checked: boolean
  onChange: (valor: boolean) => void
  disabled?: boolean | undefined
  tamano?: TamanoInterruptor | undefined
  /** Accessible name when no adjacent label points at the id. */
  etiqueta?: string | undefined
  className?: string | undefined
}) {
  return (
    <input
      id={id}
      type="checkbox"
      role="switch"
      aria-label={etiqueta}
      checked={checked}
      disabled={disabled}
      onChange={(evento) => onChange(evento.target.checked)}
      className={`hogar-switch ${tamano === 'sm' ? 'hogar-switch--sm' : ''} ${className}`.trim()}
    />
  )
}
