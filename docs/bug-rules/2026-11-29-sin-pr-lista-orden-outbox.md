# Una compra offline con ítems nuevos de la lista se rechazaba entera

- Síntoma: sin señal, el usuario agrega "leche" a la lista y registra la compra que la incluye. Al volver la red, si el outbox de compras salía antes que el de la lista, el servidor rechazaba la compra completa con `ítem de lista inexistente` y un gasto real quedaba como rechazado.
- Causa: los dos outbox (`outbox` de compras y `outboxLista`) se drenaban de forma independiente, sin orden entre un alta de `item_lista` y la compra que la vincula.
- Prevención (regla / tipo / test): antes de enviar un lote con `compra_item_lista`, el enviador de compras drena las altas pendientes de la lista; si siguen pendientes, la compra espera; si un alta fue rechazada, se quita ese vínculo y la compra se envía igual con un aviso. Tests en `src/data/compraRapida.test.ts` (orden lista→compra, sin red conserva el orden, alta rechazada quita el vínculo, sin vínculos no llama a la lista).
- PR: pendiente (`feat/lista-mercado`).
