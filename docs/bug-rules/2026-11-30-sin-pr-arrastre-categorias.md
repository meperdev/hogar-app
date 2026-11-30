# Reordering did not follow the finger in categories

**Symptom:** In **Categorías** the drag handle moved nothing: the row only jumped to its new place when the finger was released, while **Medios de pago** and **Comercios** moved the row and slid its neighbours live.

**Cause:** The category list re-implemented the drag on its own with pointer down/up only, so it had no `pointermove`, no captured offset and no neighbour displacement. Two more copies of the same logic lived in the payment and merchant lists.

**Prevention:** One `useArrastreReordenable` hook owns capture, offset clamping, neighbour displacement and the persisted order for the three catalogs. `hogar.test.tsx` drags a category with pointer events and checks the live transforms and the saved order.

**PR:** Not opened.
