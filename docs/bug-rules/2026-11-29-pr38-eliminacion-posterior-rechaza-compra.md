# Una eliminación posterior hacía rechazar una compra anterior de la lista

- Síntoma: offline, el usuario compraba "leche" desde la lista y después la eliminaba. Al volver la red, la eliminación salía primero y el servidor rechazaba la compra entera con `ítem de lista inexistente`.
- Causa: antes de una compra vinculada se drenaba todo el outbox de la lista, incluidos cambios posteriores a la compra; y un rechazo por ítem inexistente perdía la compra en lugar de quitar el vínculo (S8).
- Prevención (regla / tipo / test): solo se drenan los lotes de la lista creados antes de la compra; si el servidor igual rechaza por ítem inexistente, se consultan los ítems vigentes, se quitan los vínculos muertos y se reenvía una vez con aviso. Tests en `src/data/compraRapida.test.ts` ("S8: una eliminación…", reenvío aplicado y reenvío rechazado).
- PR: pendiente (`feat/lista-mercado`).
