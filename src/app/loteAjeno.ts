/**
 * `lote_aplicado` guarda un recibo por `(hogar, autor, lote_id)` para todas las
 * RPC de sincronización. Si un `lote_id` ya lo usó otra RPC, el servidor
 * responde `duplicado` con este detalle y no aplica nada: no es un registro
 * repetido, así que el mensaje no debe decir que ya existe.
 */
export const DETALLE_LOTE_AJENO = 'lote_id usado por otra operación'

export const MENSAJE_LOTE_AJENO = 'Ese envío ya se usó en otra operación. Intenta de nuevo.'

export function esRechazoLoteAjeno(r: { motivo: string; detalle?: string | null | undefined }): boolean {
  return r.motivo === 'duplicado' && (r.detalle ?? '').includes(DETALLE_LOTE_AJENO)
}
