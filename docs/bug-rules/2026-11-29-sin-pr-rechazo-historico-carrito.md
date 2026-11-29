# Un rechazo viejo impedía limpiar el carrito de una compra exitosa

- Síntoma: si existía un rechazo antiguo `item_lista_inexistente` de otra compra, el carrito de una compra nueva y aplicada nunca se limpiaba.
- Causa: `PantallaLista` decidía la limpieza con el estado global de rechazos en lugar del lote recién guardado.
- Prevención (regla / tipo / test): `CompraGuardadaState` lleva el `loteId` guardado y la limpieza mira solo ese lote. Test en `src/ui/lista/Lista.test.tsx` ("S5/S8: un rechazo histórico…").
- PR: pendiente (`feat/lista-mercado`).
