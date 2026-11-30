import { useCallback, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CompraGuardadaLista } from '../compraRapida/ContextoCompraRapida'
import { Alerta, Check } from '../Iconos'
import { Aviso, Boton, HojaInferior } from '../sistema'
import { useListaOpcional } from './ContextoLista'
import type { CompraGuardadaState } from './PantallaLista'

type FaseAjuste = {
  ids: string[]
  estadoNav: CompraGuardadaState
  fallos?: string[] | undefined
}

/**
 * Cierre único de una compra con ítems de la lista (S2, S4, S5, S8). Las tres
 * pantallas que pueden guardar (compra rápida, factura escaneada y cuotas)
 * llaman `finalizar` con el resultado del guardado: se ofrece, cuando la
 * despensa devuelve insumos, una hoja con el ajuste al 100 %; al terminar se
 * vuelve a /lista con el lote guardado para que el carrito se confirme allí.
 */
export function useCompletarCompraDeLista(): {
  finalizar: (guardada: CompraGuardadaLista) => Promise<void>
  hoja: ReactNode
} {
  const navigate = useNavigate()
  const lista = useListaOpcional()
  const [fase, setFase] = useState<FaseAjuste | null>(null)
  const [ajustando, setAjustando] = useState(false)

  const irALaLista = useCallback(() => {
    if (!fase) return
    navigate('/lista', { state: { compraGuardada: fase.estadoNav } })
  }, [fase, navigate])

  const finalizar = useCallback(
    async (guardada: CompraGuardadaLista) => {
      const estadoNav: CompraGuardadaState = {
        loteId: guardada.loteId,
        itemListaIds: guardada.itemListaIds,
        descartados: guardada.descartados.length,
      }
      const ids =
        lista && guardada.itemListaIds.length > 0
          ? await lista.controlador
              .insumosParaAjusteTrasCompra(guardada.itemListaIds)
              .catch(() => [])
          : []
      if (ids.length === 0) {
        navigate('/lista', { state: { compraGuardada: estadoNav } })
        return
      }
      setFase({ ids, estadoNav })
    },
    [lista, navigate],
  )

  async function ponerInsumosAl100() {
    if (!fase || !lista) {
      irALaLista()
      return
    }
    setAjustando(true)
    try {
      const resultados = await lista.controlador.ajustarInsumos(fase.ids)
      const fallos = resultados
        .filter((resultado) => resultado.estado === 'rechazado')
        .map((resultado) => resultado.mensaje ?? 'No pudimos ajustar un insumo.')
      if (fallos.length > 0) {
        setFase((actual) => (actual ? { ...actual, fallos } : actual))
        return
      }
      irALaLista()
    } finally {
      setAjustando(false)
    }
  }

  const hoja = (
    <HojaInferior
      abierto={fase !== null}
      onCerrar={irALaLista}
      titulo="Ajustar despensa"
      etiquetaCerrar="Cerrar ajuste de despensa"
      pie={
        fase?.fallos && fase.fallos.length > 0 ? (
          <Boton anchoCompleto onClick={irALaLista}>
            Ir a la lista
          </Boton>
        ) : (
          <div className="flex flex-col gap-2">
            <Boton anchoCompleto cargando={ajustando} onClick={() => void ponerInsumosAl100()}>
              Poner al 100 %
            </Boton>
            <Boton variante="secundario" anchoCompleto onClick={irALaLista}>
              Ahora no
            </Boton>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <Aviso variante="primario" icono={<Check />} role="status">
          <p>La compra quedó guardada y vinculada a la lista.</p>
        </Aviso>
        {fase ? (
          <p className="m-0 text-sm leading-relaxed text-hogar-tinta-suave">
            ¿Poner al 100 % el nivel de {fase.ids.length === 1 ? 'este insumo' : 'estos insumos'} de
            mascotas? Cada ajuste se registra por separado.
          </p>
        ) : null}
        {fase?.fallos?.map((mensaje, indice) => (
          <Aviso key={`${mensaje}-${indice}`} variante="peligro" icono={<Alerta />} role="alert">
            <p>{mensaje}</p>
          </Aviso>
        ))}
      </div>
    </HojaInferior>
  )

  return { finalizar, hoja }
}
