import { describe, expect, it } from 'vitest'
import { esRechazoLoteAjeno, MENSAJE_LOTE_AJENO } from './loteAjeno'

describe('esRechazoLoteAjeno', () => {
  it('reconoce el rechazo por un lote_id usado en otra operación', () => {
    expect(
      esRechazoLoteAjeno({ motivo: 'duplicado', detalle: 'lote_id usado por otra operación' }),
    ).toBe(true)
  })

  it('no confunde otros duplicados ni otros motivos', () => {
    expect(esRechazoLoteAjeno({ motivo: 'duplicado', detalle: 'compra_cufe_key' })).toBe(false)
    expect(esRechazoLoteAjeno({ motivo: 'duplicado' })).toBe(false)
    expect(
      esRechazoLoteAjeno({ motivo: 'invalido', detalle: 'lote_id usado por otra operación' }),
    ).toBe(false)
  })

  it('explica que el envío se puede reintentar', () => {
    expect(MENSAJE_LOTE_AJENO).toBe('Ese envío ya se usó en otra operación. Intenta de nuevo.')
  })
})
