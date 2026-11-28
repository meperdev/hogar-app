# Secciones con aria-labelledby que apuntaba a ids inexistentes
- Síntoma: los lectores de pantalla no anunciaban el nombre de varias secciones de Compra rápida, Compra a cuotas y el escáner QR (lectura, precargado, solo URL, duplicada, categoría de factura).
- Causa: al migrar los títulos a `EncabezadoSeccion` no se le pasó `id`, y las secciones siguieron referenciando el id anterior. Varios de esos estados no los renderiza ningún test.
- Prevención (regla / tipo / test): `src/ui/sistema/reglasDiseno.test.ts` exige que todo `aria-labelledby` literal tenga un `id` literal declarado en `src/ui`; `src/app/serviciosDemo.test.tsx` y `CompraRapida.test.tsx` resuelven las referencias en las rutas renderizadas.
- PR: pendiente (rama `feat/ui-premium-sistema-diseno`).
