import type { Ref } from 'react'
import { formatearPesos } from '../../domain/pesos'
import { parsearDigitosCop } from '../compraRapida/formatoCop'
import { claseCampoTexto } from './Campo'

/**
 * Money input in COP: shows the grouped amount and stores an integer.
 * Keeps the field tokens from `Campo` so every form reads the same.
 */
export function CampoMontoCop({
  valor,
  onCambiar,
  id,
  placeholder = '$0',
  className = '',
  inputRef,
  disabled = false,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: {
  valor: number | null
  onCambiar: (monto: number) => void
  id?: string | undefined
  placeholder?: string | undefined
  className?: string | undefined
  inputRef?: Ref<HTMLInputElement> | undefined
  disabled?: boolean | undefined
  'aria-label'?: string | undefined
  'aria-describedby'?: string | undefined
  'aria-invalid'?: 'true' | undefined
}) {
  return (
    <input
      ref={inputRef}
      id={id}
      className={`${claseCampoTexto} hogar-cop ${className}`.trim()}
      type="text"
      inputMode="numeric"
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      value={valor && valor > 0 ? formatearPesos(valor) : ''}
      onChange={(e) => onCambiar(parsearDigitosCop(e.target.value))}
    />
  )
}
