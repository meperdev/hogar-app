import { useState } from 'react'
import { identidadComercio, identidadMedio, type TipoMedioVisual } from '../marcas'
import { buscarMarcas, marcaDe, SIN_LOGO, type ClaseMarca } from '../marcasCatalogo'
import { AvatarMarca, Boton, Campo, Entrada, HojaInferior } from '../sistema'
import { clasesSeleccion } from '../sistema/Chip'
import { Check } from '../Iconos'

function Vista({
  clase,
  nombre,
  tipo,
  marca,
}: {
  clase: ClaseMarca
  nombre: string
  tipo: TipoMedioVisual
  marca: string | null
}) {
  const identidad =
    clase === 'comercio' ? identidadComercio(nombre, marca) : identidadMedio(nombre, tipo, marca)
  const { Logo } = identidad
  return (
    <AvatarMarca
      nombre={nombre}
      color={identidad.fondo}
      logo={Logo ? <Logo className="size-5" /> : undefined}
      tamano={32}
      forma="circulo"
    />
  )
}

/**
 * Logo picker: shows the current logo and opens a search over the brand
 * library. `null` lets the name decide; `SIN_LOGO` shows no brand.
 */
export function SelectorMarca({
  clase,
  nombre,
  tipo = 'cuenta',
  valor,
  onCambio,
  disabled = false,
}: {
  clase: ClaseMarca
  nombre: string
  tipo?: TipoMedioVisual | undefined
  valor: string | null
  onCambio: (marca: string | null) => void
  disabled?: boolean | undefined
}) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const marca = marcaDe(clase, nombre, valor)
  const nombreMarca = marca?.nombre ?? 'Sin logo'
  const etiqueta = valor === null ? `${nombreMarca} (automático)` : nombreMarca
  const encontradas = abierto ? buscarMarcas(clase, texto) : []

  function cerrar() {
    setAbierto(false)
    setTexto('')
  }

  const opciones: { clave: string | null; nombre: string }[] = [
    { clave: null, nombre: 'Automático, según el nombre' },
    { clave: SIN_LOGO, nombre: 'Sin logo' },
    ...encontradas.map(({ clave, nombre: nombreOpcion }) => ({ clave, nombre: nombreOpcion })),
  ]

  return (
    <>
      <div className="flex min-h-11 items-center gap-2.5">
        <Vista clase={clase} nombre={nombre} tipo={tipo} marca={valor} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-hogar-tinta">Logo</span>
          <span className="block text-sm text-hogar-tinta-suave break-words">{etiqueta}</span>
        </span>
        <Boton
          variante="secundario"
          tamano="sm"
          aria-label={`Cambiar logo: ${etiqueta}`}
          disabled={disabled}
          onClick={() => setAbierto(true)}
        >
          Cambiar
        </Boton>
      </div>

      <HojaInferior abierto={abierto} onCerrar={cerrar} titulo="Elegir logo">
        <div className="flex flex-col gap-3">
          <Campo id={`buscar-marca-${clase}`} etiqueta="Buscar marca">
            <Entrada
              type="search"
              autoComplete="off"
              maxLength={80}
              placeholder={clase === 'comercio' ? 'Ej. Éxito' : 'Ej. Nequi'}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
          </Campo>
          <div className="flex flex-col gap-1.5" role="group" aria-label="Logos disponibles">
            {opciones.map((opcion) => {
              const activo = valor === opcion.clave
              return (
                <button
                  key={opcion.clave ?? 'automatico'}
                  type="button"
                  data-marca={opcion.clave ?? 'automatico'}
                  aria-pressed={activo}
                  onClick={() => {
                    onCambio(opcion.clave)
                    cerrar()
                  }}
                  className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border bg-hogar-superficie px-3 py-2 text-left text-base text-hogar-tinta ${
                    activo ? clasesSeleccion.activo : clasesSeleccion.base
                  }`}
                >
                  <Vista
                    clase={clase}
                    nombre={nombre || opcion.nombre}
                    tipo={tipo}
                    marca={opcion.clave}
                  />
                  <span className="min-w-0 flex-1 break-words">{opcion.nombre}</span>
                  {activo ? <Check /> : null}
                </button>
              )
            })}
          </div>
          {encontradas.length === 0 ? (
            <p role="status" className="m-0 text-sm text-hogar-tinta-suave">
              No encontramos esa marca.
            </p>
          ) : null}
        </div>
      </HojaInferior>
    </>
  )
}
