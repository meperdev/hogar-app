import { useEffect, useState, type FormEvent } from 'react'
import type { Hogar } from '../../app/fundacion'
import { ErrorInvitacion, type InvitacionActiva, type InvitacionCreada, type InvitacionesPort } from '../../app/invitaciones'
import {
  construirEnlaceInvitacion,
  construirMensajeInvitacion,
  textoVigenciaInvitacion,
} from '../../domain/invitaciones'
import { Aviso, claseCampoTexto } from '../ComponentesBase'
import {
  Boton,
  Campo,
  EncabezadoSeccion,
  Entrada,
  Estado,
  Panel,
} from '../sistema'
import { Alerta, Check } from '../Iconos'

export function TarjetaInvitacionHogar({
  hogar,
  invitaciones,
}: {
  hogar: Hogar
  invitaciones: InvitacionesPort
}) {
  const [abierto, setAbierto] = useState(false)
  const [nota, setNota] = useState('')
  const [miembroObjetivoId, setMiembroObjetivoId] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState('')
  const [postal, setPostal] = useState<InvitacionCreada | null>(null)
  const [activas, setActivas] = useState<InvitacionActiva[]>([])
  const [copiado, setCopiado] = useState<'mensaje' | 'enlace' | ''>('')
  const [revocandoId, setRevocandoId] = useState<string | null>(null)

  const miembrosSinCuenta = hogar.miembros.filter(
    (m) => m.activo && m.tieneCuenta === false,
  )
  const esPrimerMiembro = hogar.miembros.filter((m) => m.activo).length <= 1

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
          : 'No se pudo generar la invitación. Intenta de nuevo.',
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
      setError('No se pudo copiar automáticamente; selecciona el texto manualmente.')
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
      setError(err instanceof ErrorInvitacion ? err.message : 'No se pudo cancelar la invitación.')
    } finally {
      setRevocandoId(null)
    }
  }

  return (
    <section aria-labelledby="invitacion-hogar-titulo" className="flex flex-col gap-3">
      <Panel className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <h2
            id="invitacion-hogar-titulo"
            className="m-0 text-[17px] font-semibold tracking-[-0.01em] text-hogar-tinta break-words"
          >
            {esPrimerMiembro
              ? '¿Te está gustando usar MeperHome?'
              : `¿Quieres invitar a alguien más a ${hogar.nombre}?`}
          </h2>
          <p className="m-0 text-[13px] leading-relaxed text-hogar-tinta-suave break-words">
            {esPrimerMiembro
              ? `Invita a quien comparte los gastos contigo en ${hogar.nombre}.`
              : `Crea un enlace de un solo uso para sumar a alguien a ${hogar.nombre}.`}
          </p>
        </div>

        {!abierto && !postal ? (
          <div className="flex flex-wrap items-center gap-3">
            <Boton
              onClick={() => {
                setAbierto(true)
                setError('')
              }}
            >
              Invitar a alguien
            </Boton>
            <Estado tono="pendiente">Vence en 7 días</Estado>
          </div>
        ) : null}

        {abierto ? (
          <form
            className="flex flex-col gap-3 rounded-[var(--radius-control)] bg-hogar-superficie-suave p-3.5"
            onSubmit={manejarCrear}
            noValidate
          >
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
                <select
                  className={claseCampoTexto}
                  value={miembroObjetivoId}
                  onChange={(e) => setMiembroObjetivoId(e.target.value)}
                  disabled={creando}
                >
                  <option value="">Persona nueva en {hogar.nombre}</option>
                  {miembrosSinCuenta.map((m) => (
                    <option key={m.id} value={m.id}>
                      Vincular con {m.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Boton type="submit" cargando={creando} className="flex-1">
                Crear enlace de invitación
              </Boton>
              <Boton
                variante="secundario"
                disabled={creando}
                onClick={() => setAbierto(false)}
              >
                Ahora no
              </Boton>
            </div>
          </form>
        ) : null}

        {postal ? (
          <div
            className="flex flex-col gap-3 rounded-[var(--radius-control)] bg-hogar-superficie-suave p-3.5"
            role="region"
            aria-label="Invitación lista para compartir"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 flex items-center gap-1.5 text-[13px] font-semibold text-hogar-primario">
                <Check className="size-4 shrink-0" />
                Tu invitación está lista
              </p>
              <span className="text-[12px] font-medium text-hogar-tinta-suave">
                {textoVigenciaInvitacion(postal.expiraEn, new Date())}
              </span>
            </div>

            <p className="m-0 rounded-[var(--radius-control)] bg-hogar-superficie p-2.5 text-[13px] leading-relaxed text-hogar-tinta break-words">
              {mensajePostal}
            </p>

            <p className="m-0 font-mono text-[12px] text-hogar-tinta-suave break-all">
              {enlacePostal}
            </p>

            <div className="flex flex-wrap gap-2">
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                <Boton tamano="sm" className="flex-1" onClick={() => void compartirNativo()}>
                  Compartir
                </Boton>
              ) : null}
              <Boton tamano="sm" className="flex-1" onClick={() => void copiar(mensajePostal, 'mensaje')}>
                {copiado === 'mensaje' ? (
                  <>
                    <Check className="size-4" /> Mensaje copiado
                  </>
                ) : (
                  'Copiar mensaje'
                )}
              </Boton>
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={() => void copiar(enlacePostal, 'enlace')}
              >
                {copiado === 'enlace' ? (
                  <>
                    <Check className="size-4" /> Enlace copiado
                  </>
                ) : (
                  'Copiar enlace'
                )}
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
          <div className="flex flex-col gap-2 border-t border-hogar-borde pt-3">
            <EncabezadoSeccion titulo={`Invitaciones pendientes (${activas.length})`} />
            <ul className="m-0 flex list-none flex-col p-0">
              {activas.map((item) => {
                const etiqueta =
                  item.nota || item.miembroObjetivoNombre || 'Invitación abierta del hogar'
                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-hogar-borde py-2.5 last:border-b-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-[15px] font-medium text-hogar-tinta break-words">
                        {etiqueta}
                      </p>
                      <p className="m-0 text-[12px] text-hogar-tinta-suave">
                        {textoVigenciaInvitacion(item.expiraEn, new Date())}
                      </p>
                    </div>
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      disabled={revocandoId === item.id}
                      onClick={() => void manejarRevocar(item.id)}
                    >
                      Cancelar invitación
                    </Boton>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
      </Panel>
    </section>
  )
}
