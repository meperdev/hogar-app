import { ErrorFundacion, type ContrasenaPort } from '../app/fundacion'

type ErrorAuth = { code?: string | undefined; status?: number | undefined } | null

/** The two Supabase Auth calls this port needs, so tests can pass a fake. */
export type AuthContrasenas = {
  signInWithPassword(credenciales: { email: string; password: string }): Promise<{ error: ErrorAuth }>
  updateUser(atributos: { password: string }): Promise<{ error: ErrorAuth }>
}

const CREDENCIALES_INVALIDAS =
  'Correo o contraseña incorrectos. Si aún no tienes contraseña, entra con código.'

// Every 4xx answer gets the same message so the screen never reveals whether an
// account exists or has a password (invalid_credentials, email_not_confirmed, ...).
function mensajeIngreso(error: NonNullable<ErrorAuth>) {
  if (error.status === 429 || error.code === 'over_request_rate_limit') {
    return 'Demasiados intentos. Espera unos minutos o entra con código.'
  }
  if (error.code === 'invalid_credentials' || error.code === 'email_not_confirmed') {
    return CREDENCIALES_INVALIDAS
  }
  if (error.status !== undefined && error.status >= 400 && error.status < 500) {
    return CREDENCIALES_INVALIDAS
  }
  return 'No pudimos iniciar sesión. Revisa tu conexión e intenta de nuevo.'
}

function mensajeDefinir(error: NonNullable<ErrorAuth>) {
  switch (error.code) {
    case 'weak_password':
      return 'Esa contraseña es muy débil. Usa al menos 8 caracteres y evita claves comunes.'
    case 'same_password':
      return 'Esa ya es tu contraseña. Escribe una distinta.'
    case 'reauthentication_needed':
      return 'Por seguridad, cierra sesión, entra con código y vuelve a intentarlo.'
    default:
      return 'No pudimos guardar la contraseña. Intenta de nuevo.'
  }
}

export function crearPuertoContrasenas(auth: AuthContrasenas): ContrasenaPort {
  return {
    async ingresar(email, password) {
      const { error } = await auth.signInWithPassword({ email, password })
      if (error) throw new ErrorFundacion(mensajeIngreso(error))
    },
    async definir(password) {
      const { error } = await auth.updateUser({ password })
      if (error) throw new ErrorFundacion(mensajeDefinir(error))
    },
  }
}
