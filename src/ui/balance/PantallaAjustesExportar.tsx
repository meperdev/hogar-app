import { useEffect, useState, type ReactNode } from 'react'
import type { EstadoAjustes, ResultadoExportacion } from '../../app/balance'
import type { ContrasenaPort } from '../../app/fundacion'
import type { ZipExportado } from '../../domain/exportacion'
import { TarjetaContrasena } from '../hogar/TarjetaContrasena'
import { Aviso, AyudaInfo, claseAyudaCampo } from '../sistema'
import { FilaInterruptor } from '../sistema'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import {
  Boton,
  BotonIcono,
  EncabezadoSeccion,
  EsqueletoLista,
  Estado,
  EstadoVacio,
  Lista,
  FilaLista,
  FilasDato,
  Panel,
} from '../sistema'
import { useBalance } from './ContextoBalance'
import { Alerta, Calendario, Check, Cerrar } from '../Iconos'

function descargarZip(zip: ZipExportado) {
  const copia = new Uint8Array(zip.bytes.byteLength)
  copia.set(zip.bytes)
  const blob = new Blob([copia.buffer], { type: 'application/zip' })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = zip.nombreArchivo
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  URL.revokeObjectURL(url)
}

export function PantallaAjustesExportar({
  catalogos,
  onSalir,
  saliendo,
  errorSalir,
  contrasenas,
}: {
  catalogos?: ReactNode
  onSalir: () => void
  saliendo: boolean
  errorSalir: string
  contrasenas?: ContrasenaPort | undefined
}) {
  const { hogar, controlador, errorCarga, alternarMostrarPctIngreso } = useBalance()
  const [estado, setEstado] = useState<EstadoAjustes | null>(null)
  const [exportacion, setExportacion] = useState<ResultadoExportacion | null>(null)
  const [exportando, setExportando] = useState(false)
  const [avisoExport, setAvisoExport] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    void controlador.cargarEstadoAjustes().then(
      (res) => {
        if (vigente) setEstado(res)
      },
      (causa: unknown) => {
        if (vigente) {
          setError(causa instanceof Error ? causa.message : 'No pudimos cargar Ajustes.')
        }
      },
    )
    return () => {
      vigente = false
    }
  }, [controlador])

  async function exportar(descargarUno?: 'hogar' | 'personal') {
    setError('')
    setExportando(true)
    try {
      const res =
        descargarUno && exportacion ? exportacion : await controlador.exportarAhora()
      setExportacion(res)
      if (!descargarUno || descargarUno === 'hogar') descargarZip(res.hogarZip)
      if (!descargarUno || descargarUno === 'personal') descargarZip(res.personalZip)
      setAvisoExport(
        descargarUno === 'hogar'
          ? `Descargado ${res.hogarZip.nombreArchivo} (solo hechos compartidos)`
          : descargarUno === 'personal'
            ? `Descargado ${res.personalZip.nombreArchivo} (solo personales propios)`
            : 'Exportación lista. 2 archivos ZIP separados: Hogar (compartido) y Mis personales',
      )
    } catch (causa) {
      setError(
        causa instanceof Error
          ? causa.message
          : 'No pudimos generar la exportación. Verifica tu conexión.',
      )
    } finally {
      setExportando(false)
    }
  }

  async function cambiarPct(valor: boolean) {
    const ok = await alternarMostrarPctIngreso(valor)
    if (ok) {
      setEstado((prev) => (prev ? { ...prev, mostrarPctIngreso: valor } : prev))
    }
  }

  return (
    <ShellApp
      titulo="Ajustes y exportación"
      subtitulo={hogar.nombre}
      volverA="/hogar"
      etiquetaVolver={`Volver a ${hogar.nombre}`}
      mostrarNavegacion
      etiquetaBarraAccion="Acción principal de exportación"
      barraAccion={
        <Boton cargando={exportando} anchoCompleto data-sin-scroll onClick={() => void exportar()}>
          Exportar ahora
        </Boton>
      }
    >
      {avisoExport ? (
        <div
          className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-hogar-tinta px-3.5 py-2.5 text-sm text-white"
          role="status"
          aria-live="polite"
        >
          <span className="flex min-w-0 flex-1 items-center gap-1.5 break-words">
            <Check className="size-3.5 shrink-0" /> {avisoExport}
          </span>
          <BotonIcono etiqueta="Cerrar aviso" variante="fantasma" onClick={() => setAvisoExport('')}>
            <Cerrar />
          </BotonIcono>
        </div>
      ) : null}

      {error || errorCarga || errorSalir ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{error || errorCarga || errorSalir}</p>
        </Aviso>
      ) : null}

      <section aria-labelledby="exportacion-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion
          id="exportacion-heading"
          titulo="Exportación semanal"
          ayuda={
            <AyudaInfo
              etiqueta="Información sobre exportación automática semanal"
              texto="Cada ciclo genera un ZIP del hogar compartido y uno personal por miembro activo, nunca mezclados."
            />
          }
        />

        <Panel className="flex flex-col gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="m-0 text-base font-medium text-hogar-tinta">Hogar (compartido)</h3>
            <AyudaInfo
              etiqueta="Información sobre exportación Hogar"
              texto="JSON + CSV de solo los hechos compartidos del hogar."
            />
          </div>
          <p className={claseAyudaCampo}>ZIP con JSON y CSV. Sin personales.</p>
          <Boton
            variante="secundario"
            anchoCompleto
            disabled={exportando}
            onClick={() => void exportar('hogar')}
          >
            Descargar Hogar
          </Boton>

          <div className="mt-1 flex min-w-0 items-center gap-1.5 border-t border-hogar-borde pt-3">
            <h3 className="m-0 text-base font-medium text-hogar-tinta">Mis personales</h3>
            <AyudaInfo
              etiqueta="Información sobre exportación Mis personales"
              texto="JSON + CSV de tus compras, pasivos y costos personales."
            />
          </div>
          <p className={claseAyudaCampo}>
            ZIP con JSON y CSV. Solo {hogar.miembroActual.nombre}.
          </p>
          <Boton
            variante="secundario"
            anchoCompleto
            disabled={exportando}
            onClick={() => void exportar('personal')}
          >
            Descargar Mis personales
          </Boton>
        </Panel>
      </section>

      <section aria-labelledby="copia-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion id="copia-heading" titulo="Copia local en este dispositivo" />
        {estado ? (
          <FilasDato
            filas={[
              {
                etiqueta: 'Estado sin conexión',
                valor:
                  estado.pendientesOutbox > 0
                    ? `${estado.pendientesOutbox} cambios pendientes`
                    : `Al día (${hogar.miembroActual.nombre})`,
              },
              {
                etiqueta: 'Última copia local',
                valor: estado.ultimaCopiaLocal
                  ? formatearFechaCortaEs(estado.ultimaCopiaLocal.slice(0, 10), true)
                  : 'En preparación',
              },
              {
                etiqueta: 'Último medio recordado',
                valor: estado.ultimoMedioNombre ?? 'Sin preferencia aún',
              },
            ]}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <EsqueletoLista filas={1} />
          </div>
        )}
      </section>

      <section aria-labelledby="historial-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion id="historial-heading" titulo="Historial semanal reciente" />
        {!estado ? (
          <EsqueletoLista filas={2} />
        ) : estado.historial.length > 0 ? (
          <Lista etiqueta="Respaldos archivados">
            {estado.historial.map((h) => (
              <FilaLista
                key={`${h.alcance}-${h.fecha}-${h.nombre}`}
                titulo={h.alcance === 'hogar' ? 'Hogar (compartido)' : 'Mis personales'}
                meta={`${formatearFechaCortaEs(h.fecha, true)} · ${h.nombre}`}
                valor={<Estado tono="activo">Listo</Estado>}
              />
            ))}
          </Lista>
        ) : (
          <EstadoVacio icono={<Calendario />} titulo="Sin respaldos archivados">
            «Exportar ahora» descarga los dos ZIP al instante.
          </EstadoVacio>
        )}
      </section>

      <section aria-labelledby="config-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion id="config-heading" titulo="Configuración del hogar" />
        <Panel className="flex flex-col gap-3">
          <FilaInterruptor
            id="cfg-pct-ingreso"
            etiqueta='Mostrar "% de su ingreso" en Balance'
            ayuda="Apagado por defecto para todo el hogar."
            checked={estado?.mostrarPctIngreso ?? false}
            onChange={(v) => void cambiarPct(v)}
          />
          <FilasDato
            filas={[
              { etiqueta: 'Moneda y formato', valor: 'COP enteros ($300.000)' },
              { etiqueta: 'Zona horaria civil', valor: 'America/Bogota' },
            ]}
          />
        </Panel>
      </section>

      {catalogos}
      {contrasenas ? <TarjetaContrasena contrasenas={contrasenas} /> : null}

      <section aria-labelledby="sesion-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion id="sesion-heading" titulo="Sesión actual" />
        <Panel className="flex flex-col gap-3">
          <p className={claseAyudaCampo}>
            Sesión activa como{' '}
            <strong className="text-hogar-tinta">{hogar.miembroActual.nombre}</strong> (
            {hogar.miembroActual.rol === 'admin' ? 'Administrador' : 'Miembro'}).
          </p>
          <Boton variante="secundario" anchoCompleto disabled={saliendo} onClick={onSalir}>
            Cerrar sesión
          </Boton>
        </Panel>
      </section>
    </ShellApp>
  )
}
