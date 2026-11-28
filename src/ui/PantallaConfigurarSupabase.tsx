import { Aviso } from './ComponentesBase'
import { EncabezadoSeccion, FilaLista, Lista } from './sistema'
import { ShellApp } from './ShellApp'
import { Panel } from './shell/Panel'
import { Alerta } from './Iconos'

export function PantallaConfigurarSupabase() {
  return (
    <ShellApp
      titulo="Configura Supabase"
      subtitulo="MeperHome, Fundación"
      marcaInicio
      pie="Montos enteros en COP"
    >
      <Aviso variante="ambar" icono={<Alerta />}>
        <p className="font-semibold">Falta la configuración pública de Supabase.</p>
        <p>
          La pantalla de ingreso permanece deshabilitada hasta definir la URL y la clave pública
          del proyecto local.
        </p>
      </Aviso>

      <Panel>
        <EncabezadoSeccion titulo="Variables requeridas para arrancar" />
        <p className="m-0 mt-2 text-[13px] leading-relaxed text-hogar-tinta">
          Para iniciar sesión, configura{' '}
          <code className="rounded-[6px] bg-hogar-superficie-suave px-1.5 py-0.5 font-mono text-[12px]">
            VITE_SUPABASE_URL
          </code>{' '}
          y{' '}
          <code className="rounded-[6px] bg-hogar-superficie-suave px-1.5 py-0.5 font-mono text-[12px]">
            VITE_SUPABASE_ANON_KEY
          </code>{' '}
          según el README.
        </p>
      </Panel>

      <section className="flex flex-col gap-3">
        <EncabezadoSeccion titulo="Estado de la fundación" />
        <Lista etiqueta="Estado de la fundación">
          <FilaLista titulo="Moneda y precisión" valor="COP enteros" />
          <FilaLista titulo="Zona horaria civil" valor="America/Bogota" />
          <FilaLista titulo="Puerto local" valor="54321" />
        </Lista>
      </section>
    </ShellApp>
  )
}
