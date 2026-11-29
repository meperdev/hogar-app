import { useState, type FormEvent } from 'react'
import {
  definirContrasena,
  ErrorFundacion,
  LARGO_MINIMO_CONTRASENA,
  type ContrasenaPort,
} from '../../app/fundacion'
import { useNotificacionesOpcional } from '../Notificaciones'
import { Aviso, Boton, Campo, EncabezadoSeccion, Entrada, Panel } from '../sistema'
import { Alerta, Check } from '../Iconos'

const EXITO = 'Listo. Ya puedes entrar con tu correo y esta contraseña.'

/**
 * Optional password for the signed-in user. There is no reset flow on purpose:
 * whoever forgets it signs in with the email code and sets a new one here.
 */
export function TarjetaContrasena({ contrasenas }: { contrasenas: ContrasenaPort }) {
  const [abierto, setAbierto] = useState(false)
  const [nueva, setNueva] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const notificaciones = useNotificacionesOpcional()

  function cerrar() {
    setAbierto(false)
    setNueva('')
    setConfirmacion('')
    setError('')
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setGuardando(true)
    setError('')
    try {
      await definirContrasena(contrasenas, nueva, confirmacion)
      cerrar()
      setExito(EXITO)
      notificaciones?.publicar({ mensaje: EXITO, variante: 'exito' })
    } catch (causa) {
      setError(
        causa instanceof ErrorFundacion
          ? causa.message
          : 'No pudimos guardar la contraseña. Intenta de nuevo.',
      )
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section aria-labelledby="contrasena-heading" className="flex flex-col gap-3">
      <EncabezadoSeccion id="contrasena-heading" titulo="Contraseña" />
      <Panel className="flex flex-col gap-3">
        <p className="m-0 text-sm leading-relaxed text-hogar-tinta-suave">
          Crea una contraseña para entrar sin esperar el código. Si la olvidas, entra con código y
          crea otra.
        </p>

        {exito && !abierto ? (
          <Aviso variante="primario" icono={<Check />} role="status">
            <p>{exito}</p>
          </Aviso>
        ) : null}

        {abierto ? (
          <form className="flex flex-col gap-4" onSubmit={(e) => void guardar(e)} noValidate>
            <Campo
              id="contrasena-nueva"
              etiqueta="Nueva contraseña"
              ayuda={`Al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`}
            >
              <Entrada
                value={nueva}
                type="password"
                name="new-password"
                autoComplete="new-password"
                minLength={LARGO_MINIMO_CONTRASENA}
                onChange={(e) => setNueva(e.target.value)}
                required
                disabled={guardando}
              />
            </Campo>
            <Campo id="contrasena-confirmar" etiqueta="Repite la contraseña">
              <Entrada
                value={confirmacion}
                type="password"
                name="confirm-password"
                autoComplete="new-password"
                onChange={(e) => setConfirmacion(e.target.value)}
                required
                disabled={guardando}
              />
            </Campo>

            {error ? (
              <Aviso variante="peligro" icono={<Alerta />} role="alert">
                <p>{error}</p>
              </Aviso>
            ) : null}

            <Boton type="submit" anchoCompleto cargando={guardando} disabled={guardando}>
              Guardar contraseña
            </Boton>
            <Boton variante="fantasma" anchoCompleto disabled={guardando} onClick={cerrar}>
              Cancelar
            </Boton>
          </form>
        ) : (
          <Boton
            variante="secundario"
            anchoCompleto
            onClick={() => {
              setExito('')
              setAbierto(true)
            }}
          >
            Crear o cambiar contraseña
          </Boton>
        )}
      </Panel>
    </section>
  )
}
