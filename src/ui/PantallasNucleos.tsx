import type { Hogar } from '../app/fundacion'
import { Aviso } from './ComponentesBase'
import {
  AvatarMiembro,
  Boton,
  EncabezadoSeccion,
  Estado,
  EstadoVacio,
  FilaLista,
  Lista,
} from './sistema'
import { ShellApp } from './ShellApp'
import { BotonEnlace } from './shell/BotonEnlace'
import { Panel } from './shell/Panel'
import {
  Alerta,
  IconoBalance,
  IconoCompra,
  IconoGastos,
  IconoMascotas,
  IconoObligaciones,
} from './Iconos'

export function PantallaCompraVacia({ hogar }: { hogar: Hogar }) {
  return (
    <ShellApp
      titulo="Compra rápida"
      subtitulo={`${hogar.miembroActual.nombre}, ${hogar.nombre}`}
      mostrarNavegacion
      barraAccion={
        <BotonEnlace to="/hogar" variante="primario" anchoCompleto data-sin-scroll>
          Volver a {hogar.nombre}
        </BotonEnlace>
      }
    >
      <EstadoVacio icono={<IconoCompra />} titulo="Aún no hay compras">
        Aquí registrarás las compras del hogar y las tuyas, con montos enteros en COP.
      </EstadoVacio>
    </ShellApp>
  )
}

export function PantallaGastosVacia({ hogar }: { hogar: Hogar }) {
  return (
    <ShellApp
      titulo="Gastos generales"
      subtitulo={`${hogar.nombre}, $0 este mes`}
      mostrarNavegacion
    >
      <EstadoVacio icono={<IconoGastos />} titulo="Sin gastos este mes">
        Cuando registres compras verás el resumen por categoría aquí.
      </EstadoVacio>
    </ShellApp>
  )
}

export function PantallaObligacionesVacia({ hogar }: { hogar: Hogar }) {
  return (
    <ShellApp
      titulo="Obligaciones del mes"
      subtitulo={`${hogar.nombre}, 0 cuotas pendientes`}
      mostrarNavegacion
      barraAccion={
        <BotonEnlace to="/hogar" variante="primario" anchoCompleto data-sin-scroll>
          Volver a {hogar.nombre}
        </BotonEnlace>
      }
    >
      <EstadoVacio icono={<IconoObligaciones />} titulo="Sin cuotas pendientes">
        Tarjetas, créditos y pagos del mes aparecerán aquí.
      </EstadoVacio>
    </ShellApp>
  )
}

export function PantallaBalanceVacia({ hogar }: { hogar: Hogar }) {
  return (
    <ShellApp
      titulo="Balance de pareja"
      subtitulo={hogar.nombre}
      mostrarNavegacion
      barraAccion={
        <BotonEnlace to="/hogar" variante="primario" anchoCompleto data-sin-scroll>
          Ver miembros del hogar
        </BotonEnlace>
      }
    >
      <EstadoVacio icono={<IconoBalance />} titulo="Sin aportes este mes">
        Los aportes de cada miembro aparecerán aquí. El aporte es libre y nadie queda en deuda.
      </EstadoVacio>
    </ShellApp>
  )
}

export function PantallaMascotasVacia({ hogar }: { hogar: Hogar }) {
  return (
    <ShellApp
      titulo="Despensa de mascotas"
      subtitulo={`${hogar.nombre}, 0 alertas`}
      mostrarNavegacion
      barraAccion={
        <BotonEnlace to="/hogar" variante="primario" anchoCompleto data-sin-scroll>
          Volver a {hogar.nombre}
        </BotonEnlace>
      }
    >
      <EstadoVacio icono={<IconoMascotas />} titulo="Sin insumos registrados">
        Comida, higiene y salud de tus mascotas aparecerán aquí.
      </EstadoVacio>
    </ShellApp>
  )
}

export function PantallaAjustesFundacion({
  hogar,
  onSalir,
  saliendo,
  errorSalir,
}: {
  hogar: Hogar
  onSalir: () => void
  saliendo: boolean
  errorSalir: string
}) {
  const nombreRol = hogar.miembroActual.rol === 'admin' ? 'Administrador' : 'Miembro'

  return (
    <ShellApp
      titulo="Ajustes y exportación"
      subtitulo={hogar.nombre}
      volverA="/hogar"
      etiquetaVolver={`Volver a ${hogar.nombre}`}
      mostrarNavegacion
    >
      {errorSalir ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorSalir}</p>
        </Aviso>
      ) : null}

      <section className="flex flex-col gap-3">
        <EncabezadoSeccion titulo="Configuración del hogar" />
        <Lista etiqueta="Configuración del hogar">
          <FilaLista titulo="Hogar" valor={hogar.nombre} />
          <FilaLista titulo="Moneda" valor="COP enteros" />
          <FilaLista titulo="Zona horaria" valor="America/Bogota" />
          <FilaLista
            titulo="Vista % de su ingreso"
            valor={<Estado tono="neutro">Apagada por defecto</Estado>}
          />
        </Lista>
      </section>

      <Panel>
        <EncabezadoSeccion titulo="Sesión actual" />
        <div className="mt-3 flex min-w-0 items-center gap-3">
          <AvatarMiembro nombre={hogar.miembroActual.nombre} tamano={40} />
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[15px] font-medium text-hogar-tinta break-words">
              {hogar.miembroActual.nombre}
            </p>
            <p className="m-0 text-[13px] text-hogar-tinta-suave">{nombreRol}</p>
          </div>
          <Estado tono="activo">Activo</Estado>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Boton variante="secundario" anchoCompleto disabled={saliendo} onClick={onSalir}>
            Cerrar sesión
          </Boton>
          <BotonEnlace to="/hogar" variante="fantasma" anchoCompleto>
            Volver a {hogar.nombre}
          </BotonEnlace>
        </div>
      </Panel>

      <Panel>
        <EncabezadoSeccion titulo="Exportación y copia local" />
        <p className="m-0 mt-2 text-[13px] leading-relaxed text-hogar-tinta-suave">
          La exportación semanal generará dos archivos por miembro, uno del hogar y otro con tus
          personales, junto a la copia local de este dispositivo.
        </p>
      </Panel>
    </ShellApp>
  )
}
