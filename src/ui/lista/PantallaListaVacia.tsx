import { Info } from '../Iconos'
import { ShellApp } from '../ShellApp'
import { Aviso, BotonEnlace } from '../sistema'

/** Fallback when the household has no shopping list service available. */
export function PantallaListaVacia() {
  return (
    <ShellApp
      titulo="Lista de mercado"
      volverA="/compra"
      etiquetaVolver="Volver a Compra rápida"
    >
      <Aviso variante="indigo" icono={<Info />}>
        <p>La lista de mercado todavía no está disponible en este hogar.</p>
      </Aviso>
      <BotonEnlace to="/compra" variante="secundario" anchoCompleto>
        Volver a Compra rápida
      </BotonEnlace>
    </ShellApp>
  )
}
