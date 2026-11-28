# Los modales dejaban un fondo oscuro al cerrar
- Síntoma: al cerrar una hoja inferior o un diálogo, el panel se desvanecía pero el fondo oscuro seguía opaco y desaparecía de golpe; con un selector o una confirmación abiertos sobre una hoja, Escape cerraba las dos capas y el fondo de la hoja de abajo quedaba visible un instante.
- Causa: el scrim solo tenía animación de entrada, el desmontaje usaba un tiempo fijo de 220 ms mientras el panel salía en 150 ms, y no existía una pila de capas: cada superposición escuchaba Escape por su cuenta.
- Prevención (regla / tipo / test): `src/ui/sistema/cierreSuperposiciones.test.tsx` exige que la hoja y el diálogo se desmonten al terminar la animación del panel, que el scrim tenga el estado de cierre y que Escape solo cierre la capa superior (`capasModal.ts`).
- PR: #31.
