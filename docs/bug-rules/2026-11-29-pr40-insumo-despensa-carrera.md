# Un insumo de despensa podía desaparecer entre la validación y el lock del alta de lista

- Síntoma: un alta de `item_lista` que referenciaba un insumo de despensa podía aplicarse aunque otro dispositivo lo hubiera eliminado o desactivado en paralelo, dejando un ítem de lista vinculado a un insumo muerto.
- Causa: `sync_push_lista` validaba que el insumo existiera vivo, activo y del hogar antes de tomar el pre-lock del carril del hogar (`public.hogar_seq`). El tombstone o la desactivación de un insumo numera en ese mismo carril, así que la validación podía leer un estado que otra transacción estaba cambiando.
- Prevención (regla / tipo / test): en la rama de alta, el pre-lock del carril del hogar va antes de validar el insumo, y el rechazo conserva el mismo motivo y detalle (`invalido / insumo de despensa inexistente`). pgTAP en `supabase/tests/database/20_recibos_por_rpc.sql` cubre el rechazo de un insumo eliminado y de uno inactivo, y la aceptación de uno vigente; la carrera en sí no se puede mostrar en pgTAP de una sola sesión.
- PR: pendiente (`feat/lista-mercado`).
