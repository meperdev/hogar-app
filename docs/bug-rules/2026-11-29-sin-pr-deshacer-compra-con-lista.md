# Deshacer una compra con ítems de la lista no impedía enviarla

- Síntoma: mientras el enviador esperaba el drenaje de la lista antes de una compra vinculada, **Deshacer** respondía que la compra se había descartado, pero al terminar la espera la compra se enviaba igual.
- Causa: el enviador preparaba el lote con la entrada leída antes de la espera y no volvía a mirar el outbox antes de llamar a `sync_push`.
- Prevención (regla / tipo / test): `enviarUnaVez` relee la entrada del outbox después de preparar el lote y la omite si ya no está pendiente; el reintento sin vínculos hace la misma relectura. Test en `src/data/compraRapida.test.ts` ("deshacer durante…": cero llamadas a `syncPush`).
- PR: pendiente (`feat/lista-mercado`).
