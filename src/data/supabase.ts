import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { crearControladorBalance } from '../app/controladorBalance'
import { crearControladorCompraRapida } from '../app/controladorCompraRapida'
import { crearControladorGastos } from '../app/controladorGastos'
import { crearControladorMascotas } from '../app/controladorMascotas'
import { crearControladorObligaciones } from '../app/controladorObligaciones'
import { crearControladorLista } from '../app/controladorLista'
import { ErrorFundacion, type Servicios } from '../app/fundacion'
import { crearPuertoBalance, crearRemotoBalance } from './balance'
import { crearCategoriasSupabase } from './categorias'
import { crearComentariosRapidosSupabase } from './comentariosRapidos'
import { crearComerciosSupabase } from './comercios'
import { crearPuertoContrasenas } from './contrasenas'
import { crearPuertoCompraRapida, crearRemotoSupabase } from './compraRapida'
import { AdministradorBaseActor } from './db'
import { crearPuertoGastos, crearRemotoGastos } from './gastos'
import { crearPuertoInvitaciones } from './invitaciones'
import { crearPuertoLista, crearOrdenListaCompra, crearRemotoLista, vigentesDeLista } from './lista'
import { crearPuertoMascotas, crearRemotoMascotas } from './mascotas'
import { crearMediosDePagoSupabase } from './mediosDePago'
import { crearPuertoObligaciones, crearRemotoObligaciones } from './obligaciones'
import { uuidV7 } from './uuid'

const configuracion = z.object({
  // z.httpUrl() exige un dominio con TLD y rechaza http://127.0.0.1:54321 (Supabase local).
  url: z.url({ protocol: /^https?$/ }),
  clavePublica: z.string().trim().min(1).refine((clave) => !clave.startsWith('sb_secret_')),
})
const miembro = z.object({
  id: z.uuid(),
  nombre: z.string(),
  rol: z.enum(['admin', 'miembro']),
  activo: z.boolean(),
  usuario_id: z.uuid().nullable(),
})

export function conectarSupabase(url: unknown, clavePublica: unknown): Servicios | null {
  const config = configuracion.safeParse({ url, clavePublica })
  if (!config.success) return null

  const cliente = createClient(config.data.url, config.data.clavePublica, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  })

  // Una sola base viva por conexión: al cambiar de actor se cierra la anterior.
  const bases = new AdministradorBaseActor()
  const remoto = crearRemotoSupabase(cliente)

  return {
    auth: {
      observarSesion(observar) {
        const { data } = cliente.auth.onAuthStateChange((_, sesion) => {
          observar(sesion ? { usuarioId: sesion.user.id } : null)
        })
        return () => data.subscription.unsubscribe()
      },
      async pedirCodigo(email) {
        const { error } = await cliente.auth.signInWithOtp({ email })
        if (error) throw new ErrorFundacion('No pudimos enviar el código. Intenta de nuevo.')
      },
      async verificarCodigo(email, token) {
        const { error } = await cliente.auth.verifyOtp({ email, token, type: 'email' })
        if (error) throw new ErrorFundacion('Código inválido o vencido. Revísalo o pide otro.')
      },
      async salir() {
        const { error } = await cliente.auth.signOut({ scope: 'local' })
        if (error) throw new ErrorFundacion('No pudimos cerrar la sesión. Intenta de nuevo.')
      },
    },
    contrasenas: crearPuertoContrasenas(cliente.auth),
    hogares: {
      async cargar({ usuarioId }) {
        const afiliacion = await cliente.from('miembro').select('id,hogar_id')
          .eq('usuario_id', usuarioId).eq('activo', true).is('eliminado_en', null)
          .maybeSingle()
        if (afiliacion.error) throw afiliacion.error
        if (!afiliacion.data) return null
        const { id, hogar_id: hogarId } = z.object({
          id: z.uuid(), hogar_id: z.uuid(),
        }).parse(afiliacion.data)

        const [hogar, miembros] = await Promise.all([
          cliente.from('hogar').select('id,nombre').eq('id', hogarId)
            .is('eliminado_en', null).maybeSingle(),
          cliente.from('miembro').select('id,nombre,rol,activo,usuario_id').eq('hogar_id', hogarId)
            .is('eliminado_en', null).order('nombre'),
        ])
        if (hogar.error) throw hogar.error
        if (miembros.error) throw miembros.error
        if (!hogar.data) return null
        const lista = miembro.array().parse(miembros.data).map(({ usuario_id, ...rest }) => ({
          ...rest,
          tieneCuenta: usuario_id !== null,
        }))
        const miembroActual = lista.find((fila) => fila.id === id && fila.activo)
        if (!miembroActual) return null
        return {
          ...z.object({ id: z.uuid(), nombre: z.string() }).parse(hogar.data),
          miembros: lista,
          miembroActual,
        }
      },
      async crear({ nombre, nombreMiembro }) {
        const { data, error } = await cliente.rpc('crear_hogar', {
          p_nombre: nombre, p_nombre_miembro: nombreMiembro,
        })
        if (error?.code === '23505') throw new ErrorFundacion('Ya perteneces a un hogar.')
        if (error?.code === '22023') throw new ErrorFundacion('Revisa el largo de los nombres.')
        if (error) throw error
        const resultado = z.object({ hogar_id: z.uuid(), miembro_id: z.uuid() }).parse(data)
        return { hogarId: resultado.hogar_id, miembroId: resultado.miembro_id }
      },
    },
    invitaciones: crearPuertoInvitaciones(cliente),
    mediosDePago: crearMediosDePagoSupabase(cliente),
    comercios: crearComerciosSupabase(cliente),
    categorias: crearCategoriasSupabase(cliente),
    comentariosRapidos: crearComentariosRapidosSupabase(cliente),
    compras: (alcance) => {
      // La compra consulta la lista para descartar vínculos huérfanos y para
      // ordenar el envío de las altas antes del lote con vínculos (S8).
      const base = () => bases.abrir(alcance)
      const listaPort = crearPuertoLista({
        base,
        remoto: crearRemotoLista(cliente),
        hogarId: alcance.hogarId,
      })
      return crearControladorCompraRapida({
        port: crearPuertoCompraRapida({
          base,
          remoto,
          alcance,
          lista: crearOrdenListaCompra(listaPort, base),
        }),
        lista: { vigentes: () => vigentesDeLista(listaPort) },
        alcance,
        ahora: () => new Date(),
        nuevoId: () => uuidV7(),
        programar: (tarea, ms) => {
          setTimeout(tarea, ms)
        },
      })
    },
    obligaciones: (alcance) =>
      crearControladorObligaciones({
        port: crearPuertoObligaciones({
          base: () => bases.abrir(alcance),
          remoto: crearRemotoObligaciones(cliente),
          hogarId: alcance.hogarId,
        }),
        alcance,
        ahora: () => new Date(),
        nuevoId: () => uuidV7(),
      }),
    balance: (alcance) =>
      crearControladorBalance({
        port: crearPuertoBalance({
          base: () => bases.abrir(alcance),
          remoto: crearRemotoBalance(cliente),
          alcance,
        }),
        alcance,
        ahora: () => new Date(),
        nuevoId: () => uuidV7(),
      }),
    mascotas: (alcance) =>
      crearControladorMascotas({
        port: crearPuertoMascotas({
          base: () => bases.abrir(alcance),
          remoto: crearRemotoMascotas(cliente),
          hogarId: alcance.hogarId,
        }),
        alcance,
        ahora: () => new Date(),
        nuevoId: () => uuidV7(),
      }),
    lista: (alcance) =>
      crearControladorLista({
        port: crearPuertoLista({
          base: () => bases.abrir(alcance),
          remoto: crearRemotoLista(cliente),
          hogarId: alcance.hogarId,
        }),
        mascotas: crearPuertoMascotas({
          base: () => bases.abrir(alcance),
          remoto: crearRemotoMascotas(cliente),
          hogarId: alcance.hogarId,
        }),
        alcance,
        ahora: () => new Date(),
        nuevoId: () => uuidV7(),
      }),
    gastos: (alcance) =>
      crearControladorGastos({
        port: crearPuertoGastos({
          base: () => bases.abrir(alcance),
          remoto: crearRemotoGastos(cliente),
          alcance,
        }),
        alcance,
      }),
  }
}
