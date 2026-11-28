import { useEffect, useState } from 'react'
import { Boton } from '../sistema'

/**
 * Branded boot splash. It carries the session restore and first-load states:
 * app icon plus wordmark, a quiet progress hairline and no action until the
 * session restore takes longer than eight seconds.
 */
export function PantallaArranque({
  mensaje,
  detalle,
  error,
  onSalir,
  saliendo = false,
}: {
  mensaje: string
  detalle?: string | undefined
  error?: string | undefined
  onSalir?: (() => void) | undefined
  saliendo?: boolean | undefined
}) {
  const [salidaVisible, setSalidaVisible] = useState(false)

  useEffect(() => {
    const temporizador = setTimeout(() => setSalidaVisible(true), 8000)
    return () => clearTimeout(temporizador)
  }, [])

  return (
    <div className="hogar-arranque">
      <div className="hogar-arranque__marca">
        <img
          src="/icons/icon-192.png"
          alt=""
          aria-hidden="true"
          className="size-16 rounded-[16px] object-cover"
        />
        <h1 className="hogar-arranque__titulo">MeperHome</h1>
      </div>

      <span className="hogar-arranque__progreso" aria-hidden="true">
        <span />
      </span>

      <p role="status" aria-live="polite" className="hogar-arranque__mensaje">
        {mensaje}
      </p>
      {detalle ? <p className="hogar-arranque__detalle">{detalle}</p> : null}
      {error ? (
        <p role="alert" className="hogar-arranque__error">
          {error}
        </p>
      ) : null}

      {salidaVisible && onSalir ? (
        <Boton
          variante="fantasma"
          tamano="sm"
          onClick={onSalir}
          disabled={saliendo}
          className="mt-2"
        >
          {saliendo ? 'Cerrando sesión' : 'Cerrar sesión'}
        </Boton>
      ) : null}
    </div>
  )
}
