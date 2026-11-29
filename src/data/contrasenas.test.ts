import { describe, expect, it, vi } from 'vitest'
import { crearPuertoContrasenas } from './contrasenas'

type ErrorAuth = { code?: string; status?: number; message: string }

function authFalso(errores: { ingresar?: ErrorAuth; definir?: ErrorAuth } = {}) {
  return {
    signInWithPassword: vi.fn(async () => ({ data: {}, error: errores.ingresar ?? null })),
    updateUser: vi.fn(async () => ({ data: {}, error: errores.definir ?? null })),
  }
}

describe('puerto de contraseñas sobre Supabase Auth', () => {
  it('ingresa con correo y contraseña sin alterar la contraseña', async () => {
    const auth = authFalso()
    await crearPuertoContrasenas(auth).ingresar('ana@example.test', ' clave con espacios ')
    expect(auth.signInWithPassword).toHaveBeenCalledExactlyOnceWith({
      email: 'ana@example.test',
      password: ' clave con espacios ',
    })
  })

  it.each([
    { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' },
    { code: 'email_not_confirmed', status: 400, message: 'Email not confirmed' },
    { status: 400, message: 'sin código' },
  ])('no revela si la cuenta existe ($message)', async (error) => {
    const puerto = crearPuertoContrasenas(authFalso({ ingresar: error }))
    await expect(puerto.ingresar('ana@example.test', 'clave-larga')).rejects.toThrow(
      'Correo o contraseña incorrectos. Si aún no tienes contraseña, entra con código.',
    )
  })

  it('avisa del límite de intentos sin revelar la cuenta', async () => {
    const puerto = crearPuertoContrasenas(authFalso({
      ingresar: { code: 'over_request_rate_limit', status: 429, message: 'rate' },
    }))
    await expect(puerto.ingresar('ana@example.test', 'clave-larga')).rejects.toThrow(
      'Demasiados intentos. Espera unos minutos o entra con código.',
    )
  })

  it('usa un mensaje genérico ante fallas del servidor o la red', async () => {
    const puerto = crearPuertoContrasenas(authFalso({
      ingresar: { status: 0, message: 'Failed to fetch' },
    }))
    await expect(puerto.ingresar('ana@example.test', 'clave-larga')).rejects.toThrow(
      'No pudimos iniciar sesión. Revisa tu conexión e intenta de nuevo.',
    )
  })

  it('define la contraseña del usuario con sesión', async () => {
    const auth = authFalso()
    await crearPuertoContrasenas(auth).definir('clave-larga')
    expect(auth.updateUser).toHaveBeenCalledExactlyOnceWith({ password: 'clave-larga' })
  })

  it.each([
    ['weak_password', 'Esa contraseña es muy débil. Usa al menos 8 caracteres y evita claves comunes.'],
    ['same_password', 'Esa ya es tu contraseña. Escribe una distinta.'],
    [
      'reauthentication_needed',
      'Por seguridad, cierra sesión, entra con código y vuelve a intentarlo.',
    ],
    ['unexpected_failure', 'No pudimos guardar la contraseña. Intenta de nuevo.'],
  ])('traduce el error %s al definir', async (code, mensaje) => {
    const puerto = crearPuertoContrasenas(authFalso({
      definir: { code, status: 422, message: code },
    }))
    await expect(puerto.definir('clave-larga')).rejects.toThrow(mensaje)
  })
})
