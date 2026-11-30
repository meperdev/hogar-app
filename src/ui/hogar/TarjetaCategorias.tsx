import { useEffect, useState, type FormEvent } from 'react'
import {
  ErrorCategoria,
  ICONOS_CATEGORIA,
  type CategoriaItem,
  type CategoriasPort,
  type IconoCategoriaId,
} from '../../app/categorias'
import type { Hogar } from '../../app/fundacion'
import { EVENTO_CATALOGO_ACTUALIZADO } from '../eventosDatos'
import { useNotificacionesOpcional } from '../Notificaciones'
import { IconoCategoria } from '../marcas'
import {
  Aviso,
  AvatarMarca,
  Boton,
  Campo,
  Desplegable,
  DialogoConfirmacion,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLista,
  EstadoVacio,
  Lista,
  MenuAcciones,
  Panel,
  TileSeleccion,
  clasesSeparadorFila,
  claseAyudaCampo,
  type ItemMenuAccion,
} from '../sistema'
import { Alerta, Check, Editar, IconoCompra, Mas, Papelera } from '../Iconos'

const ETIQUETA_ICONO: Record<IconoCategoriaId, string> = {
  mercado: 'Mercado',
  servicios: 'Servicios',
  arriendo: 'Arriendo',
  transporte: 'Transporte',
  salud: 'Salud',
  mascotas: 'Mascotas',
  hogar: 'Hogar',
  entretenimiento: 'Entretenimiento',
  otros: 'Otros',
}

/** Category icon picker: the same nine glyphs the purchase grid uses. */
function SelectorIconoCategoria({
  valor,
  onCambiar,
  disabled = false,
}: {
  valor: IconoCategoriaId
  onCambiar: (icono: IconoCategoriaId) => void
  disabled?: boolean | undefined
}) {
  return (
    <div role="group" aria-label="Icono de la categoría" className="grid grid-cols-3 gap-1.5">
      {ICONOS_CATEGORIA.map((icono) => (
        <TileSeleccion
          key={icono}
          seleccionado={valor === icono}
          onClick={() => onCambiar(icono)}
          icono={<IconoCategoria nombre={icono} icono={icono} className="size-5" />}
          disabled={disabled}
        >
          {ETIQUETA_ICONO[icono]}
        </TileSeleccion>
      ))}
    </div>
  )
}

export function TarjetaCategorias({
  hogar,
  categorias,
  onCambio,
}: {
  hogar: Hogar
  categorias: CategoriasPort
  onCambio?: (() => void) | undefined
}) {
  const [lista, setLista] = useState<CategoriaItem[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [icono, setIcono] = useState<IconoCategoriaId>('otros')
  const [guardando, setGuardando] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editNombre, setEditNombre] = useState('')
  const [editIcono, setEditIcono] = useState<IconoCategoriaId>('otros')
  const [eliminando, setEliminando] = useState<CategoriaItem | null>(null)
  const [borrandoId, setBorrandoId] = useState<string | null>(null)
  const [reactivandoId, setReactivandoId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const notificaciones = useNotificacionesOpcional()

  function mostrarExito(mensaje: string) {
    setExito(mensaje)
    notificaciones?.publicar({ mensaje, variante: 'exito' })
  }

  function anunciarCambio() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
    onCambio?.()
  }

  useEffect(() => {
    let vigente = true
    setCargando(true)
    void categorias
      .listar(hogar.id)
      .then((datos) => {
        if (!vigente) return
        setLista(datos)
        setCargando(false)
      })
      .catch((causa) => {
        if (!vigente) return
        setError(
          causa instanceof ErrorCategoria
            ? causa.message
            : 'No pudimos cargar las categorías.',
        )
        setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [categorias, hogar.id])

  const activas = lista.filter((c) => c.activo)
  const eliminadas = lista.filter((c) => !c.activo)

  function reiniciarAlta() {
    setNombre('')
    setIcono('otros')
    setError('')
  }

  async function crearCategoria(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    setError('')
    setExito('')
    setGuardando(true)
    try {
      const creada = await categorias.crear({ nombre, icono })
      setLista((prev) =>
        [...prev, creada].sort(
          (a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'),
        ),
      )
      reiniciarAlta()
      setAbierto(false)
      mostrarExito(`Agregamos la categoría "${creada.nombre}".`)
      anunciarCambio()
    } catch (causa) {
      setError(
        causa instanceof ErrorCategoria ? causa.message : 'No pudimos guardar la categoría.',
      )
    } finally {
      setGuardando(false)
    }
  }

  function abrirEdicion(categoria: CategoriaItem) {
    setEditandoId(categoria.id)
    setEditNombre(categoria.nombre)
    setEditIcono(
      (ICONOS_CATEGORIA as readonly string[]).includes(categoria.icono ?? '')
        ? (categoria.icono as IconoCategoriaId)
        : 'otros',
    )
    setError('')
  }

  async function guardarEdicion(e: FormEvent<HTMLFormElement>, categoriaId: string) {
    e.preventDefault()
    if (guardando) return
    setError('')
    setExito('')
    setGuardando(true)
    try {
      const actualizada = await categorias.editar({
        categoriaId,
        nombre: editNombre,
        icono: editIcono,
      })
      setLista((prev) => prev.map((c) => (c.id === categoriaId ? actualizada : c)))
      setEditandoId(null)
      mostrarExito(`Actualizamos "${actualizada.nombre}".`)
      anunciarCambio()
    } catch (causa) {
      setError(
        causa instanceof ErrorCategoria
          ? causa.message
          : 'No pudimos actualizar la categoría.',
      )
    } finally {
      setGuardando(false)
    }
  }

  async function confirmarEliminar() {
    if (!eliminando || borrandoId) return
    const categoria = eliminando
    setBorrandoId(categoria.id)
    setError('')
    setExito('')
    try {
      await categorias.eliminar(categoria.id)
      setLista((prev) =>
        prev.map((c) => (c.id === categoria.id ? { ...c, activo: false } : c)),
      )
      if (editandoId === categoria.id) setEditandoId(null)
      setEliminando(null)
      mostrarExito(`Eliminamos "${categoria.nombre}". Puedes reactivarla abajo.`)
      anunciarCambio()
    } catch (causa) {
      setError(
        causa instanceof ErrorCategoria ? causa.message : 'No pudimos eliminar la categoría.',
      )
      setEliminando(null)
    } finally {
      setBorrandoId(null)
    }
  }

  async function reactivarCategoria(categoria: CategoriaItem) {
    if (reactivandoId) return
    setReactivandoId(categoria.id)
    setError('')
    setExito('')
    try {
      const actualizada = await categorias.reactivar(categoria.id)
      setLista((prev) => prev.map((c) => (c.id === categoria.id ? actualizada : c)))
      mostrarExito(`Reactivamos "${actualizada.nombre}".`)
      anunciarCambio()
    } catch (causa) {
      setError(
        causa instanceof ErrorCategoria ? causa.message : 'No pudimos reactivar la categoría.',
      )
    } finally {
      setReactivandoId(null)
    }
  }

  return (
    <section id="categorias" aria-labelledby="categorias-titulo" className="flex flex-col gap-3">
      <EncabezadoSeccion
        id="categorias-titulo"
        titulo="Categorías"
        accion={
          <Boton
            variante="secundario"
            tamano="sm"
            icono={<Mas />}
            aria-label="Agregar categoría"
            aria-expanded={abierto}
            onClick={() => {
              setAbierto((valor) => !valor)
              setError('')
              if (abierto) reiniciarAlta()
            }}
          >
            {abierto ? 'Cerrar' : 'Agregar'}
          </Boton>
        }
      />

      {error ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{error}</p>
        </Aviso>
      ) : null}

      {exito && !notificaciones ? (
        <Aviso variante="primario" icono={<Check />} role="status">
          <p>{exito}</p>
        </Aviso>
      ) : null}

      {abierto ? (
        <Panel className="flex flex-col gap-3">
          <form className="flex flex-col gap-3" onSubmit={crearCategoria} noValidate>
            <Campo id="categoria-nueva-nombre" etiqueta="Nombre de la categoría">
              <Entrada
                type="text"
                maxLength={80}
                placeholder="Ej. Educación, Ferretería"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                disabled={guardando}
                required
              />
            </Campo>
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-1 text-sm font-semibold text-hogar-tinta">Icono</legend>
              <SelectorIconoCategoria
                valor={icono}
                onCambiar={setIcono}
                disabled={guardando}
              />
            </fieldset>
            <Boton type="submit" cargando={guardando} anchoCompleto>
              Guardar categoría
            </Boton>
          </form>
        </Panel>
      ) : null}

      {cargando ? (
        <EsqueletoLista filas={3} />
      ) : activas.length === 0 ? (
        <EstadoVacio
          icono={<IconoCompra />}
          titulo="Sin categorías activas"
          accion={{
            etiqueta: 'Agregar categoría',
            onClick: () => {
              setAbierto(true)
              setError('')
            },
          }}
        >
          Las categorías ordenan los gastos y alimentan los atajos de compra.
        </EstadoVacio>
      ) : (
        <Lista etiqueta="Categorías del hogar">
          <ul className="m-0 list-none p-0">
            {activas.map((categoria) => {
              const editando = editandoId === categoria.id
              const acciones: ItemMenuAccion[] = [
                {
                  etiqueta: 'Editar',
                  ariaLabel: `Editar ${categoria.nombre}`,
                  icono: <Editar />,
                  deshabilitado: guardando || borrandoId === categoria.id,
                  onSelect: () => abrirEdicion(categoria),
                },
                {
                  etiqueta: 'Eliminar',
                  ariaLabel: `Eliminar ${categoria.nombre}`,
                  icono: <Papelera />,
                  peligro: true,
                  deshabilitado: guardando || borrandoId === categoria.id,
                  onSelect: () => setEliminando(categoria),
                },
              ]
              return (
                <li
                  key={categoria.id}
                  data-categoria-id={categoria.id}
                  className={clasesSeparadorFila({ conIcono: true })}
                >
                  <div className="flex min-h-16 items-center gap-2.5 bg-hogar-superficie px-3 py-3">
                    <AvatarMarca
                      nombre={categoria.nombre}
                      color="#0f5c48"
                      logo={
                        <IconoCategoria
                          nombre={categoria.nombre}
                          icono={categoria.icono}
                          className="size-4"
                        />
                      }
                      tamano={32}
                      forma="circulo"
                    />
                    <span className="min-w-0 flex-1 text-base font-medium leading-snug text-hogar-tinta break-words">
                      {categoria.nombre}
                    </span>
                    <MenuAcciones
                      etiqueta={`Acciones de ${categoria.nombre}`}
                      items={acciones}
                    />
                  </div>

                  {editando ? (
                    <form
                      className="flex flex-col gap-2.5 border-t border-hogar-borde bg-hogar-superficie-suave px-3 py-3"
                      onSubmit={(e) => void guardarEdicion(e, categoria.id)}
                      noValidate
                    >
                      <Campo id={`categoria-editar-nombre-${categoria.id}`} etiqueta="Nombre">
                        <Entrada
                          type="text"
                          maxLength={80}
                          value={editNombre}
                          onChange={(e) => setEditNombre(e.target.value)}
                          disabled={guardando}
                          required
                        />
                      </Campo>
                      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                        <legend className="mb-1 text-sm font-semibold text-hogar-tinta">
                          Icono
                        </legend>
                        <SelectorIconoCategoria
                          valor={editIcono}
                          onCambiar={setEditIcono}
                          disabled={guardando}
                        />
                      </fieldset>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Boton
                          variante="secundario"
                          tamano="sm"
                          disabled={guardando}
                          onClick={() => setEditandoId(null)}
                        >
                          Cancelar
                        </Boton>
                        <Boton type="submit" tamano="sm" cargando={guardando}>
                          Guardar cambios
                        </Boton>
                      </div>
                    </form>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </Lista>
      )}

      {eliminadas.length > 0 ? (
        <Desplegable titulo={`Categorías eliminadas (${eliminadas.length})`}>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {eliminadas.map((categoria) => (
              <li key={categoria.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 text-base text-hogar-tinta break-words">
                  {categoria.nombre}
                </span>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  disabled={reactivandoId === categoria.id || borrandoId === categoria.id}
                  onClick={() => void reactivarCategoria(categoria)}
                >
                  Reactivar
                </Boton>
              </li>
            ))}
          </ul>
        </Desplegable>
      ) : null}

      <p className={claseAyudaCampo}>
        Las compras anteriores conservan su categoría aunque la elimines.
      </p>

      <DialogoConfirmacion
        abierto={eliminando !== null}
        titulo={`¿Eliminar «${eliminando?.nombre ?? 'esta categoría'}»?`}
        mensaje="Dejará de aparecer en Compra rápida y en los filtros. Las compras anteriores conservan su categoría y puedes reactivarla después."
        confirmar={borrandoId ? 'Eliminando…' : 'Eliminar'}
        onConfirmar={() => void confirmarEliminar()}
        onCancelar={() => {
          if (!borrandoId) setEliminando(null)
        }}
      />
    </section>
  )
}
