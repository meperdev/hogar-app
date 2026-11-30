-- Valida `lote_aplicado_rpc_check`, creada `not valid` en
-- 20261129120000_recibos_por_rpc.sql. Va en su propio archivo para correr en su
-- propia transacción: `validate constraint` toma SHARE UPDATE EXCLUSIVE, que no
-- bloquea las escrituras de sincronización mientras recorre la tabla.
alter table public.lote_aplicado validate constraint lote_aplicado_rpc_check;
