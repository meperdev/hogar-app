import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ErrorInvitacion,
  leerTokenInvitacionPendiente,
  limpiarTokenInvitacionPendiente,
  type InvitacionesPort,
} from '../../app/invitaciones'
import { extraerTokenInvitacion } from '../../domain/invitaciones'
import { Aviso } from '../ComponentesBase'
import { ShellApp } from '../ShellApp'
import {
  Boton,
  Campo,
  Entrada,
  Panel,
} from '../sistema'
import { Alerta, Check } from '../Iconos'

export function PantallaUnirmeHogar({
  invitaciones,
  recargarHogar,
  onSalir,
  saliendo,
  errorSalir,
}: {
  invitaciones?: InvitacionesPort | undefined
  recargarHogar: () => void
  onSalir: () => void
  saliendo: boolean
  errorSalir: string
}) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [entradaToken, setEntradaToken] = useState(
    () => params.get('token') ?? leerTokenInvitacionPendiente() ?? '',
  )
  const [nombreMiembro, setNombreMiembro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const deUrl = params.get('token')
    if (deUrl) setEntradaToken(deUrl)
  }, [params])

  async function manejarSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!invitaciones) {
      setError('El servicio de invitaciones no está conectado todavía.')
      return
    }
    const token = extraerTokenInvitacion(entradaToken)
    if (!token) {
      setError('Pega el enlace o código de invitación completo para continuar.')
      return
    }
    setOcupado(true)
    setError('')
    try {
      await invitaciones.canjear({
        token,
        nombreMiembro: nombreMiembro.trim() || null,
      })
      limpiarTokenInvitacionPendiente()
      recargarHogar()
      navigate('/compra', { replace: true })
    } catch (err) {
      setError(
        err instanceof ErrorInvitacion
          ? err.message
          : 'No se pudo validar tu invitación. Revisa el enlace e intenta de nuevo.',
      )
    } finally {
      setOcupado(false)
    }
  }

  return (
    <ShellApp
      titulo="Te invitaron a sumarte a un hogar"
      subtitulo="Aceptar invitación"
      marcaInicio
      accionDerecha={
        <Boton variante="secundario" tamano="sm" disabled={saliendo} onClick={onSalir}>
          Cerrar sesión
        </Boton>
      }
    >
      {errorSalir ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorSalir}</p>
        </Aviso>
      ) : null}

      <Aviso variante="primario" icono={<Check />}>
        <p>Tus compras personales son privadas: solo tú las ves.</p>
      </Aviso>

      <Panel>
        <form className="flex flex-col gap-3.5" onSubmit={manejarSubmit} noValidate>
          <Campo id="unirme-token" etiqueta="Enlace o código de invitación">
            <Entrada
              type="text"
              placeholder="Pega aquí el enlace o código recibido"
              value={entradaToken}
              aria-invalid={error ? 'true' : undefined}
              onChange={(e) => setEntradaToken(e.target.value)}
              disabled={ocupado}
              required
            />
          </Campo>

          <Campo
            id="unirme-nombre"
            etiqueta="Tu nombre en el hogar"
            ayuda="Si quien te invitó ya eligió tu nombre, puedes dejarlo vacío."
          >
            <Entrada
              type="text"
              autoComplete="name"
              placeholder="Ej. Beto"
              value={nombreMiembro}
              onChange={(e) => setNombreMiembro(e.target.value)}
              disabled={ocupado}
            />
          </Campo>

          {error ? (
            <Aviso variante="peligro" icono={<Alerta />} role="alert">
              <p>{error}</p>
            </Aviso>
          ) : null}

          <Boton type="submit" cargando={ocupado} anchoCompleto data-sin-scroll>
            Unirme al hogar
          </Boton>

          <Link
            to="/crear-hogar"
            className="inline-flex min-h-11 items-center justify-center text-[13px] font-semibold text-hogar-primario no-underline"
            onClick={() => limpiarTokenInvitacionPendiente()}
          >
            Prefiero crear mi propio hogar
          </Link>
        </form>
      </Panel>
    </ShellApp>
  )
}
