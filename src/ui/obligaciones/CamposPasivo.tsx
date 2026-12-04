import type { Ambito, BorradorPasivo } from '../../app/obligaciones'
import type { CentavosUsd } from '../../domain/dolares'
import { ATAJOS_ENTIDADES_FINANCIERAS, identidadMedio } from '../marcas'
import { Banco, Tarjeta as IconoTarjeta, Usuario } from '../Iconos'
import {
  AyudaInfo,
  Campo,
  CampoMontoCop,
  CampoMontoUsd,
  ChipSeleccion,
  ControlSegmentado,
  Entrada,
  FilaInterruptor,
  Panel,
  Selector,
} from '../sistema'

type TipoPasivo = BorradorPasivo['tipo']
export type ModalidadTasa = 'ninguna' | 'EA' | 'MV'
export type SistemaPlan = 'sin_calendario' | 'capital_fijo'

/** Read-only type and scope line used by the edit screen (D6). */
export function LineaTipoAmbito({ tipo, ambito }: { tipo: TipoPasivo; ambito: Ambito }) {
  const etiqueta =
    tipo === 'tarjeta' ? 'Tarjeta de crédito' : tipo === 'credito' ? 'Crédito libre' : 'Deuda externa'
  return (
    <p className="m-0 text-sm leading-snug text-hogar-tinta-suave">
      {etiqueta} · {ambito === 'hogar' ? 'Hogar' : 'Personal'}
    </p>
  )
}

export function CamposTipoAmbito({
  tipo,
  onTipo,
  ambito,
  onAmbito,
}: {
  tipo: TipoPasivo
  onTipo: (siguiente: TipoPasivo) => void
  ambito: Ambito
  onAmbito: (siguiente: Ambito) => void
}) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-hogar-tinta">Tipo de deuda</span>
          <AyudaInfo
            etiqueta="Información sobre tipo de deuda"
            texto="Deuda externa puede quedar a nombre del Hogar o de un miembro. Tarjeta y Crédito libre van a nombre de un miembro."
          />
        </div>
        <ControlSegmentado<TipoPasivo>
          etiqueta="Tipo de deuda"
          valor={tipo}
          onCambiar={onTipo}
          opciones={[
            { valor: 'tarjeta', etiqueta: 'Tarjeta', icono: <IconoTarjeta /> },
            { valor: 'credito', etiqueta: 'Crédito', icono: <Banco /> },
            { valor: 'deuda', etiqueta: 'Deuda', icono: <Usuario /> },
          ]}
        />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-hogar-tinta">Ámbito</span>
          <AyudaInfo
            etiqueta="Información sobre ámbito"
            texto="Hogar lo ven y lo pagan todos los miembros. Personal solo lo ves tú."
          />
        </div>
        <ControlSegmentado<Ambito>
          etiqueta="Ámbito"
          valor={ambito}
          onCambiar={onAmbito}
          opciones={[
            { valor: 'hogar', etiqueta: 'Hogar' },
            { valor: 'personal', etiqueta: 'Personal' },
          ]}
        />
      </div>
    </>
  )
}

export function CampoNombrePasivo({
  tipo,
  nombre,
  onNombre,
  error,
}: {
  tipo: TipoPasivo
  nombre: string
  onNombre: (siguiente: string) => void
  error?: string | undefined
}) {
  const placeholder =
    tipo === 'tarjeta'
      ? 'Ej. Visa ••4521'
      : tipo === 'credito'
        ? 'Ej. Crédito libre inversión'
        : 'Ej. Préstamo remodelación'
  return (
    <Campo id="nombre-tarjeta" etiqueta="Nombre o alias" error={error}>
      <Entrada
        type="text"
        value={nombre}
        placeholder={placeholder}
        onChange={(e) => onNombre(e.target.value)}
      />
    </Campo>
  )
}

export function CampoTitular({
  titularMiembroId,
  onTitular,
  opciones,
}: {
  titularMiembroId: string | null
  onTitular: (siguiente: string | null) => void
  opciones: { valor: string; etiqueta: string }[]
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-semibold text-hogar-tinta">Titular</span>
        <AyudaInfo
          etiqueta="Información sobre titular"
          texto="Titular Hogar aplica para Deuda externa compartida. Cualquier miembro puede abonar a obligaciones del hogar."
        />
      </div>
      <ControlSegmentado<string>
        etiqueta="Titular"
        valor={titularMiembroId ?? 'hogar'}
        opciones={opciones}
        onCambiar={(valor) => onTitular(valor === 'hogar' ? null : valor)}
      />
    </div>
  )
}

export function CamposTarjeta({
  diaCorte,
  onDiaCorte,
  diaPago,
  onDiaPago,
  ultimos4,
  onUltimos4,
  cupo,
  onCupo,
  pagoLibre,
  onPagoLibre,
  dolares,
  onDolares,
  deudaDolares,
  onDeudaDolares,
  errorDolares,
  errorUltimos4,
}: {
  diaCorte: string
  onDiaCorte: (siguiente: string) => void
  diaPago: string
  onDiaPago: (siguiente: string) => void
  ultimos4: string
  onUltimos4: (siguiente: string) => void
  cupo: number
  onCupo: (siguiente: number) => void
  pagoLibre: boolean
  onPagoLibre: (siguiente: boolean) => void
  dolares: boolean
  onDolares: (siguiente: boolean) => void
  /** Edición: saldo actual en dólares y su campo, solo con el switch encendido. */
  deudaDolares?: CentavosUsd | null | undefined
  onDeudaDolares?: ((siguiente: CentavosUsd | null) => void) | undefined
  errorDolares?: string | undefined
  errorUltimos4?: string | undefined
}) {
  return (
    <>
      <div className="grid grid-cols-2 items-start gap-2.5">
        <Campo id="dia-corte" etiqueta="Día de corte">
          <Entrada type="number" min={1} max={31} value={diaCorte} onChange={(e) => onDiaCorte(e.target.value)} />
        </Campo>
        <Campo id="dia-pago" etiqueta="Día límite de pago">
          <Entrada type="number" min={1} max={31} value={diaPago} onChange={(e) => onDiaPago(e.target.value)} />
        </Campo>
      </div>
      <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
        <Campo id="ultimos-4" etiqueta="Últimos 4 (opcional)" error={errorUltimos4}>
          <Entrada
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder="Ej. 4521"
            value={ultimos4}
            onChange={(e) => onUltimos4(e.target.value.replace(/\D+/g, '').slice(0, 4))}
          />
        </Campo>
        <Campo id="cupo-cop" etiqueta="Cupo (opcional)">
          <CampoMontoCop className="font-semibold" placeholder="Ej. $6.000.000" valor={cupo} onCambiar={onCupo} />
        </Campo>
      </div>
      <FilaInterruptor
        id="pago-libre-cada-mes"
        etiqueta="Pago libre cada mes"
        ayuda="Anotas cuánto pagas cada mes. Las compras suman a la deuda sin crear cuotas."
        checked={pagoLibre}
        onChange={onPagoLibre}
        tamano="sm"
      />
      {pagoLibre || dolares ? (
        <>
          <FilaInterruptor
            id="tarjeta-dolares"
            etiqueta="También tiene deuda en dólares"
            ayuda="Se lleva aparte de los pesos."
            checked={dolares}
            onChange={onDolares}
            tamano="sm"
          />
          {dolares && onDeudaDolares ? (
            <Campo
              id="deuda-dolares"
              etiqueta="Deuda en dólares"
              ayuda="Cuánto debes hoy en dólares. No cuenta como compra ni como gasto."
            >
              <CampoMontoUsd
                valor={deudaDolares ?? null}
                onCambiar={onDeudaDolares}
              />
            </Campo>
          ) : null}
          {errorDolares ? (
            <p role="alert" className="m-0 text-xs leading-snug text-hogar-peligro">
              {errorDolares}
            </p>
          ) : null}
        </>
      ) : null}
    </>
  )
}

export function CamposCredito({
  entidad,
  onEntidad,
  referencia,
  onReferencia,
  error,
}: {
  entidad: string
  onEntidad: (siguiente: string) => void
  referencia: string
  onReferencia: (siguiente: string) => void
  error?: string | undefined
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-hogar-tinta">Entidades frecuentes</span>
        <div className="hogar-carrusel" role="group" aria-label="Entidades financieras frecuentes">
          {ATAJOS_ENTIDADES_FINANCIERAS.map((banco) => {
            const activo = entidad.trim().toLowerCase() === banco.toLowerCase()
            const { Logo } = identidadMedio(banco, 'cuenta')
            return (
              <ChipSeleccion
                key={banco}
                seleccionado={activo}
                className="shrink-0 snap-start"
                icono={<Logo className="size-4" />}
                onClick={() => onEntidad(activo ? '' : banco)}
              >
                {banco}
              </ChipSeleccion>
            )
          })}
        </div>
        <Campo id="entidad-credito" etiqueta="Entidad financiera" error={error}>
          <Entrada
            type="text"
            placeholder="Ej. Bancolombia, Davivienda"
            value={entidad}
            onChange={(e) => onEntidad(e.target.value)}
          />
        </Campo>
      </div>
      <Campo id="referencia-credito" etiqueta="Referencia (opcional)">
        <Entrada
          type="text"
          placeholder="Ej. Obligación 004192"
          value={referencia}
          onChange={(e) => onReferencia(e.target.value)}
        />
      </Campo>
    </div>
  )
}

export function CampoDeuda({
  acreedor,
  onAcreedor,
  error,
}: {
  acreedor: string
  onAcreedor: (siguiente: string) => void
  error?: string | undefined
}) {
  return (
    <Campo id="acreedor-deuda" etiqueta="¿A quién se le debe?" error={error}>
      <Entrada
        type="text"
        placeholder="Ej. Familiar, amigo o empresa"
        value={acreedor}
        onChange={(e) => onAcreedor(e.target.value)}
      />
    </Campo>
  )
}

export function CamposTasa({
  modalidad,
  onModalidad,
  valorTexto,
  onValor,
  equivalencia,
  tasaEsSoloDato,
  error,
}: {
  modalidad: ModalidadTasa
  onModalidad: (siguiente: ModalidadTasa) => void
  valorTexto: string
  onValor: (siguiente: string) => void
  equivalencia: string | null
  tasaEsSoloDato: boolean
  error?: string | undefined
}) {
  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <h2 className="m-0 text-base font-semibold text-hogar-tinta">Tasa de interés (opcional)</h2>
        <AyudaInfo
          etiqueta="Información sobre tasa de interés"
          texto="En Sin tasa puedes ingresar intereses manualmente si aparecen en tu extracto."
        />
      </div>
      <ControlSegmentado<ModalidadTasa>
        etiqueta="Modalidad de tasa"
        valor={modalidad}
        onCambiar={onModalidad}
        opciones={[
          { valor: 'ninguna', etiqueta: 'Sin tasa' },
          { valor: 'EA', etiqueta: '% E.A.' },
          { valor: 'MV', etiqueta: '% M.V.' },
        ]}
      />
      {modalidad !== 'ninguna' ? (
        <Campo
          id="valor-tasa"
          etiqueta={`Valor (${modalidad === 'EA' ? '% E.A.' : '% M.V.'})`}
          error={error}
        >
          <Entrada
            type="text"
            inputMode="decimal"
            placeholder={modalidad === 'EA' ? 'Ej. 28,32' : 'Ej. 2,10'}
            value={valorTexto}
            onChange={(e) => onValor(e.target.value)}
          />
        </Campo>
      ) : null}
      {tasaEsSoloDato ? (
        <p className="m-0 text-xs leading-snug text-hogar-tinta-suave">
          Solo queda como dato. La app no calcula intereses con ella.
        </p>
      ) : null}
      {equivalencia ? (
        <p className="m-0 text-xs leading-snug text-hogar-tinta-suave">
          Equivale a <strong className="hogar-cop text-hogar-tinta">{equivalencia}</strong>
        </p>
      ) : null}
    </Panel>
  )
}

export function CamposSaldoNuevo({
  esTarjetaLibre,
  capital,
  onCapital,
  dolares = false,
  deudaDolares = null,
  onDeudaDolares,
  permiteDesembolso,
  origen,
  onOrigen,
  fecha,
  onFecha,
  sistema,
  onSistema,
  nCuotas,
  onNCuotas,
  fechaPrimeraCuota,
  onFechaPrimeraCuota,
}: {
  esTarjetaLibre: boolean
  capital: number
  onCapital: (siguiente: number) => void
  dolares?: boolean | undefined
  deudaDolares?: CentavosUsd | null | undefined
  onDeudaDolares?: ((siguiente: CentavosUsd | null) => void) | undefined
  permiteDesembolso: boolean
  origen: 'saldo_inicial' | 'desembolso'
  onOrigen: (siguiente: 'saldo_inicial' | 'desembolso') => void
  fecha: string
  onFecha: (siguiente: string) => void
  sistema: SistemaPlan
  onSistema: (siguiente: SistemaPlan) => void
  nCuotas: string
  onNCuotas: (siguiente: string) => void
  fechaPrimeraCuota: string
  onFechaPrimeraCuota: (siguiente: string) => void
}) {
  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <h2 className="m-0 text-base font-semibold text-hogar-tinta">
          {esTarjetaLibre ? 'Deuda a la fecha' : 'Saldo o monto actual'}
        </h2>
        {esTarjetaLibre ? null : (
          <AyudaInfo
            etiqueta="Información sobre saldo inicial"
            texto="Si ya venías pagando esta deuda elige Deuda previa; si recibiste plata nueva elige Préstamo en efectivo."
          />
        )}
      </div>
      {esTarjetaLibre && dolares ? (
        <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
          <Campo id="saldo-inicial-cop" etiqueta="En pesos">
            <CampoMontoCop className="text-xl font-semibold" placeholder="$0" valor={capital} onCambiar={onCapital} />
          </Campo>
          <Campo id="deuda-dolares" etiqueta="En dólares">
            <CampoMontoUsd
              className="text-xl font-semibold"
              valor={deudaDolares ?? null}
              onCambiar={(siguiente) => onDeudaDolares?.(siguiente)}
            />
          </Campo>
        </div>
      ) : (
        <Campo id="saldo-inicial-cop" etiqueta="Monto en COP (opcional)">
          <CampoMontoCop className="text-xl font-semibold" placeholder="$0" valor={capital} onCambiar={onCapital} />
        </Campo>
      )}
      {esTarjetaLibre ? (
        <Campo id="fecha-saldo-inicial" etiqueta="Fecha">
          <Entrada type="date" value={fecha} onChange={(e) => onFecha(e.target.value)} />
        </Campo>
      ) : (
        <>
          <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
            <Campo id="origen-plan" etiqueta="Origen">
              <Selector
                id="origen-plan"
                value={permiteDesembolso ? origen : 'saldo_inicial'}
                onChange={(e) =>
                  onOrigen(e.target.value === 'desembolso' ? 'desembolso' : 'saldo_inicial')
                }
                opciones={[
                  { valor: 'saldo_inicial', etiqueta: 'Deuda previa' },
                  {
                    valor: 'desembolso',
                    etiqueta: 'Préstamo en efectivo',
                    deshabilitada: !permiteDesembolso,
                  },
                ]}
              />
            </Campo>
            <Campo id="fecha-saldo-inicial" etiqueta="Fecha">
              <Entrada type="date" value={fecha} onChange={(e) => onFecha(e.target.value)} />
            </Campo>
          </div>
          <Campo id="sistema-amortizacion" etiqueta="Forma de pago">
            <Selector
              id="sistema-amortizacion"
              value={sistema}
              onChange={(e) =>
                onSistema(e.target.value === 'capital_fijo' ? 'capital_fijo' : 'sin_calendario')
              }
              opciones={[
                { valor: 'sin_calendario', etiqueta: 'Abonos libres' },
                { valor: 'capital_fijo', etiqueta: 'Cuotas mensuales fijas' },
              ]}
            />
          </Campo>
          {sistema === 'capital_fijo' ? (
            <div className="grid grid-cols-1 items-start gap-2.5 min-[380px]:grid-cols-2">
              <Campo id="n-cuotas-inicial" etiqueta="N.º cuotas">
                <Entrada type="number" min={1} max={360} placeholder="Ej. 24" value={nCuotas} onChange={(e) => onNCuotas(e.target.value)} />
              </Campo>
              <Campo id="fecha-primera-cuota" etiqueta="Primera cuota">
                <Entrada type="date" value={fechaPrimeraCuota} onChange={(e) => onFechaPrimeraCuota(e.target.value)} />
              </Campo>
            </div>
          ) : null}
        </>
      )}
    </Panel>
  )
}
