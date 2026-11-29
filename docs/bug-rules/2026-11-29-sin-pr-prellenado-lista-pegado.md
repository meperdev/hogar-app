# El prellenado de la lista quedaba pegado en la compra rápida

- Síntoma: al abrir la compra desde la lista y volver sin guardar, la siguiente compra manual heredaba los vínculos de la lista y el ámbito fijo en Hogar, sin forma de quitarlos.
- Causa: `ProveedorCompraRapida` envuelve toda la app y `lineasLista` solo se limpiaba al guardar.
- Prevención (regla / tipo / test): acción **Quitar de esta compra** (`quitarLista`) en la sección de ítems de la lista; test en `src/ui/lista/Lista.test.tsx` ("permite quitar los ítems de la lista y la compra sale sin vínculos").
- PR: pendiente (`feat/lista-mercado`).
