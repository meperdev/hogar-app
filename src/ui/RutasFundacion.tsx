import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  crearHogar,
  ErrorCorreo,
  ErrorFundacion,
  estadoInvitacion,
  ingresarConContrasena,
  pedirCodigo,
  verificarCodigo,
  type AuthPort,
  type ContrasenaPort,
  type Hogar,
  type HogarPort,
  type Servicios,
  type Sesion,
} from '../app/fundacion'
import {
  guardarTokenInvitacionPendiente,
  leerTokenInvitacionPendiente,
  limpiarTokenInvitacionPendiente,
} from '../app/invitaciones'
import { Aviso } from './sistema'
import {
  AvatarMiembro,
  Boton,
  Campo,
  ControlSegmentado,
  Desplegable,
  EncabezadoSeccion,
  Estado,
  FilaLista,
  Lista,
  PilaAvatares,
  SuperficieMarca,
} from './sistema'
import {
  PantallaAjustesFundacion,
  PantallaBalanceVacia,
  PantallaCompraVacia,
  PantallaGastosVacia,
  PantallaMascotasVacia,
  PantallaObligacionesVacia,
} from './PantallasNucleos'
import { ShellApp } from './ShellApp'
import { BotonEnlace } from './sistema'
import { Entrada } from './sistema'
import { Panel } from './sistema'
import { PantallaArranque } from './shell/PantallaArranque'
import { ProveedorCompraRapida } from './compraRapida/ContextoCompraRapida'
import { PantallaCompraCuotas } from './compraRapida/PantallaCompraCuotas'
import { PantallaCompraRapida } from './compraRapida/PantallaCompraRapida'
import { PantallaEscanearFactura } from './compraRapida/PantallaEscanearFactura'
import { ProveedorLista } from './lista/ContextoLista'
import { PantallaLista } from './lista/PantallaLista'
import { PantallaListaVacia } from './lista/PantallaListaVacia'
import { ProveedorGastos } from './gastos/ContextoGastos'
import { PantallaGastos } from './gastos/PantallaGastos'
import { ProveedorObligaciones } from './obligaciones/ContextoObligaciones'
import { PantallaEditarPasivo } from './obligaciones/PantallaEditarPasivo'
import { PantallaNuevoPasivo } from './obligaciones/PantallaNuevoPasivo'
import { PantallaObligaciones } from './obligaciones/PantallaObligaciones'
import { PantallaRegistrarPago } from './obligaciones/PantallaRegistrarPago'
import { ProveedorBalance } from './balance/ContextoBalance'
import { PantallaAjustesExportar } from './balance/PantallaAjustesExportar'
import { PantallaBalance } from './balance/PantallaBalance'
import { PantallaRegistrarIngreso } from './balance/PantallaRegistrarIngreso'
import { PantallaTransferirFondo } from './balance/PantallaTransferirFondo'
import { ProveedorMascotas } from './mascotas/ContextoMascotas'
import { ProveedorNotificaciones } from './Notificaciones'
import { PantallaMascotas } from './mascotas/PantallaMascotas'
import { PantallaNuevoInsumo } from './mascotas/PantallaNuevoInsumo'
import { PantallaRecomprarInsumo } from './mascotas/PantallaRecomprarInsumo'
import { PantallaUnirmeHogar } from './invitaciones/PantallaUnirmeHogar'
import { TarjetaInvitacionHogar } from './invitaciones/TarjetaInvitacionHogar'
import { TarjetaCategorias } from './hogar/TarjetaCategorias'
import { TarjetaComentariosRapidos } from './hogar/TarjetaComentariosRapidos'
import { TarjetaComercios } from './hogar/TarjetaComercios'
import { TarjetaMediosDePago } from './hogar/TarjetaMediosDePago'
import { Alerta, Check, Correo, Info } from './Iconos'

function mensaje(error: unknown, porDefecto: string) {
  return error instanceof ErrorFundacion ? error.message : porDefecto
}

function useAccion() {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [errorEnCorreo, setErrorEnCorreo] = useState(false)
  async function ejecutar(accion: () => Promise<void>, porDefecto: string) {
    setOcupado(true)
    setError('')
    setErrorEnCorreo(false)
    try {
      await accion()
    } catch (causa) {
      setError(mensaje(causa, porDefecto))
      setErrorEnCorreo(causa instanceof ErrorCorreo)
    } finally {
      setOcupado(false)
    }
  }
  return { ocupado, error, errorEnCorreo, ejecutar, limpiar: () => setError('') }
}

function BotonSalir({ ocupado, onSalir }: { ocupado: boolean; onSalir: () => void }) {
  return (
    <Boton variante="secundario" tamano="sm" disabled={ocupado} onClick={onSalir}>
      Cerrar sesión
    </Boton>
  )
}

type ModoIngreso = 'codigo' | 'contrasena'

const opcionesModoIngreso = [
  { valor: 'codigo', etiqueta: 'Código por correo' },
  { valor: 'contrasena', etiqueta: 'Contraseña' },
] as const

function Ingreso({ auth, contrasenas }: { auth: AuthPort; contrasenas?: ContrasenaPort | undefined }) {
  const [correo, setCorreo] = useState('')
  const [codigo, setCodigo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [modo, setModo] = useState<ModoIngreso>('codigo')
  const { ejecutar, limpiar, ocupado, error, errorEnCorreo } = useAccion()
  const tieneInvitacionPendiente = leerTokenInvitacionPendiente() !== null
  const conContrasena = modo === 'contrasena' && contrasenas !== undefined

  // Switching is locked while a request is in flight, so a late answer from one
  // flow can never land on the other flow's form.
  function cambiarModo(siguiente: ModoIngreso) {
    if (ocupado) return
    setModo(siguiente)
    setContrasena('')
    limpiar()
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    void ejecutar(async () => {
      if (conContrasena) await ingresarConContrasena(contrasenas, correo, contrasena)
      else if (enviado) await verificarCodigo(auth, correo, codigo)
      else {
        await pedirCodigo(auth, correo)
        setEnviado(true)
      }
    }, 'No pudimos iniciar sesión. Intenta de nuevo.')
  }

  const tituloPanel = enviado
    ? 'Código de verificación'
    : conContrasena
      ? 'Acceso con contraseña'
      : 'Acceso por correo'

  return (
    <ShellApp
      titulo="Ingresa a MeperHome"
      subtitulo={contrasenas ? 'Código por correo o contraseña' : 'Sin contraseña, código por correo'}
      marcaInicio
      pie="Montos enteros en COP"
    >
      {tieneInvitacionPendiente && !enviado ? (
        <Aviso variante="primario" icono={<Correo />} role="status">
          <p>Tienes una invitación pendiente. Ingresa con este correo para unirte al hogar.</p>
        </Aviso>
      ) : null}

      {enviado ? (
        <Aviso variante="primario" icono={<Check />} role="status">
          <p>Ingresa el código que enviamos a {correo.trim()}.</p>
        </Aviso>
      ) : null}

      <Panel>
        <EncabezadoSeccion titulo={tituloPanel} />

        {contrasenas && !enviado ? (
          <ControlSegmentado<ModoIngreso>
            className="mt-3"
            etiqueta="Forma de ingreso"
            opciones={opcionesModoIngreso}
            valor={modo}
            onCambiar={cambiarModo}
            deshabilitado={ocupado}
          />
        ) : null}

        <form className="mt-3 flex flex-col gap-4" onSubmit={enviar} noValidate>
          {conContrasena ? (
            <>
              <Campo
                id="ingreso-correo"
                etiqueta="Correo electrónico"
                error={errorEnCorreo ? error : undefined}
              >
                <Entrada
                  value={correo}
                  type="email"
                  name="email"
                  inputMode="email"
                  autoComplete="username"
                  placeholder="nombre@correo.com"
                  onChange={(e) => setCorreo(e.target.value)}
                  required
                  disabled={ocupado}
                />
              </Campo>
              <Campo
                id="ingreso-contrasena"
                etiqueta="Contraseña"
                ayuda="Si aún no tienes contraseña, entra con código y créala en Ajustes."
                error={!errorEnCorreo && error ? error : undefined}
              >
                <Entrada
                  value={contrasena}
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  onChange={(e) => setContrasena(e.target.value)}
                  required
                  disabled={ocupado}
                />
              </Campo>
            </>
          ) : enviado ? (
            <Campo
              id="ingreso-codigo"
              etiqueta="Código de seis dígitos"
              ayuda="Conserva los ceros iniciales si tu código empieza por 0."
              error={error || undefined}
            >
              <Entrada
                value={codigo}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                onChange={(e) => setCodigo(e.target.value)}
                required
                disabled={ocupado}
                className="text-center font-mono text-xl font-semibold tracking-[0.25em]"
              />
            </Campo>
          ) : (
            <Campo
              id="ingreso-correo"
              etiqueta="Correo electrónico"
              ayuda="Te enviamos un código de seis dígitos."
              error={error || undefined}
            >
              <Entrada
                value={correo}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="nombre@correo.com"
                onChange={(e) => setCorreo(e.target.value)}
                required
                disabled={ocupado}
              />
            </Campo>
          )}

          <Boton
            type="submit"
            anchoCompleto
            cargando={ocupado}
            disabled={ocupado}
            data-sin-scroll
          >
            {conContrasena ? 'Entrar' : enviado ? 'Verificar código' : 'Enviar código'}
          </Boton>

          {conContrasena ? (
            <Boton
              variante="fantasma"
              anchoCompleto
              disabled={ocupado}
              onClick={() => cambiarModo('codigo')}
            >
              Entrar con código
            </Boton>
          ) : null}

          {enviado ? (
            <Boton
              variante="secundario"
              anchoCompleto
              disabled={ocupado}
              onClick={() => {
                setEnviado(false)
                setCodigo('')
                limpiar()
              }}
            >
              Cambiar correo o pedir otro código
            </Boton>
          ) : null}
        </form>
      </Panel>
    </ShellApp>
  )
}

function AltaHogar({
  hogares,
  recargar,
  onSalir,
  saliendo,
  errorSalir,
}: {
  hogares: HogarPort
  recargar: () => void
  onSalir: () => void
  saliendo: boolean
  errorSalir: string
}) {
  const [nombre, setNombre] = useState('')
  const [nombreMiembro, setNombreMiembro] = useState('')
  const { ejecutar, ocupado, error } = useAccion()

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    void ejecutar(async () => {
      await crearHogar(hogares, { nombre, nombreMiembro })
      recargar()
    }, 'No pudimos crear el hogar. Intenta de nuevo.')
  }

  return (
    <ShellApp
      titulo="Crea tu hogar"
      marcaInicio
      accionDerecha={<BotonSalir ocupado={saliendo} onSalir={onSalir} />}
      pie="Montos enteros en COP"
    >
      {errorSalir ? (
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>{errorSalir}</p>
        </Aviso>
      ) : null}

      <Aviso variante="primario" icono={<Check />}>
        <p>Serás su primer administrador. Creas las categorías base y tu espacio personal privado.</p>
      </Aviso>

      <Panel>
        <form className="flex flex-col gap-4" onSubmit={enviar} noValidate>
          <Campo id="hogar-nombre" etiqueta="Nombre del hogar">
            <Entrada
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
              disabled={ocupado}
            />
          </Campo>

          <Campo id="hogar-miembro" etiqueta="Tu nombre">
            <Entrada
              value={nombreMiembro}
              autoComplete="name"
              onChange={(e) => setNombreMiembro(e.target.value)}
              required
              disabled={ocupado}
            />
          </Campo>

          {error ? (
            <Aviso variante="peligro" icono={<Alerta />} role="alert">
              <p>{error}</p>
            </Aviso>
          ) : null}

          <Boton type="submit" anchoCompleto cargando={ocupado} disabled={ocupado} data-sin-scroll>
            Crear hogar
          </Boton>
        </form>
      </Panel>

      <section className="flex flex-col gap-3">
        <EncabezadoSeccion titulo="¿Te invitaron?" />
        <p className="m-0 text-sm leading-relaxed text-hogar-tinta-suave">
          Si tienes un enlace o código de invitación, únete sin crear otro hogar.
        </p>
        <BotonEnlace to="/unirme" variante="secundario" anchoCompleto>
          Tengo una invitación
        </BotonEnlace>
      </section>
    </ShellApp>
  )
}

const enlacesNucleos = [
  { to: '/compra', titulo: 'Compra rápida', nota: 'Ámbito hogar o personal en pocos toques' },
  { to: '/gastos', titulo: 'Gastos', nota: 'Resumen por categoría y movimientos del mes' },
  {
    to: '/obligaciones',
    titulo: 'Obligaciones',
    nota: 'Cuotas, pasivos y costo financiero separados',
  },
  { to: '/balance', titulo: 'Balance', nota: 'Aporte libre por mes calendario' },
  {
    to: '/mascotas',
    titulo: 'Mascotas',
    nota: 'Niveles derivados y alertas de reposición',
  },
] as const

/**
 * Catalogs in the household screen, folded by default and reachable by anchor
 * (`#categorias`, `#medios-de-pago`, `#comercios`). The anchor opens its section
 * and brings it under the app header, the same way for the three of them.
 */
function CatalogosHogar({
  hogar,
  categorias,
  mediosDePago,
  comercios,
  puedeRegistrarCredito,
}: {
  hogar: Hogar
  categorias?: Servicios['categorias']
  mediosDePago?: Servicios['mediosDePago']
  comercios?: Servicios['comercios']
  puedeRegistrarCredito: boolean
}) {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const ancla = hash.slice(1)
  const nodos = useRef(new Map<string, HTMLDivElement | null>())
  const secciones = [
    { id: 'categorias', titulo: 'Categorías', contenido: categorias && <TarjetaCategorias hogar={hogar} categorias={categorias} /> },
    { id: 'medios-de-pago', titulo: 'Medios de pago', contenido: mediosDePago && (
      <div className="flex flex-col gap-3">
        <TarjetaMediosDePago
          hogar={hogar}
          mediosDePago={mediosDePago}
          // A personal book is only listed there with its filter on, so it
          // opens the list instead of an edit screen that cannot find it.
          onEditarObligacion={(obligacion) =>
            navigate(
              obligacion.ambito === 'personal'
                ? '/obligaciones'
                : `/obligaciones/editar/${obligacion.id}`,
            )
          }
        />
        {puedeRegistrarCredito ? (
          <BotonEnlace to="/obligaciones/nuevo-pasivo" variante="secundario">
            Registrar tarjeta de crédito
          </BotonEnlace>
        ) : null}
      </div>
    ) },
    { id: 'comercios', titulo: 'Comercios', contenido: comercios && <TarjetaComercios hogar={hogar} comercios={comercios} /> },
  ]
  const seccionActiva = secciones.some((seccion) => seccion.id === ancla && seccion.contenido)
  useEffect(() => {
    if (!seccionActiva) return
    const cuadro = requestAnimationFrame(() => {
      nodos.current.get(ancla)?.scrollIntoView?.({ block: 'start' })
    })
    return () => cancelAnimationFrame(cuadro)
  }, [ancla, seccionActiva])
  return (
    <>
      {secciones.map(({ id, titulo, contenido }) => contenido ? (
        <div
          key={`${id}:${ancla}`}
          ref={(nodo) => {
            nodos.current.set(id, nodo)
          }}
          className="scroll-mt-16"
        >
          <Desplegable titulo={titulo} abiertoInicial={ancla === id}>
            {contenido}
          </Desplegable>
        </div>
      ) : null)}
    </>
  )
}

function ResumenHogar({
  hogar,
  invitaciones,
  comentariosRapidos,
  categorias,
  mediosDePago,
  comercios,
  puedeRegistrarCredito,
}: {
  hogar: Hogar
  invitaciones?: Servicios['invitaciones']
  comentariosRapidos?: Servicios['comentariosRapidos']
  categorias?: Servicios['categorias']
  mediosDePago?: Servicios['mediosDePago']
  comercios?: Servicios['comercios']
  puedeRegistrarCredito: boolean
}) {
  const rolActual = hogar.miembroActual.rol === 'admin' ? 'Administrador' : 'Miembro'
  const nombresMiembros = hogar.miembros.map((m) => m.nombre)
  return (
    <ShellApp
      titulo={hogar.nombre}
      tituloGrande
      subtituloGrande={`${hogar.miembros.length} ${
        hogar.miembros.length === 1 ? 'miembro' : 'miembros'
      }`}
      marcaInicio
      mostrarNavegacion
    >
      <SuperficieMarca as="section" aria-label="Tu hogar" className="mb-2">
        <div className="flex min-w-0 items-center gap-3">
          <PilaAvatares
            miembros={hogar.miembros.map((miembro, indice) => ({
              nombre: miembro.nombre,
              indice,
            }))}
            maximo={5}
            etiqueta={`Miembros: ${nombresMiembros.join(', ')}`}
          />
          <p className="m-0 min-w-0 text-sm leading-snug text-white/72">
            {hogar.miembroActual.nombre} · {rolActual}
          </p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <BotonEnlace to="/compra" variante="secundario" data-sin-scroll>
            Compra rápida
          </BotonEnlace>
          <BotonEnlace to="/ajustes" variante="secundario">
            Ajustes
          </BotonEnlace>
        </div>
      </SuperficieMarca>


      <section aria-label="Miembros" className="flex flex-col gap-3">
        <EncabezadoSeccion
          titulo="Miembros"
          valor={
            <span className="text-sm text-hogar-tinta-suave">
              {hogar.miembros.length} {hogar.miembros.length === 1 ? 'registrado' : 'registrados'}
            </span>
          }
        />
        <Lista etiqueta="Miembros del hogar">
          {hogar.miembros.map((m, indice) => {
            const esActual = m.id === hogar.miembroActual.id
            const nombreRol = m.rol === 'admin' ? 'Administrador' : 'Miembro'
            return (
              <FilaLista
                key={m.id}
                titulo={m.nombre}
                icono={<AvatarMiembro nombre={m.nombre} indice={indice} tamano={32} />}
                meta={
                  <>
                    {nombreRol}
                    {esActual ? (
                      <span className="block text-sm text-hogar-primario">Tu sesión</span>
                    ) : null}
                  </>
                }
                valor={
                  <Estado tono={m.activo ? 'activo' : 'neutro'}>
                    {m.activo ? 'Activo' : 'Inactivo'}
                  </Estado>
                }
              />
            )
          })}
        </Lista>
      </section>

      <CatalogosHogar
        hogar={hogar}
        categorias={categorias}
        mediosDePago={mediosDePago}
        comercios={comercios}
        puedeRegistrarCredito={puedeRegistrarCredito}
      />

      {comentariosRapidos ? (
        <TarjetaComentariosRapidos
          hogar={hogar}
          comentariosRapidos={comentariosRapidos}
        />
      ) : null}

      {hogar.miembroActual.rol === 'admin' ? (
        invitaciones ? (
          <TarjetaInvitacionHogar hogar={hogar} invitaciones={invitaciones} />
        ) : estadoInvitacion(hogar.miembroActual.rol) === 'pendiente' ? (
          <Aviso variante="indigo" icono={<Info />}>
            <p>La invitación a nuevos miembros todavía no está disponible.</p>
          </Aviso>
        ) : null
      ) : null}

      <section className="flex flex-col gap-3">
        <EncabezadoSeccion titulo="Los cuatro núcleos" />
        <Lista etiqueta="Núcleos del hogar">
          {enlacesNucleos.map((item) => (
            <FilaLista
              key={item.to}
              titulo={item.titulo}
              meta={item.nota}
              chevron
              to={item.to}
            />
          ))}
        </Lista>
      </section>

    </ShellApp>
  )
}

type Carga = 'cargando' | 'error' | Hogar | null

function HogarConSesion({ servicios, sesion }: { servicios: Servicios; sesion: Sesion }) {
  const [carga, setCarga] = useState<Carga>('cargando')
  const [revision, setRevision] = useState(0)
  const { ejecutar, ocupado, error } = useAccion()
  const { auth, hogares } = servicios
  const { usuarioId } = sesion

  useEffect(() => {
    let vigente = true
    void hogares.cargar({ usuarioId }).then(
      (hogar) => {
        if (vigente) setCarga(hogar)
      },
      () => {
        if (vigente) setCarga('error')
      },
    )
    return () => {
      vigente = false
    }
  }, [hogares, usuarioId, revision])

  function recargar() {
    setCarga('cargando')
    setRevision((actual) => actual + 1)
  }

  function salir() {
    void ejecutar(() => auth.salir(), 'No pudimos cerrar sesión. Intenta de nuevo.')
  }

  if (carga === 'cargando') {
    return (
      <PantallaArranque
        mensaje="Preparando tu hogar"
        {...(error ? { error } : {})}
        onSalir={salir}
        saliendo={ocupado}
      />
    )
  }

  if (carga === 'error') {
    return (
      <ShellApp
        titulo="No pudimos cargar el hogar"
        subtitulo="Revisa la conexión con Supabase"
        marcaInicio
        accionDerecha={<BotonSalir ocupado={ocupado} onSalir={salir} />}
        pie="Montos enteros en COP"
      >
        {error ? (
          <Aviso variante="peligro" icono={<Alerta />} role="alert">
            <p>{error}</p>
          </Aviso>
        ) : null}
        <Aviso variante="peligro" icono={<Alerta />} role="alert">
          <p>No pudimos cargar el hogar.</p>
          <p>Intenta de nuevo cuando el servidor responda.</p>
        </Aviso>
        <Boton anchoCompleto onClick={recargar} data-sin-scroll>
          Reintentar
        </Boton>
      </ShellApp>
    )
  }

  if (!carga) {
    const destinoPorDefecto = leerTokenInvitacionPendiente() ? '/unirme' : '/crear-hogar'
    return (
      <Routes>
        <Route
          path="/crear-hogar"
          element={
            <AltaHogar
              hogares={hogares}
              recargar={recargar}
              onSalir={salir}
              saliendo={ocupado}
              errorSalir={error}
            />
          }
        />
        <Route
          path="/unirme"
          element={
            <PantallaUnirmeHogar
              invitaciones={servicios.invitaciones}
              recargarHogar={recargar}
              onSalir={salir}
              saliendo={ocupado}
              errorSalir={error}
            />
          }
        />
        <Route path="*" element={<Navigate to={destinoPorDefecto} replace />} />
      </Routes>
    )
  }

  const rutasHogar = (
    <Routes>
      <Route path="/" element={<Navigate to="/compra" replace />} />
      {servicios.compras ? (
        <>
          <Route path="/compra" element={<PantallaCompraRapida />} />
          <Route path="/compra/cuotas" element={<PantallaCompraCuotas />} />
          <Route path="/compra/escanear" element={<PantallaEscanearFactura />} />
        </>
      ) : (
        <>
          <Route path="/compra" element={<PantallaCompraVacia hogar={carga} />} />
          <Route path="/compra/*" element={<Navigate to="/compra" replace />} />
        </>
      )}
      <Route
        path="/lista"
        element={servicios.lista ? <PantallaLista /> : <PantallaListaVacia />}
      />
      <Route
        path="/hogar"
        element={
          <ResumenHogar
            hogar={carga}
            invitaciones={servicios.invitaciones}
            comentariosRapidos={servicios.comentariosRapidos}
            categorias={servicios.categorias}
            mediosDePago={servicios.mediosDePago}
            comercios={servicios.comercios}
            puedeRegistrarCredito={servicios.obligaciones !== undefined}
          />
        }
      />
      <Route
        path="/unirme"
        element={
          <ShellApp
            titulo={carga.nombre}
            subtitulo="Ya perteneces a un hogar activo"
            volverA="/hogar"
            etiquetaVolver={`Volver a ${carga.nombre}`}
            mostrarNavegacion
          >
            <Aviso variante="indigo" icono={<Info />}>
              <p>
                Tu cuenta ya forma parte de{' '}
                <strong className="text-hogar-tinta">{carga.nombre}</strong>.
              </p>
            </Aviso>
            <BotonEnlace
              to="/hogar"
              variante="primario"
              anchoCompleto
              onClick={() => limpiarTokenInvitacionPendiente()}
            >
              Volver a {carga.nombre}
            </BotonEnlace>
          </ShellApp>
        }
      />
      {servicios.obligaciones ? (
        <>
          <Route path="/obligaciones" element={<PantallaObligaciones />} />
          <Route path="/obligaciones/pagar/:tipo/:id" element={<PantallaRegistrarPago />} />
          <Route path="/obligaciones/nuevo-pasivo" element={<PantallaNuevoPasivo />} />
          <Route path="/obligaciones/editar/:pasivoId" element={<PantallaEditarPasivo />} />
        </>
      ) : (
        <>
          <Route path="/obligaciones" element={<PantallaObligacionesVacia hogar={carga} />} />
          <Route path="/obligaciones/*" element={<Navigate to="/obligaciones" replace />} />
        </>
      )}
      {servicios.balance ? (
        <>
          <Route path="/balance" element={<PantallaBalance />} />
          <Route path="/balance/transferir" element={<PantallaTransferirFondo />} />
          <Route path="/balance/nuevo-ingreso" element={<PantallaRegistrarIngreso />} />
        </>
      ) : (
        <>
          <Route path="/balance" element={<PantallaBalanceVacia hogar={carga} />} />
          <Route path="/balance/*" element={<Navigate to="/balance" replace />} />
        </>
      )}
      {servicios.gastos ? (
        <Route path="/gastos" element={<PantallaGastos />} />
      ) : (
        <Route path="/gastos" element={<PantallaGastosVacia hogar={carga} />} />
      )}
      {servicios.mascotas ? (
        <>
          <Route path="/mascotas" element={<PantallaMascotas />} />
          <Route path="/mascotas/nuevo-insumo" element={<PantallaNuevoInsumo />} />
          <Route path="/mascotas/recomprar/:itemId" element={<PantallaRecomprarInsumo />} />
        </>
      ) : (
        <>
          <Route path="/mascotas" element={<PantallaMascotasVacia hogar={carga} />} />
          <Route path="/mascotas/*" element={<Navigate to="/mascotas" replace />} />
        </>
      )}
      <Route
        path="/ajustes"
        element={
          servicios.balance ? (
            <PantallaAjustesExportar
              onSalir={salir}
              saliendo={ocupado}
              errorSalir={error}
              contrasenas={servicios.contrasenas}
            />
          ) : (
            <PantallaAjustesFundacion
              hogar={carga}
              onSalir={salir}
              saliendo={ocupado}
              errorSalir={error}
              contrasenas={servicios.contrasenas}
            />
          )
        }
      />
      <Route path="/crear-hogar" element={<Navigate to="/compra" replace />} />
      <Route path="*" element={<Navigate to="/compra" replace />} />
    </Routes>
  )

  let contenido = rutasHogar
  if (servicios.balance) {
    contenido = (
      <ProveedorBalance hogar={carga} crearControlador={servicios.balance}>
        {contenido}
      </ProveedorBalance>
    )
  }
  if (servicios.obligaciones) {
    contenido = (
      <ProveedorObligaciones hogar={carga} crearControlador={servicios.obligaciones}>
        {contenido}
      </ProveedorObligaciones>
    )
  }
  if (servicios.mascotas) {
    contenido = (
      <ProveedorMascotas hogar={carga} crearControlador={servicios.mascotas}>
        {contenido}
      </ProveedorMascotas>
    )
  }
  if (servicios.compras) {
    contenido = (
      <ProveedorCompraRapida hogar={carga} crearControlador={servicios.compras}>
        {contenido}
      </ProveedorCompraRapida>
    )
  }
  if (servicios.gastos) {
    contenido = (
      <ProveedorGastos hogar={carga} crearControlador={servicios.gastos}>
        {contenido}
      </ProveedorGastos>
    )
  }
  if (servicios.lista) {
    contenido = (
      <ProveedorLista hogar={carga} crearControlador={servicios.lista}>
        {contenido}
      </ProveedorLista>
    )
  }

  return contenido
}

function RedireccionInvitacionSinSesion() {
  const [params] = useSearchParams()
  const token = params.get('token')
  if (token) {
    guardarTokenInvitacionPendiente(token)
  }
  return <Navigate to="/ingresar" replace />
}

export function RutasFundacion({ servicios }: { servicios: Servicios }) {
  const [sesion, setSesion] = useState<Sesion | null | undefined>(undefined)
  const { auth } = servicios
  useEffect(() => auth.observarSesion(setSesion), [auth])

  if (sesion === undefined) {
    return (
      <PantallaArranque
        mensaje="Restaurando sesión"
      />
    )
  }

  const contenidoFinal = sesion ? (
    <HogarConSesion key={sesion.usuarioId} servicios={servicios} sesion={sesion} />
  ) : (
    <Routes>
      <Route
        path="/ingresar"
        element={<Ingreso auth={auth} contrasenas={servicios.contrasenas} />}
      />
      <Route path="/unirme" element={<RedireccionInvitacionSinSesion />} />
      <Route path="*" element={<Navigate to="/ingresar" replace />} />
    </Routes>
  )

  return <ProveedorNotificaciones>{contenidoFinal}</ProveedorNotificaciones>
}
