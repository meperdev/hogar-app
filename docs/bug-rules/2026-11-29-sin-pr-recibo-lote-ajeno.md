# Un recibo de otra RPC podía confirmar una compra que no se registró

- Síntoma: si un mismo miembro enviaba un lote de lista y un lote de compra con el mismo `lote_id`, la segunda RPC devolvía el recibo `aplicado` de la primera sin aplicar nada. `sync_push` podía confirmar una compra que nunca se guardó.
- Causa: `lote_aplicado` se comparte entre RPCs con la clave `(hogar_id, autor_miembro_id, lote_id)` y el recibo no dice qué RPC lo escribió; cada RPC devolvía cualquier recibo encontrado.
- Prevención (regla / tipo / test): `sync_push` solo acepta como reintento un recibo con una fila `compra`, y `sync_push_lista` uno con solo filas `item_lista`; cualquier otro responde `duplicado / lote_id usado por otra operación`. pgTAP en `supabase/tests/database/19_lista_mercado.sql` (65–67). Las demás `sync_push_*` comparten la misma tabla y quedan como seguimiento.
- PR: pendiente (`feat/lista-mercado`).
