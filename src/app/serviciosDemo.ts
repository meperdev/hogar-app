/**
 * Dev-only demo `Servicios`: every authenticated route renders with realistic
 * COP data without Supabase. `src/App.tsx` loads this module through a dynamic
 * `import()` behind `import.meta.env.DEV && import.meta.env.VITE_DEMO === '1'`,
 * so the production bundle never ships the demo dataset.
 *
 * `VITE_DEMO_DELAY_MS` (default 0) delays every port/controller call so loading
 * and skeleton states can be inspected.
 */

import { crearControladorBalance } from './controladorBalance'
import { crearControladorCompraRapida } from './controladorCompraRapida'
import { crearControladorGastos } from './controladorGastos'
import { crearControladorLista } from './controladorLista'
import { crearControladorMascotas } from './controladorMascotas'
import { crearControladorObligaciones } from './controladorObligaciones'
import { ErrorFundacion, type Servicios, type Sesion } from './fundacion'
import { crearDatosDemo } from './demo/datosDemo'
import {
  crearPuertoBalanceDemo,
  crearPuertoCategoriasDemo,
  crearPuertoComentariosDemo,
  crearPuertoComerciosDemo,
  crearPuertoComprasDemo,
  crearPuertoGastosDemo,
  crearPuertoInvitacionesDemo,
  crearPuertoListaDemo,
  crearPuertoMascotasDemo,
  crearPuertoMediosDePagoDemo,
  crearPuertoObligacionesDemo,
} from './demo/puertosDemo'
import { vigentesDeLista } from '../data/lista'

/** Controller methods that are pure and synchronous: never delayed. */
const METODOS_SIN_RETARDO = new Set([
  'observarSesion',
  'borradorInicial',
  'prellenarDesdeLista',
  'mediosPara',
  'validar',
  'desglose',
  'equivalenciaTasa',
])

function esMetodoDemorable(valor: unknown, clave: string): valor is (...args: unknown[]) => unknown {
  return typeof valor === 'function' && !METODOS_SIN_RETARDO.has(clave)
}

export function conRetardo<T extends object>(objeto: T, retardoMs: number): T {
  if (retardoMs <= 0) return objeto
  const salida: Record<string, unknown> = {}
  for (const [clave, valor] of Object.entries(objeto)) {
    salida[clave] = esMetodoDemorable(valor, clave)
      ? (...args: unknown[]) =>
          new Promise((resolver, rechazar) => {
            setTimeout(() => {
              try {
                resolver(valor.apply(objeto, args))
              } catch (error) {
                rechazar(error)
              }
            }, retardoMs)
          })
      : valor
  }
  return salida as T
}

function retardoDesdeEntorno(): number {
  const bruto = import.meta.env.VITE_DEMO_DELAY_MS
  const valor = Number(bruto ?? 0)
  if (!Number.isFinite(valor) || valor <= 0) return 0
  return Math.min(Math.floor(valor), 30_000)
}

export function serviciosDemo(opciones: { retardoMs?: number } = {}): Servicios {
  const retardoMs = opciones.retardoMs ?? retardoDesdeEntorno()
  const datos = crearDatosDemo()
  const demorar = <T extends object>(objeto: T): T => conRetardo(objeto, retardoMs)
  const ahora = () => new Date()

  const observadores = new Set<(sesion: Sesion | null) => void>()
  let sesionActual: Sesion | null = {
    usuarioId: datos.hogar.miembros[0]?.usuarioId ?? 'usuario-santiago',
  }
  const anunciar = () => {
    for (const observador of observadores) observador(sesionActual)
  }

  const auth: Servicios['auth'] = {
    observarSesion(observar) {
      observadores.add(observar)
      if (retardoMs <= 0) {
        observar(sesionActual)
      } else {
        const temporizador = setTimeout(() => {
          if (observadores.has(observar)) observar(sesionActual)
        }, retardoMs)
        return () => {
          clearTimeout(temporizador)
          observadores.delete(observar)
        }
      }
      return () => {
        observadores.delete(observar)
      }
    },
    async pedirCodigo() {
      if (!sesionActual) {
        sesionActual = { usuarioId: datos.hogar.miembros[0]?.usuarioId ?? 'usuario-santiago' }
        anunciar()
      }
    },
    async verificarCodigo() {
      if (!sesionActual) {
        sesionActual = { usuarioId: datos.hogar.miembros[0]?.usuarioId ?? 'usuario-santiago' }
        anunciar()
      }
    },
    async salir() {
      sesionActual = null
      anunciar()
    },
  }

  // Demo only: the password lives in memory until reload, like the rest of the demo data.
  let contrasenaDemo: string | null = null
  const contrasenas: NonNullable<Servicios['contrasenas']> = {
    async ingresar(_correo, contrasena) {
      if (contrasenaDemo === null || contrasena !== contrasenaDemo) {
        throw new ErrorFundacion(
          'Correo o contraseña incorrectos. Si aún no tienes contraseña, entra con código.',
        )
      }
      await auth.verificarCodigo('', '')
    },
    async definir(contrasena) {
      contrasenaDemo = contrasena
    },
  }

  const hogares: Servicios['hogares'] = {
    async cargar() {
      const miembros = datos.hogar.miembros.map(({ usuarioId: _usuarioId, ...miembro }) => miembro)
      const miembroActual = miembros[0]
      if (!miembroActual) return null
      return {
        id: datos.hogar.id,
        nombre: datos.hogar.nombre,
        miembroActual,
        miembros,
      }
    },
    async crear() {
      return {
        hogarId: datos.hogar.id,
        miembroId: datos.hogar.miembros[0]?.id ?? '',
      }
    },
  }

  const nuevoId = datos.nuevoId
  const programar = (tarea: () => void, ms: number) => {
    setTimeout(tarea, ms)
  }

  const servicios: Servicios = {
    auth: demorar(auth),
    hogares: demorar(hogares),
    contrasenas: demorar(contrasenas),
    invitaciones: demorar(crearPuertoInvitacionesDemo(datos)),
    mediosDePago: demorar(crearPuertoMediosDePagoDemo(datos)),
    comercios: demorar(crearPuertoComerciosDemo(datos)),
    categorias: demorar(crearPuertoCategoriasDemo(datos)),
    comentariosRapidos: demorar(crearPuertoComentariosDemo(datos)),
    compras: (alcance) => {
      const listaPort = crearPuertoListaDemo(datos)
      return demorar(
        crearControladorCompraRapida({
          port: demorar(crearPuertoComprasDemo(datos)),
          lista: { vigentes: () => vigentesDeLista(listaPort) },
          alcance,
          ahora,
          nuevoId,
          programar,
        }),
      )
    },
    obligaciones: (alcance) =>
      demorar(
        crearControladorObligaciones({
          port: demorar(crearPuertoObligacionesDemo(datos, alcance)),
          alcance,
          ahora,
          nuevoId,
        }),
      ),
    balance: (alcance) =>
      demorar(
        crearControladorBalance({
          port: demorar(crearPuertoBalanceDemo(datos, alcance)),
          alcance,
          ahora,
          nuevoId,
        }),
      ),
    mascotas: (alcance) =>
      demorar(
        crearControladorMascotas({
          port: demorar(crearPuertoMascotasDemo(datos)),
          alcance,
          ahora,
          nuevoId,
        }),
      ),
    lista: (alcance) =>
      demorar(
        crearControladorLista({
          port: demorar(crearPuertoListaDemo(datos)),
          mascotas: demorar(crearPuertoMascotasDemo(datos)),
          alcance,
          ahora,
          nuevoId,
        }),
      ),
    gastos: (alcance) =>
      demorar(
        crearControladorGastos({
          port: demorar(crearPuertoGastosDemo(datos)),
          alcance,
        }),
      ),
  }

  return servicios
}
