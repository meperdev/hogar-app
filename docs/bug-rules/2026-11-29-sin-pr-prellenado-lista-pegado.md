# El prellenado de la lista quedaba pegado en la compra rápida

- Síntoma: al abrir la compra desde la lista y volver sin guardar, la siguiente compra manual heredaba los vínculos de la lista y el ámbito fijo en Hogar. Primero no había forma de quitarlos; después de agregar el botón, la verificación final mostró que volver por el enlace común de **Compra rápida** seguía heredándolos.
- Causa: `ProveedorCompraRapida` envuelve toda la app y `lineasLista` solo se limpiaba al guardar.
- Prevención (regla / tipo / test): acción **Quitar de esta compra** (`quitarLista`) y limpieza automática del borrador de lista al salir del flujo `/compra*` (se conserva en `/compra/escanear` y `/compra/cuotas`). Tests en `src/ui/lista/Lista.test.tsx`: "permite quitar los ítems de la lista y la compra sale sin vínculos" y "S2: salir de una compra…".
- PR: pendiente (`feat/lista-mercado`).
