# Guardar desde el QR o a cuotas saltaba el cierre de la compra de lista

- Síntoma: con ítems de la lista, guardar directo desde **Escanear factura** o desde **Cuotas** no ofrecía poner los insumos de mascotas al 100 % ni volvía a la lista para completar el carrito; la pantalla del QR además ofrecía **Personal**.
- Causa: el cierre posterior a la compra vivía solo en `PantallaCompraRapida`.
- Prevención (regla / tipo / test): un único cierre compartido, `useCompletarCompraDeLista` (`src/ui/lista/CompletarCompraDeLista.tsx`), usado por las tres pantallas de guardado; el selector de ámbito se oculta con lista activa. Tests en `src/ui/lista/Lista.test.tsx` ("guardar la factura directamente…" y el camino a cuotas).
- PR: pendiente (`feat/lista-mercado`).
