import { useEffect, useRef, useState } from 'react'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, AyudaInfo, FilaInterruptor, FilasDato, SelectorMes } from '../sistema'
import { ShellApp } from '../ShellApp'
import {
  EncabezadoSeccion,
  EsqueletoBloque,
  EsqueletoLinea,
  EsqueletoLista,
  Insignia,
  Lista,
  Monto,
  Boton,
  BotonEnlace,
  EstadoVacio,
} from '../sistema'
import { Alerta, IconoBalance, Info } from '../Iconos'
import { nombreMesPeriodoEs } from '../periodos'
import { useBalance } from './ContextoBalance'
import {
  BarraAportes,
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
  const teniaVistaAlMontarRef = useRef(vista !== null)

  useEffect(() => {
    if (teniaVistaAlMontarRef.current) {
      recargar()
    }
  }, [recargar])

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

  return (
    <ShellApp
      titulo="Balance de pareja"
      subtitulo={hogar.nombre}
      mostrarNavegacion
      etiquetaBarraAccion="Acción principal de balance de pareja"
      barraAccion={
        <BotonEnlace to="/balance/transferir" anchoCompleto data-sin-scroll>
          Transferir al fondo común
        </BotonEnlace>
      }
    >
      {errorCarga ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorCarga}</p>
          <Boton variante="secundario" tamano="sm" className="mt-1" onClick={recargar}>
            Reintentar
          </Boton>
        </Aviso>
      ) : null}

      <SelectorMes
        periodo={periodo}
        onCambiar={cambiarPeriodo}
        ariaLabel="Cambiar mes calendario del balance"
        subtitulo={
          <span className="inline-flex items-center justify-center gap-1">
            <Insignia variante="primario">Aporte libre</Insignia>
            <AyudaInfo
              etiqueta="Información sobre aporte libre"
              texto="Cada miembro aporta libremente al hogar. Nunca se calculan saldos ni deudas entre miembros."
            />
          </span>
        }
        pie={
          <div className="border-t border-hogar-borde px-4 py-2.5">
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
          </div>
        }
      />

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

      <section aria-labelledby="aportes-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion
          id="aportes-heading"
          titulo="Aportes del mes"
          valor={
            vista ? (
              <Monto valor={vista.totalAportes} tamano="lg" />
            ) : (
              <EsqueletoLinea className="h-6 w-28" />
            )
          }
        />

        {vista ? (
          <>
            <BarraAportes miembros={vista.miembros} totalAportes={vista.totalAportes} />
            <Lista etiqueta="Aportes por miembro">
              {vista.miembros.map((miembro) => (
                <FilaMiembroAporte
                  key={miembro.miembroId}
                  miembro={miembro}
                  mostrarPctIngreso={vista.mostrarPctIngreso}
                />
              ))}
            </Lista>
            <DesgloseAportes miembros={vista.miembros} periodo={periodo} />
            {vista.salidasFondoComun > 0 ? (
              <p className="m-0 text-sm text-hogar-tinta-suave">
                Fondo común usado en {mes}:{' '}
                <span className="tabular-nums font-semibold text-hogar-tinta">
                  {formatearPesos(vista.salidasFondoComun)}
                </span>
              </p>
            ) : null}
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <EsqueletoBloque className="h-3 w-full" />
            <EsqueletoLista filas={2} />
          </div>
        )}

        <BotonEnlace to="/balance/nuevo-ingreso" variante="secundario" anchoCompleto>
          Registrar ingreso
        </BotonEnlace>
      </section>

      <section aria-labelledby="ingresos-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion
          id="ingresos-heading"
          titulo="Ingresos del mes"
          valor={
            vista ? (
              <Monto valor={vista.ingresos.total} tamano="md" />
            ) : (
              <EsqueletoLinea className="h-5 w-24" />
            )
          }
        />

        {vista ? (
          <>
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
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <EsqueletoLinea className="w-2/5" />
              <EsqueletoLinea className="w-1/2" />
            </div>
            <EsqueletoLista filas={2} />
          </div>
        )}
      </section>
    </ShellApp>
  )
}
