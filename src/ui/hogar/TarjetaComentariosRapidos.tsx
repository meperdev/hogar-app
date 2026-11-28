import { useEffect, useState, type FormEvent } from 'react'
import {
  ErrorComentarioRapido,
  type CategoriaComentarioOpcion,
  type ComentarioRapidoItem,
  type ComentariosRapidosPort,
} from '../../app/comentariosRapidos'
import type { Hogar } from '../../app/fundacion'
import { Aviso } from '../sistema'
import { EVENTO_CATALOGO_ACTUALIZADO } from '../eventosDatos'
import { useNotificacionesOpcional } from '../Notificaciones'
import {
  Boton,
  BotonIcono,
  Campo,
  Chip,
  EncabezadoSeccion,
  Entrada,
  EsqueletoLista,
  EstadoVacio,
  Panel,
  Selector,
  useConfirmacion,
} from '../sistema'
import { Alerta, Cerrar, Check, IconoComentario, Mas } from '../Iconos'

export function TarjetaComentariosRapidos({
  hogar,
  comentariosRapidos,
  onCambio,
}: {
  hogar: Hogar
  comentariosRapidos: ComentariosRapidosPort
  onCambio?: () => void
}) {
  const [lista, setLista] = useState<ComentarioRapidoItem[]>([])
  const [categorias, setCategorias] = useState<CategoriaComentarioOpcion[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [categoriaId, setCategoriaId] = useState('')
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [eliminandoId, setEliminandoId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const notificaciones = useNotificacionesOpcional()
  const { confirmar, dialogo } = useConfirmacion()

  function mostrarExito(mensaje: string) {
    setExito(mensaje)
    notificaciones?.publicar({ mensaje, variante: 'exito' })
  }

  useEffect(() => {
    let vigente = true
    setCargando(true)
    void comentariosRapidos
      .listar(hogar.id)
      .then((datos) => {
        if (!vigente) return
        setLista(datos.comentarios)
        setCategorias(datos.categorias)
        if (!categoriaId && datos.categorias[0]) {
          setCategoriaId(datos.categorias[0].id)
        }
        setCargando(false)
      })
      .catch((causa) => {
        if (!vigente) return
        setError(
          causa instanceof ErrorComentarioRapido
            ? causa.message
            : 'No pudimos cargar los comentarios frecuentes.',
        )
        setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [hogar.id, comentariosRapidos])

  async function crearComentario(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (guardando) return
    const catObjetivo = categoriaId || categorias[0]?.id || ''
    if (!catObjetivo) {
      setError('Elige una categoría para el comentario.')
      return
    }
    setError('')
    setExito('')
    setGuardando(true)
    try {
      const creado = await comentariosRapidos.crear({
        categoriaId: catObjetivo,
        texto,
      })
      setLista((prev) =>
        [...prev, creado].sort((a, b) => a.orden - b.orden || a.texto.localeCompare(b.texto, 'es')),
      )
      setTexto('')
      setAbierto(false)
      mostrarExito(`Agregamos «${creado.texto}».`)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorComentarioRapido
          ? causa.message
          : 'No pudimos guardar el comentario frecuente.',
      )
    } finally {
      setGuardando(false)
    }
  }

  async function eliminarComentario(item: ComentarioRapidoItem) {
    if (eliminandoId) return
    const confirmado = await confirmar({
      titulo: `¿Eliminar «${item.texto}»?`,
      mensaje: 'Se quita de tus comentarios frecuentes.',
      confirmar: 'Eliminar',
      cancelar: 'Cancelar',
    })
    if (!confirmado) return
    setError('')
    setExito('')
    setEliminandoId(item.id)
    try {
      await comentariosRapidos.eliminar(item.id)
      setLista((prev) => prev.filter((c) => c.id !== item.id))
      mostrarExito(`Eliminamos «${item.texto}».`)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CATALOGO_ACTUALIZADO))
      onCambio?.()
    } catch (causa) {
      setError(
        causa instanceof ErrorComentarioRapido
          ? causa.message
          : 'No pudimos eliminar el comentario frecuente.',
      )
    } finally {
      setEliminandoId(null)
    }
  }

  const activos = lista.filter((c) => c.activo)
  const grupos = categorias
    .map((cat) => ({
      categoria: cat,
      items: activos.filter((c) => c.categoriaId === cat.id),
    }))
    .filter((g) => g.items.length > 0)

  return (
    <section
      id="comentarios-rapidos"
      aria-labelledby="comentarios-rapidos-titulo"
      className="flex flex-col gap-3"
    >
      <EncabezadoSeccion
        id="comentarios-rapidos-titulo"
        titulo="Comentarios frecuentes"
        accion={
          <Boton
            variante="secundario"
            tamano="sm"
            icono={<Mas />}
            aria-label="Agregar comentario"
            aria-expanded={abierto}
            onClick={() => {
              setAbierto((v) => !v)
              setError('')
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
          <form className="flex flex-col gap-3" onSubmit={(e) => void crearComentario(e)} noValidate>
            <Campo id="comentario-rapido-categoria" etiqueta="Categoría">
              <Selector
                value={categoriaId || categorias[0]?.id || ''}
                onChange={(e) => setCategoriaId(e.target.value)}
                disabled={guardando}
                opciones={categorias.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
              />
            </Campo>

            <Campo id="comentario-rapido-texto" etiqueta="Texto del comentario">
              <Entrada
                type="text"
                maxLength={80}
                placeholder="Ej. Tanqueada moto, Almuerzo trabajo"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                disabled={guardando}
                required
              />
            </Campo>

            <Boton type="submit" cargando={guardando} anchoCompleto>
              Guardar comentario
            </Boton>
          </form>
        </Panel>
      ) : null}

      {cargando ? (
        <EsqueletoLista filas={2} />
      ) : grupos.length === 0 ? (
        <EstadoVacio
          icono={<IconoComentario />}
          titulo="Sin comentarios frecuentes"
          accion={{
            etiqueta: 'Agregar comentario',
            onClick: () => setAbierto(true),
          }}
        >
          Sirven para prellenar frases habituales en cada categoría.
        </EstadoVacio>
      ) : (
        <div className="flex flex-col gap-3">
          {grupos.map(({ categoria, items }) => (
            <section key={categoria.id} className="flex flex-col gap-2">
              <EncabezadoSeccion nivel="grupo" titulo={categoria.nombre} />
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {items.map((item) => (
                  <li key={item.id} className="list-none">
                    <Chip>
                      <span className="inline-flex items-center gap-1">
                        <span>{item.texto}</span>
                        <BotonIcono
                          etiqueta={`Eliminar comentario ${item.texto}`}
                          tamano="sm"
                          variante="fantasma"
                          className="-mr-2 text-hogar-tinta-suave hover:bg-hogar-peligro-suave hover:text-hogar-peligro"
                          disabled={eliminandoId === item.id}
                          onClick={() => void eliminarComentario(item)}
                        >
                          <Cerrar className="size-3.5" />
                        </BotonIcono>
                      </span>
                    </Chip>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {dialogo}
    </section>
  )
}
