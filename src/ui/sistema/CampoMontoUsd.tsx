import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { formatearDolares, parsearDolares, type CentavosUsd } from '../../domain/dolares'
import { claseCampoTexto } from './Campo'

function textoDe(valor: CentavosUsd): string {
  return formatearDolares(valor).replace(/^-?US\$/, '')
}

/**
 * Strips what a dollars field cannot hold (a third decimal, letters) and
 * returns the caret the insertion would keep. The comma is the decimal mark,
 * the dot groups thousands; nothing is regrouped while typing.
 */
function sanear(texto: string, caret: number): { texto: string; caret: number } {
  let salida = ''
  let comidosAntesDelCaret = 0
  let vistoComa = false
  let decimales = 0
  for (let indice = 0; indice < texto.length; indice += 1) {
    const caracter = texto[indice]!
    let aceptado = false
    if (caracter >= '0' && caracter <= '9') {
      if (!vistoComa || decimales < 2) {
        salida += caracter
        if (vistoComa) decimales += 1
        aceptado = true
      }
    } else if (caracter === ',' && !vistoComa) {
      vistoComa = true
      salida += caracter
      aceptado = true
    } else if (caracter === '.' && !vistoComa) {
      salida += caracter
      aceptado = true
    }
    if (!aceptado && indice < caret) comidosAntesDelCaret += 1
  }
  return { texto: salida, caret: Math.max(0, caret - comidosAntesDelCaret) }
}

/**
 * Dollars input (D1): same field tokens as `CampoMontoCop`, comma decimals,
 * `inputMode="decimal"`. It never regroups digits mid-typing, so the caret
 * stays where the person left it.
 */
export function CampoMontoUsd({
  valor,
  onCambiar,
  id,
  placeholder = '0,00',
  className = '',
  inputRef,
  disabled = false,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: {
  valor: CentavosUsd | null
  onCambiar: (monto: CentavosUsd | null) => void
  id?: string | undefined
  placeholder?: string | undefined
  className?: string | undefined
  inputRef?: Ref<HTMLInputElement> | undefined
  disabled?: boolean | undefined
  'aria-label'?: string | undefined
  'aria-describedby'?: string | undefined
  'aria-invalid'?: 'true' | undefined
}) {
  const [texto, setTexto] = useState(() => (valor === null ? '' : textoDe(valor)))
  const interno = useRef<HTMLInputElement | null>(null)
  const caretPendiente = useRef<number | null>(null)

  // A value that did not come from this field (a draft loaded elsewhere)
  // replaces the text; incomplete typing is never wiped.
  useEffect(() => {
    setTexto((previo) => {
      if (valor === null) {
        return previo !== '' && parsearDolares(previo) !== null ? '' : previo
      }
      const actual = parsearDolares(previo)
      return actual !== null && actual === valor ? previo : textoDe(valor)
    })
  }, [valor])

  useLayoutEffect(() => {
    const elemento = interno.current
    if (!elemento || caretPendiente.current === null) return
    elemento.setSelectionRange(caretPendiente.current, caretPendiente.current)
    caretPendiente.current = null
  })

  function unirRef(elemento: HTMLInputElement | null) {
    interno.current = elemento
    if (typeof inputRef === 'function') inputRef(elemento)
    else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = elemento
  }

  const etiquetaAccesible =
    ariaLabel && !/d[oó]lar/i.test(ariaLabel) ? `${ariaLabel} en dólares` : ariaLabel

  return (
    <div className="relative w-full min-w-0">
      <span
        data-prefijo-monto-usd
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3.5 flex select-none items-center text-[16px] text-hogar-tinta-suave"
      >
        US$
      </span>
      <input
        ref={unirRef}
        id={id}
        className={`${claseCampoTexto} hogar-cop pl-12 ${className}`.trim()}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        aria-label={etiquetaAccesible}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        value={texto}
        onChange={(evento) => {
          const elemento = evento.currentTarget
          const crudo = elemento.value
          const caret = elemento.selectionStart ?? crudo.length
          const saneado = sanear(crudo, caret)
          caretPendiente.current = saneado.caret
          // Writing the DOM value keeps React from restoring the rejected
          // keystroke when the sanitized text equals the current state.
          elemento.value = saneado.texto
          elemento.setSelectionRange(saneado.caret, saneado.caret)
          setTexto(saneado.texto)
          onCambiar(parsearDolares(saneado.texto))
        }}
        onBlur={(evento) => {
          const actual = parsearDolares(evento.currentTarget.value)
          if (actual === null) return
          const completo = textoDe(actual)
          setTexto(completo)
          evento.currentTarget.value = completo
        }}
      />
    </div>
  )
}
