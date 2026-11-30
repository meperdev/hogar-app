// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorFundacion, type Hogar, type Servicios, type Sesion } from '../app/fundacion'
import { RutasFundacion } from './RutasFundacion'

const raices: Root[] = []

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(async () => {
  await act(async () => {
    for (const raiz of raices.splice(0)) {
      raiz.unmount()
    }
  })
  document.body.innerHTML = ''
})

async function montar(servicios: Servicios, rutaInicial = '/') {
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => {
    raiz.render(
      <MemoryRouter initialEntries={[rutaInicial]}>
        <RutasFundacion servicios={servicios} />
      </MemoryRouter>,
    )
  })
  return { contenedor, raiz }
}

function escribirCampo(input: HTMLInputElement, valor: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, valor)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function botonPorTexto(contenedor: HTMLElement, texto: string) {
  return [...contenedor.querySelectorAll('button')].find(
    (boton) => boton.textContent?.trim() === texto,
  )
}

function hogarEjemplo(rolActual: 'admin' | 'miembro' = 'admin'): Hogar {
  const ana = { id: 'ana', nombre: 'Ana', rol: rolActual, activo: true }
  const beto = { id: 'beto', nombre: 'Beto', rol: 'miembro' as const, activo: false }
  return {
    id: 'casa',
    nombre: 'Casa de Ana',
    miembroActual: ana,
    miembros: [ana, beto],
  }
}

function crearServiciosBase(overrides?: {
  cargar?: Servicios['hogares']['cargar']
  crear?: Servicios['hogares']['crear']
  pedirCodigo?: Servicios['auth']['pedirCodigo']
  verificarCodigo?: Servicios['auth']['verificarCodigo']
  contrasenas?: Servicios['contrasenas']
}) {
  let notificar: (sesion: Sesion | null) => void = () => {}
  const dejarDeObservar = vi.fn()
  const servicios: Servicios = {
    auth: {
      observarSesion(observar) {
        notificar = observar
        return dejarDeObservar
      },
      pedirCodigo: overrides?.pedirCodigo ?? vi.fn(async () => {}),
      verificarCodigo: overrides?.verificarCodigo ?? vi.fn(async () => {}),
      salir: vi.fn(async () => notificar(null)),
    },
    hogares: {
      cargar:
        overrides?.cargar ??
        vi.fn(async () => {
          const admin = { id: 'admin', nombre: 'Ana', rol: 'admin' as const, activo: true }
          return { id: 'casa', nombre: 'Casa de Ana', miembroActual: admin, miembros: [admin] }
        }),
      crear: overrides?.crear ?? vi.fn(async () => ({ hogarId: 'casa', miembroId: 'admin' })),
    },
    ...(overrides?.contrasenas ? { contrasenas: overrides.contrasenas } : {}),
  }
  return {
    servicios,
    notificar: (sesion: Sesion | null) => notificar(sesion),
    dejarDeObservar,
  }
}

it('espera la sesión antes de mostrar contenido y limpia el hogar al salir', async () => {
  let notificar: (sesion: Sesion | null) => void = () => {}
  const dejarDeObservar = vi.fn()
  const servicios: Servicios = {
    auth: {
      observarSesion(observar) {
        notificar = observar
        return dejarDeObservar
      },
      pedirCodigo: vi.fn(),
      verificarCodigo: vi.fn(),
      salir: vi.fn(async () => notificar(null)),
    },
    hogares: {
      cargar: vi.fn(async () => {
        const admin = { id: 'admin', nombre: 'Ana', rol: 'admin' as const, activo: true }
        return { id: 'casa', nombre: 'Casa de Ana', miembroActual: admin, miembros: [admin] }
      }),
      crear: vi.fn(),
    },
  }
    const contenedor = document.createElement('div')
    document.body.append(contenedor)
    const raiz = createRoot(contenedor)
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    try {
      await act(async () =>
        raiz.render(
          <MemoryRouter initialEntries={['/hogar']}>
            <RutasFundacion servicios={servicios} />
          </MemoryRouter>,
        ),
      )
      expect(contenedor.textContent).toContain('Restaurando sesión')
      expect(contenedor.querySelector('form')).toBeNull()
      expect(servicios.hogares.cargar).not.toHaveBeenCalled()

      await act(async () => notificar({ usuarioId: 'ana' }))
      expect(servicios.hogares.cargar).toHaveBeenCalledExactlyOnceWith({ usuarioId: 'ana' })
      expect(contenedor.querySelector('h1')?.textContent).toBe('Casa de Ana')
      expect(
        [...contenedor.querySelectorAll('button')].some((b) => b.textContent === 'Cerrar sesión'),
      ).toBe(false)

      const linkAjustes = contenedor.querySelector<HTMLAnchorElement>('a[href="/ajustes"]')
      expect(linkAjustes).not.toBeNull()
      await act(async () => linkAjustes?.click())
      expect(contenedor.querySelector('h1')?.textContent).toBe('Ajustes y exportación')

      const botonesAjustes = [...contenedor.querySelectorAll('button')]
      const salir = botonesAjustes.find((boton) => boton.textContent === 'Cerrar sesión')
      expect(salir).toBeDefined()
      expect(botonesAjustes.at(-1)).toBe(salir)

      await act(async () => salir?.click())
      expect(servicios.auth.salir).toHaveBeenCalledOnce()
      expect(contenedor.textContent).not.toContain('Casa de Ana')
      expect(contenedor.querySelector('h1')?.textContent).toBe('Ingresa a MeperHome')
    } finally {
      await act(async () => raiz.unmount())
      contenedor.remove()
      vi.unstubAllGlobals()
    }
    expect(dejarDeObservar).toHaveBeenCalledOnce()
  })

describe('Flujo de ingreso OTP', () => {
  it('valida correo, envía código, verifica conservando cero inicial y permite cambiar correo', async () => {
    const { servicios, notificar } = crearServiciosBase()
    const { contenedor } = await montar(servicios)
    await act(async () => notificar(null))

    expect(contenedor.querySelector('h1')?.textContent).toBe('Ingresa a MeperHome')
    expect(contenedor.querySelector('main#contenido')?.getAttribute('tabindex')).toBe('-1')
    const inputCorreo = contenedor.querySelector<HTMLInputElement>('#ingreso-correo')
    expect(inputCorreo).not.toBeNull()
    expect(contenedor.querySelector('label[for="ingreso-correo"]')).not.toBeNull()

    await act(async () => {
      if (inputCorreo) escribirCampo(inputCorreo, 'sin-arroba')
    })
    await act(async () => {
      contenedor.querySelector('form')?.requestSubmit()
    })
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'Ingresa un correo válido.',
    )
    expect(servicios.auth.pedirCodigo).not.toHaveBeenCalled()

    await act(async () => {
      if (inputCorreo) escribirCampo(inputCorreo, '  ana@example.test  ')
    })
    await act(async () => {
      contenedor.querySelector('form')?.requestSubmit()
    })
    expect(servicios.auth.pedirCodigo).toHaveBeenCalledExactlyOnceWith('ana@example.test')
    expect(contenedor.textContent).toContain('Ingresa el código que enviamos a ana@example.test.')

    const inputCodigo = contenedor.querySelector<HTMLInputElement>('#ingreso-codigo')
    expect(inputCodigo).not.toBeNull()
    expect(contenedor.querySelector('label[for="ingreso-codigo"]')).not.toBeNull()

    await act(async () => {
      if (inputCodigo) escribirCampo(inputCodigo, '012345')
    })
    await act(async () => {
      contenedor.querySelector('form')?.requestSubmit()
    })
    expect(servicios.auth.verificarCodigo).toHaveBeenCalledExactlyOnceWith(
      'ana@example.test',
      '012345',
    )

    const volverCorreo = [...contenedor.querySelectorAll('button')].find(
      (boton) => boton.textContent === 'Cambiar correo o pedir otro código',
    )
    expect(volverCorreo).toBeDefined()
    await act(async () => volverCorreo?.click())
    expect(contenedor.querySelector('#ingreso-correo')).not.toBeNull()
    // Without a password port the screen keeps the code-only flow.
    expect(contenedor.querySelector('[aria-label="Forma de ingreso"]')).toBeNull()
  })

  it('ingresa con correo y contraseña, explica el error y vuelve al código', async () => {
    const ingresar = vi.fn(async () => {})
    ingresar.mockRejectedValueOnce(new ErrorFundacion(
      'Correo o contraseña incorrectos. Si aún no tienes contraseña, entra con código.',
    ))
    const { servicios, notificar } = crearServiciosBase({
      contrasenas: { ingresar, definir: vi.fn(async () => {}) },
    })
    const { contenedor } = await montar(servicios)
    await act(async () => notificar(null))

    expect(contenedor.textContent).toContain('Código por correo o contraseña')
    const modoContrasena = botonPorTexto(contenedor, 'Contraseña')
    expect(modoContrasena?.getAttribute('aria-pressed')).toBe('false')
    await act(async () => modoContrasena?.click())
    expect(modoContrasena?.getAttribute('aria-pressed')).toBe('true')

    const inputCorreo = contenedor.querySelector<HTMLInputElement>('#ingreso-correo')
    const inputContrasena = contenedor.querySelector<HTMLInputElement>('#ingreso-contrasena')
    expect(inputContrasena?.type).toBe('password')
    expect(inputContrasena?.getAttribute('autocomplete')).toBe('current-password')
    expect(contenedor.querySelector('label[for="ingreso-contrasena"]')).not.toBeNull()
    expect(contenedor.textContent).toContain('Si aún no tienes contraseña, entra con código')

    await act(async () => {
      if (inputCorreo) escribirCampo(inputCorreo, ' ana@example.test ')
      if (inputContrasena) escribirCampo(inputContrasena, 'clave-larga')
    })
    await act(async () => {
      contenedor.querySelector('form')?.requestSubmit()
    })
    expect(ingresar).toHaveBeenCalledExactlyOnceWith('ana@example.test', 'clave-larga')
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'Correo o contraseña incorrectos.',
    )
    expect(servicios.auth.pedirCodigo).not.toHaveBeenCalled()

    await act(async () => {
      contenedor.querySelector('form')?.requestSubmit()
    })
    expect(ingresar).toHaveBeenCalledTimes(2)
    expect(contenedor.querySelector('[role="alert"]')).toBeNull()

    await act(async () => botonPorTexto(contenedor, 'Código por correo')?.click())
    expect(contenedor.querySelector('#ingreso-contrasena')).toBeNull()
    expect(botonPorTexto(contenedor, 'Enviar código')).toBeDefined()
  })

  it('muestra el error de correo inválido en el campo de correo del modo contraseña', async () => {
    const ingresar = vi.fn(async () => {})
    const { servicios, notificar } = crearServiciosBase({
      contrasenas: { ingresar, definir: vi.fn(async () => {}) },
    })
    const { contenedor } = await montar(servicios)
    await act(async () => notificar(null))
    await act(async () => botonPorTexto(contenedor, 'Contraseña')?.click())
    await act(async () => {
      escribirCampo(contenedor.querySelector<HTMLInputElement>('#ingreso-correo')!, 'sin-arroba')
      escribirCampo(contenedor.querySelector<HTMLInputElement>('#ingreso-contrasena')!, 'clave-larga')
    })
    await act(async () => contenedor.querySelector('form')?.requestSubmit())

    const correo = contenedor.querySelector('#ingreso-correo')!
    expect(correo.getAttribute('aria-invalid')).toBe('true')
    expect(contenedor.querySelector('#ingreso-correo-error')?.textContent).toContain(
      'Ingresa un correo válido.',
    )
    expect(contenedor.querySelector('#ingreso-contrasena')?.getAttribute('aria-invalid')).toBeNull()
    expect(ingresar).not.toHaveBeenCalled()

    // A missing password still belongs to the password field.
    await act(async () => {
      escribirCampo(contenedor.querySelector<HTMLInputElement>('#ingreso-correo')!, 'ana@example.test')
      escribirCampo(contenedor.querySelector<HTMLInputElement>('#ingreso-contrasena')!, '')
    })
    await act(async () => contenedor.querySelector('form')?.requestSubmit())
    expect(contenedor.querySelector('#ingreso-contrasena-error')?.textContent).toContain(
      'Ingresa tu contraseña.',
    )
    expect(contenedor.querySelector('#ingreso-correo')?.getAttribute('aria-invalid')).toBeNull()
  })

  it('ofrece Entrar con código debajo del formulario de contraseña', async () => {
    const { servicios, notificar } = crearServiciosBase({
      contrasenas: { ingresar: vi.fn(async () => {}), definir: vi.fn(async () => {}) },
    })
    const { contenedor } = await montar(servicios)
    await act(async () => notificar(null))
    await act(async () => botonPorTexto(contenedor, 'Contraseña')?.click())

    const enviar = contenedor.querySelector('button[type="submit"]')!
    const conCodigo = botonPorTexto(contenedor, 'Entrar con código')!
    expect(conCodigo).toBeDefined()
    expect(enviar.compareDocumentPosition(conCodigo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await act(async () => conCodigo.click())
    expect(contenedor.querySelector('#ingreso-contrasena')).toBeNull()
    expect(botonPorTexto(contenedor, 'Código por correo')?.getAttribute('aria-pressed')).toBe('true')
  })

  it('bloquea el cambio de modo mientras una solicitud está en curso', async () => {
    let rechazar!: (error: Error) => void
    const ingresar = vi.fn(() => new Promise<void>((_, fallar) => { rechazar = fallar }))
    let resolverEnvio!: () => void
    const pedirCodigo = vi.fn(() => new Promise<void>((listo) => { resolverEnvio = listo }))
    const { servicios, notificar } = crearServiciosBase({
      pedirCodigo,
      contrasenas: { ingresar, definir: vi.fn(async () => {}) },
    })
    const { contenedor } = await montar(servicios)
    await act(async () => notificar(null))

    // Pending password sign-in: switching to the code flow is not possible.
    await act(async () => botonPorTexto(contenedor, 'Contraseña')?.click())
    await act(async () => {
      escribirCampo(contenedor.querySelector<HTMLInputElement>('#ingreso-correo')!, 'ana@example.test')
      escribirCampo(contenedor.querySelector<HTMLInputElement>('#ingreso-contrasena')!, 'clave-larga')
    })
    await act(async () => contenedor.querySelector('form')?.requestSubmit())
    expect(botonPorTexto(contenedor, 'Código por correo')?.disabled).toBe(true)
    expect(botonPorTexto(contenedor, 'Entrar con código')?.disabled).toBe(true)
    await act(async () => botonPorTexto(contenedor, 'Código por correo')?.click())
    await act(async () => rechazar(new ErrorFundacion('Correo o contraseña incorrectos.')))
    expect(contenedor.querySelector('#ingreso-contrasena')).not.toBeNull()
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'Correo o contraseña incorrectos.',
    )

    // Pending code request: switching to password is not possible either.
    await act(async () => botonPorTexto(contenedor, 'Código por correo')?.click())
    await act(async () => contenedor.querySelector('form')?.requestSubmit())
    expect(pedirCodigo).toHaveBeenCalledOnce()
    expect(botonPorTexto(contenedor, 'Contraseña')?.disabled).toBe(true)
    await act(async () => botonPorTexto(contenedor, 'Contraseña')?.click())
    await act(async () => resolverEnvio())
    expect(contenedor.querySelector('#ingreso-contrasena')).toBeNull()
    expect(contenedor.querySelector('#ingreso-codigo')).not.toBeNull()
  })
})

describe('Contraseña desde Ajustes', () => {
  it('crea la contraseña tras validar largo y coincidencia', async () => {
    const definir = vi.fn(async () => {})
    const { servicios, notificar } = crearServiciosBase({
      contrasenas: { ingresar: vi.fn(async () => {}), definir },
    })
    const { contenedor } = await montar(servicios, '/ajustes')
    await act(async () => notificar({ usuarioId: 'usuario-ana' }))

    expect(contenedor.textContent).toContain('Si la olvidas, entra con código y crea otra.')
    await act(async () => botonPorTexto(contenedor, 'Crear o cambiar contraseña')?.click())
    const nueva = contenedor.querySelector<HTMLInputElement>('#contrasena-nueva')
    const confirmar = contenedor.querySelector<HTMLInputElement>('#contrasena-confirmar')
    expect(nueva?.type).toBe('password')
    expect(nueva?.getAttribute('autocomplete')).toBe('new-password')
    expect(confirmar?.getAttribute('autocomplete')).toBe('new-password')

    await act(async () => {
      if (nueva) escribirCampo(nueva, 'clave-larga')
      if (confirmar) escribirCampo(confirmar, 'clave-larg')
    })
    await act(async () => botonPorTexto(contenedor, 'Guardar contraseña')?.click())
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'Las contraseñas no coinciden.',
    )
    expect(definir).not.toHaveBeenCalled()

    await act(async () => {
      if (confirmar) escribirCampo(confirmar, 'clave-larga')
    })
    await act(async () => botonPorTexto(contenedor, 'Guardar contraseña')?.click())
    expect(definir).toHaveBeenCalledExactlyOnceWith('clave-larga')
    expect(contenedor.textContent).toContain(
      'Listo. Ya puedes entrar con tu correo y esta contraseña.',
    )
    expect(contenedor.querySelector('#contrasena-nueva')).toBeNull()
  })

  it('muestra el rechazo del servidor y permite reintentar sin perder lo escrito', async () => {
    const definir = vi.fn(async () => {})
    definir.mockRejectedValueOnce(new ErrorFundacion('Esa ya es tu contraseña. Escribe una distinta.'))
    const { servicios, notificar } = crearServiciosBase({
      contrasenas: { ingresar: vi.fn(async () => {}), definir },
    })
    const { contenedor } = await montar(servicios, '/ajustes')
    await act(async () => notificar({ usuarioId: 'usuario-ana' }))
    await act(async () => botonPorTexto(contenedor, 'Crear o cambiar contraseña')?.click())
    const nueva = contenedor.querySelector<HTMLInputElement>('#contrasena-nueva')!
    const confirmar = contenedor.querySelector<HTMLInputElement>('#contrasena-confirmar')!
    await act(async () => {
      escribirCampo(nueva, 'clave-larga')
      escribirCampo(confirmar, 'clave-larga')
    })
    await act(async () => botonPorTexto(contenedor, 'Guardar contraseña')?.click())

    expect(definir).toHaveBeenCalledExactlyOnceWith('clave-larga')
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'Esa ya es tu contraseña. Escribe una distinta.',
    )
    expect(contenedor.textContent).not.toContain('Listo. Ya puedes entrar')
    expect(botonPorTexto(contenedor, 'Guardar contraseña')?.disabled).toBe(false)
    expect(contenedor.querySelector<HTMLInputElement>('#contrasena-nueva')?.value).toBe('clave-larga')

    await act(async () => botonPorTexto(contenedor, 'Guardar contraseña')?.click())
    expect(definir).toHaveBeenCalledTimes(2)
    expect(contenedor.textContent).toContain('Listo. Ya puedes entrar con tu correo y esta contraseña.')
  })
})

describe('Alta de hogar y recuperación de errores', () => {
  it('redirige a crear hogar cuando no existe uno, valida nombres y recarga al crear', async () => {
    const cargar = vi
      .fn<Servicios['hogares']['cargar']>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(hogarEjemplo())
    const { servicios, notificar } = crearServiciosBase({ cargar })
    const { contenedor } = await montar(servicios)
    await act(async () => notificar({ usuarioId: 'ana' }))

    expect(contenedor.querySelector('h1')?.textContent).toBe('Crea tu hogar')
    expect(contenedor.querySelector('label[for="hogar-nombre"]')).not.toBeNull()
    expect(contenedor.querySelector('label[for="hogar-miembro"]')).not.toBeNull()

    await act(async () => {
      contenedor.querySelector('form')?.requestSubmit()
    })
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'Ingresa el nombre del hogar y tu nombre.',
    )
    expect(servicios.hogares.crear).not.toHaveBeenCalled()

    const inputNombre = contenedor.querySelector<HTMLInputElement>('#hogar-nombre')
    const inputMiembro = contenedor.querySelector<HTMLInputElement>('#hogar-miembro')
    await act(async () => {
      if (inputNombre) escribirCampo(inputNombre, ' Casa de Ana ')
      if (inputMiembro) escribirCampo(inputMiembro, ' Ana ')
    })
    await act(async () => {
      contenedor.querySelector('form')?.requestSubmit()
    })

    expect(servicios.hogares.crear).toHaveBeenCalledExactlyOnceWith({
      nombre: 'Casa de Ana',
      nombreMiembro: 'Ana',
    })
    expect(cargar).toHaveBeenCalledTimes(2)
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
  })

  it('muestra estado de error al cargar el hogar y permite reintentar', async () => {
    const cargar = vi
      .fn<Servicios['hogares']['cargar']>()
      .mockRejectedValueOnce(new Error('fallo de red'))
      .mockResolvedValueOnce(hogarEjemplo())
    const { servicios, notificar } = crearServiciosBase({ cargar })
    const { contenedor } = await montar(servicios)
    await act(async () => notificar({ usuarioId: 'ana' }))

    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos cargar el hogar.',
    )
    const reintentar = [...contenedor.querySelectorAll('button')].find(
      (boton) => boton.textContent === 'Reintentar',
    )
    expect(reintentar).toBeDefined()
    await act(async () => reintentar?.click())
    expect(cargar).toHaveBeenCalledTimes(2)
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
  })
})

describe('Shell autenticado, navegación e invitaciones', () => {
  it('abre Compra rápida por defecto al iniciar sesión y navega entre los 4 núcleos y /hogar', async () => {
    const { servicios, notificar } = crearServiciosBase({
      cargar: vi.fn(async () => hogarEjemplo('admin')),
    })
    const { contenedor } = await montar(servicios)
    await act(async () => notificar({ usuarioId: 'ana' }))

    expect(contenedor.querySelectorAll('h1')).toHaveLength(1)
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
    const linkCompraActivo = [...contenedor.querySelectorAll<HTMLAnchorElement>('nav a')].find(
      (enlace) => enlace.getAttribute('aria-current') === 'page',
    )
    expect(linkCompraActivo?.textContent?.trim()).toBe('Compra')

    const casos: Array<[string, string]> = [
      ['Compra', 'Compra rápida'],
      ['Gastos', 'Gastos'],
      ['Obligaciones', 'Obligaciones'],
      ['Balance', 'Balance'],
      ['Mascotas', 'Mascotas'],
    ]

    for (const [etiqueta, tituloEsperado] of casos) {
      const link = [...contenedor.querySelectorAll<HTMLAnchorElement>('nav a')].find(
        (enlace) => enlace.textContent?.trim() === etiqueta,
      )
      expect(link).toBeDefined()
      await act(async () => {
        link?.click()
      })
      expect(contenedor.querySelector('h1')?.textContent).toBe(tituloEsperado)
      const linkActivo = [...contenedor.querySelectorAll<HTMLAnchorElement>('nav a')].find(
        (enlace) => enlace.getAttribute('aria-current') === 'page',
      )
      expect(linkActivo?.textContent?.trim()).toBe(etiqueta)
    }

    const linkBalance = [...contenedor.querySelectorAll<HTMLAnchorElement>('nav a')].find(
      (enlace) => enlace.textContent?.trim() === 'Balance',
    )
    await act(async () => {
      linkBalance?.click()
    })
    const linkAjustesEnBalance = [...contenedor.querySelectorAll<HTMLAnchorElement>('a')].find(
      (enlace) => enlace.textContent?.trim() === 'Ajustes',
    )
    expect(linkAjustesEnBalance).toBeUndefined()

    const linkHogar = contenedor.querySelector<HTMLAnchorElement>(
      'a[aria-label="Mi perfil y hogar"]',
    )
    await act(async () => {
      linkHogar?.click()
    })
    const linkAjustes = [...contenedor.querySelectorAll<HTMLAnchorElement>('a')].find(
      (enlace) => enlace.textContent?.trim() === 'Ajustes',
    )
    expect(linkAjustes).toBeDefined()
    await act(async () => {
      linkAjustes?.click()
    })
    expect(contenedor.querySelector('h1')?.textContent).toBe('Ajustes y exportación')

    const linkVolver = contenedor.querySelector<HTMLAnchorElement>(
      'a[aria-label="Volver a Casa de Ana"]',
    )
    expect(linkVolver).not.toBeNull()
    await act(async () => {
      linkVolver?.click()
    })
    expect(contenedor.querySelector('h1')?.textContent).toBe('Casa de Ana')
    expect(contenedor.textContent).toContain('Ana')
    expect(contenedor.textContent).toContain('Administrador')
    expect(contenedor.textContent).toContain('Tu sesión')
    expect(contenedor.textContent).toContain('Beto')
    expect(contenedor.textContent).toContain('Inactivo')
    expect(contenedor.textContent).toContain(
      'La invitación a nuevos miembros todavía no está disponible.',
    )
  })

  it('oculta el aviso de invitación cuando el miembro no es administrador', async () => {
    const { servicios, notificar } = crearServiciosBase({
      cargar: vi.fn(async () => hogarEjemplo('miembro')),
    })
    const { contenedor } = await montar(servicios, '/hogar')
    await act(async () => notificar({ usuarioId: 'ana' }))

    expect(contenedor.querySelector('h1')?.textContent).toBe('Casa de Ana')
    expect(contenedor.textContent).not.toContain(
      'La invitación a nuevos miembros todavía no está disponible.',
    )
  })

  it('muestra acceso directo al perfil/hogar desde Compra y permite agregar medios de pago', async () => {
    const listar = vi.fn(async () => [
      {
        id: 'mp-1',
        nombre: 'Efectivo (Ana)',
        tipo: 'efectivo' as const,
        ownerTipo: 'miembro' as const,
        ownerMiembroId: 'ana-id',
        activo: true,
        orden: 0,
      },
    ])
    const crear = vi.fn(async (entrada: { nombre: string; tipo: 'efectivo' | 'cuenta'; ownerTipo: 'miembro' | 'hogar' }) => ({
      id: 'mp-2',
      nombre: entrada.nombre.trim(),
      tipo: entrada.tipo,
      ownerTipo: entrada.ownerTipo,
      ownerMiembroId: entrada.ownerTipo === 'miembro' ? 'ana-id' : null,
      activo: true,
      orden: 1,
    }))
    const reordenar = vi.fn(async () => {})
    const { servicios, notificar } = crearServiciosBase({
      cargar: vi.fn(async () => hogarEjemplo('admin')),
    })
    servicios.mediosDePago = {
      listar,
      crear,
      cambiarActivo: vi.fn(async (id, activo) => ({ id, activo })),
      reordenar,
    }

    const { contenedor } = await montar(servicios)
    await act(async () => notificar({ usuarioId: 'ana' }))

    const linkPerfil = contenedor.querySelector<HTMLAnchorElement>(
      'a[aria-label="Mi perfil y hogar"]',
    )
    expect(linkPerfil).not.toBeNull()
    await act(async () => {
      linkPerfil?.click()
    })
    expect(contenedor.querySelector('h1')?.textContent).toBe('Casa de Ana')
    await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/ajustes"]')!.click())
    expect(contenedor.querySelector('details:has(> summary)')?.hasAttribute('open')).toBe(false)
    expect(contenedor.textContent).toContain('Medios de pago (contado)')
    expect(contenedor.textContent).toContain('Efectivo (Ana)')

    const botonAgregar = [...contenedor.querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === 'Agregar medio',
    )
    expect(botonAgregar).toBeDefined()
    await act(async () => {
      botonAgregar?.click()
    })

    const inputNombre = contenedor.querySelector<HTMLInputElement>('#medio-nuevo-nombre')
    expect(inputNombre).not.toBeNull()
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(inputNombre, 'Nequi Ana')
      inputNombre?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const form = inputNombre?.closest('form')
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(crear).toHaveBeenCalledWith({ nombre: 'Nequi Ana', tipo: 'cuenta', ownerTipo: 'miembro' })
    expect(contenedor.textContent).toContain('Nequi Ana')

    const asaNequi = contenedor.querySelector<HTMLButtonElement>('button[aria-label="Reordenar Nequi Ana"]')
    expect(asaNequi).not.toBeNull()
    await act(async () => {
      asaNequi?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    })

    expect(reordenar).toHaveBeenCalledWith(['mp-2', 'mp-1'])
    const idsEnDom = [...contenedor.querySelectorAll<HTMLLIElement>('li[data-medio-id]')].map(
      (el) => el.dataset.medioId,
    )
    expect(idsEnDom).toEqual(['mp-2', 'mp-1'])
  })

  it('permite crear, editar y reordenar comercios frecuentes dentro de Ajustes', async () => {
    const listar = vi.fn(async () => ({
      comercios: [
        {
          id: 'cf-1',
          nombre: 'D1',
          categoriaSugeridaId: 'cat-m',
          activo: true,
          orden: 0,
        },
      ],
      categorias: [{ id: 'cat-m', nombre: 'Mercado', icono: 'mercado', orden: 1 }],
    }))
    const crear = vi.fn(async (entrada: { nombre: string; categoriaSugeridaId: string | null }) => ({
      id: 'cf-2',
      nombre: entrada.nombre.trim(),
      categoriaSugeridaId: entrada.categoriaSugeridaId,
      activo: true,
      orden: 1,
    }))
    const editar = vi.fn(async (entrada: { comercioId: string; nombre: string; categoriaSugeridaId: string | null }) => ({
      id: entrada.comercioId,
      nombre: entrada.nombre.trim(),
      categoriaSugeridaId: entrada.categoriaSugeridaId,
      activo: true,
      orden: 1,
    }))
    const reordenar = vi.fn(async () => {})
    const { servicios, notificar } = crearServiciosBase({
      cargar: vi.fn(async () => hogarEjemplo('admin')),
    })
    servicios.comercios = {
      listar,
      crear,
      editar,
      cambiarActivo: vi.fn(async (id, activo) => ({ id, activo })),
      eliminar: vi.fn(async () => {}),
      reordenar,
    }

    const { contenedor } = await montar(servicios)
    await act(async () => notificar({ usuarioId: 'ana' }))

    await act(async () => {
      contenedor
        .querySelector<HTMLAnchorElement>('a[aria-label="Mi perfil y hogar"]')
        ?.click()
    })
    await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/ajustes"]')!.click())
    expect(contenedor.textContent).toContain('Comercios frecuentes')

    const btnAgregar = [...contenedor.querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === 'Agregar comercio',
    )
    await act(async () => {
      btnAgregar?.click()
    })

    const inputNombre = contenedor.querySelector<HTMLInputElement>('#comercio-nuevo-nombre')
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(inputNombre, 'Dollarcity')
      inputNombre?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      inputNombre?.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(crear).toHaveBeenCalledWith({ nombre: 'Dollarcity', categoriaSugeridaId: null })
    expect(contenedor.textContent).toContain('Dollarcity')

    const asaDollar = contenedor.querySelector<HTMLButtonElement>(
      'button[aria-label="Reordenar Dollarcity"]',
    )
    await act(async () => {
      asaDollar?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    })
    expect(reordenar).toHaveBeenCalledWith(['cf-2', 'cf-1'])
  })

  it('permite crear un medio de pago para otro miembro activo (Sofía) y editar su dueño', async () => {
    const baseHogar = hogarEjemplo('admin')
    const hogarConSofia: Hogar = {
      ...baseHogar,
      miembros: [
        baseHogar.miembroActual,
        { id: 'sofia-id', nombre: 'Sofía', rol: 'miembro', activo: true, tieneCuenta: false },
      ],
    }
    const crear = vi.fn(async (entrada: { nombre: string; tipo: 'efectivo' | 'cuenta'; ownerTipo: 'miembro' | 'hogar'; ownerMiembroId?: string | null }) => ({
      id: 'mp-sofia',
      nombre: entrada.nombre.trim(),
      tipo: entrada.tipo,
      ownerTipo: entrada.ownerTipo,
      ownerMiembroId: entrada.ownerMiembroId ?? 'ana',
      activo: true,
      orden: 0,
    }))
    const editar = vi.fn(async (entrada: { medioId: string; nombre: string; ownerTipo: 'miembro' | 'hogar'; ownerMiembroId?: string | null }) => ({
      id: entrada.medioId,
      nombre: entrada.nombre.trim(),
      tipo: 'cuenta' as const,
      ownerTipo: entrada.ownerTipo,
      ownerMiembroId: entrada.ownerMiembroId ?? null,
      activo: true,
      orden: 0,
    }))

    const { servicios, notificar } = crearServiciosBase({
      cargar: vi.fn(async () => hogarConSofia),
    })
    servicios.mediosDePago = {
      listar: vi.fn(async () => []),
      crear,
      editar,
      cambiarActivo: vi.fn(async (id, activo) => ({ id, activo })),
      reordenar: vi.fn(async () => {}),
    }

    const { contenedor } = await montar(servicios)
    await act(async () => notificar({ usuarioId: 'ana' }))
    await act(async () => {
      contenedor.querySelector<HTMLAnchorElement>('a[aria-label="Mi perfil y hogar"]')?.click()
    })

    await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/ajustes"]')!.click())
    const botonAgregar = [...contenedor.querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === 'Agregar medio',
    )
    await act(async () => botonAgregar?.click())

    const inputNombre = contenedor.querySelector<HTMLInputElement>('#medio-nuevo-nombre')!
    const botonDueno = contenedor.querySelector<HTMLButtonElement>('#medio-nuevo-dueno')!
    expect(botonDueno).not.toBeNull()

    await act(async () => {
      botonDueno.click()
      escribirCampo(inputNombre, 'Efectivo Sofía')
    })
    const opcionesDueno = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]
    expect(opcionesDueno.map((opcion) => opcion.textContent)).toContain('Sofía')
    await act(async () => {
      opcionesDueno.find((opcion) => opcion.textContent === 'Sofía')?.click()
    })
    await act(async () => {
      inputNombre.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(crear).toHaveBeenCalledWith({
      nombre: 'Efectivo Sofía',
      tipo: 'cuenta',
      ownerTipo: 'miembro',
      ownerMiembroId: 'sofia-id',
    })
    expect(contenedor.textContent).toContain('Sofía · Cuenta')

    // Editar now lives in the row's actions menu (portaled to document.body).
    const btnMenu = contenedor.querySelector<HTMLButtonElement>('button[aria-label="Acciones de Efectivo Sofía"]')
    await act(async () => btnMenu?.click())
    const btnEditar = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (b) => b.textContent === 'Editar',
    )
    await act(async () => btnEditar?.click())
    const inputEditNombre = contenedor.querySelector<HTMLInputElement>('#editar-medio-nombre-mp-sofia')!
    await act(async () => {
      escribirCampo(inputEditNombre, 'Nequi Sofía')
    })
    await act(async () => {
      inputEditNombre.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(editar).toHaveBeenCalledWith({
      medioId: 'mp-sofia',
      nombre: 'Nequi Sofía',
      ownerTipo: 'miembro',
      ownerMiembroId: 'sofia-id',
    })
    expect(contenedor.textContent).toContain('Nequi Sofía')
  })
})

describe('Hero de identidad del hogar (S10.4)', () => {
  it('lleva la identidad al hero de marca y deja la salida solo en Ajustes', async () => {
    const { servicios, notificar } = crearServiciosBase({
      cargar: vi.fn(async () => hogarEjemplo('admin')),
    })
    const { contenedor } = await montar(servicios, '/hogar')
    await act(async () => notificar({ usuarioId: 'ana' }))

    expect(contenedor.querySelectorAll('.superficie-marca')).toHaveLength(1)
    const hero = contenedor.querySelector('.superficie-marca')!
    expect(contenedor.querySelector('h1')?.textContent).toBe('Casa de Ana')
    expect(contenedor.querySelector('.hogar-titulo-grande')?.textContent).toContain('2 miembros')
    expect(hero.textContent).toContain('Ana · Administrador')
    expect(hero.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Miembros: Ana, Beto',
    )
    expect(hero.textContent).toContain('Compra rápida')
    expect(hero.textContent).toContain('Ajustes')
    expect(hero.querySelector('[data-variante="secundario"]')).not.toBeNull()

    // Single exit (PR #30): Cerrar sesión lives only in Ajustes, never on /hogar.
    expect(contenedor.textContent).not.toContain('Cerrar sesión')

    // La lista de miembros sigue debajo del hero.
    expect(contenedor.textContent).toContain('Tu sesión')
    expect(contenedor.textContent).toContain('Inactivo')
  })
})
