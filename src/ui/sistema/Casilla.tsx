import { useId, type ReactNode } from 'react'

/**
 * Checkbox row: 44px target, 20px box on the primary accent, label and optional
 * help. Every raw checkbox in the screens becomes one of these.
 */
export function Casilla({
  id,
  checked,
  onChange,
  children,
  ayuda,
  disabled = false,
  className = '',
}: {
  id?: string | undefined
  checked: boolean
  onChange: (valor: boolean) => void
  children: ReactNode
  ayuda?: string | undefined
  disabled?: boolean | undefined
  className?: string | undefined
}) {
  const generado = useId()
  const casillaId = id ?? generado
  return (
    <label
      htmlFor={casillaId}
      className={`flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-hogar-tinta ${
        disabled ? 'cursor-not-allowed opacity-60' : ''
      } ${className}`.trim()}
    >
      <input
        id={casillaId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(evento) => onChange(evento.target.checked)}
        className="size-5 shrink-0 accent-hogar-primario"
      />
      <span className="min-w-0 flex-1">
        <span className="block leading-snug break-words">{children}</span>
        {ayuda ? (
          <span className="mt-0.5 block text-xs font-normal leading-snug text-hogar-tinta-suave break-words">
            {ayuda}
          </span>
        ) : null}
      </span>
    </label>
  )
}
