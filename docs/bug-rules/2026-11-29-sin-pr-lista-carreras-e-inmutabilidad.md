# Vínculos de lista mutables y carreras con tombstones concurrentes

- Síntoma: la verificación independiente previa al PR reprodujo cuatro bordes: (1) como dueño de la tabla, un `CompraItemLista` se podía marcar eliminado o borrar; (2) una compra con vínculos podía pasar a personal por un update directo; (3) eliminar dos ítems mientras otra sesión eliminaba uno devolvía `aplicado` parcial; (4) una compra se vinculaba a un ítem eliminado en paralelo.
- Causa: la regla de solo inserción dependía solo de los grants; L3 solo se validaba al insertar el vínculo; y las validaciones de vida y `base_seq` corrían antes de tomar el lock del carril del hogar.
- Prevención (regla / tipo / test): trigger `before update or delete` en `compra_item_lista` (23514); trigger en `compra` que impide dejar de ser del hogar con vínculos vivos; `sync_push_lista` y `sync_push` toman `hogar_seq` antes de validar y rechazan el lote completo. pgTAP en `supabase/tests/database/19_lista_mercado.sql` (58–64); las carreras se verificaron con scripts de dos sesiones, que no corren en CI.
- PR: pendiente (`feat/lista-mercado`).
