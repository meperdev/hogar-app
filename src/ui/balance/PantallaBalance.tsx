import { useState } from 'react'
import { formatearPesos } from '../../domain/pesos'
import type { AporteMiembroVista } from '../../app/balance'
import {
  Aviso,
  AvatarMiembro,
  AyudaInfo,
  BarraSegmentada,
  Boton,
  BotonEnlace,
  BotonIconoEnlace,
  colorMiembro,
  EncabezadoSeccion,
  EsqueletoCirculo,
  EsqueletoLinea,
  EsqueletoLista,
  EstadoVacio,
  FilaInterruptor,
  FilasDato,
  Lista,
  Monto,
  MontoDisplay,
  NavegadorMes,
  SuperficieMarca,
} from '../sistema'
import { ShellApp } from '../ShellApp'
import { Alerta, IconoBalance, Info, Mas } from '../Iconos'
import { nombreMesPeriodoEs } from '../periodos'
import { useBalance } from './ContextoBalance'
import {
  DesgloseAportes,
  FilaIngreso,
  FilaIngresoVariable,
  FilaMiembroAporte,
  FormularioRecibido,
} from './PiezasBalance'

type DatosRecibido = {
  ingresoId: string
  montoEsperado: number
  montoRecibido: number
  fechaRecepcion: string
  recepcionExistente: { id: string; baseSeq: number } | null
}

export function PantallaBalance() {
  const {
    hogar,
    controlador,
    periodo,
    vista,
    cargando,
    errorCarga,
    cambiarPeriodo,
    alternarIncluirPersonales,
    recargar,
    notificar,
  } = useBalance()
  const [guardandoRecibo, setGuardandoRecibo] = useState(false)
  const [ingresoAbierto, setIngresoAbierto] = useState<string | null>(null)
  const mes = nombreMesPeriodoEs(periodo)

  async function confirmarRecibido(datos: DatosRecibido) {
    setGuardandoRecibo(true)
    try {
      const r = await controlador.marcarIngresoRecibido({
        ingresoId: datos.ingresoId,
        periodo,
        montoEsperado: datos.montoEsperado,
        montoRecibido: datos.montoRecibido,
        fechaRecepcion: datos.fechaRecepcion,
        recepcionExistente: datos.recepcionExistente,
      })
      notificar(r.resumen)
      recargar()
    } finally {
      setGuardandoRecibo(false)
    }
  }

  const ingresoExpandido =
    vista?.ingresos.fijos.find((item) => item.ingresoId === ingresoAbierto) ?? null

  const subtitulo = hogar.nombre

  return (
    <ShellApp
      titulo="Balance"
      tituloGrande
      subtituloGrande={subtitulo}
      accionTitulo={<NavegadorMes periodo={periodo} onCambiar={cambiarPeriodo} />}
      mostrarNavegacion
      etiquetaBarraAccion="Acción principal de balance de pareja"
      barraAccion={
        <div className="flex items-center gap-2">
          <BotonEnlace
            to="/balance/transferir"
            anchoCompleto
            className="min-w-0 flex-1"
            data-sin-scroll
          >
            Transferir al fondo común
          </BotonEnlace>
          <BotonIconoEnlace to="/balance/nuevo-ingreso" etiqueta="Registrar ingreso">
            <Mas className="size-5" />
          </BotonIconoEnlace>
        </div>
      }
    >
      <FilaInterruptor
        id="toggle-personales"
        etiqueta="Incluir mis gastos personales"
        informacion={
          <AyudaInfo
            etiqueta="Información sobre gastos personales en balance"
            texto="Tus personales no cuentan como aporte al hogar."
          />
        }
        checked={vista?.incluirPersonales ?? false}
        disabled={cargando}
        onChange={(v) => void alternarIncluirPersonales(v)}
        tamano="sm"
      />

      {errorCarga ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorCarga}</p>
          <Boton variante="secundario" tamano="sm" className="mt-1" onClick={recargar}>
            Reintentar
          </Boton>
        </Aviso>
      ) : null}

      {vista?.incluirPersonales ? (
        <Aviso variante="ambar" icono={<Info />}>
          <p>
            Personales de {mes}:{' '}
            <span className="tabular-nums font-semibold text-hogar-tinta">
              {formatearPesos(vista.gastosPersonalesPropios)}
            </span>{' '}
            (fuera del balance).
          </p>
        </Aviso>
      ) : null}

      {!vista ? (
        <EsqueletoBalance />
      ) : (
        <>
          <SuperficieMarca as="section" aria-label="Aportes del mes">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <span className="flex min-w-0 items-center gap-1.5 text-sm text-white/72">
                <span className="min-w-0 truncate">Aportes de {mes}</span>
                <AyudaInfo
                  etiqueta="Información sobre aporte libre"
                  texto="Cada miembro aporta libremente al hogar. Nunca se calculan saldos ni deudas entre miembros."
                />
              </span>
              <span className="shrink-0 text-xs text-white/60">Aporte libre</span>
            </div>

            <MontoDisplay
              valor={vista.totalAportes}
              tamano={36}
              tono="claro"
              claveVista={`${periodo}|${vista.incluirPersonales}`}
              className="mt-2.5"
            />

            <BarraSegmentada
              className="mt-4.5"
              alto={10}
              separacion={3}
              etiqueta={`Distribución de aportes: ${vista.miembros
                .map((miembro) => `${miembro.nombre} ${miembro.pctTotal}`)
                .join(', ')}`}
              segmentos={vista.miembros.map((miembro, indice) => ({
                id: miembro.miembroId,
                valor: miembro.aporte,
                color: colorMiembro(indice).claro,
              }))}
            />

            <FilasMiembrosAporte miembros={vista.miembros} />

            <div data-pie-balance>
              <FilasDato
                variante="columnas"
                className="mt-5 border-t border-white/12 pt-3.5"
                filas={[
                  {
                    etiqueta: 'Fondo común usado',
                    valor: <Monto valor={vista.salidasFondoComun} tamano="md" tono="claro" />,
                  },
                ]}
              />
            </div>
          </SuperficieMarca>

          <section aria-labelledby="aportes-heading" className="mt-4 flex flex-col gap-3">
            <EncabezadoSeccion id="aportes-heading" titulo="Aportes por miembro" />
            <Lista etiqueta="Aportes por miembro">
              {vista.miembros.map((miembro, indice) => (
                <FilaMiembroAporte
                  key={miembro.miembroId}
                  miembro={miembro}
                  indice={indice}
                  mostrarPctIngreso={vista.mostrarPctIngreso}
                />
              ))}
            </Lista>
            <DesgloseAportes miembros={vista.miembros} periodo={periodo} />
          </section>

          <section aria-labelledby="ingresos-heading" className="mt-2 flex flex-col gap-3">
            <EncabezadoSeccion
              id="ingresos-heading"
              titulo="Ingresos del mes"
              valor={<Monto valor={vista.ingresos.total} tamano="md" />}
            />

            <FilasDato
              filas={[
                {
                  etiqueta: 'Fijos',
                  valor: formatearPesos(vista.ingresos.totalFijos),
                  nota: vista.ingresos.pctFijos,
                },
                {
                  etiqueta: 'Variables',
                  valor: formatearPesos(vista.ingresos.totalVariables),
                  nota: vista.ingresos.pctVariables,
                },
              ]}
            />

            {vista.ingresos.fijos.length === 0 && vista.ingresos.variables.length === 0 ? (
              <EstadoVacio
                icono={<IconoBalance />}
                titulo="Sin ingresos este mes"
                accion={{ etiqueta: 'Registrar ingreso', to: '/balance/nuevo-ingreso' }}
              >
                Registra el primer ingreso para ver cuánto aporta cada quien.
              </EstadoVacio>
            ) : (
              <>
                <Lista etiqueta="Ingresos del mes">
                  {vista.ingresos.fijos.map((item) => (
                    <FilaIngreso
                      key={`${item.serieId}-${periodo}`}
                      item={item}
                      recibido={item.estado === 'recibido'}
                      fechaRecibida={item.fechaRecepcion}
                      expandido={ingresoAbierto === item.ingresoId}
                      onAlternar={() =>
                        setIngresoAbierto((actual) =>
                          actual === item.ingresoId ? null : item.ingresoId,
                        )
                      }
                    />
                  ))}
                  {vista.ingresos.variables.map((v) => (
                    <FilaIngresoVariable
                      key={v.id}
                      descripcion={v.descripcion}
                      miembroNombre={v.miembroNombre}
                      monto={v.monto}
                      fecha={v.fecha}
                    />
                  ))}
                </Lista>
                {ingresoExpandido ? (
                  <FormularioRecibido
                    key={ingresoExpandido.ingresoId}
                    item={ingresoExpandido}
                    ocupado={guardandoRecibo}
                    onConfirmar={confirmarRecibido}
                    onCancelar={() => setIngresoAbierto(null)}
                  />
                ) : null}
              </>
            )}
          </section>
        </>
      )}
    </ShellApp>
  )
}

/**
 * One row per member inside the hero (S10.4): 40px avatar with a white ring,
 * name and share on the first line, amount on the second. With two members the
 * second row mirrors to the opposite edge, as in the approved mock.
 */
function FilasMiembrosAporte({ miembros }: { miembros: AporteMiembroVista[] }) {
  const espejado = miembros.length === 2

  return (
    <div
      className={`mt-3.5 flex flex-col items-stretch gap-3 ${
        espejado ? 'min-[360px]:flex-row min-[360px]:items-start min-[360px]:justify-between' : ''
      }`.trim()}
    >
      {miembros.map((miembro, indice) => {
        const alReves = espejado && indice === 1
        return (
          <div
            key={miembro.miembroId}
            data-fila-miembro
            className={`flex min-w-0 items-center gap-2.5 ${
              alReves ? 'min-[360px]:flex-row-reverse min-[360px]:text-right' : ''
            }`.trim()}
          >
            <span className="inline-flex shrink-0 rounded-full ring-2 ring-white/90">
              <AvatarMiembro
                nombre={miembro.nombre}
                indice={indice}
                tamano={40}
                tono="claro"
              />
            </span>
            <div className="min-w-0">
              <p
                className={`m-0 flex min-w-0 items-baseline gap-1.5 text-sm leading-snug text-white/72 ${
                  alReves ? 'min-[360px]:justify-end' : ''
                }`.trim()}
              >
                <span className="min-w-0 truncate">{miembro.nombre}</span>
                <span className="shrink-0 text-xs tabular-nums text-white/60">
                  {miembro.pctTotal}
                </span>
              </p>
              <Monto
                valor={miembro.aporte}
                tamano="md"
                tono="claro"
                className="mt-0.5 block"
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Loading state with the hero's geometry on the brand surface (S9.6). */
function EsqueletoBalance() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando balance</span>
      <SuperficieMarca aria-hidden="true" className="flex flex-col gap-3">
        <EsqueletoLinea className="w-36" />
        <EsqueletoLinea className="h-8 w-44" />
        <EsqueletoLinea className="mt-1 h-2.5 w-full" />
        <div className="mt-1 flex items-center justify-between gap-3">
          {[0, 1].map((indice) => (
            <div
              key={indice}
              className={`flex min-w-0 items-center gap-2.5 ${indice === 1 ? 'flex-row-reverse' : ''}`}
            >
              <EsqueletoCirculo className="size-10" />
              <div className="flex flex-col gap-1.5">
                <EsqueletoLinea className="h-2.5 w-20" />
                <EsqueletoLinea className="h-4 w-24" />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-1 border-t border-white/12 pt-3.5">
          <div className="flex flex-col gap-1.5">
            <EsqueletoLinea className="h-2.5 w-28" />
            <EsqueletoLinea className="h-4 w-24" />
          </div>
        </div>
      </SuperficieMarca>
      <EsqueletoLista filas={2} />
      <EsqueletoLista filas={2} />
    </div>
  )
}
