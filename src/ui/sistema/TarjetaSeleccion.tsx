import type { ReactNode } from 'react'

/**
 * Checkbox option rendered as a selectable tile. The native checkbox stays
 * visible so keyboard and screen-reader behavior is unchanged.
 */
export function TarjetaSeleccion({
  id,
  checked,
  disabled = false,
  onChange,
  children,
}: {
  id: string
  checked: boolean
  disabled?: boolean | undefined
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <label
      htmlFor={id}
      className={`relative flex min-h-11 min-w-11 items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-sm font-semibold transition-colors duration-150 ${
        disabled
          ? 'cursor-not-allowed border-hogar-borde bg-hogar-superficie-suave text-hogar-tinta-suave opacity-65'
          : checked
            ? 'cursor-pointer border-hogar-primario bg-hogar-primario-suave text-hogar-primario-fuerte shadow-[inset_0_0_0_1px_var(--color-hogar-primario)]'
            : 'cursor-pointer border-hogar-borde-fuerte bg-hogar-superficie text-hogar-tinta hover:bg-hogar-superficie-suave'
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="m-0 size-[18px] shrink-0 accent-hogar-primario"
      />
      <span className="min-w-0 break-words leading-tight">{children}</span>
    </label>
  )
}
