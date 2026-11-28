import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ErrorMascotas } from '../../app/controladorMascotas'
import { mascotasDeItem, type EspecieMascota } from '../../domain/mascotas'
import { formatearPesos } from '../../domain/pesos'
import { Aviso, AyudaInfo, SelectorMes, claseAyudaCampo, claseCampoTexto } from '../ComponentesBase'
import { ShellApp } from '../ShellApp'
import { formatearFechaCortaEs } from '../compraRapida/formatoCop'
import {
  Boton,
  BotonEnlace,
  Campo,
  ChipSeleccion,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLinea,
  EsqueletoTarjeta,
  EstadoVacio,
  Desplegable,
  Lista,
  FilaLista,
  Monto,
  Panel,
} from '../sistema'
import { useMascotas } from './ContextoMascotas'
import { TarjetaInsumo, separadorFila } from './PiezasMascotas'
import { Alerta, Reloj } from '../Iconos'

export function PantallaMascotas() {
  const navigate = useNavigate()
  const {
    hogar,
    controlador,
    periodo,
    vista,
    cargando,
    errorCarga,
    cambiarPeriodo,
    recargar,
    mostrarToast,
  } = useMascotas()

  const [filtroMascota, setFiltroMascota] = useState<'todas' | 'compartido' | string>('todas')
  const [nombreNuevaMascota, setNombreNuevaMascota] = useState('')
  const [especieNueva, setEspecieNueva] = useState<EspecieMascota>('perro')
  const [guardandoMascota, setGuardandoMascota] = useState(false)
  const [errorMascota, setErrorMascota] = useState('')

  const items = vista?.items ?? []
  const mascotasActivas = vista?.mascotasActivas ?? []
  const alertasCount = items.filter((e) => e.alerta).length

  const itemsFiltrados = items.filter((e) => {
    const ids = mascotasDeItem(e.item)
    if (filtroMascota === 'todas') return true
    if (filtroMascota === 'compartido') return ids.length === 0
    return ids.length === 0 || ids.includes(filtroMascota)
  })

  const nombresMascotas = mascotasActivas.map((m) => m.nombre).join(' y ')
  const subtitulo = vista
    ? (nombresMascotas ? `${nombresMascotas} · ` : `${hogar.nombre} · `) +
      (alertasCount === 0 ? 'Al día' : alertasCount === 1 ? '1 alerta' : `${alertasCount} alertas`)
    : hogar.nombre

  async function manejarAjustarNivel(itemId: string, nivelPct: number) {
    await controlador.ajustarNivel({ itemDespensaId: itemId, nivelPct })
    mostrarToast('Ajuste guardado (nivel derivado recalculado)')
    recargar()
  }

  async function manejarCrearMascota(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setGuardandoMascota(true)
    setErrorMascota('')
    try {
      await controlador.crearMascota({
        nombre: nombreNuevaMascota,
        especie: especieNueva,
        fechaNacimiento: null,
      })
      setNombreNuevaMascota('')
      mostrarToast('Mascota agregada al hogar')
      recargar()
    } catch (err) {
      setErrorMascota(err instanceof ErrorMascotas ? err.message : 'No se pudo guardar la mascota.')
    } finally {
      setGuardandoMascota(false)
    }
  }

  const gastoMes = vista?.gastoMes
  const cargandoInicial = cargando && !vista

  return (
    <ShellApp
      titulo="Despensa de mascotas"
      subtitulo={subtitulo}
      mostrarNavegacion
      etiquetaBarraAccion="Agregar insumo de mascotas"
      barraAccion={
        <BotonEnlace to="/mascotas/nuevo-insumo" anchoCompleto data-sin-scroll>
          Agregar insumo
        </BotonEnlace>
      }
    >
      {vista?.sinConexion ? (
        <Aviso variante="ambar" icono={<Reloj />} role="status">
          <p>Sin conexión: mostrando la última copia guardada en el dispositivo.</p>
        </Aviso>
      ) : null}

      {errorCarga ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorCarga}</p>
          <Boton variante="secundario" tamano="sm" className="mt-1" onClick={recargar}>
            Reintentar
          </Boton>
        </Aviso>
      ) : null}

      <SelectorMes periodo={periodo} onCambiar={cambiarPeriodo} />

      <section aria-labelledby="gasto-heading" className="flex flex-col gap-2">
        <EncabezadoSeccion
          id="gasto-heading"
          titulo="Gasto en mascotas"
          valor={
            <span className="flex items-center gap-1.5">
              <AyudaInfo
                etiqueta="Información del cálculo de gasto en mascotas"
                texto="Suma las compras del hogar en categoría Mascotas, contando cada compra una sola vez."
              />
              {vista ? (
                <Monto valor={gastoMes?.total ?? 0} tamano="lg" />
              ) : (
                <EsqueletoLinea className="h-6 w-28" />
              )}
            </span>
          }
        />

        {vista ? (
        <Desplegable
          titulo={`Ver detalle (${gastoMes?.compras.length ?? 0})`}
        >
          <div className="flex flex-col gap-3">
            {gastoMes && gastoMes.porMascota.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="Totales por mascota">
                {gastoMes.porMascota.map((d) => (
                  <li
                    key={d.mascotaId}
                    className="flex items-baseline justify-between gap-3 text-[13px]"
                  >
                    <span className="min-w-0 text-hogar-tinta-suave">{d.nombre}</span>
                    <span className="shrink-0 tabular-nums text-hogar-tinta">
                      {formatearPesos(d.monto)}
                    </span>
                  </li>
                ))}
                {gastoMes.sinEtiqueta > 0 ? (
                  <li className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="min-w-0 text-hogar-tinta-suave">Compartido</span>
                    <span className="shrink-0 tabular-nums text-hogar-tinta">
                      {formatearPesos(gastoMes.sinEtiqueta)}
                    </span>
                  </li>
                ) : null}
              </ul>
            ) : null}

            {gastoMes && gastoMes.compras.length > 0 ? (
              <Lista etiqueta="Compras en Mascotas del mes">
                {gastoMes.compras.map((c) => {
                  const mascotaNombre =
                    c.mascotaId === null
                      ? 'Compartido'
                      : (vista?.mascotas.find((m) => m.id === c.mascotaId)?.nombre ?? 'Mascota')
                  return (
                    <FilaLista
                      key={c.id}
                      className={separadorFila}
                      titulo={c.descripcion || 'Compra Mascotas'}
                      meta={`${mascotaNombre} · ${formatearFechaCortaEs(c.fecha)}`}
                      valor={<Monto valor={c.montoTotal} tamano="sm" />}
                    />
                  )
                })}
              </Lista>
            ) : (
              <p className={claseAyudaCampo}>Sin compras en Mascotas este mes.</p>
            )}

            {gastoMes && gastoMes.compras.length > 0 ? (
              <div className="flex items-baseline justify-between gap-2 text-[13px] font-semibold text-hogar-tinta">
                <span>Total</span>
                <span className="tabular-nums">{formatearPesos(gastoMes.total)}</span>
              </div>
            ) : null}
          </div>
        </Desplegable>
        ) : null}
      </section>

      {vista ? (
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="group"
        aria-label="Filtrar despensa por mascota"
      >
        <ChipSeleccion
          seleccionado={filtroMascota === 'todas'}
          onClick={() => setFiltroMascota('todas')}
          className="shrink-0"
        >
          Todas{' '}
          <span className="ml-1 tabular-nums text-hogar-tinta-suave">{items.length}</span>
        </ChipSeleccion>
        {mascotasActivas.map((m) => (
          <ChipSeleccion
            key={m.id}
            seleccionado={filtroMascota === m.id}
            onClick={() => setFiltroMascota(m.id)}
            className="shrink-0"
          >
            {m.nombre}{' '}
            <span className="ml-1 tabular-nums text-hogar-tinta-suave">
              {items.filter((e) => mascotasDeItem(e.item).includes(m.id)).length}
            </span>
          </ChipSeleccion>
        ))}
        <ChipSeleccion
          seleccionado={filtroMascota === 'compartido'}
          onClick={() => setFiltroMascota('compartido')}
          className="shrink-0"
        >
          Compartido{' '}
          <span className="ml-1 tabular-nums text-hogar-tinta-suave">
            {items.filter((e) => mascotasDeItem(e.item).length === 0).length}
          </span>
        </ChipSeleccion>
      </div>
      ) : null}

      <Desplegable titulo="Agregar mascota">
        <form className="flex flex-col gap-3" onSubmit={manejarCrearMascota} noValidate>
          <Campo id="nueva-mascota-nombre" etiqueta="Nombre de la mascota">
            <Entrada
              type="text"
              placeholder="Ej. Luna"
              value={nombreNuevaMascota}
              onChange={(e) => setNombreNuevaMascota(e.target.value)}
              disabled={guardandoMascota}
            />
          </Campo>
          <Campo id="nueva-mascota-especie" etiqueta="Especie">
            <select
              className={claseCampoTexto}
              value={especieNueva}
              onChange={(e) => setEspecieNueva(e.target.value as EspecieMascota)}
              disabled={guardandoMascota}
            >
              <option value="perro">Perro</option>
              <option value="gato">Gato</option>
              <option value="otro">Otro</option>
            </select>
          </Campo>
          {errorMascota ? (
            <Aviso variante="peligro" icono={<Alerta />} role="alert">
              <p>{errorMascota}</p>
            </Aviso>
          ) : null}
          <Boton type="submit" tamano="sm" cargando={guardandoMascota} anchoCompleto>
            Guardar mascota
          </Boton>
        </form>
      </Desplegable>

      <section aria-labelledby="inventario-heading" className="flex flex-col gap-3">
        <EncabezadoSeccion
          id="inventario-heading"
          titulo="Insumos y recurrentes"
          valor={
            vista ? (
              <span className="text-[12px] text-hogar-tinta-suave">
                Hoy: {formatearFechaCortaEs(vista.hoy)}
              </span>
            ) : undefined
          }
        />

        {cargandoInicial ? (
          <ul className="m-0 grid list-none grid-cols-1 items-start gap-2.5 p-0 sm:grid-cols-2">
            <li className="list-none">
              <EsqueletoTarjeta />
            </li>
            <li className="list-none">
              <EsqueletoTarjeta />
            </li>
          </ul>
        ) : itemsFiltrados.length > 0 ? (
          <ul className="m-0 grid list-none grid-cols-1 items-start gap-2.5 p-0 sm:grid-cols-2">
            {itemsFiltrados.map((estadoItem) => (
              <TarjetaInsumo
                key={estadoItem.item.id}
                estadoItem={estadoItem}
                mascotas={vista?.mascotas ?? []}
                onAjustarNivel={manejarAjustarNivel}
              />
            ))}
          </ul>
        ) : (
          <Panel>
            <EstadoVacio
              icono={<Reloj />}
              titulo="No hay insumos en esta vista"
              accion={{
                etiqueta: 'Agregar insumo',
                onClick: () => navigate('/mascotas/nuevo-insumo'),
              }}
            >
              Agrega concentrado, arena o antipulgas para controlar su nivel y reposición.
            </EstadoVacio>
          </Panel>
        )}
      </section>
    </ShellApp>
  )
}
