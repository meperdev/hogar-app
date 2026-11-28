import { useEffect, useState, type FormEvent } from 'react'
import type { Hogar } from '../../app/fundacion'
import {
  ErrorInvitacion,
  type InvitacionActiva,
  type InvitacionCreada,
  type InvitacionesPort,
} from '../../app/invitaciones'
import {
  construirEnlaceInvitacion,
  construirMensajeInvitacion,
  textoVigenciaInvitacion,
} from '../../domain/invitaciones'
import { degradadoTonal } from '../marcas'
import {
  AvatarMiembro,
  Aviso,
  Boton,
  Campo,
  EncabezadoSeccion,
  Entrada,
  Estado,
  FilaLista,
  Lista,
  MenuAcciones,
  Selector,
  useConfirmacion,
  type ItemMenuAccion,
} from '../sistema'
import { Alerta, Check, Compartir, Copiar, Enlace, Mas, Papelera } from '../Iconos'
import './invitacion.css'

export function TarjetaInvitacionHogar({
  hogar,
  invitaciones,
}: {
  hogar: Hogar
  invitaciones: InvitacionesPort
}) {
  const { confirmar, dialogo } = useConfirmacion()
  const [abierto, setAbierto] = useState(false)
  const [nota, setNota] = useState('')
  const [miembroObjetivoId, setMiembroObjetivoId] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState('')
  const [postal, setPostal] = useState<InvitacionCreada | null>(null)
  const [activas, setActivas] = useState<InvitacionActiva[]>([])
  const [copiado, setCopiado] = useState<'mensaje' | 'enlace' | ''>('')
  const [revocandoId, setRevocandoId] = useState<string | null>(null)

  const miembrosActivos = hogar.miembros.filter((m) => m.activo)
  const miembrosSinCuenta = hogar.miembros.filter((m) => m.activo && m.tieneCuenta === false)
  const esPrimerMiembro = miembrosActivos.length <= 1

  useEffect(() => {
    let vigente = true
    void invitaciones
      .listar()
      .then((lista) => {
        if (vigente) setActivas(lista)
      })
      .catch(() => {
        // Si falla la carga de pendientes no bloquea /hogar ni oculta la invitación.
      })
    return () => {
      vigente = false
    }
  }, [invitaciones])

  const origen =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://home.mepersoft.app'

  const enlacePostal = postal ? construirEnlaceInvitacion(origen, postal.token) : ''
  const mensajePostal = postal
    ? construirMensajeInvitacion({
        hogarNombre: postal.hogarNombre,
        enlace: enlacePostal,
        nota: postal.nota,
      })
    : ''

  async function manejarCrear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setCreando(true)
    setError('')
    setCopiado('')
    try {
      const creada = await invitaciones.crear({
        miembroObjetivoId: miembroObjetivoId || null,
        nota: nota.trim() || null,
      })
      setPostal(creada)
      setAbierto(false)
      setNota('')
      setMiembroObjetivoId('')
      const actualizadas = await invitaciones.listar().catch(() => null)
      if (actualizadas) setActivas(actualizadas)
    } catch (err) {
      setError(
        err instanceof ErrorInvitacion
          ? err.message
          : 'No pudimos generar la invitación. Intenta de nuevo.',
      )
    } finally {
      setCreando(false)
    }
  }

  async function copiar(texto: string, tipo: 'mensaje' | 'enlace') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto)
      }
      setCopiado(tipo)
    } catch {
      setError('No pudimos copiar el enlace. Selecciónalo y cópialo a mano.')
    }
  }

  async function compartirNativo() {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return
    try {
      await navigator.share({
        title: `Invitación a ${postal?.hogarNombre ?? hogar.nombre}`,
        text: mensajePostal,
        url: enlacePostal,
      })
    } catch {
      // El usuario canceló la hoja nativa de compartir.
    }
  }

  async function manejarRevocar(id: string) {
    setRevocandoId(id)
    setError('')
    try {
      await invitaciones.revocar(id)
      setActivas((prev) => prev.filter((item) => item.id !== id))
      if (postal?.invitacionId === id) setPostal(null)
    } catch (err) {
      setError(err instanceof ErrorInvitacion ? err.message : 'No pudimos cancelar la invitación.')
    } finally {
      setRevocandoId(null)
    }
  }

  function pedirCancelacion(item: InvitacionActiva) {
    const etiqueta = item.nota || item.miembroObjetivoNombre || 'la invitación del hogar'
    void confirmar({
      titulo: `¿Cancelar la invitación «${etiqueta}»?`,
      mensaje: 'El enlace dejará de funcionar para quien lo tenga.',
      confirmar: 'Sí, cancelar',
      cancelar: 'Volver',
    }).then((confirmado) => {
      if (confirmado) void manejarRevocar(item.id)
    })
  }

  const titulo = esPrimerMiembro
    ? 'Suma a alguien a tu hogar'
    : `Invita a alguien a ${hogar.nombre}`

  return (
    <section aria-labelledby="invitacion-hogar-titulo" className="flex flex-col gap-3">
      <div
        className="hogar-invitacion-ticket relative isolate flex flex-col gap-4 overflow-hidden rounded-[var(--radius-ticket)] p-5 text-white"
        style={{ background: degradadoTonal('var(--color-hogar-primario)') }}
      >
        <span className="hogar-invitacion-ticket__brillo" aria-hidden="true" />

        <div className="relative z-[1] flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2" aria-hidden="true">
            {miembrosActivos.slice(0, 3).map((miembro) => (
              <span
                key={miembro.id}
                className="inline-flex rounded-full ring-2 ring-white/25"
              >
                <AvatarMiembro nombre={miembro.nombre} tamano={32} />
              </span>
            ))}
            <span className="inline-flex size-8 items-center justify-center rounded-full border border-dashed border-white/45 text-white/80">
              <Mas className="size-4" />
            </span>
          </div>
          <img
            src="/icons/icon-192.png"
            alt=""
            aria-hidden="true"
            className="size-10 shrink-0 rounded-[12px] ring-1 ring-white/25"
          />
        </div>

        <div className="relative z-[1] flex flex-col gap-1.5">
          <h2
            id="invitacion-hogar-titulo"
            className="m-0 text-xl font-semibold tracking-[-0.02em] text-white break-words"
          >
            {titulo}
          </h2>
          <p className="m-0 text-sm leading-relaxed text-white/80 break-words">
            Enlace de un solo uso · vence en 7 días.
          </p>
        </div>

        {!abierto && !postal ? (
          <Boton
            variante="secundario"
            className="relative z-[1] self-start"
            onClick={() => {
              setAbierto(true)
              setError('')
            }}
          >
            Invitar a alguien
          </Boton>
        ) : null}
      </div>

      {abierto ? (
        <div className="rounded-[var(--radius-card)] border border-hogar-borde bg-hogar-superficie p-3.5">
          <form className="flex flex-col gap-3" onSubmit={manejarCrear} noValidate>
            <Campo id="inv-nota" etiqueta="Nota para recordar a quién se la envías (opcional)">
              <Entrada
                type="text"
                placeholder="Ej. Para Beto"
                maxLength={120}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                disabled={creando}
              />
            </Campo>

            {miembrosSinCuenta.length > 0 ? (
              <Campo
                id="inv-miembro-objetivo"
                etiqueta="Vincular con un miembro ya registrado (opcional)"
                ayuda="Si ya anotaste movimientos suyos sin cuenta, conservará su historial."
              >
                <Selector
                  value={miembroObjetivoId}
                  onChange={(e) => setMiembroObjetivoId(e.target.value)}
                  disabled={creando}
                  opciones={[
                    { valor: '', etiqueta: `Persona nueva en ${hogar.nombre}` },
                    ...miembrosSinCuenta.map((m) => ({
                      valor: m.id,
                      etiqueta: `Vincular con ${m.nombre}`,
                    })),
                  ]}
                />
              </Campo>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Boton type="submit" cargando={creando} className="flex-1">
                Crear enlace de invitación
              </Boton>
              <Boton variante="secundario" disabled={creando} onClick={() => setAbierto(false)}>
                Ahora no
              </Boton>
            </div>
          </form>
        </div>
      ) : null}

      {postal ? (
        <div
          className="flex flex-col gap-3 rounded-[var(--radius-card)] bg-hogar-primario-suave p-3.5"
          role="region"
          aria-label="Invitación lista para compartir"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Estado tono="activo">Invitación lista</Estado>
            <span className="text-xs font-medium text-hogar-tinta-suave">
              {textoVigenciaInvitacion(postal.expiraEn, new Date())}
            </span>
          </div>

          <div className="flex flex-col gap-2 rounded-[var(--radius-control)] bg-hogar-superficie p-3.5">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <span className="min-w-0 text-sm font-semibold text-hogar-primario-fuerte break-words">
                {postal.hogarNombre}
              </span>
              <Enlace className="size-4 shrink-0 text-hogar-primario" />
            </div>
            {postal.nota ? (
              <p className="m-0 text-xs leading-relaxed text-hogar-tinta-suave break-words">
                Nota: {postal.nota}
              </p>
            ) : null}
            <div className="border-t border-dashed border-hogar-primario/25 pt-2">
              <p className="m-0 font-mono text-xs text-hogar-tinta-suave break-all">
                {enlacePostal}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
              <Boton
                tamano="sm"
                className="flex-1"
                icono={<Compartir />}
                onClick={() => void compartirNativo()}
              >
                Compartir
              </Boton>
            ) : null}
            <Boton
              tamano="sm"
              className="min-[360px]:flex-1"
              icono={copiado === 'mensaje' ? <Check /> : <Copiar />}
              onClick={() => void copiar(mensajePostal, 'mensaje')}
            >
              {copiado === 'mensaje' ? 'Mensaje copiado' : 'Copiar mensaje'}
            </Boton>
            <Boton
              variante="secundario"
              tamano="sm"
              className="min-[360px]:flex-1"
              icono={copiado === 'enlace' ? <Check /> : <Enlace />}
              onClick={() => void copiar(enlacePostal, 'enlace')}
            >
              {copiado === 'enlace' ? 'Enlace copiado' : 'Copiar enlace'}
            </Boton>
          </div>

          <Boton
            variante="fantasma"
            tamano="sm"
            className="self-start"
            onClick={() => {
              setPostal(null)
              setAbierto(true)
              setCopiado('')
            }}
          >
            Crear otra invitación
          </Boton>
        </div>
      ) : null}

      {error ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{error}</p>
        </Aviso>
      ) : null}

      {activas.length > 0 ? (
        <div className="flex flex-col gap-2">
          <EncabezadoSeccion titulo={`Invitaciones pendientes (${activas.length})`} />
          <Lista etiqueta="Invitaciones pendientes">
            {activas.map((item) => {
              const etiqueta =
                item.nota || item.miembroObjetivoNombre || 'Invitación abierta del hogar'
              const acciones: ItemMenuAccion[] = [
                {
                  etiqueta: 'Cancelar invitación',
                  ariaLabel: `Cancelar invitación ${etiqueta}`,
                  icono: <Papelera />,
                  peligro: true,
                  deshabilitado: revocandoId === item.id,
                  onSelect: () => pedirCancelacion(item),
                },
              ]
              return (
                <FilaLista
                  key={item.id}
                  titulo={etiqueta}
                  meta={textoVigenciaInvitacion(item.expiraEn, new Date())}
                  valor={<Estado tono="pendiente">Pendiente</Estado>}
                  accion={
                    <MenuAcciones
                      etiqueta={`Acciones de la invitación ${etiqueta}`}
                      items={acciones}
                    />
                  }
                />
              )
            })}
          </Lista>
        </div>
      ) : null}

      {dialogo}
    </section>
  )
}
