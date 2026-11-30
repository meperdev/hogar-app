import { Papelera } from '../Iconos'
import { Boton } from './Boton'

export type AccionDestructivaPie = {
  etiqueta: string
  onClick: () => void
}

/**
 * Footer for edit forms in sheets and modals. Cancelar and the primary action
 * share one row (the primary takes two thirds), and the destructive action sits
 * apart below as a compact danger button, so it never reads as a third equal
 * choice and is hard to hit by accident. The primary is the form's submit.
 */
export function PieAccionesEdicion({
  principal,
  onCancelar,
  destructiva,
  cargando = false,
  ocupado = false,
  className = '',
}: {
  principal: string
  onCancelar: () => void
  destructiva?: AccionDestructivaPie | undefined
  /** Spinner on the primary while saving. */
  cargando?: boolean | undefined
  /** Disables every action (saving or deleting in progress). */
  ocupado?: boolean | undefined
  className?: string | undefined
}) {
  return (
    <div
      data-pie-acciones
      className={`flex flex-col items-center gap-3 border-t border-hogar-borde pt-4 ${className}`.trim()}
    >
      <div data-fila-principal className="grid w-full grid-cols-[1fr_2fr] gap-2">
        <Boton variante="secundario" anchoCompleto onClick={onCancelar} disabled={ocupado}>
          Cancelar
        </Boton>
        <Boton type="submit" anchoCompleto cargando={cargando} disabled={ocupado}>
          {principal}
        </Boton>
      </div>
      {destructiva ? (
        <Boton
          variante="peligroSuave"
          tamano="sm"
          icono={<Papelera />}
          onClick={destructiva.onClick}
          disabled={ocupado}
        >
          {destructiva.etiqueta}
        </Boton>
      ) : null}
    </div>
  )
}
